import { useState, useEffect, useMemo } from 'react';
import { TamboProvider } from '@tambo-ai/react';
import type { InitialTamboThreadMessage } from '@tambo-ai/react';
import type { ScreenshotData, OverlayStatus, AnalysisResult } from '../shared/types';
import { tamboComponents, getComponentForType } from './tambo/registry';
import { TamboChat } from './components/TamboChat';
import { TamboRenderer } from './components/TamboRenderer';

// Tambo API key from environment (injected via preload or vite env)
const TAMBO_API_KEY = (window as any).__TAMBO_API_KEY__ || import.meta.env.VITE_TAMBO_API_KEY || '';

// Check if Tambo is configured
const TAMBO_ENABLED = Boolean(TAMBO_API_KEY);
console.log('Tambo enabled:', TAMBO_ENABLED);

export function App() {
  const [screenshot, setScreenshot] = useState<ScreenshotData | null>(null);
  const [status, setStatus] = useState<OverlayStatus>('loading');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
    console.log('App mounted, checking for auriAPI...');

    // Check if we have the Auri API (running in Electron)
    if (typeof window.auriAPI !== 'undefined') {
      console.log('Auri overlay ready, waiting for screenshot data...');

      const unsubscribe = window.auriAPI.onScreenshot(async (data) => {
        console.log('Screenshot received:', data);
        setScreenshot(data);
        setStatus('analyzing');
        setError(null);
        setAnalysis(null);
        setActionMessage(null);

        try {
          // Call Gemini for initial analysis
          const result = await window.auriAPI.analyzeScreenshot(data.path);

          if (result.success && result.data) {
            console.log('Analysis result:', result.data);
            setAnalysis(result.data);
            setStatus('ready');
          } else {
            console.error('Analysis failed:', result.error);
            setError(result.error || 'Analysis failed');
            setStatus('error');
          }
        } catch (err) {
          console.error('Analysis error:', err);
          setError(err instanceof Error ? err.message : 'Unknown error');
          setStatus('error');
        }
      });

      return () => {
        unsubscribe();
      };
    } else {
      console.log('Auri API not available (running in browser)');
      setStatus('ready');
    }
  }, []);

  const handleClose = () => {
    if (typeof window.auriAPI !== 'undefined') {
      window.auriAPI.closeOverlay();
    }
  };

  const handleAction = async (actionId: string, payload?: unknown) => {
    if (!window.auriAPI) return;

    if (actionId === 'dismiss') {
      handleClose();
      return;
    }

    setStatus('executing');
    setActionMessage(null);

    try {
      const actionPayload = payload || analysis?.props;
      const result = await window.auriAPI.executeAction(actionId, actionPayload);

      if (result.success) {
        setStatus('success');
        const message = (result.data as { message?: string })?.message || 'Action completed!';
        setActionMessage(message);

        // Auto-close after success
        setTimeout(() => {
          handleClose();
        }, 1500);
      } else {
        setError(result.error || 'Action failed');
        setStatus('error');
      }
    } catch (err) {
      console.error('Action error:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setStatus('error');
    }
  };

  // Create initial messages for Tambo thread from Gemini analysis
  const initialMessages = useMemo<InitialTamboThreadMessage[]>(() => {
    if (!analysis) return [];

    // Create the initial assistant message with the component render request
    return [
      {
        role: 'assistant' as const,
        content: analysis.message,
        componentName: analysis.component || getComponentForType(analysis.classification.type),
        componentProps: analysis.props,
      },
    ];
  }, [analysis]);

  // Get just the filename from the path
  const getFilename = (filepath: string) => {
    return filepath.split('/').pop() || filepath;
  };

  // Common header component
  const Header = () => (
    <header className="overlay-header">
      <div className="header-title">
        <span className="logo">✨</span>
        <span className="title">Auri</span>
      </div>
      <button className="close-button" onClick={handleClose} title="Close (Esc)">
        ×
      </button>
    </header>
  );

  // Render loading/error states
  if (status !== 'ready' || !analysis) {
    return (
      <div className="overlay-container">
        <Header />
        <main className="overlay-body">
          {status === 'loading' && (
            <div className="status-message">
              <div className="spinner" />
              <p>Waiting for screenshot...</p>
            </div>
          )}

          {status === 'analyzing' && screenshot && (
            <div className="status-message">
              <div className="spinner" />
              <p>Analyzing with Gemini...</p>
              <span className="filename">{getFilename(screenshot.path)}</span>
            </div>
          )}

          {status === 'executing' && (
            <div className="status-message">
              <div className="spinner" />
              <p>Processing...</p>
            </div>
          )}

          {status === 'success' && (
            <div className="status-message success">
              <span className="icon">✓</span>
              <p>{actionMessage || 'Success!'}</p>
            </div>
          )}

          {status === 'ready' && !analysis && screenshot && (
            <div className="status-message">
              <span className="icon">📷</span>
              <p>No analysis data</p>
              <button className="btn btn-secondary" onClick={handleClose}>
                Close
              </button>
            </div>
          )}

          {status === 'error' && (
            <div className="error-message">
              <span className="icon">⚠️</span>
              <p>{error || 'Something went wrong'}</p>
              <div className="error-hint">
                {error?.includes('API') ? 'Check GEMINI_API_KEY is set' : 'Try taking another screenshot'}
              </div>
              <button className="btn btn-secondary" onClick={handleClose}>
                Close
              </button>
            </div>
          )}
        </main>
        <footer className="overlay-footer">
          <span className="hint">Press Esc to close</span>
        </footer>
      </div>
    );
  }

  // Render with Tambo chat when API key is available
  if (TAMBO_ENABLED) {
    return (
      <TamboProvider
        apiKey={TAMBO_API_KEY}
        components={tamboComponents}
        initialMessages={initialMessages}
      >
        <div className="overlay-container">
          <Header />
          <main className="overlay-body">
            <TamboChat
              analysis={analysis}
              onAction={handleAction}
              onClose={handleClose}
            />
          </main>
          <footer className="overlay-footer">
            <span className="hint">Chat to refine • Esc to close</span>
          </footer>
        </div>
      </TamboProvider>
    );
  }

  // Fallback: render without Tambo chat (just component display)
  return (
    <div className="overlay-container">
      <Header />
      <main className="overlay-body">
        {/* Show the analysis message */}
        <div className="analysis-message">
          <p>{analysis.message}</p>
        </div>

        {/* Render the component */}
        <TamboRenderer
          analysis={analysis}
          onAction={handleAction}
        />
      </main>
      <footer className="overlay-footer">
        <span className="hint">Press Esc to close</span>
      </footer>
    </div>
  );
}

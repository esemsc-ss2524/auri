import { useState, useEffect } from 'react';
import type { ScreenshotData, OverlayStatus, AnalysisResult, Action } from '../shared/types';
import { TamboRenderer } from './components/TamboRenderer';

// Icons for different classification types
const TYPE_ICONS: Record<string, string> = {
  event: '📅',
  checklist: '✅',
  receipt: '🧾',
  note: '📚',
  unknown: '📄',
};

const TYPE_LABELS: Record<string, string> = {
  event: 'Event Detected',
  checklist: 'Checklist Detected',
  receipt: 'Receipt Detected',
  note: 'Study Notes Detected',
  unknown: 'Content Analyzed',
};

export function App() {
  const [screenshot, setScreenshot] = useState<ScreenshotData | null>(null);
  const [status, setStatus] = useState<OverlayStatus>('loading');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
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
          // Call LLM for analysis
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
      // Use payload if provided, otherwise use analysis props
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

  // Get just the filename from the path
  const getFilename = (filepath: string) => {
    return filepath.split('/').pop() || filepath;
  };

  return (
    <div className="overlay-container">
      {/* Draggable header */}
      <header className="overlay-header">
        <div className="header-title">
          <span className="logo">✨</span>
          <span className="title">Auri</span>
        </div>
        <button className="close-button" onClick={handleClose} title="Close (Esc)">
          ×
        </button>
      </header>

      {/* Main content */}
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

        {status === 'ready' && analysis && (
          <TamboRenderer
            analysis={analysis}
            onAction={handleAction}
          />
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

      {/* Footer */}
      <footer className="overlay-footer">
        <span className="hint">Press Esc to close</span>
      </footer>
    </div>
  );
}

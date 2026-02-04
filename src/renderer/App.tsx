import { useState, useEffect, useMemo } from 'react';
import { TamboProvider, useTamboThreadInput, useTamboThread } from '@tambo-ai/react';
import type { ContextHelpers } from '@tambo-ai/react';
import type { ScreenshotData, OverlayStatus, AnalysisResult, TamboLocalStatus } from '../shared/types';
import {
  tamboComponents,
  InteractableEvent,
  InteractableChecklist,
  InteractableReceipt,
  InteractableFlashcards,
  InteractableGeneric,
} from './tambo/registry';
import { TamboRenderer } from './components/TamboRenderer';
import { TamboDebugPanel } from './components/TamboDebugPanel';

// Tambo API key from environment (injected via preload or vite env)
const TAMBO_CLOUD_API_KEY = (window as any).__TAMBO_API_KEY__ || import.meta.env.VITE_TAMBO_API_KEY || '';

// Check if cloud Tambo is configured
const TAMBO_CLOUD_ENABLED = Boolean(TAMBO_CLOUD_API_KEY);
console.log('Tambo cloud enabled:', TAMBO_CLOUD_ENABLED);

/**
 * Minimized chat input for refinements
 */
function RefinementChat() {
  const { value, setValue, submit, isPending } = useTamboThreadInput();
  const { thread } = useTamboThread();
  const [isExpanded, setIsExpanded] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value.trim() && !isPending) {
      submit();
      setIsExpanded(true); // Expand to show response
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  // Get conversation messages (skip any initial seeded messages)
  const conversationMessages = thread.messages || [];

  return (
    <div className="refinement-chat">
      {/* Chat header */}
      <div className="chat-header">
        <span>Chat to refine</span>
      </div>

      {/* Conversation history - always present to push input to bottom */}
      <div className="chat-history">
        {conversationMessages.length === 0 ? (
          <div className="chat-empty">
            <p>Ask me to change any details</p>
          </div>
        ) : (
          conversationMessages.map((message) => (
            <div
              key={message.id}
              className={`chat-bubble ${message.role === 'user' ? 'user' : 'assistant'}`}
            >
              {Array.isArray(message.content) ? (
                message.content.map((part, i) =>
                  part.type === 'text' ? <span key={i}>{part.text}</span> : null
                )
              ) : (
                <span>{String(message.content)}</span>
              )}
            </div>
          ))
        )}
      </div>

      {/* Input area - at bottom */}
      <form className="refinement-input" onSubmit={handleSubmit}>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="e.g., 'change the date to tomorrow'"
          disabled={isPending}
        />
        <button type="submit" disabled={!value.trim() || isPending}>
          {isPending ? '...' : '→'}
        </button>
      </form>
    </div>
  );
}

/**
 * Render the appropriate interactable component based on analysis type
 */
function InteractableContent({
  analysis,
  onAction,
}: {
  analysis: AnalysisResult;
  onAction: (actionId: string, payload?: unknown) => void;
}) {
  const classificationType = analysis.classification.type;
  const props = analysis.props;
  const interactableId = `auri-${classificationType}`;

  // Render the appropriate interactable component
  switch (classificationType) {
    case 'event':
      return (
        <InteractableEvent
          interactableId={interactableId}
          title={(props.title as string) || 'Untitled Event'}
          date={props.date as string}
          time={props.time as string}
          location={props.location as string}
          description={props.description as string}
          onAction={onAction}
        />
      );
    case 'checklist':
      return (
        <InteractableChecklist
          interactableId={interactableId}
          title={props.title as string}
          items={(props.items as Array<{ text: string; completed: boolean }>) || []}
          dueDate={props.dueDate as string}
          onAction={onAction}
        />
      );
    case 'receipt':
      return (
        <InteractableReceipt
          interactableId={interactableId}
          merchant={(props.merchant as string) || 'Unknown'}
          total={(props.total as number) || 0}
          currency={props.currency as string}
          date={props.date as string}
          items={props.items as Array<{ name: string; price: number; quantity?: number }>}
          category={props.category as 'food' | 'transport' | 'shopping' | 'entertainment' | 'utilities' | 'health' | 'other'}
          onAction={onAction}
        />
      );
    case 'note':
      return (
        <InteractableFlashcards
          interactableId={interactableId}
          topic={props.topic as string}
          cards={(props.cards as Array<{ front: string; back: string }>) || []}
          source={props.source as string}
          onAction={onAction}
        />
      );
    default:
      return (
        <InteractableGeneric
          interactableId={interactableId}
          extractedText={props.extractedText as string}
          summary={props.summary as string}
          onAction={onAction}
        />
      );
  }
}

export function App() {
  const [screenshot, setScreenshot] = useState<ScreenshotData | null>(null);
  const [status, setStatus] = useState<OverlayStatus>('loading');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [debugPanelOpen, setDebugPanelOpen] = useState(false);
  const [tamboLocalStatus, setTamboLocalStatus] = useState<TamboLocalStatus>({
    running: false,
    ready: false,
    apiUrl: null,
    error: null,
  });
  const [isLocalTamboEnabled, setIsLocalTamboEnabled] = useState(false);

  // Check if local Tambo is enabled and get status
  useEffect(() => {
    if (!window.auriAPI?.tambo) return;

    // Check if local Tambo is enabled
    window.auriAPI.tambo.isLocalEnabled().then((enabled) => {
      setIsLocalTamboEnabled(enabled);
      console.log('Local Tambo enabled:', enabled);
    });

    // Get initial status
    window.auriAPI.tambo.getStatus().then(setTamboLocalStatus);

    // Subscribe to status changes
    const unsubStatus = window.auriAPI.tambo.onStatusChange((newStatus) => {
      setTamboLocalStatus(newStatus);
    });

    return () => {
      unsubStatus();
    };
  }, []);

  // Determine which Tambo to use (local takes precedence if ready)
  const tamboEnabled = isLocalTamboEnabled ? tamboLocalStatus.ready : TAMBO_CLOUD_ENABLED;
  const tamboApiKey = isLocalTamboEnabled && tamboLocalStatus.ready
    ? 'local' // Local Tambo uses a special key
    : TAMBO_CLOUD_API_KEY;
  const tamboBaseUrl = isLocalTamboEnabled && tamboLocalStatus.ready
    ? tamboLocalStatus.apiUrl || undefined
    : undefined;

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

  // Create context helpers to pass Gemini analysis to Tambo
  const contextHelpers = useMemo<ContextHelpers>(() => {
    if (!analysis) return {};

    return {
      geminiAnalysis: () => ({
        key: 'geminiAnalysis',
        value: JSON.stringify({
          type: analysis.classification.type,
          confidence: analysis.classification.confidence,
          component: analysis.component,
          extractedData: analysis.props,
          message: analysis.message,
        }),
      }),
      currentComponent: () => ({
        key: 'currentComponent',
        value: `The user is viewing a ${analysis.classification.type} component with the following data: ${JSON.stringify(analysis.props)}. Help them refine or modify this data through conversation. When they ask to change something, update the corresponding field in the interactable component.`,
      }),
    };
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

  // Render with Tambo when available (local or cloud)
  // Layout: Horizontal - component on left, chat on right
  if (tamboEnabled) {
    return (
      <TamboProvider
        apiKey={tamboApiKey}
        components={tamboComponents}
        contextHelpers={contextHelpers}
        {...(tamboBaseUrl && { baseUrl: tamboBaseUrl })}
      >
        <div className="overlay-container horizontal-layout">
          <Header />

          {/* Horizontal split: component left, chat right */}
          <div className="horizontal-content">
            {/* Left side - the interactable component */}
            <main className="component-panel">
              <InteractableContent analysis={analysis} onAction={handleAction} />
            </main>

            {/* Right side - chat panel */}
            <aside className="chat-panel">
              <RefinementChat />
            </aside>
          </div>

          <footer className="overlay-footer">
            <span className="hint">
              {isLocalTamboEnabled ? '🔧 Local Tambo • ' : ''}
              Chat to refine • Esc to close
            </span>
          </footer>

          {/* Debug panel for local Tambo */}
          <TamboDebugPanel
            isOpen={debugPanelOpen}
            onToggle={() => setDebugPanelOpen(!debugPanelOpen)}
          />
        </div>
      </TamboProvider>
    );
  }

  // Fallback: render without Tambo chat (just component display)
  return (
    <div className="overlay-container">
      <Header />
      <main className="overlay-body">
        {/* Render the component */}
        <TamboRenderer
          analysis={analysis}
          onAction={handleAction}
        />
      </main>
      <footer className="overlay-footer">
        <span className="hint">
          {isLocalTamboEnabled && !tamboLocalStatus.ready ? '⏳ Waiting for local Tambo... • ' : ''}
          Press Esc to close
        </span>
      </footer>

      {/* Debug panel for local Tambo */}
      <TamboDebugPanel
        isOpen={debugPanelOpen}
        onToggle={() => setDebugPanelOpen(!debugPanelOpen)}
      />
    </div>
  );
}

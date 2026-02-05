import { useState, useEffect, useMemo } from 'react';
import { TamboProvider, useTamboThreadInput, useTamboThread } from '@tambo-ai/react';
import type { ContextHelpers } from '@tambo-ai/react';
import type { ScreenshotData, OverlayStatus, AnalysisResult, NextStep, UIWindowData } from '../shared/types';
import {
  tamboComponents,
  InteractableEvent,
  InteractableChecklist,
  InteractableReceipt,
  InteractableFlashcards,
  InteractableGeneric,
} from './tambo/registry';
import { TamboRenderer } from './components/TamboRenderer';
import { MapWindow } from './windows/MapWindow';
import { UIWindow } from './windows/UIWindow';
import { useSharedState } from './contexts/SharedStateContext';

// Tambo API key from environment (injected via preload or vite env)
const TAMBO_API_KEY = (window as any).__TAMBO_API_KEY__ || import.meta.env.VITE_TAMBO_API_KEY || '';

// Check if Tambo is configured
const TAMBO_ENABLED = Boolean(TAMBO_API_KEY);
console.log('Tambo enabled:', TAMBO_ENABLED);

const EMPTY_CONTEXT_HELPERS: ContextHelpers = {};

/**
 * Minimized chat input for refinements
 */
function RefinementChat({
  nextSteps,
  onNextStep,
}: {
  nextSteps?: NextStep[];
  onNextStep: (step: NextStep) => void;
}) {
  const { value, setValue, submit, isPending } = useTamboThreadInput();
  const { thread } = useTamboThread();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value.trim() && !isPending) {
      submit();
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

      {Array.isArray(nextSteps) && nextSteps.length > 0 && (
        <div className="next-steps">
          <div className="next-steps-title">Next steps</div>
          <div className="next-steps-buttons">
            {nextSteps.slice(0, 3).map((step) => (
              <button
                key={step.id}
                type="button"
                className="next-step-btn"
                onClick={() => onNextStep(step)}
                disabled={isPending}
              >
                {step.label}
              </button>
            ))}
          </div>
        </div>
      )}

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
 * Render NextSteps as action buttons
 */
function NextStepsBar({
  nextSteps,
  onNextStep,
}: {
  nextSteps?: NextStep[];
  onNextStep: (step: NextStep) => void;
}) {
  if (!nextSteps || nextSteps.length === 0) return null;

  return (
    <div className="next-steps-bar">
      {nextSteps.map((step, index) => {
        const isPrimary = step.primary;
        const label = step.label;
        const icon = step.kind === 'ui' ? '🪟' : '▶';

        return (
          <button
            key={index}
            className={`next-step-btn ${isPrimary ? 'primary' : 'secondary'}`}
            onClick={() => onNextStep(step)}
            title={step.kind === 'ui' ? 'Opens a new window' : 'Runs an action'}
          >
            <span className="next-step-icon">{icon}</span>
            <span className="next-step-label">{label}</span>
          </button>
        );
      })}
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

function OverlayApp() {
  const [screenshot, setScreenshot] = useState<ScreenshotData | null>(null);
  const [status, setStatus] = useState<OverlayStatus>('loading');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const { state: sharedState, windowContext } = useSharedState();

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

  /**
   * Handle a NextStep - either execute an action or spawn a UI window
   */
  const handleNextStep = async (step: NextStep) => {
    if (!window.auriAPI) return;

    if (step.kind === 'ui') {
      const uiStep = step as UINextStep;
      // Spawn the appropriate window type
      const windowType = uiStep.uiType === 'generative' ? 'generative' : uiStep.uiType;
      await window.auriAPI.window.spawn(windowType, uiStep.data);
      return;
    }

    if (step.kind === 'action') {
      const actionStep = step as ActionNextStep;
      await handleAction(actionStep.actionType, actionStep.payload);
    }
  };

  const handleAction = async (actionId: string, payload?: unknown) => {
    if (!window.auriAPI) return;

    // Legacy journey:plan support - now handled via NextSteps but keep for backward compat
    if (actionId === 'journey:plan') {
      const data = payload as { destination?: string; eventTitle?: string; eventDate?: string; eventTime?: string } | undefined;
      let destination = data?.destination;
      const analysisLocation = (analysis?.props as { location?: unknown } | undefined)?.location;
      if (!destination && typeof analysisLocation === 'string') {
        destination = analysisLocation;
      }

      destination = destination || '';
      if (!destination.trim()) {
        setError('Missing destination');
        setStatus('error');
        return;
      }

      await window.auriAPI.window.spawn('journey-planner', {
        destination,
        eventTitle: data?.eventTitle,
        eventDate: data?.eventDate,
        eventTime: data?.eventTime,
      });
      return;
    }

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
        const message = result.message || (result.data as { message?: string })?.message || 'Action completed!';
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

  const handleNextStep = async (step: NextStep) => {
    if (!window.auriAPI) return;

    if (step.kind === 'action') {
      const getStringProp = (key: string): string | undefined => {
        const value = (analysis?.props as Record<string, unknown> | undefined)?.[key];
        return typeof value === 'string' && value.trim() ? value.trim() : undefined;
      };

      const title = getStringProp('title');
      const merchant = getStringProp('merchant');
      const topic = getStringProp('topic');
      const location = getStringProp('location');
      const fallbackText = title || merchant || topic || analysis?.message;

      const defaultPayloadForAction = () => {
        switch (step.actionId) {
          case 'search':
            return { text: fallbackText || '' };
          case 'copy':
            return {
              text: JSON.stringify(
                {
                  title,
                  location,
                  merchant,
                  topic,
                  date: getStringProp('date'),
                  time: getStringProp('time'),
                },
                null,
                2,
              ).slice(0, 2000),
            };
          case 'maps:open':
            return { destination: location || '' };
          case 'calendar:create':
          case 'tasks:create':
          case 'expense:log':
          case 'flashcards:export':
            return analysis?.props;
          default:
            return undefined;
        }
      };

      const actionPayload = step.payload ?? defaultPayloadForAction();
      if (step.actionId === 'search') {
        const text = typeof actionPayload === 'string'
          ? actionPayload
          : (actionPayload as { text?: unknown } | undefined)?.text;
        if (typeof text !== 'string' || !text.trim()) {
          setActionMessage('Nothing to search.');
          return;
        }
      }

      if (step.actionId === 'maps:open') {
        const destination = typeof actionPayload === 'string'
          ? actionPayload
          : (actionPayload as { destination?: unknown } | undefined)?.destination;
        if (typeof destination !== 'string' || !destination.trim()) {
          setActionMessage('No destination found for maps.');
          return;
        }
      }

      await handleAction(step.actionId, actionPayload);
      return;
    }

    if (step.uiType === 'map') {
      await window.auriAPI.window.spawn('map', step.data);
      return;
    }

    await window.auriAPI.window.spawn('ui', {
      title: step.title ?? step.label,
      instruction: step.instruction,
      seedAnalysis: analysis ?? undefined,
      screenshotPath: screenshot?.path,
    } satisfies UIWindowData);
  };

  // Create context helpers to pass Gemini analysis to Tambo
  const contextHelpers = useMemo<ContextHelpers>(() => {
    if (!analysis) return EMPTY_CONTEXT_HELPERS;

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

  // Render with Tambo when API key is available
  // Layout: Horizontal - component on left, chat on right
  if (TAMBO_ENABLED) {
    const windowId = windowContext.windowInfo?.id;
    const activeWindowId = sharedState.activeWindowId;
    const isFocused = typeof document !== 'undefined' && document.hasFocus();
    const isActive = isFocused || !activeWindowId || !windowId || activeWindowId === windowId;

    return (
      <TamboProvider
        apiKey={TAMBO_API_KEY}
        components={tamboComponents}
        contextHelpers={contextHelpers}
      >
        <div className="overlay-container horizontal-layout">
          <Header />

          {/* Horizontal split: component left, chat right */}
          <div className="horizontal-content">
            {/* Left side - the interactable component */}
            <main className="component-panel">
              <InteractableContent analysis={analysis} onAction={handleAction} />

              {/* Next steps suggested by the LLM */}
              <NextStepsBar
                nextSteps={analysis.nextSteps}
                onNextStep={handleNextStep}
              />
            </main>

            {/* Right side - chat panel */}
            {isActive && (
              <aside className="chat-panel">
                <RefinementChat nextSteps={analysis.nextSteps} onNextStep={handleNextStep} />
              </aside>
            )}
          </div>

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
        {/* Render the component */}
        <TamboRenderer
          analysis={analysis}
          onAction={handleAction}
        />

        {/* Next steps suggested by the LLM */}
        <NextStepsBar
          nextSteps={analysis.nextSteps}
          onNextStep={handleNextStep}
        />
      </main>
      <footer className="overlay-footer">
        <span className="hint">Press Esc to close</span>
      </footer>
    </div>
  );
}

function useHash() {
  const getHash = () => (typeof window !== 'undefined' ? window.location.hash : '');
  const [hash, setHash] = useState(getHash);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return hash;
}

export function App() {
  const hash = useHash();

  // Route to appropriate window based on hash
  if (hash.startsWith('#/journey-planner') || hash.startsWith('#/map')) {
    return <MapWindow />;
  }

  if (hash.startsWith('#/ui')) {
    return <UIWindow />;
  }

  return <OverlayApp />;
}

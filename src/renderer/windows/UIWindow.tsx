import { useEffect, useMemo, useRef } from 'react';
import { TamboProvider, useTamboThread, useTamboThreadInput } from '@tambo-ai/react';
import type { ContextHelpers } from '@tambo-ai/react';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import type { UIWindowData } from '../../shared/types';
import { tamboComponents } from '../tambo/registry';
import { KeyboardShortcuts } from '../components/shared';
import { useSharedState } from '../contexts/SharedStateContext';
import { useChatDrivenWindowResize } from '../hooks/useChatDrivenWindowResize';

// Tambo API key from environment (injected via preload or vite env)
const TAMBO_API_KEY = (window as any).__TAMBO_API_KEY__ || import.meta.env.VITE_TAMBO_API_KEY || '';
const TAMBO_ENABLED = Boolean(TAMBO_API_KEY);

function TaskChatPanel({ header }: { header: string }) {
  const { thread } = useTamboThread();
  const { value, setValue, submit, isPending } = useTamboThreadInput();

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

  const conversationMessages = thread.messages || [];

  return (
    <div className="refinement-chat">
      <div className="chat-header">
        <span>{header}</span>
      </div>

      <div className="chat-history">
        {conversationMessages.length === 0 ? (
          <div className="chat-empty">
            <p>Generating UI…</p>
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

      <form className="refinement-input" onSubmit={handleSubmit}>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask to refine this UI…"
          disabled={isPending}
        />
        <button type="submit" disabled={!value.trim() || isPending}>
          {isPending ? '...' : <ArrowRight size={14} aria-hidden="true" />}
        </button>
      </form>
    </div>
  );
}

function TaskWorkspace({
  title,
  instruction,
  isChatVisible,
}: {
  title: string;
  instruction: string;
  isChatVisible: boolean;
}) {
  useChatDrivenWindowResize({ enabled: TAMBO_ENABLED, isChatVisible });

  const { thread, sendThreadMessage, streaming } = useTamboThread();
  const bootstrappedRef = useRef(false);
  const firstSendThreadMessageRef = useRef<typeof sendThreadMessage | null>(null);

  if (!firstSendThreadMessageRef.current) {
    firstSendThreadMessageRef.current = sendThreadMessage;
  }

  // Tambo registers components in a parent effect, so we avoid sending the initial
  // message until the thread provider has re-rendered with the populated registry.
  const isRegistryWired = firstSendThreadMessageRef.current !== sendThreadMessage;

  useEffect(() => {
    if (bootstrappedRef.current) return;
    if (!instruction.trim()) return;
    if (!isRegistryWired) return;
    if (thread.messages.length > 0) {
      bootstrappedRef.current = true;
      return;
    }

    bootstrappedRef.current = true;
    void sendThreadMessage(
      `Build a UI for this task: ${instruction}\n\nUse only available registered components.`,
    );
  }, [instruction, isRegistryWired, sendThreadMessage, thread.messages.length]);

  const latestComponent = useMemo(() => {
    for (let i = thread.messages.length - 1; i >= 0; i -= 1) {
      const message = thread.messages[i];
      if (message?.renderedComponent) {
        return message.renderedComponent;
      }
    }
    return null;
  }, [thread.messages]);

  return (
    <div className="overlay-container horizontal-layout">
      <header className="overlay-header">
        <div className="header-title">
          <Sparkles className="logo" aria-hidden="true" />
          <span className="title">{title}</span>
        </div>
        <button
          className="close-button"
          onClick={() => window.auriAPI?.window?.close()}
          aria-label="Close"
          title="Close (Esc)"
        >
          <X aria-hidden="true" />
        </button>
      </header>

      <div className="horizontal-content">
        <main className="component-panel">
          {!latestComponent && (
            <div className="status-message">
              {streaming ? <div className="spinner" /> : null}
              <p>{streaming ? 'Generating UI…' : 'Waiting for UI…'}</p>
            </div>
          )}
          {latestComponent}
        </main>

        {isChatVisible && (
          <aside className="chat-panel">
            <TaskChatPanel header={`Chatting about: ${title}`} />
          </aside>
        )}
      </div>

      <footer className="overlay-footer">
        <KeyboardShortcuts
          shortcuts={[
            { keys: 'Enter', description: 'Send' },
            { keys: 'Esc', description: 'Close' },
          ]}
        />
      </footer>
    </div>
  );
}

export function UIWindow() {
  const { windowContext, state } = useSharedState();

  const data = useMemo(() => {
    return (windowContext.windowInfo?.data as UIWindowData | undefined) || undefined;
  }, [windowContext.windowInfo?.data]);

  const title = data?.title?.trim() || 'Task';
  const instruction = data?.instruction?.trim() || '';
  const seedAnalysis = data?.seedAnalysis;

  const windowId = windowContext.windowInfo?.id;
  const activeWindowId = state.activeWindowId;
  const isFocused = typeof document !== 'undefined' && document.hasFocus();
  const isActive = isFocused || !activeWindowId || !windowId || activeWindowId === windowId;

  const contextHelpers = useMemo(() => {
    const history = Array.isArray(state.analysisHistory)
      ? state.analysisHistory
      : [];

    if (!seedAnalysis) {
      const helpers: ContextHelpers = {
        analysisHistory: () => ({
          key: 'analysisHistory',
          value: JSON.stringify(history),
        }),
        taskInstruction: () => ({
          key: 'taskInstruction',
          value: instruction,
        }),
      };
      return helpers;
    }

    const MAX_SEED_PROPS_CHARS = 800;
    const seedPropsRaw = JSON.stringify(seedAnalysis.props);
    const seedPreviewTruncated = seedPropsRaw.length > MAX_SEED_PROPS_CHARS;
    const seedPropsPreview = seedPreviewTruncated
      ? `${seedPropsRaw.slice(0, MAX_SEED_PROPS_CHARS)}…`
      : seedPropsRaw;

    const compactedProps = (() => {
      const MAX_KEYS = 20;
      const MAX_STRING_CHARS = 200;

      const compact: Record<string, string | number | boolean> = {};
      let kept = 0;

      for (const [key, value] of Object.entries(seedAnalysis.props)) {
        if (kept >= MAX_KEYS) break;

        if (typeof value === 'string') {
          const trimmed = value.trim();
          if (!trimmed) continue;
          compact[key] = trimmed.length > MAX_STRING_CHARS
            ? `${trimmed.slice(0, MAX_STRING_CHARS)}…`
            : trimmed;
          kept += 1;
          continue;
        }

        if (typeof value === 'number' || typeof value === 'boolean') {
          compact[key] = value;
          kept += 1;
        }
      }

      return compact;
    })();

    const helpers: ContextHelpers = {
      geminiAnalysis: () => ({
        key: 'geminiAnalysis',
        value: JSON.stringify({
          type: seedAnalysis.classification.type,
          confidence: seedAnalysis.classification.confidence,
          component: seedAnalysis.component,
          extractedDataSummary: compactedProps,
          extractedDataPreview: seedPropsPreview,
          extractedDataPreviewTruncated: seedPreviewTruncated,
          extractedDataNote:
            'extractedDataSummary is a compact primitive-only summary; use extractedDataPreview for raw JSON (possibly truncated).',
          message: seedAnalysis.message,
        }),
      }),
      analysisHistory: () => ({
        key: 'analysisHistory',
        value: JSON.stringify(history),
      }),
      taskInstruction: () => ({
        key: 'taskInstruction',
        value: instruction,
      }),
      currentComponent: () => ({
        key: 'currentComponent',
        value: `The user is working on a follow-up task window. The ${seedPreviewTruncated ? 'truncated preview of the original screenshot analysis' : 'original screenshot analysis'} was: ${seedPropsPreview}. Help them complete the follow-up task UI and refine it through conversation.`,
      }),
    };
    return helpers;
  }, [instruction, seedAnalysis, state.analysisHistory]);

  if (!TAMBO_ENABLED) {
    return (
      <div className="overlay-container">
        <header className="overlay-header">
          <div className="header-title">
            <Sparkles className="logo" aria-hidden="true" />
            <span className="title">{title}</span>
          </div>
          <button
            className="close-button"
            onClick={() => window.auriAPI?.window?.close()}
            aria-label="Close"
            title="Close (Esc)"
          >
            <X aria-hidden="true" />
          </button>
        </header>
        <main className="overlay-body">
          <div className="status-message">
            <p>Chat is unavailable.</p>
          </div>
        </main>

        <footer className="overlay-footer">
          <KeyboardShortcuts shortcuts={[{ keys: 'Esc', description: 'Close' }]} />
        </footer>
      </div>
    );
  }

  if (!instruction) {
    return (
      <div className="overlay-container">
        <header className="overlay-header">
          <div className="header-title">
            <Sparkles className="logo" aria-hidden="true" />
            <span className="title">{title}</span>
          </div>
          <button
            className="close-button"
            onClick={() => window.auriAPI?.window?.close()}
            aria-label="Close"
            title="Close (Esc)"
          >
            <X aria-hidden="true" />
          </button>
        </header>
        <main className="overlay-body">
          <div className="status-message">
            <p>No task instruction provided.</p>
          </div>
        </main>

        <footer className="overlay-footer">
          <KeyboardShortcuts shortcuts={[{ keys: 'Esc', description: 'Close' }]} />
        </footer>
      </div>
    );
  }

  return (
    <TamboProvider apiKey={TAMBO_API_KEY} components={tamboComponents} contextHelpers={contextHelpers}>
      <TaskWorkspace title={title} instruction={instruction} isChatVisible={isActive} />
    </TamboProvider>
  );
}

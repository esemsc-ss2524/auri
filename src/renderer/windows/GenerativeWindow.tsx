import { useState, useMemo, useEffect, useRef } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import {
  TamboProvider,
  useTamboThreadInput,
  useTamboThread,
} from '@tambo-ai/react';
import type { ContextHelpers } from '@tambo-ai/react';
import { useSharedState } from '../contexts/SharedStateContext';
import { tamboComponents } from '../tambo/registry';

// Tambo API key from environment
const TAMBO_API_KEY =
  (window as any).__TAMBO_API_KEY__ || import.meta.env.VITE_TAMBO_API_KEY || '';

interface GenerativeWindowData {
  /** Task description for what the user wants to accomplish */
  task?: string;
  /** Initial prompt to seed the conversation */
  prompt?: string;
  /** Context data passed from the parent window (e.g., extracted info from screenshot) */
  context?: Record<string, unknown>;
}

/**
 * Render a message's content (text parts and components)
 */
function RenderMessageContent({ message }: { message: { content: unknown } }) {
  const content = message.content;

  // Handle array content (text parts, component parts)
  if (Array.isArray(content)) {
    return (
      <>
        {content.map((part, i) => {
          if (
            part &&
            typeof part === 'object' &&
            !Array.isArray(part) &&
            (part as any).type === 'text' &&
            typeof (part as any).text === 'string'
          ) {
            return <span key={i}>{(part as any).text}</span>;
          }
          // Component parts are rendered by Tambo automatically
          return null;
        })}
      </>
    );
  }

  // Handle string content
  if (typeof content === 'string') {
    return <span>{content}</span>;
  }

  return null;
}

/**
 * Chat interface for generative UI composition
 */
function GenerativeChat({ taskDescription }: { taskDescription?: string }) {
  const { value, setValue, submit, isPending } = useTamboThreadInput();
  const { thread } = useTamboThread();
  const [initialized, setInitialized] = useState(false);
  const submitTimeoutRef = useRef<number | null>(null);

  // Auto-send initial message if we have a task description
  useEffect(() => {
    if (taskDescription && !initialized && thread.messages.length === 0 && !isPending) {
      setInitialized(true);
      // Set value and submit after a brief delay
      setValue(taskDescription);
      submitTimeoutRef.current = window.setTimeout(() => {
        submit();
      }, 100);
    }
    return () => {
      if (submitTimeoutRef.current !== null) {
        clearTimeout(submitTimeoutRef.current);
        submitTimeoutRef.current = null;
      }
    };
  }, [taskDescription, initialized, thread.messages.length, isPending, setValue, submit]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim() && !isPending) {
      submit();
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <div className="generative-chat">
      {/* Chat messages with rendered components */}
      <div className="generative-messages">
        {thread.messages.length === 0 && !isPending && (
          <div className="generative-empty">
            <p>Describe what you want to accomplish...</p>
          </div>
        )}

        {thread.messages.map((message) => (
          <div
            key={message.id}
            className={`generative-message ${message.role === 'user' ? 'user' : 'assistant'}`}
          >
            <div className="message-text">
              <RenderMessageContent message={message} />
            </div>
          </div>
        ))}

        {isPending && (
          <div className="generative-message assistant loading">
            <div className="spinner" />
            <span>Thinking...</span>
          </div>
        )}
      </div>

      {/* Input area */}
      <form className="generative-input" onSubmit={handleSubmit}>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="What would you like to do?"
          disabled={isPending}
        />
        <button type="submit" disabled={!value.trim() || isPending}>
          {isPending ? '...' : 'Send'}
        </button>
      </form>
    </div>
  );
}

/**
 * GenerativeWindow - A Tambo-powered window where AI composes UI from primitives
 *
 * This window type is used for tasks where the AI dynamically generates
 * the appropriate UI using composable primitives (SmartForm, SmartList, etc.)
 */
export function GenerativeWindow() {
  const { windowContext } = useSharedState();

  const data = useMemo(() => {
    return (windowContext.windowInfo?.data as GenerativeWindowData | undefined) || {};
  }, [windowContext.windowInfo?.data]);

  const handleClose = () => {
    window.auriAPI?.window?.close();
  };

  // Build context helpers from the data passed to this window
  const contextHelpers = useMemo<ContextHelpers>(() => {
    return {
      taskContext: () => ({
        key: 'taskContext',
        value: JSON.stringify({
          task: data.task || 'General task',
          context: data.context || {},
        }),
      }),
      instructions: () => ({
        key: 'instructions',
        value: `You are helping the user with a task. Use the available UI components to help them accomplish their goal.

Available composable components:
- SmartForm: For collecting structured input (forms with fields like text, email, date, etc.)
- SmartList: For displaying and selecting from lists of items
- EmailDraft: For composing emails
- WorkflowCard: For multi-step workflows

Context data available: ${JSON.stringify(data.context || {})}

Generate appropriate UI components based on what the user is trying to accomplish.`,
      }),
    };
  }, [data]);

  // If Tambo is not configured, show an error
  if (!TAMBO_API_KEY) {
    return (
      <div className="overlay-container generative-window">
        <header className="overlay-header">
          <div className="header-title">
            <span className="title">Task</span>
          </div>
          <button className="close-button" onClick={handleClose} title="Close (Esc)">
            ×
          </button>
        </header>
        <main className="overlay-body">
          <div className="error-message">
            <span className="icon">⚠️</span>
            <p>Tambo API key not configured</p>
            <div className="error-hint">Set TAMBO_API_KEY to enable generative UI</div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <TamboProvider
      apiKey={TAMBO_API_KEY}
      components={tamboComponents}
      contextHelpers={contextHelpers}
    >
      <div className="overlay-container generative-window">
        <header className="overlay-header">
          <div className="header-title">
            <span className="title">{data.task || 'Task'}</span>
          </div>
          <button className="close-button" onClick={handleClose} title="Close (Esc)">
            ×
          </button>
        </header>

        <main className="generative-body">
          {!windowContext.isReady && (
            <div className="status-message">
              <div className="spinner" />
              <p>Loading...</p>
            </div>
          )}

          {windowContext.isReady && (
            <GenerativeChat taskDescription={data.prompt} />
          )}
        </main>

        <footer className="overlay-footer">
          <span className="hint">Press Esc to close</span>
        </footer>
      </div>
    </TamboProvider>
  );
}

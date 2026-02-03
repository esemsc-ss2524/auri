import { useEffect, useRef } from 'react';
import {
  useTamboThread,
  useTamboThreadInput,
} from '@tambo-ai/react';
import type { AnalysisResult } from '../../shared/types';

interface TamboChatProps {
  analysis: AnalysisResult;
  onAction: (actionId: string, payload?: unknown) => void;
  onClose: () => void;
}

/**
 * Tambo chat interface for refining analysis results
 * The initial message comes from Gemini's analysis
 */
export function TamboChat({ analysis, onAction, onClose }: TamboChatProps) {
  const { thread } = useTamboThread();
  const { value, setValue, submit, isPending } = useTamboThreadInput();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);

  // Initialize thread with Gemini's analysis as the first message
  useEffect(() => {
    if (!initializedRef.current && analysis.message) {
      initializedRef.current = true;
      // The initial message is already set via initialMessages prop in TamboProvider
    }
  }, [analysis]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [thread.messages]);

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

  return (
    <div className="tambo-chat">
      {/* Messages area */}
      <div className="chat-messages">
        {thread.messages.map((message) => (
          <div
            key={message.id}
            className={`chat-message ${message.role === 'user' ? 'user' : 'assistant'}`}
          >
            {/* Text content */}
            {Array.isArray(message.content) ? (
              message.content.map((part, i) =>
                part.type === 'text' ? (
                  <p key={i} className="message-text">{part.text}</p>
                ) : null
              )
            ) : (
              <p className="message-text">{String(message.content)}</p>
            )}

            {/* Rendered component from Tambo */}
            {message.renderedComponent && (
              <div className="rendered-component">
                {message.renderedComponent}
              </div>
            )}
          </div>
        ))}

        {/* Loading indicator */}
        {isPending && (
          <div className="chat-message assistant">
            <div className="typing-indicator">
              <span></span>
              <span></span>
              <span></span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <form className="chat-input-area" onSubmit={handleSubmit}>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask to change something..."
          disabled={isPending}
          className="chat-input"
        />
        <button
          type="submit"
          disabled={!value.trim() || isPending}
          className="chat-send-btn"
        >
          {isPending ? '...' : '→'}
        </button>
      </form>

      {/* Quick actions */}
      <div className="chat-quick-actions">
        {analysis.suggestedActions.map((action) => (
          <button
            key={action.id}
            className={`quick-action-btn ${action.type}`}
            onClick={() => onAction(action.id, analysis.props)}
          >
            {action.label}
          </button>
        ))}
      </div>
    </div>
  );
}

import { useEffect, useRef } from 'react';
import {
  useTamboThread,
  useTamboThreadInput,
} from '@tambo-ai/react';
import { ArrowRight } from 'lucide-react';
import type { AnalysisResult } from '../../shared/types';
import { TamboRenderer } from './TamboRenderer';

interface TamboChatProps {
  analysis: AnalysisResult;
  onAction: (actionId: string, payload?: unknown) => void;
  onClose: () => void;
}

/**
 * Tambo chat interface for refining analysis results
* The initial message comes from the analysis results
 */
export function TamboChat({ analysis, onAction, onClose }: TamboChatProps) {
  const { thread } = useTamboThread();
  const { value, setValue, submit, isPending } = useTamboThreadInput();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [thread.messages]);

  // Check if thread has any messages from Tambo
  const hasThreadMessages = thread.messages && thread.messages.length > 0;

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
        {/* Show initial analysis when thread is empty (Tambo not yet initialized) */}
        {!hasThreadMessages && (
          <div className="chat-message assistant">
            <p className="message-text">{analysis.message}</p>
            <div className="rendered-component">
              <TamboRenderer analysis={analysis} onAction={onAction} />
            </div>
          </div>
        )}

        {/* Show thread messages once Tambo is initialized */}
        {hasThreadMessages && thread.messages.map((message) => (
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
          {isPending ? '...' : <ArrowRight size={14} aria-hidden="true" />}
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

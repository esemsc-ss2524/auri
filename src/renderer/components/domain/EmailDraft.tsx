import { useState } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';

export interface EmailDraftProps {
  /** Pre-filled recipients */
  to?: string[];
  /** Pre-filled CC */
  cc?: string[];
  /** Pre-filled subject */
  subject?: string;
  /** Pre-filled body */
  body?: string;
  /** Context that generated this email */
  context?: Record<string, unknown>;
  /** Called when action is triggered */
  onAction?: (actionId: string, payload?: unknown) => void;
}

/**
 * EmailDraft - Component for composing and previewing emails
 * Can be pre-filled by Tambo with AI-generated content
 */
export function EmailDraft({
  to: initialTo = [],
  cc: initialCc = [],
  subject: initialSubject = '',
  body: initialBody = '',
  context,
  onAction,
}: EmailDraftProps) {
  const [toState, setTo] = useTamboComponentState('to', initialTo.join(', '));
  const [ccState, setCc] = useTamboComponentState('cc', initialCc.join(', '));
  const [subjectState, setSubject] = useTamboComponentState('subject', initialSubject);
  const [bodyState, setBody] = useTamboComponentState('body', initialBody);
  const to = toState ?? '';
  const cc = ccState ?? '';
  const subject = subjectState ?? '';
  const body = bodyState ?? '';
  const [showCc, setShowCc] = useState(initialCc.length > 0);
  const [sent, setSent] = useState(false);

  const handleSend = () => {
    // Create mailto link (opens default email client)
    const recipients = (to || '').split(',').map(e => e.trim()).filter(Boolean);
    const ccRecipients = (cc || '').split(',').map(e => e.trim()).filter(Boolean);

    if (recipients.length === 0) {
      alert('Please add at least one recipient');
      return;
    }

    // Build mailto URL
    const params = new URLSearchParams();
    if (ccRecipients.length > 0) {
      params.set('cc', ccRecipients.join(','));
    }
    if (subject) {
      params.set('subject', subject);
    }
    if (body) {
      params.set('body', body);
    }

    const mailto = `mailto:${recipients.join(',')}?${params.toString()}`;

    // Open in default mail client
    window.open(mailto, '_blank');

    setSent(true);
    onAction?.('email:sent', {
      to: recipients,
      cc: ccRecipients,
      subject,
      body,
      context,
    });
  };

  const handleCopy = () => {
    const emailText = `To: ${to}\n${cc ? `CC: ${cc}\n` : ''}Subject: ${subject}\n\n${body}`;
    navigator.clipboard.writeText(emailText);
    onAction?.('email:copied', { text: emailText });
  };

  if (sent) {
    return (
      <div className="domain-component email-draft">
        <div className="email-success">
          <span className="success-icon">✉️</span>
          <p>Email opened in your mail app!</p>
          <button className="btn btn-secondary" onClick={() => setSent(false)}>
            Edit Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="domain-component email-draft">
      <header className="component-header">
        <span className="type-icon">✉️</span>
        <div className="type-info">
          <h2>Compose Email</h2>
          <span className="hint">Edit and send via your email app</span>
        </div>
      </header>

      <div className="component-body">
        <div className="email-field">
          <label>To:</label>
          <input
            type="text"
            value={to}
            onChange={e => setTo(e.target.value)}
            placeholder="recipient@example.com"
          />
        </div>

        {showCc ? (
          <div className="email-field">
            <label>CC:</label>
            <input
              type="text"
              value={cc}
              onChange={e => setCc(e.target.value)}
              placeholder="cc@example.com"
            />
          </div>
        ) : (
          <button className="show-cc-btn" onClick={() => setShowCc(true)}>
            + Add CC
          </button>
        )}

        <div className="email-field">
          <label>Subject:</label>
          <input
            type="text"
            value={subject}
            onChange={e => setSubject(e.target.value)}
            placeholder="Email subject"
          />
        </div>

        <div className="email-field email-body">
          <label>Message:</label>
          <textarea
            value={body}
            onChange={e => setBody(e.target.value)}
            placeholder="Write your message..."
            rows={8}
          />
        </div>
      </div>

      <div className="action-bar">
        <button className="btn btn-secondary" onClick={handleCopy}>
          Copy to Clipboard
        </button>
        <button className="btn btn-primary" onClick={handleSend}>
          Open in Mail App
        </button>
      </div>
    </div>
  );
}

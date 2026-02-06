import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from '../domain/auriActionFallback';

export interface CodeEditorProps {
  title?: string;
  language?: string;
  code: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

function escapeHtml(text: string): string {
  // This is designed to safely escape code for display inside a text-only container.
  // Keep any future usage of this output limited to `dangerouslySetInnerHTML` where the
  // HTML is treated as text content (not attributes).
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function highlightJson(text: string): string {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/\b(true|false|null)\b/g, '<span class="hl-bool">$1</span>')
    .replace(/\b(-?\d+(?:\.\d+)?)\b/g, '<span class="hl-num">$1</span>')
    .replace(/("(?:\\.|[^"\\])*?")\s*:/g, '<span class="hl-key">$1</span>:')
    .replace(/:(\s*)("(?:\\.|[^"\\])*?")/g, ':$1<span class="hl-str">$2</span>');
}

export function CodeEditor({
  title: initialTitle,
  language: initialLanguage,
  code: initialCode,
  onAction,
}: CodeEditorProps) {
  const [title = initialTitle || 'Code'] = useTamboComponentState<string>(
    'title',
    initialTitle || 'Code',
    initialTitle || 'Code',
  );
  const [language = initialLanguage || 'text'] = useTamboComponentState<string>(
    'language',
    initialLanguage || 'text',
    initialLanguage || 'text',
  );
  const [code = initialCode, setCode] = useTamboComponentState<string>(
    'code',
    initialCode,
    initialCode,
  );

  const actions: Action[] = [
    { id: 'copy', label: 'Copy', type: 'primary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const copyPayload = useMemo(() => ({ text: code }), [code]);

  const handleAction = (actionId: string) => {
    const payload = actionId === 'copy' ? copyPayload : undefined;
    if (!onAction) {
      runAuriActionFallback(actionId, payload);
      return;
    }
    if (payload) {
      onAction(actionId, payload);
      return;
    }
    onAction(actionId);
  };

  const highlighted = useMemo(() => {
    if (language.toLowerCase() === 'json') {
      return highlightJson(code);
    }
    return escapeHtml(code);
  }, [code, language]);

  return (
    <div className="domain-component code-editor">
      <header className="component-header">
        <span className="type-icon">C</span>
        <div className="type-info">
          <h2>{title}</h2>
          <span className="hint">Language: {language}</span>
        </div>
      </header>

      <div className="component-body">
        <div className="code-editor-grid">
          <textarea
            className="code-editor-input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
          />
          <pre
            className="code-editor-preview"
            dangerouslySetInnerHTML={{ __html: highlighted }}
          />
        </div>
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

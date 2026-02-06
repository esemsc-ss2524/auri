import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar, EditableField } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

type QRContentType = 'url' | 'wifi' | 'contact' | 'text' | 'other';

export interface QRCodeHandlerProps {
  type: QRContentType;
  content: string;
  decodedUrl?: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function QRCodeHandler({
  type: initialType,
  content: initialContent,
  decodedUrl: initialDecodedUrl,
  onAction,
}: QRCodeHandlerProps) {
  const [type = initialType] = useTamboComponentState<QRContentType>(
    'type',
    initialType,
    initialType,
  );
  const [content = initialContent, setContent] = useTamboComponentState<string>(
    'content',
    initialContent,
    initialContent,
  );
  const [decodedUrl = initialDecodedUrl || '', setDecodedUrl] = useTamboComponentState<string>(
    'decodedUrl',
    initialDecodedUrl || '',
    initialDecodedUrl || '',
  );

  const isUrlLike = type === 'url' || /^https?:\/\//i.test(decodedUrl.trim() || content.trim());
  const url = decodedUrl.trim() || content.trim();

  const actions: Action[] = isUrlLike
    ? [
        { id: 'url:open', label: 'Open link', type: 'primary' },
        { id: 'scan:verify', label: 'Verify', type: 'secondary' },
        { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
      ]
    : [
        { id: 'copy', label: 'Copy', type: 'primary' },
        { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
      ];

  const payloads = useMemo(() => {
    return {
      copy: { text: url || content },
      open: { url },
      verify: { url },
    };
  }, [content, url]);

  const handleAction = (actionId: string) => {
    const payload = actionId === 'copy'
      ? payloads.copy
      : actionId === 'url:open'
        ? payloads.open
        : actionId === 'scan:verify'
          ? payloads.verify
          : undefined;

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

  return (
    <div className="domain-component qr-code-handler">
      <header className="component-header">
        <span className="type-icon">Q</span>
        <div className="type-info">
          <h2>QR code</h2>
          <span className="hint">Verify before opening if unsure</span>
        </div>
      </header>

      <div className="component-body">
        <div className="field-grid">
          <div className="static-field">
            <div className="static-field-label">Type</div>
            <div className="static-field-value">{type}</div>
          </div>
        </div>

        <EditableField
          value={decodedUrl}
          onChange={setDecodedUrl}
          label="URL"
          placeholder="Add URL"
        />

        <EditableField
          value={content}
          onChange={setContent}
          label="Content"
          placeholder="Add content"
          multiline
        />
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

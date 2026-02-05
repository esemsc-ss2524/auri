import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from '../domain/auriActionFallback';

export interface ComparisonViewProps {
  title?: string;
  leftTitle: string;
  leftText: string;
  rightTitle: string;
  rightText: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function ComparisonView({
  title: initialTitle,
  leftTitle: initialLeftTitle,
  leftText: initialLeftText,
  rightTitle: initialRightTitle,
  rightText: initialRightText,
  onAction,
}: ComparisonViewProps) {
  const [title = initialTitle || 'Comparison'] = useTamboComponentState<string>(
    'title',
    initialTitle || 'Comparison',
    initialTitle || 'Comparison',
  );
  const [leftTitle = initialLeftTitle] = useTamboComponentState<string>(
    'leftTitle',
    initialLeftTitle,
    initialLeftTitle,
  );
  const [leftText = initialLeftText] = useTamboComponentState<string>(
    'leftText',
    initialLeftText,
    initialLeftText,
  );
  const [rightTitle = initialRightTitle] = useTamboComponentState<string>(
    'rightTitle',
    initialRightTitle,
    initialRightTitle,
  );
  const [rightText = initialRightText] = useTamboComponentState<string>(
    'rightText',
    initialRightText,
    initialRightText,
  );

  const actions: Action[] = [
    { id: 'copy', label: 'Copy', type: 'primary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const copyPayload = useMemo(() => ({
    text: `${leftTitle}\n${leftText}\n\n${rightTitle}\n${rightText}`.trim(),
  }), [leftText, leftTitle, rightText, rightTitle]);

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

  return (
    <div className="domain-component comparison-view">
      <header className="component-header">
        <span className="type-icon">≍</span>
        <div className="type-info">
          <h2>{title}</h2>
          <span className="hint">Side-by-side comparison</span>
        </div>
      </header>

      <div className="component-body">
        <div className="comparison-grid">
          <section className="comparison-panel">
            <h4>{leftTitle}</h4>
            <pre>{leftText}</pre>
          </section>
          <section className="comparison-panel">
            <h4>{rightTitle}</h4>
            <pre>{rightText}</pre>
          </section>
        </div>
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

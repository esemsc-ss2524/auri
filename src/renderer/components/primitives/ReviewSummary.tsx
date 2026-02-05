import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from '../domain/auriActionFallback';

export interface ReviewSummaryProps {
  title?: string;
  summary: string;
  pros?: string[];
  cons?: string[];
  rating?: number;
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function ReviewSummary({
  title: initialTitle,
  summary: initialSummary,
  pros: initialPros,
  cons: initialCons,
  rating: initialRating,
  onAction,
}: ReviewSummaryProps) {
  const [title = initialTitle || 'Review summary'] = useTamboComponentState<string>(
    'title',
    initialTitle || 'Review summary',
    initialTitle || 'Review summary',
  );
  const [summary = initialSummary] = useTamboComponentState<string>(
    'summary',
    initialSummary,
    initialSummary,
  );
  const [pros = initialPros || []] = useTamboComponentState<string[]>(
    'pros',
    initialPros || [],
    initialPros || [],
  );
  const [cons = initialCons || []] = useTamboComponentState<string[]>(
    'cons',
    initialCons || [],
    initialCons || [],
  );
  const [rating = initialRating] = useTamboComponentState<number | undefined>(
    'rating',
    initialRating,
    initialRating,
  );

  const actions: Action[] = [
    { id: 'copy', label: 'Copy', type: 'primary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const copyPayload = useMemo(() => ({
    text: JSON.stringify({ title, rating, summary, pros, cons }, null, 2),
  }), [cons, pros, rating, summary, title]);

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

  const ratingLabel = typeof rating === 'number' && Number.isFinite(rating)
    ? `${Math.max(0, Math.min(5, rating)).toFixed(1)}/5`
    : '—';

  return (
    <div className="domain-component review-summary">
      <header className="component-header">
        <span className="type-icon">★</span>
        <div className="type-info">
          <h2>{title}</h2>
          <span className="hint">Rating: {ratingLabel}</span>
        </div>
      </header>

      <div className="component-body">
        <div className="generic-content summary-section">
          <h4>Summary</h4>
          <p className="summary-text">{summary}</p>
        </div>

        {(pros.length > 0 || cons.length > 0) && (
          <div className="comparison-grid">
            <section className="comparison-panel">
              <h4>Pros</h4>
              <ul className="recipe-list">
                {pros.slice(0, 8).map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
            <section className="comparison-panel">
              <h4>Cons</h4>
              <ul className="recipe-list">
                {cons.slice(0, 8).map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

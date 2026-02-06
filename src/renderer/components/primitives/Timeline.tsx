import { useTamboComponentState } from '@tambo-ai/react';
import { Clock } from 'lucide-react';
import { ActionBar, ComponentHeader } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from '../domain/auriActionFallback';

export interface TimelineItem {
  label: string;
  start: string;
  end?: string;
  status?: 'planned' | 'in-progress' | 'done';
}

export interface TimelineProps {
  title?: string;
  items: TimelineItem[];
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function Timeline({
  title: initialTitle,
  items: initialItems,
  onAction,
}: TimelineProps) {
  const [title = initialTitle || 'Timeline'] = useTamboComponentState<string>(
    'title',
    initialTitle || 'Timeline',
    initialTitle || 'Timeline',
  );
  const [items = initialItems] = useTamboComponentState<TimelineItem[]>(
    'items',
    initialItems,
    initialItems,
  );

  const actions: Action[] = [
    { id: 'copy', label: 'Copy Text', type: 'primary' },
    { id: 'dismiss', label: 'Close', type: 'secondary' },
  ];

  const handleAction = (actionId: string) => {
    if (actionId === 'copy') {
      const text = items
        .map((item) => {
          const window = item.end ? `${item.start} → ${item.end}` : item.start;
          return `${item.status ? `[${item.status}] ` : ''}${window}: ${item.label}`;
        })
        .join('\n');

      const payload = { text };
      if (!onAction) {
        runAuriActionFallback(actionId, payload);
        return;
      }
      onAction(actionId, payload);
      return;
    }

    if (!onAction) {
      runAuriActionFallback(actionId);
      return;
    }
    onAction(actionId);
  };

  return (
    <div className="domain-component timeline">
      <ComponentHeader
        icon={Clock}
        title={title}
        subtitle="A simple time-ordered view"
      />

      <div className="component-body">
        <ul className="recipe-list">
          {items.slice(0, 25).map((item, idx) => (
            <li key={idx}>
              <strong>{item.start}</strong>
              {item.end ? ` → ${item.end}` : ''}
              {item.status ? ` (${item.status})` : ''}
              {`: ${item.label}`}
            </li>
          ))}
        </ul>
        {items.length > 25 && (
          <div className="more-items">Showing first 25 items</div>
        )}
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

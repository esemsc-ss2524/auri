import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { CheckSquare, Percent, Square } from 'lucide-react';
import { ActionBar, ComponentHeader } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from '../domain/auriActionFallback';

export interface ProgressStep {
  label: string;
  done: boolean;
}

export interface ProgressTrackerProps {
  title?: string;
  steps: ProgressStep[];
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function ProgressTracker({
  title: initialTitle,
  steps: initialSteps,
  onAction,
}: ProgressTrackerProps) {
  const [title = initialTitle || 'Progress'] = useTamboComponentState<string>(
    'title',
    initialTitle || 'Progress',
    initialTitle || 'Progress',
  );
  const [steps = initialSteps, setSteps] = useTamboComponentState<ProgressStep[]>(
    'steps',
    initialSteps,
    initialSteps,
  );

  const { done, total, pct } = useMemo(() => {
    const total = steps.length;
    const done = steps.filter((s) => s.done).length;
    return {
      done,
      total,
      pct: total > 0 ? Math.round((done / total) * 100) : 0,
    };
  }, [steps]);

  const actions: Action[] = [
    { id: 'copy', label: 'Copy Text', type: 'primary' },
    { id: 'dismiss', label: 'Close', type: 'secondary' },
  ];

  const handleAction = (actionId: string) => {
    if (actionId === 'copy') {
      const text = steps.map((s) => `${s.done ? '[x]' : '[ ]'} ${s.label}`).join('\n');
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

  const toggle = (idx: number) => {
    setSteps(steps.map((s, i) => (i === idx ? { ...s, done: !s.done } : s)));
  };

  return (
    <div className="domain-component progress-tracker">
      <ComponentHeader
        icon={Percent}
        title={title}
        subtitle={`${done}/${total} complete`}
      />

      <div className="component-body">
        <div className="progress-bar">
          <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <ul className="task-list">
          {steps.map((step, idx) => (
            <li key={idx} className={`task-item ${step.done ? 'completed' : ''}`}>
              <button
                type="button"
                className="task-checkbox"
                onClick={() => toggle(idx)}
                aria-label={step.done ? 'Mark incomplete' : 'Mark complete'}
              >
                {step.done ? <CheckSquare size={18} aria-hidden="true" /> : <Square size={18} aria-hidden="true" />}
              </button>
              <span className="task-text">{step.label}</span>
            </li>
          ))}
        </ul>
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

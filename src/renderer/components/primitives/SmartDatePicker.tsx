import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from '../domain/auriActionFallback';

export interface SmartDatePickerProps {
  label?: string;
  date?: string;
  time?: string;
  timezone?: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function SmartDatePicker({
  label: initialLabel,
  date: initialDate,
  time: initialTime,
  timezone: initialTimezone,
  onAction,
}: SmartDatePickerProps) {
  const [label = initialLabel || 'Date'] = useTamboComponentState<string>(
    'label',
    initialLabel || 'Date',
    initialLabel || 'Date',
  );
  const [date = initialDate || '', setDate] = useTamboComponentState<string>(
    'date',
    initialDate || '',
    initialDate || '',
  );
  const [time = initialTime || '', setTime] = useTamboComponentState<string>(
    'time',
    initialTime || '',
    initialTime || '',
  );
  const [timezone = initialTimezone || '', setTimezone] = useTamboComponentState<string>(
    'timezone',
    initialTimezone || '',
    initialTimezone || '',
  );

  const actions: Action[] = [
    { id: 'copy', label: 'Copy', type: 'primary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const copyPayload = useMemo(() => ({
    text: JSON.stringify({ label, date, time, timezone }, null, 2),
  }), [date, label, time, timezone]);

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
    <div className="domain-component smart-date-picker">
      <header className="component-header">
        <span className="type-icon">D</span>
        <div className="type-info">
          <h2>{label}</h2>
          <span className="hint">Pick a date/time and copy the result</span>
        </div>
      </header>

      <div className="component-body">
        <div className="field-grid">
          <div className="dynamic-form-field">
            <label>Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="dynamic-form-field">
            <label>Time</label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>
        </div>

        <div className="dynamic-form-field">
          <label>Timezone</label>
          <input
            type="text"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            placeholder="e.g., America/Los_Angeles"
          />
        </div>
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

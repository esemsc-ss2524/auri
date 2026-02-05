import { useTamboComponentState } from '@tambo-ai/react';
import { EditableField, ActionBar } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

export interface EventToCalendarProps {
  title: string;
  date?: string;
  time?: string;
  location?: string;
  description?: string;
  organizer?: string;
  url?: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

/**
 * Event display component with calendar integration
 * Uses useTamboComponentState so fields can be updated via conversation
 */
export function EventToCalendar({
  title: initialTitle,
  date: initialDate,
  time: initialTime,
  location: initialLocation,
  description: initialDescription,
  onAction,
}: EventToCalendarProps) {
  // Use Tambo component state so AI can update these fields through conversation
  const [title = initialTitle, setTitle] = useTamboComponentState<string>('title', initialTitle, initialTitle);
  const [date = initialDate || '', setDate] = useTamboComponentState<string>('date', initialDate || '', initialDate || '');
  const [time = initialTime || '', setTime] = useTamboComponentState<string>('time', initialTime || '', initialTime || '');
  const [location = initialLocation || '', setLocation] = useTamboComponentState<string>('location', initialLocation || '', initialLocation || '');
  const [description = initialDescription || '', setDescription] = useTamboComponentState<string>('description', initialDescription || '', initialDescription || '');

  const actions: Action[] = [
    { id: 'calendar:create', label: 'Add to Calendar', type: 'primary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const handleAction = (actionId: string) => {
    const payload = actionId === 'calendar:create'
      ? { title, date, time, location, description }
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
    <div className="domain-component event-to-calendar">
      <header className="component-header">
        <span className="type-icon">📅</span>
        <div className="type-info">
          <h2>Event Detected</h2>
          <span className="hint">Click any field to edit</span>
        </div>
      </header>

      <div className="component-body">
        <EditableField
          value={title}
          onChange={setTitle}
          placeholder="Event title"
          className="field-title"
        />

        <div className="field-grid">
          <EditableField
            value={date}
            onChange={setDate}
            label="Date"
            placeholder="Add date"
          />
          <EditableField
            value={time}
            onChange={setTime}
            label="Time"
            placeholder="Add time"
          />
        </div>

        {(location || !date) && (
          <EditableField
            value={location}
            onChange={setLocation}
            label="Location"
            placeholder="Add location"
            className="field-location"
          />
        )}

        {(description || !location) && (
          <EditableField
            value={description}
            onChange={setDescription}
            label="Details"
            placeholder="Add details"
            multiline
            className="field-description"
          />
        )}
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

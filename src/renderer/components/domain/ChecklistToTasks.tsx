import { useState } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { CheckCircle2, Circle, ListChecks, Plus, X } from 'lucide-react';
import { EditableField, ActionBar, ComponentHeader } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

interface TaskItem {
  text: string;
  completed: boolean;
  priority?: 'low' | 'medium' | 'high';
}

export interface ChecklistToTasksProps {
  title?: string;
  items: TaskItem[];
  dueDate?: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

/**
 * Checklist component with task management
 * Uses useTamboComponentState so AI can update through conversation
 */
export function ChecklistToTasks({
  title: initialTitle,
  items: initialItems,
  dueDate: initialDueDate,
  onAction,
}: ChecklistToTasksProps) {
  // Use Tambo component state for AI-updatable fields
  const [title = initialTitle || 'Checklist', setTitle] = useTamboComponentState<string>('title', initialTitle || 'Checklist', initialTitle || 'Checklist');
  const [items = initialItems || [], setItems] = useTamboComponentState<TaskItem[]>('items', initialItems || [], initialItems || []);
  const [dueDate = initialDueDate || '', setDueDate] = useTamboComponentState<string>('dueDate', initialDueDate || '', initialDueDate || '');
  // Local state for new item input (not AI-controlled)
  const [newItemText, setNewItemText] = useState('');

  const actions: Action[] = [
    { id: 'tasks:create', label: 'Create Tasks', type: 'primary' },
    { id: 'dismiss', label: 'Close', type: 'secondary' },
  ];

  const handleToggleItem = (index: number) => {
    // useTamboComponentState doesn't support function updaters, so compute new value directly
    const newItems = items.map((item, i) =>
      i === index ? { ...item, completed: !item.completed } : item
    );
    setItems(newItems);
  };

  const handleUpdateItem = (index: number, text: string) => {
    const newItems = items.map((item, i) =>
      i === index ? { ...item, text } : item
    );
    setItems(newItems);
  };

  const handleDeleteItem = (index: number) => {
    const newItems = items.filter((_, i) => i !== index);
    setItems(newItems);
  };

  const handleAddItem = () => {
    if (newItemText.trim()) {
      const newItems = [...items, { text: newItemText.trim(), completed: false }];
      setItems(newItems);
      setNewItemText('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddItem();
    }
  };

  const handleAction = (actionId: string) => {
    if (!onAction) {
      if (actionId === 'tasks:create') {
        runAuriActionFallback(actionId, { title, items, dueDate });
        return;
      }

      runAuriActionFallback(actionId);
      return;
    }
    if (actionId === 'tasks:create') {
      onAction(actionId, { title, items, dueDate });
    } else {
      onAction(actionId);
    }
  };

  const completedCount = items.filter(i => i.completed).length;

  return (
    <div className="domain-component checklist-to-tasks">
      <ComponentHeader
        icon={ListChecks}
        title="Checklist"
        subtitle={`${completedCount}/${items.length} completed`}
      />

      <div className="component-body">
        <EditableField
          value={title}
          onChange={setTitle}
          placeholder="List title"
          className="field-title"
        />

        {dueDate && (
          <EditableField
            value={dueDate}
            onChange={setDueDate}
            label="Due"
            placeholder="Add due date"
            className="field-due-date"
          />
        )}

        <ul className="task-list">
          {items.map((item, index) => (
            <li key={index} className={`task-item ${item.completed ? 'completed' : ''}`}>
              <button
                className="task-checkbox"
                onClick={() => handleToggleItem(index)}
                aria-label={item.completed ? 'Mark incomplete' : 'Mark complete'}
              >
                {item.completed ? <CheckCircle2 size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}
              </button>
              <input
                type="text"
                value={item.text}
                onChange={(e) => handleUpdateItem(index, e.target.value)}
                className="task-text"
              />
              <button
                className="task-delete"
                onClick={() => handleDeleteItem(index)}
                aria-label="Delete task"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>

        <div className="add-item">
          <input
            type="text"
            value={newItemText}
            onChange={(e) => setNewItemText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Add new item..."
            className="add-item-input"
          />
          <button
            className="add-item-btn"
            onClick={handleAddItem}
            disabled={!newItemText.trim()}
            aria-label="Add item"
          >
            <Plus size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

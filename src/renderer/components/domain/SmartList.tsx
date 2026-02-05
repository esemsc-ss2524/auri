import { useState } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';

/**
 * List item definition
 */
export interface ListMetadataEntry {
  key: string;
  value: string;
}

export interface ListItem {
  id: string;
  primary: string;
  secondary?: string;
  icon?: string;
  selected?: boolean;
  metadata?: ListMetadataEntry[];
}

export interface ListAction {
  id: string;
  label: string;
  icon?: string;
}

let smartListIdCounter = 0;

function generateListItemId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  smartListIdCounter += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `item-${Date.now()}-${smartListIdCounter}-${rand}`;
}

export interface SmartListProps {
  /** List title */
  title: string;
  /** List description */
  description?: string;
  /** Items in the list */
  items: ListItem[];
  /** Selection mode */
  selectionMode?: 'none' | 'single' | 'multi';
  /** Allow editing items */
  editable?: boolean;
  /** Allow adding new items */
  allowAdd?: boolean;
  /** Action buttons */
  actions?: ListAction[];
  /** Called when action is triggered */
  onAction?: (actionId: string, payload?: unknown) => void;
}

/**
 * SmartList - A dynamic list component for displaying and managing items
 * Supports selection, editing, and custom actions
 */
export function SmartList({
  title,
  description,
  items: initialItems,
  selectionMode = 'none',
  editable = false,
  allowAdd = false,
  actions,
  onAction,
}: SmartListProps) {
  const [itemsState, setItemsState] = useTamboComponentState('items', initialItems);
  const items = itemsState || initialItems || [];
  const setItems = (updated: ListItem[]) => setItemsState(updated);
  const [newItemText, setNewItemText] = useState('');

  const handleToggleSelect = (id: string) => {
    if (selectionMode === 'none') return;

    const updatedItems = items.map(item => {
      if (item.id === id) {
        if (selectionMode === 'single') {
          return { ...item, selected: true };
        }
        return { ...item, selected: !item.selected };
      }
      // For single selection, deselect others
      if (selectionMode === 'single') {
        return { ...item, selected: false };
      }
      return item;
    });

    setItems(updatedItems);
  };

  const handleEditItem = (id: string, newText: string) => {
    const updatedItems = items.map(item =>
      item.id === id ? { ...item, primary: newText } : item
    );
    setItems(updatedItems);
  };

  const handleAddItem = () => {
    if (!newItemText.trim()) return;

    const newItem: ListItem = {
      id: generateListItemId(),
      primary: newItemText.trim(),
      selected: false,
    };
    const updatedItems = [...items, newItem];
    setItems(updatedItems);
    setNewItemText('');
  };

  const selectedItems = items.filter(item => item.selected);

  return (
    <div className="smart-list">
      <div className="list-header">
        <div className="list-title">{title}</div>
        {actions && actions.length > 0 && (
          <div className="list-actions">
            {actions.map(action => (
              <button
                key={action.id}
                className="btn btn-secondary"
                onClick={() => {
                  onAction?.(action.id, { title, items, selectedItems });
                }}
                disabled={selectionMode !== 'none' && selectedItems.length === 0}
                title={selectionMode !== 'none' ? 'Select at least one item' : undefined}
              >
                {action.icon ? `${action.icon} ` : ''}
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {description && <div className="form-description">{description}</div>}

      <div className="list-items">
        {items.map(item => (
          <div
            key={item.id}
            className={`list-item ${item.selected ? 'selected' : ''}`}
            onClick={() => handleToggleSelect(item.id)}
          >
            {selectionMode !== 'none' && (
              <div className="selection-indicator">{item.selected ? '✓' : ''}</div>
            )}

            {item.icon && <div className="item-icon">{item.icon}</div>}

            <div className="item-content">
              {editable ? (
                <input
                  type="text"
                  className="item-edit"
                  value={item.primary}
                  onChange={e => handleEditItem(item.id, e.target.value)}
                  onClick={e => e.stopPropagation()}
                />
              ) : (
                <div className="item-primary">{item.primary}</div>
              )}

              {item.secondary && <div className="item-secondary">{item.secondary}</div>}
            </div>
          </div>
        ))}
      </div>

      {allowAdd && (
        <div className="add-item">
          <input
            type="text"
            className="add-item-input"
            value={newItemText}
            onChange={e => setNewItemText(e.target.value)}
            placeholder="Add new item..."
            onKeyDown={e => e.key === 'Enter' && handleAddItem()}
          />
          <button
            className="add-item-btn"
            onClick={handleAddItem}
            disabled={!newItemText.trim()}
          >
            +
          </button>
        </div>
      )}
    </div>
  );
}

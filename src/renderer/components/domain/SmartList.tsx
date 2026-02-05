import { useState } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';

/**
 * List item definition
 */
export interface ListItem {
  id: string;
  text: string;
  selected?: boolean;
  metadata?: Record<string, unknown>;
}

export interface SmartListProps {
  /** List title */
  title: string;
  /** List description */
  description?: string;
  /** Items in the list */
  items: ListItem[];
  /** Allow selection (single or multi) */
  selectable?: 'single' | 'multi' | false;
  /** Allow editing items */
  editable?: boolean;
  /** Allow adding new items */
  allowAdd?: boolean;
  /** Action button label (when items selected) */
  actionLabel?: string;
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
  selectable = false,
  editable = false,
  allowAdd = false,
  actionLabel = 'Continue',
  onAction,
}: SmartListProps) {
  const [itemsState, setItemsState] = useTamboComponentState('items', initialItems);
  const items = itemsState || initialItems || [];
  const setItems = (updated: ListItem[]) => setItemsState(updated);
  const [newItemText, setNewItemText] = useState('');

  const handleToggleSelect = (id: string) => {
    if (!selectable) return;

    const updatedItems = items.map(item => {
      if (item.id === id) {
        return { ...item, selected: !item.selected };
      }
      // For single selection, deselect others
      if (selectable === 'single') {
        return { ...item, selected: false };
      }
      return item;
    });

    // For single select, ensure the clicked item is selected
    if (selectable === 'single') {
      const idx = updatedItems.findIndex(i => i.id === id);
      if (idx >= 0) updatedItems[idx].selected = true;
    }

    setItems(updatedItems);
  };

  const handleEditItem = (id: string, newText: string) => {
    const updatedItems = items.map(item =>
      item.id === id ? { ...item, text: newText } : item
    );
    setItems(updatedItems);
  };

  const handleDeleteItem = (id: string) => {
    const updatedItems = items.filter(item => item.id !== id);
    setItems(updatedItems);
  };

  const handleAddItem = () => {
    if (!newItemText.trim()) return;
    const newItem: ListItem = {
      id: `item-${Date.now()}`,
      text: newItemText.trim(),
      selected: false,
    };
    const updatedItems = [...items, newItem];
    setItems(updatedItems);
    setNewItemText('');
  };

  const handleAction = () => {
    const selectedItems = items.filter(item => item.selected);
    onAction?.('list:action', {
      title,
      items,
      selectedItems,
    });
  };

  const selectedCount = items.filter(i => i.selected).length;

  return (
    <div className="domain-component smart-list">
      <header className="component-header">
        <span className="type-icon">📋</span>
        <div className="type-info">
          <h2>{title}</h2>
          {description && <span className="hint">{description}</span>}
        </div>
      </header>

      <div className="component-body">
        <ul className="smart-list-items">
          {items.map(item => (
            <li
              key={item.id}
              className={`smart-list-item ${item.selected ? 'selected' : ''} ${selectable ? 'selectable' : ''}`}
              onClick={() => handleToggleSelect(item.id)}
            >
              {selectable && (
                <span className="select-indicator">
                  {item.selected ? '☑' : '☐'}
                </span>
              )}

              {editable ? (
                <input
                  type="text"
                  className="item-text-input"
                  value={item.text}
                  onChange={e => handleEditItem(item.id, e.target.value)}
                  onClick={e => e.stopPropagation()}
                />
              ) : (
                <span className="item-text">{item.text}</span>
              )}

              {editable && (
                <button
                  className="item-delete"
                  onClick={e => {
                    e.stopPropagation();
                    handleDeleteItem(item.id);
                  }}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>

        {allowAdd && (
          <div className="add-item">
            <input
              type="text"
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

      <div className="action-bar">
        <button
          className="btn btn-primary"
          onClick={handleAction}
          disabled={selectable && selectedCount === 0}
        >
          {selectable && selectedCount > 0
            ? `${actionLabel} (${selectedCount})`
            : actionLabel}
        </button>
      </div>
    </div>
  );
}

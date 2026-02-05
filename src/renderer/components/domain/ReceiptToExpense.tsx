import { useTamboComponentState } from '@tambo-ai/react';
import { EditableField, ActionBar } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

interface ReceiptItem {
  name: string;
  price: number;
  quantity?: number;
}

type ExpenseCategory = 'food' | 'transport' | 'shopping' | 'entertainment' | 'utilities' | 'health' | 'other';

export interface ReceiptToExpenseProps {
  merchant: string;
  total: number;
  currency?: string;
  date?: string;
  items?: ReceiptItem[];
  category?: ExpenseCategory;
  paymentMethod?: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  food: 'Food & Dining',
  transport: 'Transportation',
  shopping: 'Shopping',
  entertainment: 'Entertainment',
  utilities: 'Utilities',
  health: 'Health',
  other: 'Other',
};

/**
 * Receipt component with expense tracking
 * Uses useTamboComponentState so AI can update through conversation
 */
export function ReceiptToExpense({
  merchant: initialMerchant,
  total: initialTotal,
  currency: initialCurrency = 'USD',
  date: initialDate,
  items: initialItems,
  category: initialCategory,
  onAction,
}: ReceiptToExpenseProps) {
  const totalSeed = typeof initialTotal === 'number' && Number.isFinite(initialTotal) ? initialTotal : 0;

  // Use Tambo component state for AI-updatable fields
  const [merchant = initialMerchant, setMerchant] = useTamboComponentState<string>('merchant', initialMerchant, initialMerchant);
  const [total = totalSeed.toString(), setTotal] = useTamboComponentState<string>('total', totalSeed.toString(), totalSeed.toString());
  const [currency = initialCurrency] = useTamboComponentState<string>('currency', initialCurrency, initialCurrency);
  const [date = initialDate || '', setDate] = useTamboComponentState<string>('date', initialDate || '', initialDate || '');
  const [items = initialItems || []] = useTamboComponentState<ReceiptItem[]>('items', initialItems || [], initialItems || []);
  const [category = initialCategory || 'other', setCategory] = useTamboComponentState<ExpenseCategory>('category', initialCategory || 'other', initialCategory || 'other');

  const actions: Action[] = [
    { id: 'expense:log', label: 'Log Expense', type: 'primary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const handleAction = (actionId: string) => {
    const payload = actionId === 'expense:log'
      ? {
          merchant,
          total: parseFloat(total || '0') || 0,
          currency,
          date,
          items,
          category,
        }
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

  const formatCurrency = (amount: number) => {
    const symbols: Record<string, string> = { USD: '$', EUR: '€', GBP: '£' };
    const symbol = symbols[currency] || currency;
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    return `${symbol}${safeAmount.toFixed(2)}`;
  };

  return (
    <div className="domain-component receipt-to-expense">
      <header className="component-header">
        <span className="type-icon">🧾</span>
        <div className="type-info">
          <h2>Receipt Detected</h2>
          <span className="hint">Click to edit details</span>
        </div>
      </header>

      <div className="component-body">
        <EditableField
          value={merchant}
          onChange={setMerchant}
          placeholder="Merchant name"
          className="field-title"
        />

        <div className="total-display">
          <span className="total-currency">{currency === 'USD' ? '$' : currency}</span>
          <input
            type="text"
            value={total}
            onChange={(e) => setTotal(e.target.value)}
            className="total-amount"
            placeholder="0.00"
          />
        </div>

        <div className="field-grid">
          <EditableField
            value={date}
            onChange={setDate}
            label="Date"
            placeholder="Add date"
          />
          <div className="category-select">
            <label>Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            >
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
        </div>

        {items.length > 0 && (
          <div className="receipt-items-section">
            <h4>Items ({items.length})</h4>
            <ul className="receipt-items-list">
              {items.slice(0, 4).map((item, index) => (
                <li key={index} className="receipt-line-item">
                  <span className="item-name">{item.name}</span>
                  <span className="item-price">{formatCurrency(item.price)}</span>
                </li>
              ))}
              {items.length > 4 && (
                <li className="more-items">+{items.length - 4} more items</li>
              )}
            </ul>
          </div>
        )}
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

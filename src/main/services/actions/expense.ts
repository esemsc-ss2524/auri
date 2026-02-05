import { clipboard } from 'electron';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

export interface ExpenseItem {
  name: string;
  price: number;
  quantity?: number;
}

export interface ExpensePayload {
  merchant: string;
  total: number;
  currency?: string;
  date?: string;
  items?: ExpenseItem[];
  category?: string;
  paymentMethod?: string;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  CAD: 'CA$',
  AUD: 'A$',
  INR: '₹',
};

/**
 * Format currency amount
 */
function formatCurrency(amount: number, currency: string = 'USD'): string {
  const symbol = CURRENCY_SYMBOLS[currency] || currency + ' ';
  let safeAmount = amount;
  if (!Number.isFinite(safeAmount)) {
    console.warn('formatCurrency received non-finite amount; defaulting to 0', { amount, currency });
    safeAmount = 0;
  }
  return `${symbol}${safeAmount.toFixed(2)}`;
}

function coerceNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function normalizeExpensePayload(payload: ExpensePayload): ExpensePayload {
  const merchant = typeof payload.merchant === 'string' ? payload.merchant.trim() : '';
  if (!merchant) {
    console.warn('normalizeExpensePayload: missing merchant', { merchant: payload.merchant });
    throw new Error('Missing merchant');
  }

  const currency = typeof payload.currency === 'string' && payload.currency.trim()
    ? payload.currency.trim().slice(0, 12)
    : 'USD';

  const items = Array.isArray(payload.items)
    ? payload.items
        .map((item) => {
          if (!item || typeof item !== 'object') return null;
          const entry = item as { name?: unknown; price?: unknown; quantity?: unknown };
          const name = typeof entry.name === 'string' ? entry.name.trim() : '';
          const price = coerceNumber(entry.price);
          if (!name || price == null || price < 0) return null;

          const quantityRaw = coerceNumber(entry.quantity);
          const quantity = quantityRaw != null && Number.isInteger(quantityRaw) && quantityRaw >= 1
            ? quantityRaw
            : undefined;

          return {
            name,
            price,
            ...(quantity ? { quantity } : {}),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : undefined;

  const totalRaw = coerceNumber(payload.total);
  const derivedTotal = items && items.length > 0
    ? items.reduce((sum, item) => sum + item.price * (item.quantity ?? 1), 0)
    : null;
  const total = totalRaw ?? derivedTotal;

  if (total == null || !Number.isFinite(total) || total < 0) {
    console.warn('normalizeExpensePayload: missing total amount', {
      total: payload.total,
      derivedTotal,
      itemCount: items?.length ?? 0,
    });
    throw new Error('Missing total amount');
  }

  const date = typeof payload.date === 'string' && payload.date.trim() ? payload.date.trim() : undefined;
  const category = typeof payload.category === 'string' && payload.category.trim() ? payload.category.trim() : undefined;
  const paymentMethod = typeof payload.paymentMethod === 'string' && payload.paymentMethod.trim()
    ? payload.paymentMethod.trim()
    : undefined;

  return {
    merchant,
    total,
    currency,
    ...(date ? { date } : {}),
    ...(items && items.length > 0 ? { items } : {}),
    ...(category ? { category } : {}),
    ...(paymentMethod ? { paymentMethod } : {}),
  };
}

/**
 * Format expense as plain text
 */
function formatExpenseAsText(payload: ExpensePayload): string {
  const lines: string[] = [];
  const currency = payload.currency || 'USD';

  lines.push('═══════════════════════════════');
  lines.push(`EXPENSE: ${payload.merchant}`);
  lines.push('═══════════════════════════════');

  if (payload.date) {
    lines.push(`Date: ${payload.date}`);
  }

  if (payload.category) {
    lines.push(`Category: ${payload.category}`);
  }

  if (payload.paymentMethod) {
    lines.push(`Payment: ${payload.paymentMethod}`);
  }

  if (payload.items && payload.items.length > 0) {
    lines.push('');
    lines.push('Items:');
    lines.push('───────────────────────────────');
    for (const item of payload.items) {
      const qty = item.quantity && item.quantity > 1 ? ` x${item.quantity}` : '';
      lines.push(`  ${item.name}${qty}: ${formatCurrency(item.price, currency)}`);
    }
    lines.push('───────────────────────────────');
  }

  lines.push('');
  lines.push(`TOTAL: ${formatCurrency(payload.total, currency)}`);
  lines.push('═══════════════════════════════');

  return lines.join('\n');
}

/**
 * Format expense as CSV row
 */
function formatExpenseAsCSV(payload: ExpensePayload): string {
  const fields = [
    payload.date || new Date().toISOString().split('T')[0],
    payload.merchant,
    payload.total.toString(),
    payload.currency || 'USD',
    payload.category || 'other',
    payload.paymentMethod || '',
  ];

  // Escape fields with commas or quotes
  const escaped = fields.map(f => {
    if (f.includes(',') || f.includes('"') || f.includes('\n')) {
      return `"${f.replace(/"/g, '""')}"`;
    }
    return f;
  });

  return escaped.join(',');
}

/**
 * Log expense - copies to clipboard and optionally saves to CSV
 */
export async function logExpense(payload: ExpensePayload): Promise<{ message: string; total: string }> {
  let normalized: ExpensePayload;
  try {
    normalized = normalizeExpensePayload(payload);
  } catch (error) {
    console.warn('logExpense: invalid payload', {
      error: error instanceof Error ? error.message : String(error),
    });
    throw new Error('Could not log this expense because some details were missing or invalid.');
  }
  const formattedTotal = formatCurrency(normalized.total, normalized.currency);

  // Copy formatted text to clipboard
  const text = formatExpenseAsText(normalized);
  clipboard.writeText(text);

  // Also append to CSV file in home directory (for tracking)
  const csvLine = formatExpenseAsCSV(normalized);
  const csvPath = path.join(os.homedir(), 'auri-expenses.csv');

  try {
    // Check if file exists, if not create with header
    try {
      await fs.access(csvPath);
    } catch {
      await fs.writeFile(csvPath, 'date,merchant,amount,currency,category,payment_method\n', 'utf-8');
    }

    // Append expense
    await fs.appendFile(csvPath, csvLine + '\n', 'utf-8');
  } catch (err) {
    // Non-critical, just log
    console.error('Failed to append to CSV:', err);
  }

  return {
    message: `Expense logged: ${payload.merchant} - ${formattedTotal}`,
    total: formattedTotal,
  };
}

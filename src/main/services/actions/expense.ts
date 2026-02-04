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
  return `${symbol}${amount.toFixed(2)}`;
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
  const currency = payload.currency || 'USD';
  const formattedTotal = formatCurrency(payload.total, currency);

  // Copy formatted text to clipboard
  const text = formatExpenseAsText(payload);
  clipboard.writeText(text);

  // Also append to CSV file in home directory (for tracking)
  const csvLine = formatExpenseAsCSV(payload);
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

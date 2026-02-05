import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from '../domain/auriActionFallback';

export type DataTableCell = string | number | boolean | null;
export type DataTableRow = { values: DataTableCell[] } | Record<string, DataTableCell>;

export interface DataTableProps {
  title?: string;
  columns: string[];
  rows: DataTableRow[];
  onAction?: (actionId: string, payload?: unknown) => void;
}

function isValuesRow(row: DataTableRow): row is { values: DataTableCell[] } {
  if (!row || typeof row !== 'object') return false;
  return 'values' in row && Array.isArray((row as any).values);
}

function getDisplayColumns(columns: string[], rows: DataTableProps['rows']): string[] {
  if (columns.length > 0) return columns;
  const first = rows[0];
  if (!first) return [];

  if (isValuesRow(first)) {
    return first.values.map((_, idx) => `Column ${idx + 1}`);
  }

  return Object.keys(first);
}

function normalizeRowValues(row: DataTableRow, columns: string[]): DataTableCell[] {
  if (isValuesRow(row)) return row.values;
  return columns.map((col) => row[col] ?? null);
}

function csvEscape(value: unknown): string {
  const text = value == null ? '' : String(value);
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function DataTable({
  title: initialTitle,
  columns: initialColumns,
  rows: initialRows,
  onAction,
}: DataTableProps) {
  const [title = initialTitle || 'Table'] = useTamboComponentState<string>(
    'title',
    initialTitle || 'Table',
    initialTitle || 'Table',
  );
  const [columns = initialColumns] = useTamboComponentState<string[]>(
    'columns',
    initialColumns,
    initialColumns,
  );
  const [rows = initialRows] = useTamboComponentState<DataTableProps['rows']>(
    'rows',
    initialRows,
    initialRows,
  );

  const displayCols = useMemo(() => getDisplayColumns(columns, rows), [columns, rows]);
  const normalizedRows = useMemo(
    () => rows.map((row) => normalizeRowValues(row, displayCols)),
    [displayCols, rows],
  );

  const actions: Action[] = [
    { id: 'copy', label: 'Copy CSV', type: 'primary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const copyPayload = useMemo(() => {
    const cols = displayCols;
    const lines: string[] = [];
    lines.push(cols.map(csvEscape).join(','));
    for (const rowValues of normalizedRows.slice(0, 200)) {
      lines.push(
        cols
          .map((_, colIdx) => {
            const value = rowValues[colIdx] ?? '';
            return csvEscape(value);
          })
          .join(','),
      );
    }
    return { text: lines.join('\n') };
  }, [displayCols, normalizedRows]);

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
    <div className="domain-component data-table">
      <header className="component-header">
        <span className="type-icon">T</span>
        <div className="type-info">
          <h2>{title}</h2>
          <span className="hint">Copy as CSV for spreadsheets</span>
        </div>
      </header>

      <div className="component-body">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {displayCols.map((col, colIdx) => (
                  <th key={colIdx}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {normalizedRows.slice(0, 50).map((rowValues, idx) => (
                <tr key={idx}>
                  {displayCols.map((col, colIdx) => (
                    <td key={`${idx}-${colIdx}`}>{String(rowValues[colIdx] ?? '')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {normalizedRows.length > 50 && (
            <div className="more-items">Showing first 50 rows</div>
          )}
        </div>
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from '../domain/auriActionFallback';

export interface DataTableProps {
  title?: string;
  columns: string[];
  rows: Array<{
    values: Array<string | number | boolean | null>;
  }>;
  onAction?: (actionId: string, payload?: unknown) => void;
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

  const actions: Action[] = [
    { id: 'copy', label: 'Copy CSV', type: 'primary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const copyPayload = useMemo(() => {
    const cols =
      columns.length > 0
        ? columns
        : (rows[0]?.values || []).map((_, idx) => `Column ${idx + 1}`);
    const lines: string[] = [];
    lines.push(cols.map(csvEscape).join(','));
    for (const row of rows.slice(0, 200)) {
      lines.push(
        cols
          .map((_, colIdx) => {
            const value = row.values[colIdx] ?? '';
            return csvEscape(value);
          })
          .join(','),
      );
    }
    return { text: lines.join('\n') };
  }, [columns, rows]);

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

  const displayCols =
    columns.length > 0
      ? columns
      : (rows[0]?.values || []).map((_, idx) => `Column ${idx + 1}`);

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
                {displayCols.map((col) => (
                  <th key={col}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 50).map((row, idx) => (
                <tr key={idx}>
                  {displayCols.map((col, colIdx) => (
                    <td key={col}>{String(row.values[colIdx] ?? '')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 50 && (
            <div className="more-items">Showing first 50 rows</div>
          )}
        </div>
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

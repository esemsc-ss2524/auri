import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from '../domain/auriActionFallback';

export type DynamicFormFieldType = 'text' | 'number' | 'date' | 'textarea' | 'select';

export interface DynamicFormField {
  key: string;
  label: string;
  type: DynamicFormFieldType;
  value?: string;
  options?: string[];
  required?: boolean;
}

export interface DynamicFormBuilderProps {
  title?: string;
  fields: DynamicFormField[];
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function DynamicFormBuilder({
  title: initialTitle,
  fields: initialFields,
  onAction,
}: DynamicFormBuilderProps) {
  const [title = initialTitle || 'Form', setTitle] = useTamboComponentState<string>(
    'title',
    initialTitle || 'Form',
    initialTitle || 'Form',
  );
  const [fields = initialFields, setFields] = useTamboComponentState<DynamicFormField[]>(
    'fields',
    initialFields,
    initialFields,
  );

  const actions: Action[] = [
    { id: 'copy', label: 'Copy JSON', type: 'primary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const copyPayload = useMemo(() => {
    const values: Record<string, string> = {};
    for (const field of fields) {
      if (!field.key) continue;
      values[field.key] = typeof field.value === 'string' ? field.value : '';
    }
    return {
      text: JSON.stringify({ title, values }, null, 2),
    };
  }, [fields, title]);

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

  const updateValue = (key: string, value: string) => {
    setFields(
      fields.map((field) => (field.key === key ? { ...field, value } : field)),
    );
  };

  return (
    <div className="domain-component dynamic-form-builder">
      <header className="component-header">
        <span className="type-icon">F</span>
        <div className="type-info">
          <h2>{title}</h2>
          <span className="hint">Edit the fields and copy as JSON</span>
        </div>
      </header>

      <div className="component-body">
        <div className="dynamic-form-title">
          <label>Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="dynamic-form-fields">
          {fields.map((field) => {
            const value = typeof field.value === 'string' ? field.value : '';
            const label = field.label || field.key;

            if (field.type === 'textarea') {
              return (
                <div key={field.key} className="dynamic-form-field">
                  <label>{label}</label>
                  <textarea
                    value={value}
                    onChange={(e) => updateValue(field.key, e.target.value)}
                    placeholder={field.required ? 'Required' : ''}
                  />
                </div>
              );
            }

            if (field.type === 'select') {
              const options = Array.isArray(field.options) ? field.options : [];
              return (
                <div key={field.key} className="dynamic-form-field">
                  <label>{label}</label>
                  <select
                    value={value}
                    onChange={(e) => updateValue(field.key, e.target.value)}
                  >
                    <option value="">Select…</option>
                    {options.slice(0, 50).map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                </div>
              );
            }

            const inputType = field.type === 'number'
              ? 'number'
              : field.type === 'date'
                ? 'date'
                : 'text';

            return (
              <div key={field.key} className="dynamic-form-field">
                <label>{label}</label>
                <input
                  type={inputType}
                  value={value}
                  onChange={(e) => updateValue(field.key, e.target.value)}
                  placeholder={field.required ? 'Required' : ''}
                />
              </div>
            );
          })}
        </div>
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

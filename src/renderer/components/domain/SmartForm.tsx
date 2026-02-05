import { useEffect, useState } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';

/**
 * Field definition for SmartForm
 */
export interface FormField {
  id: string;
  label: string;
  type: 'text' | 'email' | 'number' | 'date' | 'time' | 'textarea' | 'select';
  placeholder?: string;
  required?: boolean;
  options?: string[]; // For select type
  defaultValue?: string;
}

export interface SmartFormProps {
  /** Form title */
  title: string;
  /** Form description */
  description?: string;
  /** Fields to render */
  fields: FormField[];
  /** Submit button label */
  submitLabel?: string;
  /** Action to send back via `onAction` when form is submitted */
  actionType?: string;
  /** Called when form is submitted */
  onAction?: (actionId: string, payload?: unknown) => void;
}

/**
 * SmartForm - A dynamic form component that Tambo can generate
 * Supports various field types and validates required fields
 */
export function SmartForm({
  title,
  description,
  fields: initialFields,
  submitLabel = 'Submit',
  actionType,
  onAction,
}: SmartFormProps) {
  const [fieldsState] = useTamboComponentState('fields', initialFields);
  const fields = fieldsState || initialFields || [];
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    (initialFields || []).forEach(f => {
      initial[f.id] = f.defaultValue || '';
    });
    return initial;
  });
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setValues(prev => {
      const next: Record<string, string> = {};
      for (const field of fields) {
        next[field.id] = prev[field.id] ?? field.defaultValue ?? '';
      }
      return next;
    });
  }, [fields]);

  const handleChange = (fieldId: string, value: string) => {
    setValues(prev => ({ ...prev, [fieldId]: value }));
  };

  const handleSubmit = () => {
    // Validate required fields
    const missingRequired = fields.filter(f => f.required && !values[f.id]);
    if (missingRequired.length > 0) {
      alert(`Please fill in: ${missingRequired.map(f => f.label).join(', ')}`);
      return;
    }

    setSubmitted(true);
    onAction?.(actionType || 'form:submit', { title, values });
  };

  if (submitted) {
    return (
      <div className="smart-form">
        <div className="form-success">
          <span className="success-icon">✓</span>
          <p>Form submitted successfully!</p>
        </div>
      </div>
    );
  }

  return (
    <div className="smart-form">
      <div className="form-header">
        <div className="form-title">{title}</div>
        {description && <div className="form-description">{description}</div>}
      </div>

      <div className="form-fields">
        {fields.map(field => (
          <div key={field.id} className="form-field">
            <label className="field-label" htmlFor={field.id}>
              {field.label}
              {field.required && <span className="required">*</span>}
            </label>

            {field.type === 'textarea' ? (
              <textarea
                id={field.id}
                value={values[field.id] || ''}
                onChange={e => handleChange(field.id, e.target.value)}
                placeholder={field.placeholder}
                rows={3}
              />
            ) : field.type === 'select' ? (
              <select
                id={field.id}
                value={values[field.id] || ''}
                onChange={e => handleChange(field.id, e.target.value)}
              >
                <option value="">Select...</option>
                {field.options?.map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            ) : (
              <input
                id={field.id}
                type={field.type}
                value={values[field.id] || ''}
                onChange={e => handleChange(field.id, e.target.value)}
                placeholder={field.placeholder}
              />
            )}
          </div>
        ))}
      </div>

      <div className="form-submit">
        <button className="btn btn-primary" onClick={handleSubmit}>
          {submitLabel}
        </button>
      </div>
    </div>
  );
}

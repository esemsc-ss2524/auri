import { useState, useRef, useEffect } from 'react';

interface EditableFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  multiline?: boolean;
  className?: string;
}

/**
 * Inline editable field component
 * Click to edit, blur or Enter to save
 */
export function EditableField({
  value,
  onChange,
  label,
  placeholder = 'Click to edit',
  multiline = false,
  className = '',
}: EditableFieldProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(value);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  useEffect(() => {
    setEditValue(value);
  }, [value]);

  const handleStartEdit = () => {
    setIsEditing(true);
    setEditValue(value);
  };

  const handleSave = () => {
    setIsEditing(false);
    if (editValue !== value) {
      onChange(editValue);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !multiline) {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      setIsEditing(false);
      setEditValue(value);
    }
  };

  if (isEditing) {
    const InputComponent = multiline ? 'textarea' : 'input';
    return (
      <div className={`editable-field editing ${className}`}>
        {label && <span className="editable-label">{label}</span>}
        <InputComponent
          ref={inputRef as any}
          type="text"
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={handleSave}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="editable-input"
        />
      </div>
    );
  }

  return (
    <div
      className={`editable-field ${className}`}
      onClick={handleStartEdit}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && handleStartEdit()}
    >
      {label && <span className="editable-label">{label}</span>}
      <span className={`editable-value ${!value ? 'placeholder' : ''}`}>
        {value || placeholder}
      </span>
      <span className="edit-icon">✎</span>
    </div>
  );
}

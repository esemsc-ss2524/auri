import { useTamboComponentState } from '@tambo-ai/react';
import { FileText } from 'lucide-react';
import { ActionBar, ComponentHeader } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

export interface GenericContentProps {
  extractedText?: string;
  summary?: string;
  suggestedActions?: string[];
  onAction?: (actionId: string, payload?: unknown) => void;
}

/**
 * Fallback component for unclassified content
 * Uses useTamboComponentState so AI can update through conversation
 */
export function GenericContent({
  extractedText: initialText,
  summary: initialSummary,
  onAction,
}: GenericContentProps) {
  // Use Tambo component state for AI-updatable fields
  const [extractedText] = useTamboComponentState('extractedText', initialText, initialText);
  const [summary] = useTamboComponentState('summary', initialSummary, initialSummary);
  const [selectedAction, setSelectedAction] = useTamboComponentState('selectedAction', 'copy');

  const actionOptions = [
    { id: 'copy', label: 'Copy text to clipboard' },
    { id: 'search', label: 'Search web for this' },
  ];

  const primaryActionLabel = selectedAction === 'search' ? 'Search Web' : 'Copy Text';

  const actions: Action[] = [
    { id: 'generic:execute', label: primaryActionLabel, type: 'primary' },
    { id: 'dismiss', label: 'Close', type: 'secondary' },
  ];

  const handleAction = (actionId: string) => {
    if (actionId === 'generic:execute') {
      const next = selectedAction === 'search' ? 'search' : 'copy';
      const payload = { text: extractedText, summary };

      if (!onAction) {
        runAuriActionFallback(next, payload);
        return;
      }

      onAction(next, payload);
      return;
    }

    if (!onAction) {
      runAuriActionFallback(actionId);
      return;
    }

    onAction(actionId);
  };

  const displayText = extractedText || summary || 'No text extracted';
  const truncatedText = displayText.length > 300
    ? displayText.slice(0, 300) + '...'
    : displayText;

  return (
    <div className="domain-component generic-content">
      <ComponentHeader
        icon={FileText}
        title="Content"
        subtitle="Choose what to do next"
      />

      <div className="component-body">
        {summary && (
          <div className="summary-section">
            <h4>Summary</h4>
            <p className="summary-text">{summary}</p>
          </div>
        )}

        <div className="extracted-section">
          <h4>Extracted Text</h4>
          <div className="extracted-text-box">
            {truncatedText}
          </div>
        </div>

        <div className="action-options">
          <h4>What would you like to do?</h4>
          <div className="option-list">
            {actionOptions.map((option) => (
              <label key={option.id} className="option-item">
                <input
                  type="radio"
                  name="action"
                  value={option.id}
                  checked={selectedAction === option.id}
                  onChange={() => setSelectedAction(option.id)}
                />
                <span className="option-label">{option.label}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

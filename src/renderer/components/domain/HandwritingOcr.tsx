import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { PenTool } from 'lucide-react';
import { ActionBar, ComponentHeader, EditableField } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

export interface HandwritingOcrProps {
  transcription: string;
  confidence: number;
  language?: string;
  containsDiagrams?: boolean;
  containsLists?: boolean;
  suggestedType?: 'meeting-notes' | 'ideas' | 'todo' | 'sketch' | 'reminder';
  corrections?: Array<{ original: string; corrected: string }>;
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function HandwritingOcr({
  transcription: initialTranscription,
  confidence: initialConfidence,
  containsLists: initialContainsLists,
  suggestedType: initialSuggestedType,
  onAction,
}: HandwritingOcrProps) {
  const [transcription = initialTranscription, setTranscription] = useTamboComponentState<string>(
    'transcription',
    initialTranscription,
    initialTranscription,
  );
  const [confidence = initialConfidence] = useTamboComponentState<number>(
    'confidence',
    initialConfidence,
    initialConfidence,
  );
  const [containsLists = Boolean(initialContainsLists)] = useTamboComponentState<boolean>(
    'containsLists',
    Boolean(initialContainsLists),
    Boolean(initialContainsLists),
  );
  const [suggestedType = initialSuggestedType || 'ideas'] = useTamboComponentState<
    HandwritingOcrProps['suggestedType']
  >(
    'suggestedType',
    initialSuggestedType || 'ideas',
    initialSuggestedType || 'ideas',
  );

  const actions: Action[] = [
    { id: containsLists ? 'tasks:create' : 'copy', label: containsLists ? 'Create Tasks' : 'Copy Text', type: 'primary' },
    { id: 'dismiss', label: 'Close', type: 'secondary' },
  ];

  const payloads = useMemo(() => {
    const lines = transcription
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const extractedTasks = lines
      .filter((line) => /^(-|\*|\d+[.)])\s+/.test(line))
      .slice(0, 30)
      .map((line) => {
        const text = line.replace(/^(-|\*|\d+[.)])\s+/, '').trim();
        return text ? { text, completed: false } : null;
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return {
      copy: { text: transcription.trim() },
      tasks: {
        title: `Notes: ${suggestedType || 'ideas'}`,
        items: extractedTasks,
      },
    };
  }, [suggestedType, transcription]);

  const handleAction = (actionId: string) => {
    const payload = actionId === 'tasks:create'
      ? payloads.tasks
      : actionId === 'copy'
        ? payloads.copy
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

  const confidencePct = Number.isFinite(confidence)
    ? Math.max(0, Math.min(1, confidence))
    : 0;

  return (
    <div className="domain-component handwriting-ocr">
      <ComponentHeader
        icon={PenTool}
        title="Handwriting"
        subtitle="Edit the transcription and extract tasks"
      />

      <div className="component-body">
        <div className="handwriting-meta">
          <div><strong>Confidence:</strong> {Math.round(confidencePct * 100)}%</div>
          <div><strong>Type:</strong> {suggestedType}</div>
        </div>

        <EditableField
          value={transcription}
          onChange={setTranscription}
          label="Transcription"
          placeholder="No text"
          multiline
        />
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

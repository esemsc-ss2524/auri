import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

interface MathEquation {
  latex: string;
  plainText?: string;
  variables?: string[];
  type?: 'algebra' | 'calculus' | 'geometry' | 'statistics' | 'physics';
}

export interface MathToLatexProps {
  equations: MathEquation[];
  context?: string;
  difficulty?: 'elementary' | 'high-school' | 'undergraduate' | 'graduate';
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function MathToLatex({
  equations: initialEquations,
  context: initialContext,
  difficulty: initialDifficulty,
  onAction,
}: MathToLatexProps) {
  const [equations = initialEquations] = useTamboComponentState<MathEquation[]>(
    'equations',
    initialEquations,
    initialEquations,
  );
  const [context = initialContext || ''] = useTamboComponentState<string>(
    'context',
    initialContext || '',
    initialContext || '',
  );
  const [difficulty = initialDifficulty || 'undergraduate'] = useTamboComponentState<string>(
    'difficulty',
    initialDifficulty || 'undergraduate',
    initialDifficulty || 'undergraduate',
  );

  const first = equations[0];
  const [latex = first?.latex || '', setLatex] = useTamboComponentState<string>(
    'latex',
    first?.latex || '',
    first?.latex || '',
  );

  const actions: Action[] = [
    { id: 'copy', label: 'Copy LaTeX', type: 'primary' },
    { id: 'search', label: 'Search', type: 'secondary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const payloads = useMemo(() => {
    const copyText = latex.trim() ? latex.trim() : JSON.stringify(equations, null, 2);
    const searchText = latex.trim() || first?.plainText || '';
    return {
      copy: { text: copyText },
      search: { text: searchText },
    };
  }, [equations, first?.plainText, latex]);

  const handleAction = (actionId: string) => {
    const payload = actionId === 'copy'
      ? payloads.copy
      : actionId === 'search'
        ? payloads.search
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

  return (
    <div className="domain-component math-to-latex">
      <header className="component-header">
        <span className="type-icon">∑</span>
        <div className="type-info">
          <h2>Math</h2>
          <span className="hint">Copy LaTeX or tweak it before exporting</span>
        </div>
      </header>

      <div className="component-body">
        <div className="math-latex-editor">
          <label>LaTeX</label>
          <textarea
            value={latex}
            onChange={(e) => setLatex(e.target.value)}
            placeholder="\\int_0^1 x^2 dx"
          />
        </div>

        {context.trim() && (
          <div className="generic-content summary-section">
            <h4>Context</h4>
            <p className="summary-text">{context}</p>
          </div>
        )}

        <div className="math-meta">
          <div><strong>Equations:</strong> {equations.length}</div>
          <div><strong>Difficulty:</strong> {difficulty}</div>
        </div>
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}

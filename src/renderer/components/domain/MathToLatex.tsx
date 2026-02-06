import { useEffect, useMemo, useRef, type ChangeEvent } from 'react';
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

function buildEquationKey(equation: MathEquation | undefined): string {
  if (!equation) {
    return '';
  }

  const latex = equation.latex?.trim();
  if (latex) {
    return `latex:${latex}`;
  }

  const plainText = equation.plainText?.trim();
  return plainText ? `plain:${plainText}` : '';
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

  const currentEquation = equations[0];
  const initialEquation = initialEquations[0];
  const activeEquation = currentEquation ?? initialEquation;
  const first = activeEquation;
  const currentLatex = (currentEquation?.latex ?? '').trim();
  const initialLatex = (initialEquation?.latex ?? '').trim();
  const shouldFallbackToInitialLatex =
    !currentEquation ||
    (!currentLatex &&
      !!initialLatex &&
      !!currentEquation?.plainText?.trim() &&
      currentEquation.plainText.trim() === initialEquation?.plainText?.trim());
  const seedLatex = currentLatex || (shouldFallbackToInitialLatex ? initialLatex : '');
  const equationKey = buildEquationKey(activeEquation);

  const [latex = seedLatex, setLatex] = useTamboComponentState<string>(
    'latex',
    seedLatex,
    seedLatex,
  );

  const userEditedLatexRef = useRef(false);
  const lastEquationKeyRef = useRef<string | null>(null);
  const lastAppliedSeedLatexRef = useRef<string | null>(null);

  const latexValue = typeof latex === 'string' ? latex : '';
  const displayLatex = userEditedLatexRef.current ? latexValue : latexValue || seedLatex;

  useEffect(() => {
    // Sync LaTeX textarea with newly extracted equations while preserving user edits:
    // - When `equationKey` changes, treat it as a new equation: reset `userEditedLatexRef`
    //   and allow `seedLatex` to overwrite the current value.
    // - Once the user edits the textarea, stop applying future `seedLatex` updates for
    //   this equation (until `equationKey` changes again).
    // - Avoid re-applying the same `seedLatex` multiple times via `lastAppliedSeedLatexRef`.
    const isNewEquation = equationKey !== lastEquationKeyRef.current;

    if (isNewEquation) {
      lastEquationKeyRef.current = equationKey;
      userEditedLatexRef.current = false;

      const nextLatex = seedLatex || '';
      lastAppliedSeedLatexRef.current = nextLatex;
      setLatex(nextLatex);
      return;
    }

    if (userEditedLatexRef.current) return;

    const latexMatchesLastAppliedSeed = latexValue === lastAppliedSeedLatexRef.current;
    if (!seedLatex) {
      const shouldClear = Boolean(latexValue) && latexMatchesLastAppliedSeed;
      if (shouldClear) {
        lastAppliedSeedLatexRef.current = '';
        setLatex('');
      }
      return;
    }

    const latexIsEmpty = !latexValue.trim();
    const seedLatexDiffersFromLatex = seedLatex !== latexValue;
    const shouldApplySeed = latexIsEmpty || (latexMatchesLastAppliedSeed && seedLatexDiffersFromLatex);

    if (shouldApplySeed) {
      lastAppliedSeedLatexRef.current = seedLatex;
      setLatex(seedLatex);
    }
  }, [equationKey, latexValue, seedLatex, setLatex]);

  const handleLatexChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    userEditedLatexRef.current = true;
    setLatex(e.target.value);
  };

  const actions: Action[] = [
    { id: 'copy', label: 'Copy LaTeX', type: 'primary' },
    { id: 'search', label: 'Search', type: 'secondary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const payloads = useMemo(() => {
    const normalizedLatex = displayLatex.trim();
    const copyText = normalizedLatex ? normalizedLatex : JSON.stringify(equations, null, 2);
    const searchText = normalizedLatex || first?.plainText || '';
    return {
      copy: { text: copyText },
      search: { text: searchText },
    };
  }, [displayLatex, equations, first?.plainText]);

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
            value={displayLatex}
            onChange={handleLatexChange}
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

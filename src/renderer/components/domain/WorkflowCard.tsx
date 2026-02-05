import { useState } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';

/**
 * A step in the workflow
 */
export interface WorkflowStep {
  id: string;
  title: string;
  description?: string;
  status: 'pending' | 'current' | 'completed' | 'skipped';
  /** Action to trigger when step is activated */
  action?: {
    type: string;
    payload?: Record<string, unknown>;
  };
}

export interface WorkflowCardProps {
  /** Workflow title */
  title: string;
  /** Workflow description */
  description?: string;
  /** Steps in the workflow */
  steps: WorkflowStep[];
  /** Whether steps are clickable */
  interactive?: boolean;
  /** Called when action is triggered */
  onAction?: (actionId: string, payload?: unknown) => void;
}

/**
 * WorkflowCard - Displays a multi-step workflow with progress tracking
 * Can be used for onboarding, task sequences, or any step-by-step process
 */
export function WorkflowCard({
  title,
  description,
  steps: initialSteps,
  interactive = true,
  onAction,
}: WorkflowCardProps) {
  const [stepsState, setStepsState] = useTamboComponentState('steps', initialSteps);
  const steps = stepsState || initialSteps || [];
  const setSteps = (updated: WorkflowStep[]) => setStepsState(updated);

  const currentStepIndex = steps.findIndex(s => s.status === 'current');
  const completedCount = steps.filter(s => s.status === 'completed').length;
  const progress = steps.length > 0 ? (completedCount / steps.length) * 100 : 0;

  const handleStepClick = (step: WorkflowStep, index: number) => {
    if (!interactive) return;

    // Can only click current or pending steps
    if (step.status === 'completed') return;

    // Mark as current and trigger action
    const updatedSteps = steps.map((s, i) => ({
      ...s,
      status: i === index ? 'current' : i < index ? 'completed' : s.status,
    })) as WorkflowStep[];
    setSteps(updatedSteps);

    if (step.action) {
      onAction?.(step.action.type, step.action.payload);
    } else {
      onAction?.('workflow:step', { step, index });
    }
  };

  const handleCompleteStep = (index: number) => {
    const updatedSteps = steps.map((s, i) => {
      if (i === index) {
        return { ...s, status: 'completed' } as WorkflowStep;
      }
      if (i === index + 1 && s.status === 'pending') {
        return { ...s, status: 'current' } as WorkflowStep;
      }
      return s;
    });
    setSteps(updatedSteps);

    // Check if workflow is complete
    const allComplete = updatedSteps.every(s => s.status === 'completed' || s.status === 'skipped');
    if (allComplete) {
      onAction?.('workflow:complete', { title, steps: updatedSteps });
    }
  };

  const handleSkipStep = (index: number) => {
    const updatedSteps = steps.map((s, i) => {
      if (i === index) {
        return { ...s, status: 'skipped' } as WorkflowStep;
      }
      if (i === index + 1 && s.status === 'pending') {
        return { ...s, status: 'current' } as WorkflowStep;
      }
      return s;
    });
    setSteps(updatedSteps);
  };

  return (
    <div className="domain-component workflow-card">
      <header className="component-header">
        <span className="type-icon">🔄</span>
        <div className="type-info">
          <h2>{title}</h2>
          {description && <span className="hint">{description}</span>}
        </div>
      </header>

      <div className="component-body">
        {/* Progress bar */}
        <div className="workflow-progress">
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <span className="progress-text">{completedCount} of {steps.length} complete</span>
        </div>

        {/* Steps */}
        <div className="workflow-steps">
          {steps.map((step, index) => (
            <div
              key={step.id}
              className={`workflow-step ${step.status} ${interactive ? 'interactive' : ''}`}
              onClick={() => handleStepClick(step, index)}
            >
              <div className="step-indicator">
                {step.status === 'completed' ? '✓' :
                 step.status === 'skipped' ? '–' :
                 step.status === 'current' ? '●' : '○'}
              </div>
              <div className="step-content">
                <div className="step-title">{step.title}</div>
                {step.description && (
                  <div className="step-description">{step.description}</div>
                )}

                {/* Actions for current step */}
                {step.status === 'current' && interactive && (
                  <div className="step-actions">
                    <button
                      className="btn-small btn-primary"
                      onClick={e => {
                        e.stopPropagation();
                        handleCompleteStep(index);
                      }}
                    >
                      Mark Complete
                    </button>
                    <button
                      className="btn-small"
                      onClick={e => {
                        e.stopPropagation();
                        handleSkipStep(index);
                      }}
                    >
                      Skip
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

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
    payload?: Array<{ key: string; value: string }>;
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
      const payload = step.action.payload
        ? step.action.payload.reduce<Record<string, string>>((acc, entry) => {
            acc[entry.key] = entry.value;
            return acc;
          }, {})
        : undefined;

      onAction?.(step.action.type, payload);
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
    <div className="workflow-card">
      <div className="workflow-header">
        <div className="workflow-title">{title}</div>
        {description && <div className="workflow-description">{description}</div>}
      </div>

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

              {step.status === 'current' && interactive && (
                <div className="step-actions">
                  <button
                    className="step-action"
                    onClick={e => {
                      e.stopPropagation();
                      handleCompleteStep(index);
                    }}
                  >
                    Mark Complete
                  </button>
                  <button
                    className="step-action"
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
  );
}

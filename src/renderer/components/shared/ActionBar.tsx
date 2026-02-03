import type { Action } from '../../../shared/types';

interface ActionBarProps {
  actions: Action[];
  onAction: (actionId: string) => void;
  disabled?: boolean;
  loading?: boolean;
}

/**
 * Action button bar for domain components
 */
export function ActionBar({
  actions,
  onAction,
  disabled = false,
  loading = false,
}: ActionBarProps) {
  return (
    <div className="action-bar">
      {actions.map((action) => (
        <button
          key={action.id}
          className={`btn btn-${action.type}`}
          onClick={() => onAction(action.id)}
          disabled={disabled || loading}
        >
          {loading && action.type === 'primary' ? (
            <>
              <span className="btn-spinner" />
              Processing...
            </>
          ) : (
            action.label
          )}
        </button>
      ))}
    </div>
  );
}

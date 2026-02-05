import type { IPCResponse } from '../../../shared/types';

export function runAuriActionFallback(actionId: string, payload?: unknown): void {
  const api = window.auriAPI;
  if (!api) {
    console.warn('Auri API is unavailable; cannot execute action', { actionId });
    return;
  }

  if (actionId === 'dismiss') {
    api.window?.close();
    return;
  }

  void api
    .executeAction(actionId, payload)
    .then((result: IPCResponse) => {
      if (!result.success) {
        console.warn('Auri action failed', { actionId, error: result.error });
      }
    })
    .catch((error) => {
      console.warn('Auri action threw', { actionId, error });
    });
}

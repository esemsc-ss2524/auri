import type { IPCResponse } from '../../../shared/types';
import { ANALYSIS_ACTION_IDS } from '../../../shared/actionIds';

const KNOWN_ACTION_IDS = new Set<string>(ANALYSIS_ACTION_IDS);

export function runAuriActionFallback(actionId: string, payload?: unknown): void {
  const api = window.auriAPI;
  if (!api) {
    console.warn('Auri API is unavailable; cannot execute action', { actionId });
    return;
  }

  if (!KNOWN_ACTION_IDS.has(actionId)) {
    console.warn('Unknown action id; refusing to execute', { actionId });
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

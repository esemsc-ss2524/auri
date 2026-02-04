import { clipboard } from 'electron';
import { createCalendarEvent, type CalendarEventPayload } from './calendar';
import { createTasks, type TasksPayload } from './tasks';
import { logExpense, type ExpensePayload } from './expense';
import { exportFlashcards, type FlashcardsPayload } from './flashcards';
import { openInMaps } from '../maps';

export type ActionType =
  | 'calendar:create'
  | 'tasks:create'
  | 'expense:log'
  | 'flashcards:export'
  | 'maps:open'
  | 'copy'
  | 'search'
  | 'dismiss';

export interface ActionResult {
  success: boolean;
  message?: string;
  data?: unknown;
  error?: string;
}

/**
 * Action registry - maps action types to their handlers
 */
const actionHandlers: Record<string, (payload: unknown) => Promise<unknown>> = {
  'calendar:create': async (payload) => createCalendarEvent(payload as CalendarEventPayload),
  'tasks:create': async (payload) => createTasks(payload as TasksPayload),
  'expense:log': async (payload) => logExpense(payload as ExpensePayload),
  'flashcards:export': async (payload) => exportFlashcards(payload as FlashcardsPayload),
};

/**
 * Execute an action by type
 */
export async function executeAction(type: string, payload: unknown): Promise<ActionResult> {
  console.log(`Executing action: ${type}`, payload);

  try {
    // Handle built-in actions
    switch (type) {
      case 'copy': {
        // Copy text to clipboard
        const text = typeof payload === 'string'
          ? payload
          : (payload as { text?: string })?.text || JSON.stringify(payload, null, 2);
        clipboard.writeText(text);
        return { success: true, message: 'Copied to clipboard!' };
      }

      case 'search': {
        // Open web search
        const { shell } = await import('electron');
        const text = typeof payload === 'string'
          ? payload
          : (payload as { text?: string })?.text || '';
        const query = encodeURIComponent(text);
        await shell.openExternal(`https://www.google.com/search?q=${query}`);
        return { success: true, message: 'Opening search results...' };
      }

      case 'maps:open': {
        const obj = (payload ?? {}) as Partial<{
          destination: unknown;
          origin: unknown;
          mode: unknown;
          destinationCoords: unknown;
          originCoords: unknown;
        }>;

        const isLatLng = (value: unknown): value is { lat: number; lng: number } => {
          if (!value || typeof value !== 'object') return false;
          const v = value as { lat?: unknown; lng?: unknown };
          return (
            typeof v.lat === 'number' &&
            Number.isFinite(v.lat) &&
            typeof v.lng === 'number' &&
            Number.isFinite(v.lng) &&
            v.lat >= -90 &&
            v.lat <= 90 &&
            v.lng >= -180 &&
            v.lng <= 180
          );
        };

        const destination = typeof obj.destination === 'string' ? obj.destination.trim() : '';
        const origin = typeof obj.origin === 'string' ? obj.origin.trim() : undefined;
        const mode = obj.mode === 'driving' || obj.mode === 'transit' || obj.mode === 'walking'
          ? obj.mode
          : undefined;

        const destinationCoords = isLatLng(obj.destinationCoords) ? obj.destinationCoords : undefined;
        const originCoords = isLatLng(obj.originCoords) ? obj.originCoords : undefined;

        if (!destination) {
          return { success: false, error: 'Missing destination for maps' };
        }

        await openInMaps({
          destination,
          origin,
          mode,
          destinationCoords,
          originCoords,
        });
        return { success: true, message: 'Opening directions...' };
      }

      case 'dismiss': {
        // Just close the overlay
        return { success: true };
      }

      default: {
        // Check action registry
        const handler = actionHandlers[type];
        if (handler) {
          const result = await handler(payload);
          return {
            success: true,
            data: result,
            message: (result as { message?: string })?.message,
          };
        }

        return { success: false, error: `Unknown action type: ${type}` };
      }
    }
  } catch (error) {
    console.error('Action execution failed:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error during action',
    };
  }
}

// Re-export types and individual handlers for direct use
export { createCalendarEvent, createTasks, logExpense, exportFlashcards };
export type { CalendarEventPayload, TasksPayload, ExpensePayload, FlashcardsPayload };

import { clipboard } from 'electron';
import { constants as FS_CONSTANTS } from 'fs';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { createCalendarEvent, type CalendarEventPayload } from './calendar';
import { createTasks, type TasksPayload } from './tasks';
import { logExpense, type ExpensePayload } from './expense';
import { exportFlashcards, type FlashcardsPayload } from './flashcards';
import { openInMaps } from '../maps';
import { appendToJsonlCollection, ensureDir } from '../userData';

export type ActionType =
  | 'calendar:create'
  | 'tasks:create'
  | 'expense:log'
  | 'flashcards:export'
  | 'maps:open'
  | 'file:save'
  | 'reading-list:add'
  | 'recipe-book:add'
  | 'wishlist:add'
  | 'bookmark:save'
  | 'url:open'
  | 'url:expand'
  | 'scan:verify'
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

      case 'url:open': {
        const { shell } = await import('electron');
        const url = typeof payload === 'string'
          ? payload
          : (payload as { url?: string })?.url || '';
        const trimmed = url.trim();
        if (!trimmed) {
          return { success: false, error: 'Missing URL' };
        }

        const parsed = (() => {
          try {
            return new URL(trimmed);
          } catch {
            return null;
          }
        })();

        if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
          return { success: false, error: 'URL must start with http:// or https://' };
        }

        await shell.openExternal(parsed.toString());
        return { success: true, message: 'Opening link...' };
      }

      case 'url:expand': {
        const url = typeof payload === 'string'
          ? payload
          : (payload as { url?: string })?.url || '';
        const trimmed = url.trim();
        if (!trimmed) {
          return { success: false, error: 'Missing URL' };
        }

        const parsed = (() => {
          try {
            return new URL(trimmed);
          } catch {
            return null;
          }
        })();
        if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
          return { success: false, error: 'URL must start with http:// or https://' };
        }

        const expandWithFetch = async (source: string): Promise<string> => {
          const attempt = async (method: 'HEAD' | 'GET'): Promise<string> => {
            const controller = new AbortController();
            const id = setTimeout(() => controller.abort(), 5000);
            try {
              const res = await fetch(source, {
                method,
                redirect: 'follow',
                signal: controller.signal,
              });
              return res.url || source;
            } finally {
              clearTimeout(id);
            }
          };

          try {
            return await attempt('HEAD');
          } catch {
            return await attempt('GET');
          }
        };

        const expandWithNet = async (source: string): Promise<string> => {
          const { net } = await import('electron');

          let current = source;
          for (let i = 0; i < 5; i += 1) {
            const next = await new Promise<string | null>((resolve, reject) => {
              const request = net.request({
                method: 'HEAD',
                url: current,
              });

              const id = setTimeout(() => {
                request.abort();
                reject(new Error('Request timeout'));
              }, 5000);

              request.on('response', (response) => {
                clearTimeout(id);
                const status = response.statusCode;
                const locationHeader = response.headers.location;
                const location = Array.isArray(locationHeader) ? locationHeader[0] : locationHeader;

                response.on('data', () => {
                  // Drain
                });
                response.on('end', () => {
                  if (status >= 300 && status < 400 && typeof location === 'string' && location.trim()) {
                    try {
                      resolve(new URL(location, current).toString());
                    } catch {
                      resolve(null);
                    }
                    return;
                  }
                  resolve(null);
                });
              });
              request.on('error', (err) => {
                clearTimeout(id);
                reject(err);
              });
              request.end();
            });

            if (!next || next === current) {
              return current;
            }
            current = next;
          }

          return current;
        };

        const expanded = typeof globalThis.fetch === 'function'
          ? await expandWithFetch(parsed.toString())
          : await expandWithNet(parsed.toString());
        clipboard.writeText(expanded);
        return {
          success: true,
          message: 'Expanded URL copied to clipboard.',
          data: { expanded },
        };
      }

      case 'scan:verify': {
        const url = typeof payload === 'string'
          ? payload
          : (payload as { url?: string })?.url || '';
        const trimmed = url.trim();
        if (!trimmed) {
          return { success: false, error: 'Missing URL' };
        }

        const parsed = (() => {
          try {
            return new URL(trimmed);
          } catch {
            return null;
          }
        })();

        if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
          return { success: false, error: 'URL must start with http:// or https://' };
        }

        const shortenerHosts = new Set([
          'bit.ly',
          't.co',
          'tinyurl.com',
          'goo.gl',
          'ow.ly',
          'buff.ly',
          'rebrand.ly',
          'is.gd',
          'cutt.ly',
          'rb.gy',
        ]);

        const host = parsed.hostname.toLowerCase();
        const usesShortener = shortenerHosts.has(host);
        const insecure = parsed.protocol === 'http:';

        const verdict = insecure
          ? 'Basic check: this link uses http (not https). Treat it as untrusted and avoid entering any sensitive information.'
          : usesShortener
            ? 'Basic check: this looks like a shortened link. Consider expanding it first and treat it as untrusted until you recognize the destination.'
            : 'Basic check: no obvious issues detected from the text alone. This does not guarantee the link is safe.';

        return {
          success: true,
          message: verdict,
          data: {
            url: parsed.toString(),
            insecure,
            usesShortener,
          },
        };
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

      case 'file:save': {
        const obj = (payload ?? {}) as Partial<{
          screenshotPath: unknown;
          sourcePath: unknown;
          folder: unknown;
          subfolder: unknown;
        }>;

        const sourcePath = typeof obj.sourcePath === 'string'
          ? obj.sourcePath
          : typeof obj.screenshotPath === 'string'
            ? obj.screenshotPath
            : undefined;

        if (!sourcePath || !sourcePath.trim()) {
          return { success: false, error: 'Missing source path for file save' };
        }

        const folder = typeof obj.folder === 'string' ? obj.folder.trim() : 'Saved';
        const subfolder = typeof obj.subfolder === 'string' ? obj.subfolder.trim() : '';

        const safeSegment = (value: string): string => {
          const trimmed = value.trim();
          const collapsed = trimmed.replace(/\s+/g, ' ');
          return collapsed.replace(/[^a-zA-Z0-9 _\-]/g, '').slice(0, 64) || 'Saved';
        };

        const resolvedSource = path.resolve(sourcePath);
        const allowedScreenshotsDir = path.resolve(os.homedir(), 'Pictures', 'Screenshots');

        const isUnderDir = (child: string, parent: string): boolean => {
          const normalizedParent = parent.endsWith(path.sep) ? parent : `${parent}${path.sep}`;
          return child === parent || child.startsWith(normalizedParent);
        };

        if (!isUnderDir(resolvedSource, allowedScreenshotsDir)) {
          return { success: false, error: 'Invalid source path for file save' };
        }

        let sourceStat;
        try {
          sourceStat = await fs.lstat(resolvedSource);
        } catch {
          return { success: false, error: 'Source file does not exist' };
        }

        if (sourceStat.isSymbolicLink()) {
          return { success: false, error: 'Source path must not be a symlink' };
        }

        if (!sourceStat.isFile()) {
          return { success: false, error: 'Source path is not a file' };
        }

        const supportedExts = new Set(['.png', '.jpg', '.jpeg', '.webp']);
        const sourceExt = path.extname(resolvedSource).toLowerCase();
        if (!supportedExts.has(sourceExt)) {
          return { success: false, error: 'Unsupported file type for save' };
        }

        const baseDir = path.join(os.homedir(), 'Pictures', 'Auri');
        const dir = path.join(baseDir, safeSegment(folder), subfolder ? safeSegment(subfolder) : '');
        await ensureDir(dir);

        const baseName = `auri-${Date.now()}`;
        let destPath = path.join(dir, `${baseName}${sourceExt}`);

        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            await fs.copyFile(resolvedSource, destPath, FS_CONSTANTS.COPYFILE_EXCL);
            break;
          } catch (error) {
            const err = error as { code?: unknown };
            if (err.code !== 'EEXIST' || attempt === 2) {
              throw error;
            }
            destPath = path.join(
              dir,
              `${baseName}-${Math.random().toString(36).slice(2, 8)}${sourceExt}`,
            );
          }
        }

        return {
          success: true,
          message: 'Saved file to Pictures/Auri.',
          data: { destPath },
        };
      }

      case 'reading-list:add': {
        const obj = (payload ?? {}) as Partial<{
          title: unknown;
          author: unknown;
          isbn: unknown;
          sourceLink: unknown;
        }>;

        const title = typeof obj.title === 'string' ? obj.title.trim() : '';
        if (!title) {
          return { success: false, error: 'Missing book title' };
        }

        const filePath = await appendToJsonlCollection('reading-list.jsonl', {
          title,
          author: typeof obj.author === 'string' && obj.author.trim() ? obj.author.trim() : undefined,
          isbn: typeof obj.isbn === 'string' && obj.isbn.trim() ? obj.isbn.trim() : undefined,
          sourceLink:
            typeof obj.sourceLink === 'string' && obj.sourceLink.trim() ? obj.sourceLink.trim() : undefined,
        });

        return {
          success: true,
          message: 'Added to reading list.',
          data: { filePath },
        };
      }

      case 'recipe-book:add': {
        const obj = (payload ?? {}) as Record<string, unknown>;

        const title = typeof obj.title === 'string' ? obj.title.trim() : '';
        if (!title) {
          return { success: false, error: 'Missing recipe title' };
        }

        const filePath = await appendToJsonlCollection('recipe-book.jsonl', obj);
        return {
          success: true,
          message: 'Saved to recipe book.',
          data: { filePath },
        };
      }

      case 'wishlist:add': {
        const obj = (payload ?? {}) as Record<string, unknown>;
        const name = typeof obj.name === 'string' ? obj.name.trim() : '';
        if (!name) {
          return { success: false, error: 'Missing product name' };
        }

        const filePath = await appendToJsonlCollection('wishlist.jsonl', obj);
        return {
          success: true,
          message: 'Added to wishlist.',
          data: { filePath },
        };
      }

      case 'bookmark:save': {
        const obj = (payload ?? {}) as Record<string, unknown>;
        const content = typeof obj.content === 'string' ? obj.content.trim() : '';
        if (!content) {
          return { success: false, error: 'Missing post content' };
        }

        const filePath = await appendToJsonlCollection('bookmarks.jsonl', obj);
        return {
          success: true,
          message: 'Saved bookmark.',
          data: { filePath },
        };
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

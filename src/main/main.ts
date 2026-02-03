import { app, BrowserWindow, Menu, ipcMain, clipboard } from 'electron';
import path from 'path';
import { createScreenshotWatcher, type ScreenshotWatcher } from './watcher';
import { WindowManager } from './windowManager';
import { getLLMService, type AnalysisResult } from './services/llm';

// Remove the application menu (File, Edit, View, etc.)
Menu.setApplicationMenu(null);

let screenshotWatcher: ScreenshotWatcher | null = null;
let windowManager: WindowManager | null = null;

// Initialize the window manager
const initWindowManager = (): void => {
  const preloadPath = path.join(__dirname, 'preload.js');
  windowManager = new WindowManager(preloadPath, {
    maxOverlays: 3,
    defaultWidth: 360,
    defaultHeight: 480,
  });
};

// Initialize the screenshot watcher
const initWatcher = (): void => {
  screenshotWatcher = createScreenshotWatcher({
    onNewScreenshot: (filePath: string) => {
      console.log(`Screenshot callback triggered: ${filePath}`);

      // Spawn a new overlay window for this screenshot
      if (windowManager) {
        windowManager.createOverlay(filePath);
      }
    },
    debounceMs: 500,
  });
};

// Set up IPC handlers
const setupIPC = (): void => {
  // Handle overlay close request from renderer
  ipcMain.on('overlay:close', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (window && windowManager) {
      windowManager.closeOverlay(window.id);
    }
  });

  // Handle overlay resize request
  ipcMain.on('overlay:resize', (event, { width, height }: { width: number; height: number }) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (window && !window.isDestroyed()) {
      // Clamp to reasonable bounds
      const clampedWidth = Math.max(280, Math.min(width, 600));
      const clampedHeight = Math.max(200, Math.min(height, 800));
      window.setSize(clampedWidth, clampedHeight, true);
    }
  });

  // Handle app version request
  ipcMain.handle('app:version', () => {
    return app.getVersion();
  });

  // Handle LLM analysis request
  ipcMain.handle('llm:analyze', async (_event, imagePath: string): Promise<{ success: boolean; data?: AnalysisResult; error?: string }> => {
    const llmService = getLLMService();

    if (!llmService) {
      return {
        success: false,
        error: 'LLM service not configured. Please set GEMINI_API_KEY environment variable.',
      };
    }

    try {
      console.log(`Starting LLM analysis for: ${imagePath}`);
      const result = await llmService.analyze(imagePath);
      console.log(`LLM analysis complete:`, result.classification);
      return { success: true, data: result };
    } catch (error) {
      console.error('LLM analysis failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error during analysis',
      };
    }
  });

  // Handle action execution
  ipcMain.handle('action:execute', async (_event, { type, payload }: { type: string; payload: unknown }): Promise<{ success: boolean; data?: unknown; error?: string }> => {
    console.log(`Executing action: ${type}`, payload);

    try {
      switch (type) {
        case 'copy': {
          // Copy text to clipboard
          const text = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
          clipboard.writeText(text);
          return { success: true, data: { copied: true } };
        }

        case 'calendar:create': {
          // For MVP: Just log and return success
          // In production: Would create ICS file or integrate with calendar API
          console.log('Calendar event data:', payload);
          return { success: true, data: { message: 'Calendar integration coming soon!' } };
        }

        case 'tasks:create': {
          // For MVP: Copy tasks to clipboard
          const tasks = payload as { items?: Array<{ text: string; completed: boolean }> };
          if (tasks.items) {
            const text = tasks.items.map(item => `${item.completed ? '✓' : '☐'} ${item.text}`).join('\n');
            clipboard.writeText(text);
            return { success: true, data: { message: 'Tasks copied to clipboard!' } };
          }
          return { success: false, error: 'No tasks to copy' };
        }

        case 'expense:log': {
          // For MVP: Copy expense details to clipboard
          const expense = payload as { merchant?: string; total?: number; currency?: string };
          const text = `Expense: ${expense.merchant || 'Unknown'} - ${expense.currency || '$'}${expense.total || 0}`;
          clipboard.writeText(text);
          return { success: true, data: { message: 'Expense copied to clipboard!' } };
        }

        case 'flashcards:export': {
          // For MVP: Copy flashcards to clipboard
          const flashcards = payload as { cards?: Array<{ front: string; back: string }> };
          if (flashcards.cards) {
            const text = flashcards.cards.map((card, i) => `Card ${i + 1}:\nQ: ${card.front}\nA: ${card.back}`).join('\n\n');
            clipboard.writeText(text);
            return { success: true, data: { message: 'Flashcards copied to clipboard!' } };
          }
          return { success: false, error: 'No flashcards to export' };
        }

        case 'dismiss': {
          // Just close the overlay
          return { success: true };
        }

        default:
          return { success: false, error: `Unknown action type: ${type}` };
      }
    } catch (error) {
      console.error('Action execution failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error during action',
      };
    }
  });
};

// This method will be called when Electron has finished initialization
app.whenReady().then(() => {
  // Check for API key
  if (!process.env.GEMINI_API_KEY) {
    console.warn('⚠️  GEMINI_API_KEY not set - LLM analysis will not work!');
    console.warn('   Set it with: export GEMINI_API_KEY=your-api-key');
  } else {
    console.log('✓ Gemini API key configured');
  }

  setupIPC();
  initWindowManager();
  initWatcher();

  console.log('Auri is running in the background, watching for screenshots...');
  console.log('Take a screenshot to see the overlay appear!');
});

// Keep the app running even when all windows are closed
app.on('window-all-closed', () => {
  // Don't quit - we want to keep running in background to watch for screenshots
  // On macOS this is the expected behavior
  // On Linux/Windows, we keep running to watch for screenshots
});

// Clean up when app is quitting
app.on('will-quit', async () => {
  if (screenshotWatcher) {
    await screenshotWatcher.close();
  }
  if (windowManager) {
    windowManager.closeAll();
  }
});

// Log app version on start
console.log(`Auri v${app.getVersion()} starting...`);
console.log(`Electron: ${process.versions.electron}`);
console.log(`Node: ${process.versions.node}`);
console.log(`Chrome: ${process.versions.chrome}`);

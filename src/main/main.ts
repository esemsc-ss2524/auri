import { app, BrowserWindow, Menu, ipcMain, clipboard } from 'electron';
import path from 'path';
import { createScreenshotWatcher, type ScreenshotWatcher } from './watcher';
import { WindowManager } from './windowManager';
import { getLLMService, type AnalysisResult } from './services/llm';
import { executeAction } from './services/actions';
import { geocodeAddress, getRoute, normalizeRequestKey, validateRouteParams } from './services/maps';

// Remove the application menu (File, Edit, View, etc.)
Menu.setApplicationMenu(null);

let screenshotWatcher: ScreenshotWatcher | null = null;
let windowManager: WindowManager | null = null;

// Initialize the window manager
const initWindowManager = (): void => {
  const preloadPath = path.join(__dirname, 'preload.js');
  windowManager = new WindowManager(preloadPath, {
    maxOverlays: 3,
    defaultWidth: 600,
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

      if (windowManager) {
        windowManager.updateSharedState({
          analysis: result,
          screenshotPath: imagePath,
          analysisHistory: llmService.getAnalysisHistorySnapshot(),
        });
      }
      return { success: true, data: result };
    } catch (error) {
      console.error('LLM analysis failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error during analysis',
      };
    }
  });

  // Handle action execution - use the action service
  ipcMain.handle('action:execute', async (_event, { type, payload }: { type: string; payload: unknown }): Promise<{ success: boolean; data?: unknown; error?: string; message?: string }> => {
    const result = await executeAction(type, payload);
    return {
      success: result.success,
      data: result.data,
      error: result.error,
      message: result.message,
    };
  });

  // Maps APIs
  ipcMain.handle('maps:geocode', async (_event, input: unknown): Promise<{ success: boolean; data?: unknown; error?: string }> => {
    try {
      const isPlainObject = (value: unknown): value is Record<string, unknown> => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
        try {
          const proto = Object.getPrototypeOf(value);
          return proto === Object.prototype || proto === null;
        } catch {
          return false;
        }
      };

      const obj = isPlainObject(input) ? input : undefined;
      const query = typeof input === 'string' ? input : obj?.query;
      const requestKey = normalizeRequestKey(obj?.requestKey);

      if (typeof query !== 'string') {
        return { success: false, error: 'Query must be a string' };
      }

      const trimmed = query.trim();
      if (!trimmed) {
        return { success: true, data: null };
      }

      const result = await geocodeAddress(trimmed, {
        requestKey,
      });
      return { success: true, data: result };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error during geocoding',
      };
    }
  });

  ipcMain.handle(
    'maps:route',
    async (_event, params: unknown): Promise<{ success: boolean; data?: unknown; error?: string }> => {
      try {
        const validated = validateRouteParams(params);
        if (!validated.ok) {
          return { success: false, error: validated.error };
        }

        const { origin, destination, mode, requestKey } = validated;
        const result = await getRoute(origin, destination, mode, { requestKey });
        return { success: true, data: result };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error during routing',
        };
      }
    }
  );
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

  if (typeof globalThis.fetch !== 'function') {
    console.warn('Global fetch is not available - maps features may not work in this runtime');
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

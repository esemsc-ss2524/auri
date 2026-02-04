import { app, BrowserWindow, Menu, ipcMain, clipboard } from 'electron';
import path from 'path';
import { createScreenshotWatcher, type ScreenshotWatcher } from './watcher';
import { WindowManager } from './windowManager';
import { getLLMService, type AnalysisResult } from './services/llm';
import { executeAction } from './services/actions';
import { getTamboLocalService, type TamboStatus } from './services/tambo-local';

// Remove the application menu (File, Edit, View, etc.)
Menu.setApplicationMenu(null);

let screenshotWatcher: ScreenshotWatcher | null = null;
let windowManager: WindowManager | null = null;

// Check if local Tambo mode is enabled
const TAMBO_LOCAL_ENABLED = process.env.TAMBO_LOCAL === 'true';
const tamboLocalService = TAMBO_LOCAL_ENABLED ? getTamboLocalService({
  apiPort: parseInt(process.env.TAMBO_LOCAL_PORT || '3001', 10),
  llmProvider: (process.env.TAMBO_LLM_PROVIDER as 'openai' | 'anthropic') || 'openai',
  llmApiKey: process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY || '',
  logLevel: (process.env.TAMBO_LOG_LEVEL as 'debug' | 'info' | 'warn' | 'error') || 'info',
  autoStart: process.env.TAMBO_AUTO_START === 'true',
}) : null;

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

  // Tambo local service IPC handlers
  ipcMain.handle('tambo:isLocalEnabled', () => {
    return TAMBO_LOCAL_ENABLED;
  });

  ipcMain.handle('tambo:status', () => {
    if (!tamboLocalService) {
      return { running: false, ready: false, apiUrl: null, error: 'Local Tambo not enabled' };
    }
    const status = tamboLocalService.getStatus();
    return {
      running: status.running,
      ready: status.ready,
      apiUrl: status.apiUrl,
      error: status.error,
    };
  });

  ipcMain.handle('tambo:start', async () => {
    if (!tamboLocalService) {
      return { success: false, error: 'Local Tambo not enabled. Set TAMBO_LOCAL=true' };
    }
    try {
      await tamboLocalService.start();
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Failed to start Tambo' };
    }
  });

  ipcMain.handle('tambo:stop', async () => {
    if (!tamboLocalService) {
      return { success: false, error: 'Local Tambo not enabled' };
    }
    try {
      await tamboLocalService.stop();
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Failed to stop Tambo' };
    }
  });

  ipcMain.handle('tambo:logs', () => {
    if (!tamboLocalService) {
      return [];
    }
    return tamboLocalService.getLogs();
  });
};

// Setup Tambo local event forwarding to all windows
const setupTamboEvents = (): void => {
  if (!tamboLocalService) return;

  // Forward status changes to all windows
  tamboLocalService.on('ready', (apiUrl: string) => {
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) {
        win.webContents.send('tambo:statusChange', {
          running: true,
          ready: true,
          apiUrl,
          error: null,
        });
      }
    });
  });

  tamboLocalService.on('exit', () => {
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) {
        win.webContents.send('tambo:statusChange', {
          running: false,
          ready: false,
          apiUrl: null,
          error: null,
        });
      }
    });
  });

  tamboLocalService.on('error', (error: Error | string) => {
    const errorMessage = typeof error === 'string' ? error : error.message;
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) {
        win.webContents.send('tambo:statusChange', {
          running: false,
          ready: false,
          apiUrl: null,
          error: errorMessage,
        });
      }
    });
  });

  // Forward logs to all windows
  tamboLocalService.on('log', (log: string) => {
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) {
        win.webContents.send('tambo:log', log);
      }
    });
  });
};

// This method will be called when Electron has finished initialization
app.whenReady().then(async () => {
  // Check for API key
  if (!process.env.GEMINI_API_KEY) {
    console.warn('⚠️  GEMINI_API_KEY not set - LLM analysis will not work!');
    console.warn('   Set it with: export GEMINI_API_KEY=your-api-key');
  } else {
    console.log('✓ Gemini API key configured');
  }

  setupIPC();
  setupTamboEvents();
  initWindowManager();
  initWatcher();

  // Auto-start local Tambo if enabled
  if (TAMBO_LOCAL_ENABLED && tamboLocalService) {
    console.log('✓ Local Tambo mode enabled');
    if (process.env.TAMBO_AUTO_START === 'true') {
      console.log('  Auto-starting local Tambo API...');
      try {
        await tamboLocalService.start();
        console.log(`✓ Local Tambo API started at ${tamboLocalService.getApiUrl()}`);
      } catch (error) {
        console.error('⚠️  Failed to auto-start local Tambo:', error);
      }
    } else {
      console.log('  Set TAMBO_AUTO_START=true to auto-start, or start manually');
    }
  } else if (!process.env.TAMBO_API_KEY) {
    console.warn('⚠️  No Tambo configured (set TAMBO_API_KEY or TAMBO_LOCAL=true)');
  }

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
  if (tamboLocalService) {
    await tamboLocalService.stop();
  }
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

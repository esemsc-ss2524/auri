import { app, BrowserWindow, Menu, ipcMain } from 'electron';
import path from 'path';
import { createScreenshotWatcher, type ScreenshotWatcher } from './watcher';
import { WindowManager } from './windowManager';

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
};

// This method will be called when Electron has finished initialization
app.whenReady().then(() => {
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

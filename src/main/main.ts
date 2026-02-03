import { app, BrowserWindow, Menu, ipcMain } from 'electron';
import path from 'path';
import { createScreenshotWatcher, type ScreenshotWatcher } from './watcher';

// Determine if we're in development mode
const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

// Remove the application menu (File, Edit, View, etc.)
Menu.setApplicationMenu(null);

let mainWindow: BrowserWindow | null = null;
let screenshotWatcher: ScreenshotWatcher | null = null;

const createWindow = (): void => {
  // Create the browser window
  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // Load the renderer
  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    // DevTools can be opened with F12 or Ctrl+Shift+I
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../renderer/index.html'));
  }

  // Register keyboard shortcut to toggle DevTools
  mainWindow.webContents.on('before-input-event', (_event, input) => {
    if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
      mainWindow?.webContents.toggleDevTools();
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
};

// Initialize the screenshot watcher
const initWatcher = (): void => {
  screenshotWatcher = createScreenshotWatcher({
    onNewScreenshot: (filePath: string) => {
      console.log(`Screenshot callback triggered: ${filePath}`);

      // Send to renderer if window exists
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('screenshot:new', {
          path: filePath,
          timestamp: Date.now(),
        });

        // Bring window to front when screenshot is detected
        if (mainWindow.isMinimized()) {
          mainWindow.restore();
        }
        mainWindow.focus();
      }
    },
    debounceMs: 500,
  });
};

// Set up IPC handlers
const setupIPC = (): void => {
  // Handle overlay close request
  ipcMain.on('overlay:close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.close();
    }
  });

  // Handle overlay resize request
  ipcMain.on('overlay:resize', (_event, { width, height }: { width: number; height: number }) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setSize(width, height, true);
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
  createWindow();
  initWatcher();

  // On macOS, re-create window when dock icon is clicked
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Clean up watcher when app is quitting
app.on('will-quit', async () => {
  if (screenshotWatcher) {
    await screenshotWatcher.close();
  }
});

// Log app version on start
console.log(`Auri v${app.getVersion()} starting...`);
console.log(`Electron: ${process.versions.electron}`);
console.log(`Node: ${process.versions.node}`);
console.log(`Chrome: ${process.versions.chrome}`);

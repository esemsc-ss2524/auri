import { BrowserWindow, screen } from 'electron';
import path from 'path';

// Determine if we're in development mode
const isDev = process.env.NODE_ENV === 'development' || !require('electron').app.isPackaged;

export interface OverlayWindow {
  id: number;
  window: BrowserWindow;
  screenshotPath: string;
  createdAt: number;
}

export interface WindowManagerOptions {
  /** Maximum number of concurrent overlays (default: 3) */
  maxOverlays?: number;
  /** Default overlay width (default: 720 for horizontal layout) */
  defaultWidth?: number;
  /** Default overlay height (default: 480) */
  defaultHeight?: number;
}

/**
 * Manages overlay windows for screenshot processing
 */
export class WindowManager {
  private overlays: Map<number, OverlayWindow> = new Map();
  private options: Required<WindowManagerOptions>;
  private preloadPath: string;

  constructor(preloadPath: string, options: WindowManagerOptions = {}) {
    this.preloadPath = preloadPath;
    this.options = {
      maxOverlays: options.maxOverlays ?? 3,
      defaultWidth: options.defaultWidth ?? 720,  // 2x width for horizontal layout
      defaultHeight: options.defaultHeight ?? 480,
    };
  }

  /**
   * Create a new overlay window for a screenshot
   */
  createOverlay(screenshotPath: string): BrowserWindow {
    // Enforce max overlays limit - close oldest if at limit
    if (this.overlays.size >= this.options.maxOverlays) {
      const oldest = this.getOldestOverlay();
      if (oldest) {
        console.log(`Max overlays reached, closing oldest: ${oldest.id}`);
        this.closeOverlay(oldest.id);
      }
    }

    // Get cursor position for window placement
    const cursorPoint = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursorPoint);

    // Calculate position (offset from cursor, clamped to screen bounds)
    const { defaultWidth, defaultHeight } = this.options;
    const offsetX = 20;
    const offsetY = 20;
    const padding = 20;

    // Position to the right and below cursor, but clamp to screen
    let x = cursorPoint.x + offsetX;
    let y = cursorPoint.y + offsetY;

    // Clamp to screen bounds
    const maxX = display.bounds.x + display.bounds.width - defaultWidth - padding;
    const maxY = display.bounds.y + display.bounds.height - defaultHeight - padding;

    x = Math.max(display.bounds.x + padding, Math.min(x, maxX));
    y = Math.max(display.bounds.y + padding, Math.min(y, maxY));

    // Create the overlay window
    const window = new BrowserWindow({
      width: defaultWidth,
      height: defaultHeight,
      x,
      y,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      resizable: false,
      skipTaskbar: true,
      hasShadow: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: this.preloadPath,
      },
    });

    // Load the renderer
    if (isDev) {
      window.loadURL('http://localhost:5173');
    } else {
      window.loadFile(path.join(__dirname, '../../renderer/index.html'));
    }

    // Send screenshot data after the window loads
    window.webContents.on('did-finish-load', () => {
      window.webContents.send('screenshot:new', {
        path: screenshotPath,
        timestamp: Date.now(),
      });
    });

    // Register keyboard shortcut to toggle DevTools
    window.webContents.on('before-input-event', (_event, input) => {
      if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
        window.webContents.toggleDevTools();
      }
      // Close on Escape
      if (input.key === 'Escape') {
        this.closeOverlay(window.id);
      }
    });

    // Track the overlay
    const overlay: OverlayWindow = {
      id: window.id,
      window,
      screenshotPath,
      createdAt: Date.now(),
    };
    this.overlays.set(window.id, overlay);

    // Clean up when window is closed
    window.on('closed', () => {
      this.overlays.delete(window.id);
      console.log(`Overlay ${window.id} closed, ${this.overlays.size} remaining`);
    });

    console.log(`Created overlay ${window.id} at (${x}, ${y}) for: ${screenshotPath}`);
    return window;
  }

  /**
   * Close a specific overlay by window ID
   */
  closeOverlay(windowId: number): void {
    const overlay = this.overlays.get(windowId);
    if (overlay && !overlay.window.isDestroyed()) {
      overlay.window.close();
    }
  }

  /**
   * Close all overlay windows
   */
  closeAll(): void {
    for (const overlay of this.overlays.values()) {
      if (!overlay.window.isDestroyed()) {
        overlay.window.close();
      }
    }
    this.overlays.clear();
  }

  /**
   * Get the oldest overlay (for cleanup when at max capacity)
   */
  private getOldestOverlay(): OverlayWindow | null {
    let oldest: OverlayWindow | null = null;
    for (const overlay of this.overlays.values()) {
      if (!oldest || overlay.createdAt < oldest.createdAt) {
        oldest = overlay;
      }
    }
    return oldest;
  }

  /**
   * Get the number of active overlays
   */
  getOverlayCount(): number {
    return this.overlays.size;
  }

  /**
   * Get overlay by window ID
   */
  getOverlay(windowId: number): OverlayWindow | undefined {
    return this.overlays.get(windowId);
  }
}

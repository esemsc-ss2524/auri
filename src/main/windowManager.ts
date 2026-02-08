import { BrowserWindow, screen, ipcMain } from 'electron';
import path from 'path';

// Determine if we're in development mode
const isDev = process.env.NODE_ENV === 'development' || !require('electron').app.isPackaged;

// Shared minimum window size for managed windows.
const MIN_WINDOW_WIDTH = 280;
const MIN_WINDOW_HEIGHT = 200;

const isFiniteNumber = (value: unknown): value is number => {
  return typeof value === 'number' && Number.isFinite(value);
};

const clamp = (value: number, min: number, max: number): number => {
  return Math.min(Math.max(value, min), max);
};

// Window types supported by Auri
export type WindowType = 'overlay' | 'chat' | 'map' | 'ui' | 'debug';

export interface ManagedWindow {
  id: number;
  type: WindowType;
  window: BrowserWindow;
  parentId?: number;
  screenshotPath?: string;
  data?: unknown;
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

// Default sizes for different window types
const WINDOW_DEFAULTS: Record<WindowType, { width: number; height: number }> = {
  overlay: { width: 720, height: 480 },
  chat: { width: 320, height: 500 },
  map: { width: 500, height: 400 },
  ui: { width: 640, height: 480 },
  debug: { width: 400, height: 300 },
};

/**
 * Shared state that can be synced across windows
 */
export interface SharedState {
  analysis?: unknown;
  screenshotPath?: string;
  [key: string]: unknown;
}

/**
 * Enhanced window manager supporting multiple window types,
 * parent-child relationships, and inter-window communication.
 */
export class WindowManager {
  private windows: Map<number, ManagedWindow> = new Map();
  private options: Required<WindowManagerOptions>;
  private preloadPath: string;
  private sharedState: SharedState = {};
  private overlayInitPending: Set<number> = new Set();

  private clampPinnedResizeBounds(
    currentBounds: Electron.Rectangle,
    targetSize: { width: number; height: number },
    workArea: Electron.Rectangle
  ): Electron.Rectangle {
    // Pins the window's current top-left corner and clamps the size.
    // If the window has been moved off-screen, we first clamp the anchor back into the
    // display work area so subsequent resizes keep the window reachable.
    if (workArea.width <= 0 || workArea.height <= 0) {
      return currentBounds;
    }
    const maxAnchorX = workArea.x + Math.max(0, workArea.width - MIN_WINDOW_WIDTH);
    const maxAnchorY = workArea.y + Math.max(0, workArea.height - MIN_WINDOW_HEIGHT);

    const anchorX = clamp(currentBounds.x, workArea.x, maxAnchorX);
    const anchorY = clamp(currentBounds.y, workArea.y, maxAnchorY);

    const maxWidthFromAnchor = Math.max(1, workArea.x + workArea.width - anchorX);
    const maxHeightFromAnchor = Math.max(1, workArea.y + workArea.height - anchorY);

    // If the work area is smaller than our preferred minimum, shrink the minimum so we
    // still fit on-screen.
    const minWidth = Math.min(MIN_WINDOW_WIDTH, maxWidthFromAnchor);
    const minHeight = Math.min(MIN_WINDOW_HEIGHT, maxHeightFromAnchor);

    const width = clamp(Math.round(targetSize.width), minWidth, maxWidthFromAnchor);
    const height = clamp(Math.round(targetSize.height), minHeight, maxHeightFromAnchor);

    return {
      x: anchorX,
      y: anchorY,
      width,
      height,
    };
  }

  private resizePinnedToWorkArea(browserWindow: BrowserWindow, width: number, height: number): void {
    const currentBounds = browserWindow.getBounds();
    // Electron chooses a display based on intersection with the current bounds.
    const display = screen.getDisplayMatching(currentBounds);
    const nextBounds = this.clampPinnedResizeBounds(currentBounds, { width, height }, display.workArea);

    if (
      nextBounds.x === currentBounds.x
      && nextBounds.y === currentBounds.y
      && nextBounds.width === currentBounds.width
      && nextBounds.height === currentBounds.height
    ) {
      return;
    }

    // Auto-resizes can happen frequently (chat toggles, ResizeObserver callbacks). Disabling
    // animation reduces visible jank and intermediate resize events.
    browserWindow.setBounds(nextBounds, /* animate */ false);
  }

  private parseResizeInput(input: unknown): { width: number; height: number } | null {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return null;

    // Treat IPC payloads as untrusted and avoid inherited/prototype-polluted values or
    // accessor-based side effects.
    if (!Object.prototype.hasOwnProperty.call(input, 'width')) return null;
    if (!Object.prototype.hasOwnProperty.call(input, 'height')) return null;

    const widthDesc = Object.getOwnPropertyDescriptor(input, 'width');
    const heightDesc = Object.getOwnPropertyDescriptor(input, 'height');
    if (!widthDesc || !heightDesc) return null;
    if (typeof widthDesc.get === 'function' || typeof widthDesc.set === 'function') return null;
    if (typeof heightDesc.get === 'function' || typeof heightDesc.set === 'function') return null;

    const width = widthDesc.value;
    const height = heightDesc.value;
    if (!isFiniteNumber(width) || !isFiniteNumber(height)) return null;

    const roundedWidth = Math.round(width);
    const roundedHeight = Math.round(height);
    if (roundedWidth <= 0 || roundedHeight <= 0) return null;

    return { width: roundedWidth, height: roundedHeight };
  }

  constructor(preloadPath: string, options: WindowManagerOptions = {}) {
    this.preloadPath = preloadPath;
    this.options = {
      maxOverlays: options.maxOverlays ?? 3,
      defaultWidth: options.defaultWidth ?? 720,
      defaultHeight: options.defaultHeight ?? 480,
    };

    // Setup IPC handlers for window management
    this.setupIPC();
  }

  /**
   * Setup IPC handlers for window operations
   */
  private setupIPC(): void {
    // Spawn a new window from renderer
    ipcMain.handle('window:spawn', async (event, { type, data }: { type: WindowType; data?: unknown }) => {
      const parentWindow = BrowserWindow.fromWebContents(event.sender);
      if (!parentWindow) {
        return { success: false, error: 'No parent window found' };
      }

      try {
        const child = this.spawnChildWindow(parentWindow.id, type, data);
        return { success: true, windowId: child.id, data: { windowId: child.id } };
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : 'Failed to spawn window' };
      }
    });

    // Send message to another window
    ipcMain.on('window:sendTo', (event, { targetId, channel, data }: { targetId: number; channel: string; data: unknown }) => {
      this.sendTo(targetId, channel, data);
    });

    // Broadcast to all windows
    ipcMain.on('window:broadcast', (event, { channel, data }: { channel: string; data: unknown }) => {
      const senderId = BrowserWindow.fromWebContents(event.sender)?.id;
      this.broadcast(channel, data, senderId);
    });

    // Update shared state
    ipcMain.on('state:update', (event, partialState: Partial<SharedState>) => {
      this.updateSharedState(partialState);
    });

    // Get shared state
    ipcMain.handle('state:get', () => {
      return this.sharedState;
    });

    // Get window info
    ipcMain.handle('window:getInfo', (event) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      if (!window) return null;

      const managed = this.windows.get(window.id);
      if (!managed) return null;

      return {
        id: managed.id,
        type: managed.type,
        parentId: managed.parentId,
        data: managed.data,
      };
    });

    ipcMain.on('window:rendererReady', (event) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      if (!window) return;
      this.handleRendererReady(window.id);
    });

    // Close window
    ipcMain.on('window:close', (event, windowId?: number) => {
      const targetId = windowId ?? BrowserWindow.fromWebContents(event.sender)?.id;
      if (targetId) {
        this.closeWindow(targetId);
      }
    });

    // Resize window
    ipcMain.on('window:resize', (event, input: unknown) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      if (!window || window.isDestroyed()) return;

      const parsed = this.parseResizeInput(input);
      if (!parsed) return;

      window.setSize(parsed.width, parsed.height);
    });

    ipcMain.on('window:autoResize', (event, input: unknown) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      if (!window || window.isDestroyed()) return;

      const parsed = this.parseResizeInput(input);
      if (!parsed) return;

      this.resizePinnedToWorkArea(window, parsed.width, parsed.height);
    });
  }

  private handleRendererReady(windowId: number): void {
    const managed = this.windows.get(windowId);
    if (!managed || managed.window.isDestroyed()) return;

    if (managed.type !== 'overlay') return;
    if (!managed.screenshotPath) return;

    const sendOverlayInit = () => {
      if (managed.window.isDestroyed()) return;

      managed.window.webContents.send('screenshot:new', {
        path: managed.screenshotPath,
        timestamp: Date.now(),
      });

      managed.window.webContents.send('window:init', {
        type: 'overlay',
        id: managed.window.id,
        data: { screenshotPath: managed.screenshotPath },
      });
    };

    if (managed.window.webContents.isLoading()) {
      if (managed.window.isDestroyed()) return;
      if (this.overlayInitPending.has(windowId)) return;
      this.overlayInitPending.add(windowId);

      managed.window.webContents.once('did-finish-load', () => {
        this.overlayInitPending.delete(windowId);
        sendOverlayInit();
      });
      return;
    }

    sendOverlayInit();
  }

  /**
   * Create the main overlay window for a screenshot
   */
  createOverlay(screenshotPath: string): BrowserWindow {
    // Enforce max overlays limit - close oldest if at limit
    const overlays = this.getWindowsByType('overlay');
    if (overlays.length >= this.options.maxOverlays) {
      const oldest = overlays.sort((a, b) => a.createdAt - b.createdAt)[0];
      if (oldest) {
        console.log(`Max overlays reached, closing oldest: ${oldest.id}`);
        this.closeWindow(oldest.id);
      }
    }

    // Get cursor position for window placement
    const cursorPoint = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursorPoint);

    // Calculate position
    const { defaultWidth, defaultHeight } = this.options;
    const offsetX = 20;
    const offsetY = 20;
    const padding = 20;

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
      resizable: true,
      skipTaskbar: true,
      hasShadow: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: this.preloadPath,
      },
    });

    // Track the window early so renderer-ready signals can be handled immediately.
    const managed: ManagedWindow = {
      id: window.id,
      type: 'overlay',
      window,
      screenshotPath,
      createdAt: Date.now(),
    };
    this.windows.set(window.id, managed);

    // Load the renderer
    const loadPromise = isDev
      ? window.loadURL('http://localhost:5173')
      : window.loadFile(path.join(__dirname, '../../renderer/index.html'));
    void loadPromise.catch((error) => {
      console.error('Failed to load overlay renderer:', error);
      this.windows.delete(window.id);
      this.overlayInitPending.delete(window.id);
      if (!window.isDestroyed()) {
        window.close();
      }
    });

    // Keyboard shortcuts
    window.webContents.on('before-input-event', (_event, input) => {
      if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
        window.webContents.toggleDevTools();
      }
      if (input.key === 'Escape') {
        this.closeWindow(window.id);
      }
    });

    // Clean up when window is closed
    window.on('closed', () => {
      this.windows.delete(window.id);
      this.overlayInitPending.delete(window.id);
      // Also close any child windows
      this.closeChildWindows(window.id);
      console.log(`Window ${window.id} closed, ${this.windows.size} remaining`);
    });

    // Update shared state
    this.updateSharedState({ screenshotPath });

    console.log(`Created overlay ${window.id} at (${x}, ${y}) for: ${screenshotPath}`);
    return window;
  }

  /**
   * Spawn a child window linked to a parent
   */
  spawnChildWindow(parentId: number, type: WindowType, data?: unknown): BrowserWindow {
    const parent = this.windows.get(parentId);
    if (!parent) {
      throw new Error('Parent window not found');
    }

    const defaults = WINDOW_DEFAULTS[type];
    const parentBounds = parent.window.getBounds();

    const display = screen.getDisplayMatching(parentBounds);
    const padding = 20;

    // Position child window next to parent.
    // Clamp to screen bounds to avoid creating windows off-screen.
    let x = parentBounds.x + parentBounds.width + 10;
    let y = parentBounds.y;

    const maxX = display.bounds.x + display.bounds.width - defaults.width - padding;
    const maxY = display.bounds.y + display.bounds.height - defaults.height - padding;

    if (x > maxX) {
      x = parentBounds.x - defaults.width - 10;
    }

    x = Math.max(display.bounds.x + padding, Math.min(x, maxX));
    y = Math.max(display.bounds.y + padding, Math.min(y, maxY));

    const window = new BrowserWindow({
      width: defaults.width,
      height: defaults.height,
      x,
      y,
      frame: type === 'debug', // Debug window gets a frame
      transparent: type !== 'debug',
      alwaysOnTop: true,
      resizable: true,
      skipTaskbar: true,
      hasShadow: true,
      parent: parent.window,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: this.preloadPath,
      },
    });

    // Load with route based on type
    const route = this.getRouteForType(type);
    if (isDev) {
      window.loadURL(`http://localhost:5173${route}`);
    } else {
      window.loadFile(path.join(__dirname, '../../renderer/index.html'), { hash: route });
    }

    // Send init data when loaded
    window.webContents.on('did-finish-load', () => {
      window.webContents.send('window:init', {
        type,
        id: window.id,
        parentId,
        data,
        sharedState: this.sharedState,
      });
    });

    // Track the window
    const managed: ManagedWindow = {
      id: window.id,
      type,
      window,
      parentId,
      data,
      createdAt: Date.now(),
    };
    this.windows.set(window.id, managed);

    // Keyboard shortcuts
    window.webContents.on('before-input-event', (_event, input) => {
      if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
        window.webContents.toggleDevTools();
      }
      if (input.key === 'Escape') {
        this.closeWindow(window.id);
      }
    });

    // Clean up
    window.on('closed', () => {
      this.windows.delete(window.id);
      console.log(`Child window ${window.id} closed`);
    });

    console.log(`Spawned ${type} window ${window.id} as child of ${parentId}`);

    if (type === 'ui' && data && typeof data === 'object') {
      const instruction = (data as { instruction?: unknown }).instruction;
      if (typeof instruction === 'string' && instruction.trim()) {
        const compact = instruction.replace(/\s+/g, ' ').trim();
        console.log(`UI window ${window.id} instruction: ${compact.slice(0, 500)}`);
      }
    }

    return window;
  }

  /**
   * Get route for window type (used for hash-based routing)
   */
  private getRouteForType(type: WindowType): string {
    switch (type) {
      case 'chat':
        return '#/chat';
      case 'map':
        return '#/map';
      case 'ui':
        return '#/ui';
      case 'debug':
        return '#/debug';
      default:
        return '';
    }
  }

  /**
   * Close a window by ID
   */
  closeWindow(windowId: number): void {
    const managed = this.windows.get(windowId);
    if (managed && !managed.window.isDestroyed()) {
      managed.window.close();
    }
  }

  /**
   * Close all child windows of a parent
   */
  private closeChildWindows(parentId: number): void {
    for (const managed of this.windows.values()) {
      if (managed.parentId === parentId && !managed.window.isDestroyed()) {
        managed.window.close();
      }
    }
  }

  /**
   * Close all windows
   */
  closeAll(): void {
    for (const managed of this.windows.values()) {
      if (!managed.window.isDestroyed()) {
        managed.window.close();
      }
    }
    this.windows.clear();
  }

  /**
   * Get windows by type
   */
  getWindowsByType(type: WindowType): ManagedWindow[] {
    return Array.from(this.windows.values()).filter(w => w.type === type);
  }

  /**
   * Broadcast message to all windows (optionally excluding sender)
   */
  broadcast(channel: string, data: unknown, excludeId?: number): void {
    for (const managed of this.windows.values()) {
      if (managed.id !== excludeId && !managed.window.isDestroyed()) {
        managed.window.webContents.send(channel, data);
      }
    }
  }

  /**
   * Send message to a specific window
   */
  sendTo(windowId: number, channel: string, data: unknown): void {
    const managed = this.windows.get(windowId);
    if (managed && !managed.window.isDestroyed()) {
      managed.window.webContents.send(channel, data);
    }
  }

  /**
   * Update shared state and broadcast to all windows
   */
  updateSharedState(partial: Partial<SharedState>): void {
    this.sharedState = { ...this.sharedState, ...partial };
    this.broadcast('state:update', this.sharedState);
  }

  /**
   * Get shared state
   */
  getSharedState(): SharedState {
    return { ...this.sharedState };
  }

  /**
   * Get number of windows
   */
  getWindowCount(): number {
    return this.windows.size;
  }

  /**
   * Get window by ID
   */
  getWindow(windowId: number): ManagedWindow | undefined {
    return this.windows.get(windowId);
  }

  // Legacy methods for compatibility
  getOverlayCount(): number {
    return this.getWindowsByType('overlay').length;
  }

  getOverlay(windowId: number): ManagedWindow | undefined {
    const managed = this.windows.get(windowId);
    return managed?.type === 'overlay' ? managed : undefined;
  }

  closeOverlay(windowId: number): void {
    this.closeWindow(windowId);
  }
}

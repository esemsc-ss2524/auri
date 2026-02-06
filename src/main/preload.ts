import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';
import type { ScreenshotData, IPCResponse, AnalysisResult, AuriAPI, WindowInfo, WindowType } from '../shared/types';

const auriAPI: AuriAPI = {
  // Screenshot events - listen for new screenshots
  onScreenshot: (callback: (data: ScreenshotData) => void) => {
    const handler = (_event: IpcRendererEvent, data: ScreenshotData) => {
      callback(data);
    };
    ipcRenderer.on('screenshot:new', handler);
    return () => {
      ipcRenderer.removeListener('screenshot:new', handler);
    };
  },

  // Overlay control - request window closure
  closeOverlay: () => {
    ipcRenderer.send('overlay:close');
  },

  // Overlay control - request window resize
  resizeOverlay: (width: number, height: number) => {
    ipcRenderer.send('overlay:resize', { width, height });
  },

  // LLM operations - analyze screenshot
  analyzeScreenshot: (path: string): Promise<IPCResponse<AnalysisResult>> => {
    return ipcRenderer.invoke('llm:analyze', path);
  },

  // Action execution - execute an action
  executeAction: (type: string, payload: unknown): Promise<IPCResponse> => {
    return ipcRenderer.invoke('action:execute', { type, payload });
  },

  // App info - get version
  getVersion: (): Promise<string> => {
    return ipcRenderer.invoke('app:version');
  },

  // Window management APIs
  window: {
    // Spawn a new child window
    spawn: (type: WindowType, data?: unknown): Promise<IPCResponse<{ windowId: number }>> => {
      return ipcRenderer.invoke('window:spawn', { type, data });
    },

    // Close current or specific window
    close: (windowId?: number) => {
      ipcRenderer.send('window:close', windowId);
    },

    // Resize current window
    resize: (width: number, height: number) => {
      ipcRenderer.send('window:resize', { width, height });
    },

    // Auto resize current window (main clamps + pins)
    autoResize: (width: number, height: number) => {
      ipcRenderer.send('window:autoResize', { width, height });
    },

    // Get info about current window
    getInfo: (): Promise<WindowInfo | null> => {
      return ipcRenderer.invoke('window:getInfo');
    },

    // Signal that the renderer has mounted and registered IPC handlers
    rendererReady: () => {
      ipcRenderer.send('window:rendererReady');
    },

    // Send message to a specific window
    sendTo: (targetId: number, channel: string, data: unknown) => {
      ipcRenderer.send('window:sendTo', { targetId, channel, data });
    },

    // Broadcast message to all windows
    broadcast: (channel: string, data: unknown) => {
      ipcRenderer.send('window:broadcast', { channel, data });
    },

    // Listen for messages from other windows
    onMessage: (channel: string, callback: (data: unknown) => void) => {
      const handler = (_event: IpcRendererEvent, data: unknown) => {
        callback(data);
      };
      ipcRenderer.on(channel, handler);
      return () => {
        ipcRenderer.removeListener(channel, handler);
      };
    },

    // Listen for window init
    onInit: (callback: (info: WindowInfo) => void) => {
      const handler = (_event: IpcRendererEvent, info: WindowInfo) => {
        callback(info);
      };
      ipcRenderer.on('window:init', handler);
      return () => {
        ipcRenderer.removeListener('window:init', handler);
      };
    },
  },

  // Shared state management
  state: {
    // Get current shared state
    get: (): Promise<Record<string, unknown>> => {
      return ipcRenderer.invoke('state:get');
    },

    // Update shared state (broadcasts to all windows)
    update: (partial: Record<string, unknown>) => {
      ipcRenderer.send('state:update', partial);
    },

    // Subscribe to state updates
    onUpdate: (callback: (state: Record<string, unknown>) => void) => {
      const handler = (_event: IpcRendererEvent, state: Record<string, unknown>) => {
        callback(state);
      };
      ipcRenderer.on('state:update', handler);
      return () => {
        ipcRenderer.removeListener('state:update', handler);
      };
    },
  },

  // Maps / journey planning
  maps: {
    geocode: (
      query: string,
      options?: { requestKey?: string }
    ): Promise<IPCResponse<{ lat: number; lng: number; displayName: string } | null>> => {
      return ipcRenderer.invoke('maps:geocode', { query, requestKey: options?.requestKey });
    },

    route: (params: {
      origin: { lat: number; lng: number };
      destination: { lat: number; lng: number };
      mode: 'driving' | 'transit' | 'walking';
      requestKey?: string;
    }): Promise<IPCResponse<{ distanceMeters: number; durationSeconds: number; profileUsed: 'driving' | 'walking'; geometry: { type: 'LineString'; coordinates: Array<[number, number]> } }>> => {
      return ipcRenderer.invoke('maps:route', params);
    },
  },
};

// Expose the API to the renderer process
contextBridge.exposeInMainWorld('auriAPI', auriAPI);

// Expose Tambo API key from environment
const tamboApiKey = process.env.TAMBO_API_KEY || '';
contextBridge.exposeInMainWorld('__TAMBO_API_KEY__', tamboApiKey);

console.log('Auri preload script loaded');
console.log('Tambo API key:', tamboApiKey ? 'configured' : 'not set');

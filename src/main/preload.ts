import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';
import type { ScreenshotData, IPCResponse, AnalysisResult, AuriAPI, TamboLocalStatus } from '../shared/types';

const auriAPI: AuriAPI = {
  // Screenshot events - listen for new screenshots
  onScreenshot: (callback: (data: ScreenshotData) => void) => {
    const handler = (_event: IpcRendererEvent, data: ScreenshotData) => {
      callback(data);
    };
    ipcRenderer.on('screenshot:new', handler);
    // Return cleanup function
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

  // Tambo local management
  tambo: {
    // Get current status
    getStatus: (): Promise<TamboLocalStatus> => {
      return ipcRenderer.invoke('tambo:status');
    },

    // Start local Tambo
    start: (): Promise<IPCResponse> => {
      return ipcRenderer.invoke('tambo:start');
    },

    // Stop local Tambo
    stop: (): Promise<IPCResponse> => {
      return ipcRenderer.invoke('tambo:stop');
    },

    // Get recent logs
    getLogs: (): Promise<string[]> => {
      return ipcRenderer.invoke('tambo:logs');
    },

    // Check if local Tambo is enabled
    isLocalEnabled: (): Promise<boolean> => {
      return ipcRenderer.invoke('tambo:isLocalEnabled');
    },

    // Subscribe to status changes
    onStatusChange: (callback: (status: TamboLocalStatus) => void) => {
      const handler = (_event: IpcRendererEvent, status: TamboLocalStatus) => {
        callback(status);
      };
      ipcRenderer.on('tambo:statusChange', handler);
      return () => {
        ipcRenderer.removeListener('tambo:statusChange', handler);
      };
    },

    // Subscribe to logs
    onLog: (callback: (log: string) => void) => {
      const handler = (_event: IpcRendererEvent, log: string) => {
        callback(log);
      };
      ipcRenderer.on('tambo:log', handler);
      return () => {
        ipcRenderer.removeListener('tambo:log', handler);
      };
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

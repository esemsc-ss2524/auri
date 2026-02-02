import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';
import type { ScreenshotData, IPCResponse, AnalysisResult, AuriAPI } from '../shared/types';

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
};

// Expose the API to the renderer process
contextBridge.exposeInMainWorld('auriAPI', auriAPI);

console.log('Auri preload script loaded');

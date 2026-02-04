// Screenshot data passed between main and renderer
export interface ScreenshotData {
  path: string;
  timestamp: number;
  dimensions?: {
    width: number;
    height: number;
  };
}

// LLM analysis result
export interface AnalysisResult {
  classification: {
    type: 'event' | 'checklist' | 'receipt' | 'note' | 'unknown';
    confidence: number;
  };
  component: string;
  props: Record<string, unknown>;
  suggestedActions: Action[];
  /** Natural language message describing the analysis - used as initial Tambo message */
  message: string;
}

// Action definition
export interface Action {
  id: string;
  label: string;
  type: 'primary' | 'secondary';
}

// IPC response wrapper
export interface IPCResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

// Overlay window state
export type OverlayStatus =
  | 'loading'
  | 'analyzing'
  | 'ready'
  | 'executing'
  | 'success'
  | 'error';

// Tambo local service status
export interface TamboLocalStatus {
  running: boolean;
  ready: boolean;
  apiUrl: string | null;
  error: string | null;
}

// Tambo local management API
export interface TamboAPI {
  getStatus: () => Promise<TamboLocalStatus>;
  start: () => Promise<IPCResponse>;
  stop: () => Promise<IPCResponse>;
  getLogs: () => Promise<string[]>;
  isLocalEnabled: () => Promise<boolean>;
  onStatusChange: (callback: (status: TamboLocalStatus) => void) => () => void;
  onLog: (callback: (log: string) => void) => () => void;
}

// Auri API exposed to renderer via preload
export interface AuriAPI {
  onScreenshot: (callback: (data: ScreenshotData) => void) => () => void;
  closeOverlay: () => void;
  resizeOverlay: (width: number, height: number) => void;
  analyzeScreenshot: (path: string) => Promise<IPCResponse<AnalysisResult>>;
  executeAction: (type: string, payload: unknown) => Promise<IPCResponse>;
  getVersion: () => Promise<string>;
  tambo: TamboAPI;
}

// Extend Window interface for TypeScript
declare global {
  interface Window {
    auriAPI: AuriAPI;
  }
}

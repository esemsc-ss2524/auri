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
    type:
      | 'event'
      | 'checklist'
      | 'receipt'
      | 'note'
      | 'meme'
      | 'book'
      | 'math'
      | 'recipe'
      | 'product'
      | 'social-post'
      | 'qr-code'
      | 'handwriting'
      | 'unknown';
    confidence: number;
  };
  component: string;
  props: Record<string, unknown>;
  suggestedActions: Action[];
  /** Optional set of related follow-up tasks to show as "Next steps" buttons. */
  nextSteps?: NextStep[];
  /** Natural language message describing the analysis - used as initial Tambo message */
  message: string;
}

// Action definition
export interface Action {
  id: string;
  label: string;
  type: 'primary' | 'secondary';
}

export type NextStep =
  | {
      id: string;
      label: string;
      kind: 'action';
      actionId:
        | 'calendar:create'
        | 'tasks:create'
        | 'expense:log'
        | 'flashcards:export'
        | 'maps:open'
        | 'file:save'
        | 'reading-list:add'
        | 'recipe-book:add'
        | 'wishlist:add'
        | 'bookmark:save'
        | 'url:open'
        | 'url:expand'
        | 'scan:verify'
        | 'copy'
        | 'search';
      payload?: unknown;
    }
  | {
      id: string;
      label: string;
      kind: 'ui';
      uiType: 'map';
      data: {
        destination: string;
        destinationCoords?: LatLng;
        eventTitle?: string;
        eventDate?: string;
        eventTime?: string;
      };
    }
  | {
      id: string;
      label: string;
      kind: 'ui';
      uiType: 'tambo';
      title?: string;
      instruction: string;
    };

// IPC response wrapper
export interface IPCResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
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

// Window types supported by Auri
export type WindowType = 'overlay' | 'chat' | 'map' | 'ui' | 'debug';

export interface UIWindowData {
  title?: string;
  instruction: string;
  seedAnalysis?: AnalysisResult;
  screenshotPath?: string;
}

// Window info passed to renderer
export interface WindowInfo {
  id: number;
  type: WindowType;
  parentId?: number;
  data?: unknown;
  sharedState?: Record<string, unknown>;
}

// Window management API
export interface WindowAPI {
  spawn: (type: WindowType, data?: unknown) => Promise<IPCResponse<{ windowId: number }>>;
  close: (windowId?: number) => void;
  /**
   * @deprecated Prefer `autoResize` for layout-driven changes.
   * Low-level resize that sets the window size directly.
   * Prefer `autoResize` for layout-driven changes.
   * Does not clamp to the display work area.
   */
  resize: (width: number, height: number) => void;
  /**
   * Resize the current window while keeping it within the active display work area.
   * Intended for renderer-driven "auto" resizing.
   * Prefer this over `resize` for layout-driven changes.
   *
   * The main process may clamp the requested size to reasonable minimums and the
   * available work area, and may adjust the window position to keep it reachable.
   */
  autoResize: (width: number, height: number) => void;
  getInfo: () => Promise<WindowInfo | null>;
  /**
   * Fire-and-forget signal to the main process that this window has mounted and is ready
   * to receive IPC.
   * No response is sent.
   */
  rendererReady: () => void;
  sendTo: (targetId: number, channel: string, data: unknown) => void;
  broadcast: (channel: string, data: unknown) => void;
  onMessage: (channel: string, callback: (data: unknown) => void) => () => void;
  onInit: (callback: (info: WindowInfo) => void) => () => void;
}

// Maps / journey planning
export interface LatLng {
  lat: number;
  lng: number;
}

export interface GeocodeResult {
  lat: number;
  lng: number;
  displayName: string;
}

export interface RouteResult {
  distanceMeters: number;
  durationSeconds: number;
  profileUsed: 'driving' | 'walking';
  geometry: {
    type: 'LineString';
    coordinates: Array<[number, number]>; // [lng, lat]
  };
}

export type RouteMode = 'driving' | 'transit' | 'walking';

export interface MapsAPI {
  /**
   * Optional key used to correlate and cancel in-flight geocoding requests.
   * If a new geocode request is made with the same `requestKey`, the previous one is aborted.
   */
  geocode: (
    query: string,
    options?: { requestKey?: string }
  ) => Promise<IPCResponse<GeocodeResult | null>>;

  /**
   * Optional key used to correlate and cancel in-flight requests.
   * If a new route request is made with the same `requestKey`, the previous one is aborted.
   */
  route: (params: {
    origin: LatLng;
    destination: LatLng;
    mode: RouteMode;
    requestKey?: string;
  }) => Promise<IPCResponse<RouteResult>>;
}

// Shared state management API
export interface StateAPI {
  get: () => Promise<Record<string, unknown>>;
  update: (partial: Record<string, unknown>) => void;
  onUpdate: (callback: (state: Record<string, unknown>) => void) => () => void;
}

// Auri API exposed to renderer via preload
export interface AuriAPI {
  onScreenshot: (callback: (data: ScreenshotData) => void) => () => void;
  closeOverlay: () => void;
  resizeOverlay: (width: number, height: number) => void;
  analyzeScreenshot: (path: string) => Promise<IPCResponse<AnalysisResult>>;
  executeAction: (type: string, payload: unknown) => Promise<IPCResponse>;
  getVersion: () => Promise<string>;
  window: WindowAPI;
  state: StateAPI;
  maps?: MapsAPI;
}

// Extend Window interface for TypeScript
declare global {
  interface Window {
    auriAPI: AuriAPI;
  }
}

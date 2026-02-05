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
  /** Optional set of related follow-up tasks to show as "Next steps" buttons. */
  nextSteps?: NextStep[];
  /** Natural language message describing the analysis - used as initial Tambo message */
  message: string;
  /** Next steps the user can take - actions run in place, UI spawns new windows */
  nextSteps?: NextStep[];
}

// Next step types - deterministic routing
export type NextStep = ActionNextStep | UINextStep;

export interface ActionNextStep {
  kind: 'action';
  actionType: string; // e.g., 'calendar:create', 'tasks:create', 'expense:log'
  label: string;
  payload: Record<string, unknown>;
  primary?: boolean;
}

/**
 * Predefined UI types - complex UIs that need their own specialized implementation
 * New predefined UIs can be added here as the app grows
 */
export type PredefinedUIType = 'journey-planner'; // Add more as needed: 'calendar-view', 'email-composer', etc.

export interface UINextStep {
  kind: 'ui';
  /**
   * UI type determines how the window is rendered:
   * - Predefined types (like 'journey-planner'): Spawn specialized window with custom implementation
   * - 'generative': Spawn a Tambo window where AI generates/composes the UI from primitives
   */
  uiType: PredefinedUIType | 'generative';
  label: string;
  /** Data passed to the UI window */
  data: Record<string, unknown>;
  primary?: boolean;
}

// Capability manifest - what Auri can do (used for LLM planning)
export interface CapabilityManifest {
  actions: ActionCapability[];
  uiTypes: UICapability[];
  components: ComponentCapability[];
}

export interface ActionCapability {
  type: string;
  description: string;
  payloadSchema: Record<string, unknown>;
}

export interface UICapability {
  type: 'map' | 'tambo';
  description: string;
  dataSchema: Record<string, unknown>;
}

export interface ComponentCapability {
  name: string;
  description: string;
  propsSchema: Record<string, unknown>;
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
  resize: (width: number, height: number) => void;
  getInfo: () => Promise<WindowInfo | null>;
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

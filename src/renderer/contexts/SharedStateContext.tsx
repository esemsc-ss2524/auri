import { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from 'react';
import type { WindowInfo, WindowType } from '../../shared/types';

/**
 * Shared state that can be synced across windows
 */
export interface SharedState {
  screenshotPath?: string;
  analysis?: unknown;
  activeWindowId?: number;
  [key: string]: unknown;
}

/**
 * Window context info
 */
export interface WindowContext {
  windowInfo: WindowInfo | null;
  isReady: boolean;
}

interface SharedStateContextValue {
  /** Current shared state */
  state: SharedState;
  /** Update shared state (broadcasts to all windows) */
  updateState: (partial: Partial<SharedState>) => void;
  /** Current window info */
  windowContext: WindowContext;
  /** Spawn a new child window */
  spawnWindow: (type: WindowType, data?: unknown) => Promise<number | null>;
  /** Send message to a specific window */
  sendToWindow: (windowId: number, channel: string, data: unknown) => void;
  /** Broadcast message to all windows */
  broadcast: (channel: string, data: unknown) => void;
}

const SharedStateContext = createContext<SharedStateContextValue | null>(null);

export function SharedStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SharedState>({});
  const activeWindowIdRef = useRef<number | undefined>(undefined);
  const [windowContext, setWindowContext] = useState<WindowContext>({
    windowInfo: null,
    isReady: false,
  });

  // Initialize window context and load initial state
  useEffect(() => {
    if (!window.auriAPI?.window || !window.auriAPI?.state) {
      console.warn('Window/State APIs not available');
      setWindowContext({ windowInfo: null, isReady: true });
      return;
    }

    // Get initial state
    window.auriAPI.state.get().then((initialState) => {
      const sharedState = initialState as SharedState;
      activeWindowIdRef.current = sharedState.activeWindowId;
      setState(sharedState);
    });

    // Get window info
    window.auriAPI.window.getInfo().then((info) => {
      setWindowContext({ windowInfo: info, isReady: true });
    });

    // Listen for window init (for child windows)
    const unsubInit = window.auriAPI.window.onInit((info) => {
      setWindowContext({ windowInfo: info, isReady: true });
      if (info.sharedState) {
        const sharedState = info.sharedState as SharedState;
        activeWindowIdRef.current = sharedState.activeWindowId;
        setState(sharedState);
      }
    });

    // Listen for state updates from other windows
    const unsubState = window.auriAPI.state.onUpdate((newState) => {
      const sharedState = newState as SharedState;
      activeWindowIdRef.current = sharedState.activeWindowId;
      setState(sharedState);
    });

    return () => {
      unsubInit();
      unsubState();
    };
  }, []);

  // Update state and broadcast to other windows
  const updateState = useCallback((partial: Partial<SharedState>) => {
    setState((prev) => ({ ...prev, ...partial }));
    if (Object.prototype.hasOwnProperty.call(partial, 'activeWindowId')) {
      activeWindowIdRef.current = partial.activeWindowId;
    }
    window.auriAPI?.state?.update(partial);
  }, []);

  // Publish focus changes so other windows can collapse their chat UIs.
  useEffect(() => {
    const windowId = windowContext.windowInfo?.id;
    if (!windowId) return;

    let deactivateTimeout: number | undefined;

    const onFocus = () => {
      if (deactivateTimeout) {
        window.clearTimeout(deactivateTimeout);
        deactivateTimeout = undefined;
      }
      updateState({ activeWindowId: windowId });
    };

    const onDeactivate = () => {
      if (deactivateTimeout) {
        window.clearTimeout(deactivateTimeout);
      }

      // Defer clearing so a newly focused window has a chance to publish its focus
      // first, avoiding the blur event briefly overriding `activeWindowId`.
      deactivateTimeout = window.setTimeout(() => {
        deactivateTimeout = undefined;
        if (activeWindowIdRef.current !== windowId) return;
        updateState({ activeWindowId: undefined });
      }, 0);
    };

    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onDeactivate);
    if (typeof document !== 'undefined' && document.hasFocus()) {
      onFocus();
    }
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onDeactivate);
      if (deactivateTimeout) {
        window.clearTimeout(deactivateTimeout);
      }
    };
  }, [updateState, windowContext.windowInfo?.id]);

  // Spawn a new window
  const spawnWindow = useCallback(async (type: WindowType, data?: unknown): Promise<number | null> => {
    if (!window.auriAPI?.window) {
      console.error('Window API not available');
      return null;
    }

    const result = await window.auriAPI.window.spawn(type, data);
    if (result.success && result.data) {
      return result.data.windowId;
    }
    console.error('Failed to spawn window:', result.error);
    return null;
  }, []);

  // Send message to a specific window
  const sendToWindow = useCallback((windowId: number, channel: string, data: unknown) => {
    window.auriAPI?.window?.sendTo(windowId, channel, data);
  }, []);

  // Broadcast to all windows
  const broadcast = useCallback((channel: string, data: unknown) => {
    window.auriAPI?.window?.broadcast(channel, data);
  }, []);

  return (
    <SharedStateContext.Provider
      value={{
        state,
        updateState,
        windowContext,
        spawnWindow,
        sendToWindow,
        broadcast,
      }}
    >
      {children}
    </SharedStateContext.Provider>
  );
}

/**
 * Hook to access shared state and window management
 */
export function useSharedState(): SharedStateContextValue {
  const context = useContext(SharedStateContext);
  if (!context) {
    throw new Error('useSharedState must be used within SharedStateProvider');
  }
  return context;
}

/**
 * Hook to get current window info
 */
export function useWindowInfo(): WindowContext {
  const { windowContext } = useSharedState();
  return windowContext;
}

/**
 * Hook to listen for messages from other windows
 */
export function useWindowMessage(channel: string, callback: (data: unknown) => void) {
  useEffect(() => {
    if (!window.auriAPI?.window) return;

    const unsub = window.auriAPI.window.onMessage(channel, callback);
    return unsub;
  }, [channel, callback]);
}

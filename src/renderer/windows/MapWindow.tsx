import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigation, X } from 'lucide-react';
import { JourneyPlanner } from '../components/domain/JourneyPlanner';
import { KeyboardShortcuts } from '../components/shared';
import { useSharedState } from '../contexts/SharedStateContext';
import type { IPCResponse, LatLng } from '../../shared/types';

interface JourneyWindowData {
  destination?: string;
  destinationCoords?: LatLng;
  eventTitle?: string;
  eventDate?: string;
  eventTime?: string;
}

// Avoid resize loops from tiny layout/rounding differences.
const AUTO_GROW_EPSILON_PX = 6;

export function MapWindow() {
  const { windowContext } = useSharedState();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const headerRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLElement | null>(null);
  const footerRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const maxDesiredHeightRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);

  const data = useMemo(() => {
    return (windowContext.windowInfo?.data as JourneyWindowData | undefined) || undefined;
  }, [windowContext.windowInfo?.data]);

  useEffect(() => {
    maxDesiredHeightRef.current = 0;
  }, [data?.destination, data?.eventDate, data?.eventTime, data?.eventTitle]);

  const scheduleAutoGrow = useCallback(() => {
    if (!window.auriAPI?.window?.autoResize) return;
    if (!windowContext.isReady) return;
    if (!data?.destination) return;

    if (rafIdRef.current) return;

    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = null;

      const headerHeight = headerRef.current?.offsetHeight ?? 0;
      const footerHeight = footerRef.current?.offsetHeight ?? 0;
      const bodyScrollHeight = bodyRef.current?.scrollHeight ?? 0;
      const desiredHeight = Math.ceil(headerHeight + footerHeight + bodyScrollHeight);

      if (!Number.isFinite(desiredHeight) || desiredHeight <= 0) return;

      const epsilonPx = AUTO_GROW_EPSILON_PX;
      // Grow-only: if the user later shrinks the window, we don't force it back larger
      // unless the content height grows beyond what we've seen before.
      const isNewMaxDesired = desiredHeight > maxDesiredHeightRef.current + epsilonPx;
      if (!isNewMaxDesired) return;
      if (desiredHeight <= window.innerHeight + epsilonPx) return;

      maxDesiredHeightRef.current = desiredHeight;
      window.auriAPI.window.autoResize(window.innerWidth, desiredHeight);
    });
  }, [data?.destination, windowContext.isReady]);

  useEffect(() => {
    const contentEl = contentRef.current;
    if (!contentEl) return;
    // Auto-resize is a progressive enhancement; if ResizeObserver isn't available,
    // we skip this and fall back to scrolling.
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => scheduleAutoGrow());
    observer.observe(contentEl);
    scheduleAutoGrow();

    return () => {
      observer.disconnect();
      if (rafIdRef.current) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [scheduleAutoGrow]);

  const handleClose = () => {
    window.auriAPI?.window?.close();
  };

  const handleAction = async (actionId: string, payload?: unknown) => {
    if (!window.auriAPI) return;

    setMessage(null);
    setError(null);

    try {
      const result: IPCResponse = await window.auriAPI.executeAction(actionId, payload);
      if (result.success) {
        const msg = result.message || (result.data as { message?: string })?.message || 'Done';
        setMessage(msg);
      } else {
        setError(result.error || 'Action failed');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    }
  };

  return (
    <div className="overlay-container">
      <header ref={headerRef} className="overlay-header">
        <div className="header-title">
          <Navigation className="logo" aria-hidden="true" />
          <span className="title">Journey</span>
        </div>
        <button className="close-button" onClick={handleClose} aria-label="Close" title="Close (Esc)">
          <X aria-hidden="true" />
        </button>
      </header>

      <main ref={bodyRef} className="overlay-body">
        <div ref={contentRef}>
          {!windowContext.isReady && (
            <div className="status-message">
              <div className="spinner" />
              <p>Loading...</p>
            </div>
          )}

          {windowContext.isReady && !data?.destination && (
            <div className="status-message">
              <p>No destination provided.</p>
            </div>
          )}

          {windowContext.isReady && data?.destination && (
            <JourneyPlanner
              destination={data.destination}
              destinationCoords={data.destinationCoords}
              eventTitle={data.eventTitle}
              eventDate={data.eventDate}
              eventTime={data.eventTime}
              onAction={handleAction}
            />
          )}

          {message && (
            <div className="journey-toast success">{message}</div>
          )}
          {error && (
            <div className="journey-toast error">{error}</div>
          )}
        </div>
      </main>

      <footer ref={footerRef} className="overlay-footer">
        <KeyboardShortcuts shortcuts={[{ keys: 'Esc', description: 'Close' }]} />
      </footer>
    </div>
  );
}

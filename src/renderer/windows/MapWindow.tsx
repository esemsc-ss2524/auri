import { useMemo, useState } from 'react';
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

export function MapWindow() {
  const { windowContext } = useSharedState();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const data = useMemo(() => {
    return (windowContext.windowInfo?.data as JourneyWindowData | undefined) || undefined;
  }, [windowContext.windowInfo?.data]);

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
      <header className="overlay-header">
        <div className="header-title">
          <Navigation className="logo" aria-hidden="true" />
          <span className="title">Journey</span>
        </div>
        <button className="close-button" onClick={handleClose} aria-label="Close" title="Close (Esc)">
          <X aria-hidden="true" />
        </button>
      </header>

      <main className="overlay-body">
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
      </main>

      <footer className="overlay-footer">
        <KeyboardShortcuts shortcuts={[{ keys: 'Esc', description: 'Close' }]} />
      </footer>
    </div>
  );
}

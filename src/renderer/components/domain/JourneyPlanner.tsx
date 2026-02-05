import { useEffect, useMemo, useState } from 'react';
import { ActionBar, MapEmbed } from '../shared';
import type { Action, LatLng, RouteMode, RouteResult } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

type TravelMode = RouteMode;

let journeyPlannerInstanceCounter = 0;

export interface JourneyPlannerProps {
  destination: string;
  destinationCoords?: LatLng;
  eventTitle?: string;
  eventDate?: string;
  eventTime?: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

function parseLatLng(value: string): LatLng | null {
  const match = value.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function formatDuration(seconds: number): string {
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} hr`;
  return `${hours} hr ${minutes} min`;
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km.toFixed(km >= 10 ? 0 : 1)} km`;
}

function formatDateForCalendar(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTimeForCalendar(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function parseEventDateTime(date?: string, time?: string): Date | null {
  const d = date?.trim();
  if (!d) return null;

  const tm = (time ?? '').trim();

  const dateMatch = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeMatch = tm ? tm.match(/^(\d{1,2}):(\d{2})$/) : null;

  if (!dateMatch) return null;
  if (tm && !timeMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);

  const hour = timeMatch ? Number(timeMatch[1]) : 0;
  const minute = timeMatch ? Number(timeMatch[2]) : 0;

  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    !Number.isFinite(hour) ||
    !Number.isFinite(minute) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  const dt = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (Number.isNaN(dt.getTime())) return null;
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day ||
    dt.getHours() !== hour ||
    dt.getMinutes() !== minute
  ) {
    return null;
  }
  return dt;
}

/**
* Journey planning component.
*
* - Geocodes destination and origin (if needed)
* - Fetches a route
* - Visualizes the route on a map
* - Can create a calendar entry for travel time
*/
export function JourneyPlanner({
  destination,
  destinationCoords,
  eventTitle,
  eventDate,
  eventTime,
  onAction,
}: JourneyPlannerProps) {
  const mapsAvailable = Boolean(window.auriAPI?.maps);
  const geolocationAvailable = typeof navigator !== 'undefined' && Boolean(navigator.geolocation);

  // Stable per-component prefix used to correlate and cancel in-flight map requests.
  const requestKeyPrefix = useMemo(() => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    journeyPlannerInstanceCounter += 1;
    return `jp-${journeyPlannerInstanceCounter}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }, []);

  const [destinationInput, setDestinationInput] = useState(destination);
  const [origin, setOrigin] = useState('');
  const [travelMode, setTravelMode] = useState<TravelMode>('transit');

  const [resolvedDestination, setResolvedDestination] = useState<LatLng | null>(destinationCoords ?? null);
  const [resolvedOrigin, setResolvedOrigin] = useState<LatLng | null>(null);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [capabilityError, setCapabilityError] = useState<string | null>(null);
  const [destinationError, setDestinationError] = useState<string | null>(null);
  const [originError, setOriginError] = useState<string | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);

  const error = capabilityError || routeError || originError || destinationError;

  useEffect(() => {
    if (!mapsAvailable) setCapabilityError('Maps integration is unavailable in this environment.');
    else setCapabilityError(null);
  }, [mapsAvailable]);

  useEffect(() => {
    setDestinationInput(destination);
  }, [destination]);

  // Resolve destination coords.
  useEffect(() => {
    let cancelled = false;
    setDestinationError(null);

    const query = destinationInput
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const maps = window.auriAPI?.maps;

    const asCoords = query ? parseLatLng(query) : null;
    if (asCoords) {
      setResolvedDestination(asCoords);
      return;
    }

    if (destinationCoords && query === destination.trim()) {
      setResolvedDestination(destinationCoords);
      return;
    }

    if (!query || !mapsAvailable || !maps) {
      setResolvedDestination(null);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      (async () => {
        const result = await maps.geocode(query, {
          requestKey: `${requestKeyPrefix}:destination`,
        });
        if (cancelled) return;

        if (!result.success) {
          setDestinationError(result.error || 'Failed to geocode destination');
          setResolvedDestination(null);
          return;
        }

        const coords = result.data;
        if (!coords) {
          setDestinationError('Destination not found. Try a more specific address.');
          setResolvedDestination(null);
          return;
        }

        setResolvedDestination({ lat: coords.lat, lng: coords.lng });
      })().catch((e) => {
        if (!cancelled) {
          setDestinationError(e instanceof Error ? e.message : 'Failed to geocode destination');
          setResolvedDestination(null);
        }
      });
    }, 400);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [destination, destinationCoords, destinationInput, mapsAvailable]);

  // Resolve origin coords.
  useEffect(() => {
    let cancelled = false;
    setOriginError(null);

    const value = origin.trim();
    const maps = window.auriAPI?.maps;
    if (!value || !mapsAvailable || !maps) {
      setResolvedOrigin(null);
      return;
    }

    const asCoords = parseLatLng(value);
    if (asCoords) {
      setResolvedOrigin(asCoords);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      (async () => {
        const result = await maps.geocode(value, {
          requestKey: `${requestKeyPrefix}:origin`,
        });
        if (cancelled) return;

        if (!result.success) {
          setOriginError(result.error || 'Failed to geocode origin');
          setResolvedOrigin(null);
          return;
        }

        const coords = result.data;
        if (!coords) {
          setOriginError('Origin not found');
          setResolvedOrigin(null);
          return;
        }

        setResolvedOrigin({ lat: coords.lat, lng: coords.lng });
      })().catch((e) => {
        if (!cancelled) {
          setOriginError(e instanceof Error ? e.message : 'Failed to geocode origin');
          setResolvedOrigin(null);
        }
      });
    }, 400);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [origin, mapsAvailable]);

  // Fetch route when origin/destination/mode changes.
  useEffect(() => {
    let cancelled = false;

    const maps = window.auriAPI?.maps;
    if (!resolvedOrigin || !resolvedDestination || !mapsAvailable || !maps) {
      setRoute(null);
      return;
    }

    setIsLoadingRoute(true);
    setRouteError(null);

    const timeoutId = window.setTimeout(() => {
      (async () => {
        const result = await maps.route({
          origin: resolvedOrigin,
          destination: resolvedDestination,
          mode: travelMode,
          requestKey: `${requestKeyPrefix}:route`,
        });

        if (cancelled) return;

        if (!result.success || !result.data) {
          setRouteError(result.error || 'Failed to calculate route');
          setRoute(null);
          return;
        }

        setRoute(result.data);
      })().catch((e) => {
        if (!cancelled) {
          setRouteError(e instanceof Error ? e.message : 'Failed to calculate route');
          setRoute(null);
        }
      }).finally(() => {
        if (!cancelled) setIsLoadingRoute(false);
      });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [resolvedDestination, resolvedOrigin, travelMode, mapsAvailable]);

  const routeLine = useMemo(() => {
    if (!route?.geometry?.coordinates) return undefined;
    return route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));
  }, [route]);

  const departBy = useMemo(() => {
    if (!route) return null;
    const eventDT = parseEventDateTime(eventDate, eventTime);
    if (!eventDT) return null;
    return new Date(eventDT.getTime() - route.durationSeconds * 1000);
  }, [eventDate, eventTime, route]);

  const actions: Action[] = [
    { id: 'calendar:create', label: 'Add Travel to Calendar', type: 'primary' },
    { id: 'maps:open', label: 'Open in Maps', type: 'secondary' },
  ];

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setOriginError('Geolocation is not available');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin(`${pos.coords.latitude},${pos.coords.longitude}`);
      },
      (err) => {
        setOriginError(err.message || 'Failed to get current location');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleAction = (actionId: string) => {
    const effectiveDestination = destinationInput.trim();

    const runAction = (id: string, payload?: unknown) => {
      if (onAction) {
        onAction(id, payload);
        return;
      }
      runAuriActionFallback(id, payload);
    };

    if (actionId === 'calendar:create') {
      if (!resolvedDestination) {
        setDestinationError((prev) => prev || 'Enter a valid destination before adding travel to your calendar.');
        return;
      }

      if (!route) {
        setRouteError('Enter an origin to calculate a route before adding travel to your calendar.');
        return;
      }

      const start = departBy || parseEventDateTime(eventDate, eventTime) || new Date();
      const title = `Travel to ${eventTitle || effectiveDestination || 'destination'}`;
      const descriptionParts: string[] = [];

      if (route) {
        const modeLabel = travelMode === 'transit' ? 'transit (driving time)' : travelMode;
        descriptionParts.push(`${formatDuration(route.durationSeconds)} via ${modeLabel}`);
        descriptionParts.push(formatDistance(route.distanceMeters));
      }

      if (origin.trim()) {
        descriptionParts.push(`From: ${origin.trim()}`);
      }

      runAction('calendar:create', {
        title,
        date: formatDateForCalendar(start),
        time: formatTimeForCalendar(start),
        location: effectiveDestination,
        description: descriptionParts.join('\n'),
      });
      return;
    }

    if (actionId === 'maps:open') {
      runAction('maps:open', {
        destination: effectiveDestination,
        destinationCoords: resolvedDestination ?? undefined,
        origin: origin.trim() || undefined,
        originCoords: resolvedOrigin ?? undefined,
        mode: travelMode,
      });
      return;
    }

    runAction(actionId);
  };

  return (
    <div className="domain-component journey-planner">
      <header className="component-header">
        <div className="type-info">
          <h2>Journey Planner</h2>
          <span className="hint">To: {destinationInput}</span>
        </div>
      </header>

      <div className="component-body">
        <div className="journey-map">
          <MapEmbed
            destination={resolvedDestination ?? undefined}
            origin={resolvedOrigin ?? undefined}
            route={routeLine}
          />
        </div>

        <div className="journey-form">
          <label className="journey-label">To</label>
          <div className="journey-origin-row">
            <input
              type="text"
              value={destinationInput}
              onChange={(e) => setDestinationInput(e.target.value)}
              placeholder="Enter a destination"
              disabled={!mapsAvailable}
            />
          </div>

          <label className="journey-label">From</label>
          <div className="journey-origin-row">
            <input
              type="text"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="Enter a starting location"
              disabled={!mapsAvailable}
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleUseCurrentLocation}
              disabled={!mapsAvailable || !geolocationAvailable}
            >
              Current
            </button>
          </div>

          <label className="journey-label">Mode</label>
          <div className="journey-modes">
            <button
              type="button"
              className={`btn btn-secondary ${travelMode === 'driving' ? 'active' : ''}`}
              onClick={() => setTravelMode('driving')}
              disabled={!mapsAvailable}
            >
              Drive
            </button>
            <button
              type="button"
              className={`btn btn-secondary ${travelMode === 'transit' ? 'active' : ''}`}
              onClick={() => setTravelMode('transit')}
              disabled={!mapsAvailable}
            >
              Transit (driving time)
            </button>
            <button
              type="button"
              className={`btn btn-secondary ${travelMode === 'walking' ? 'active' : ''}`}
              onClick={() => setTravelMode('walking')}
              disabled={!mapsAvailable}
            >
              Walk
            </button>
          </div>

          {error && (
            <div className="journey-error">
              {error}
            </div>
          )}

          {route && (
            <div className="journey-details">
              <div><strong>Duration:</strong> {formatDuration(route.durationSeconds)}</div>
              <div><strong>Distance:</strong> {formatDistance(route.distanceMeters)}</div>
              {departBy && (
                <div><strong>Leave by:</strong> {departBy.toLocaleString()}</div>
              )}
            </div>
          )}

          {!route && resolvedOrigin && resolvedDestination && isLoadingRoute && (
            <div className="journey-details">
              <div>Calculating route...</div>
            </div>
          )}
        </div>
      </div>

      <ActionBar
        actions={actions}
        onAction={handleAction}
        loading={isLoadingRoute}
        disabled={!destinationInput.trim() || !mapsAvailable}
      />
    </div>
  );
}

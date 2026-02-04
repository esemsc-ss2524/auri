import { shell } from 'electron';
import type { GeocodeResult, LatLng, RouteMode as SharedRouteMode, RouteResult } from '../../shared/types';

export type RouteMode = SharedRouteMode;

const USER_AGENT = 'auri/0.1 (https://github.com/esemsc-ss2524/auri)';

const GEOCODE_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_GEOCODE_CACHE_ENTRIES = 500;
const geocodeCache = new Map<string, { value: GeocodeResult | null; expiresAt: number }>();

type RequestKind = 'geocode' | 'route';
const MAX_ACTIVE_REQUESTS = 200;
const activeRequests = new Map<string, AbortController>();

function startAbortableRequest(kind: RequestKind, requestKey: string): AbortController {
  const key = `${kind}:${requestKey}`;
  const prev = activeRequests.get(key);
  if (prev) {
    prev.abort();
    activeRequests.delete(key);
  }

  const controller = new AbortController();
  activeRequests.set(key, controller);

  while (activeRequests.size > MAX_ACTIVE_REQUESTS) {
    const oldestKey = activeRequests.keys().next().value as string | undefined;
    if (!oldestKey) break;
    const oldest = activeRequests.get(oldestKey);
    if (oldest) oldest.abort();
    activeRequests.delete(oldestKey);
  }

  return controller;
}

function finishAbortableRequest(kind: RequestKind, requestKey: string, controller: AbortController): void {
  const key = `${kind}:${requestKey}`;
  if (activeRequests.get(key) === controller) {
    activeRequests.delete(key);
  }
}

function pruneGeocodeCache(now = Date.now()): void {
  for (const [k, v] of geocodeCache) {
    if (v.expiresAt <= now) geocodeCache.delete(k);
  }
}

function enforceGeocodeCacheLimit(): void {
  if (geocodeCache.size <= MAX_GEOCODE_CACHE_ENTRIES) return;

  // Evicts oldest inserted entries (FIFO), not strict LRU.
  const overflow = geocodeCache.size - MAX_GEOCODE_CACHE_ENTRIES;
  let removed = 0;
  for (const key of geocodeCache.keys()) {
    geocodeCache.delete(key);
    removed += 1;
    if (removed >= overflow) break;
  }
}

const MIN_GEOCODE_INTERVAL_MS = 1100;
let geocodeNextAt = 0;
let geocodeGate: Promise<void> = Promise.resolve();

const MIN_ROUTE_INTERVAL_MS = 250;
let routeNextAt = 0;
let routeGate: Promise<void> = Promise.resolve();

async function reserveExternalSlot(kind: 'geocode' | 'route'): Promise<void> {
  const minInterval = kind === 'geocode' ? MIN_GEOCODE_INTERVAL_MS : MIN_ROUTE_INTERVAL_MS;

  const prev = kind === 'geocode' ? geocodeGate : routeGate;
  const getNextAt = () => (kind === 'geocode' ? geocodeNextAt : routeNextAt);
  const setNextAt = (value: number) => {
    if (kind === 'geocode') geocodeNextAt = value;
    else routeNextAt = value;
  };
  const setGate = (value: Promise<void>) => {
    if (kind === 'geocode') geocodeGate = value;
    else routeGate = value;
  };

  let release!: () => void;
  const next = new Promise<void>((r) => {
    release = r;
  });

  const chained = prev.then(() => next);
  setGate(chained);

  await prev;

  const waitMs = Math.max(0, getNextAt() - Date.now());
  if (waitMs > 0) {
    await new Promise<void>((r) => {
      setTimeout(r, waitMs);
    });
  }

  setNextAt(Date.now() + minInterval);

  release();
}

function sanitizeLocation(input: string, maxLen = 256): string {
  return input
    .slice(0, maxLen)
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
}

export function normalizeRequestKey(value: unknown, maxLen = 128): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().replace(/[\u0000-\u001F\u007F]/g, '');
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  abortSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();

  if (abortSignal) {
    if (abortSignal.aborted) controller.abort();
    else abortSignal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
    if (abortSignal) {
      abortSignal.removeEventListener('abort', onAbort);
    }
  }
}

export function validateRouteParams(
  input: unknown
):
  | { ok: true; origin: LatLng; destination: LatLng; mode: RouteMode; requestKey?: string }
  | { ok: false; error: string } {
  const isFiniteNumber = (value: unknown): value is number => {
    return typeof value === 'number' && Number.isFinite(value);
  };

  const isLatLng = (value: unknown): value is LatLng => {
    if (!value || typeof value !== 'object') return false;
    const v = value as { lat?: unknown; lng?: unknown };
    return (
      isFiniteNumber(v.lat) &&
      isFiniteNumber(v.lng) &&
      v.lat >= -90 &&
      v.lat <= 90 &&
      v.lng >= -180 &&
      v.lng <= 180
    );
  };

  const isMode = (value: unknown): value is RouteMode => {
    return value === 'driving' || value === 'transit' || value === 'walking';
  };

  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Route parameters must be an object' };
  }

  const p = input as { origin?: unknown; destination?: unknown; mode?: unknown; requestKey?: unknown };
  if (!isLatLng(p.origin)) {
    return { ok: false, error: 'Invalid origin coordinates' };
  }
  if (!isLatLng(p.destination)) {
    return { ok: false, error: 'Invalid destination coordinates' };
  }
  if (!isMode(p.mode)) {
    return { ok: false, error: 'Invalid travel mode' };
  }

  const requestKey = normalizeRequestKey(p.requestKey);

  return { ok: true, origin: p.origin, destination: p.destination, mode: p.mode, requestKey };
}

export async function geocodeAddress(
  query: string,
  options?: { requestKey?: string }
): Promise<GeocodeResult | null> {
  if (typeof globalThis.fetch !== 'function') {
    throw new Error('Global fetch is not available in this Electron runtime');
  }

  const trimmed = query.trim();
  if (!trimmed) return null;

  pruneGeocodeCache();

  const cacheKey = trimmed.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  if (cached) {
    geocodeCache.delete(cacheKey);
  }

  const requestKey = normalizeRequestKey(options?.requestKey);
  const requestController = requestKey ? startAbortableRequest('geocode', requestKey) : null;
  const abortSignal = requestController?.signal;

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', trimmed);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '1');

  try {
    if (abortSignal?.aborted) {
      throw new Error('Geocoding request cancelled');
    }
    await reserveExternalSlot('geocode');
    if (abortSignal?.aborted) {
      throw new Error('Geocoding request cancelled');
    }

    let response: Response;
    try {
      response = await fetchWithTimeout(
        url.toString(),
        {
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'application/json',
          },
        },
        8000,
        abortSignal
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        if (abortSignal?.aborted) {
          throw new Error('Geocoding request cancelled');
        }
        throw new Error('Geocoding request timed out');
      }
      throw error;
    }

    if (!response.ok) {
      if (response.status === 429) {
        throw new Error('Geocoding is temporarily rate-limited. Try again in a moment.');
      }
      if (response.status >= 500) {
        throw new Error('Geocoding service is temporarily unavailable. Try again later.');
      }
      throw new Error(`Geocoding failed: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as Array<{ lat: string; lon: string; display_name: string }>;
    const first = data[0];
    if (!first) {
      geocodeCache.set(cacheKey, { value: null, expiresAt: Date.now() + GEOCODE_CACHE_TTL_MS });
      enforceGeocodeCacheLimit();
      return null;
    }

    const lat = Number(first.lat);
    const lng = Number(first.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      geocodeCache.set(cacheKey, { value: null, expiresAt: Date.now() + GEOCODE_CACHE_TTL_MS });
      enforceGeocodeCacheLimit();
      return null;
    }

    const result: GeocodeResult = {
      lat,
      lng,
      displayName: first.display_name,
    };

    geocodeCache.set(cacheKey, { value: result, expiresAt: Date.now() + GEOCODE_CACHE_TTL_MS });
    enforceGeocodeCacheLimit();
    return result;
  } finally {
    if (requestKey && requestController) {
      finishAbortableRequest('geocode', requestKey, requestController);
    }
  }
}

export async function getRoute(
  origin: LatLng,
  destination: LatLng,
  mode: RouteMode,
  options?: { requestKey?: string }
): Promise<RouteResult> {
  if (typeof globalThis.fetch !== 'function') {
    throw new Error('Global fetch is not available in this Electron runtime');
  }

  const requestKey = normalizeRequestKey(options?.requestKey);
  const requestController = requestKey ? startAbortableRequest('route', requestKey) : null;
  const abortSignal = requestController?.signal;

  // OSRM's public demo server always responds with car timings, even for `walking`.
  // Use the OpenStreetMap-hosted OSRM instances that are built with the relevant profile.
  const profileUsed: 'driving' | 'walking' = mode === 'walking' ? 'walking' : 'driving';
  const baseUrl =
    profileUsed === 'walking'
      ? 'https://routing.openstreetmap.de/routed-foot'
      : 'https://routing.openstreetmap.de/routed-car';

  const url = new URL(
    `${baseUrl}/route/v1/${profileUsed}/${origin.lng},${origin.lat};${destination.lng},${destination.lat}`
  );
  url.searchParams.set('overview', 'full');
  url.searchParams.set('geometries', 'geojson');

  try {
    if (abortSignal?.aborted) {
      throw new Error('Routing request cancelled');
    }
    await reserveExternalSlot('route');
    if (abortSignal?.aborted) {
      throw new Error('Routing request cancelled');
    }

    let response: Response;
    try {
      response = await fetchWithTimeout(
        url.toString(),
        {
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'application/json',
          },
        },
        8000,
        abortSignal
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        if (abortSignal?.aborted) {
          throw new Error('Routing request cancelled');
        }
        throw new Error('Routing request timed out');
      }
      throw error;
    }

    if (!response.ok) {
      if (response.status === 429) {
        throw new Error('Routing is temporarily rate-limited. Try again in a moment.');
      }
      if (response.status >= 500) {
        throw new Error('Routing service is temporarily unavailable. Try again later.');
      }
      throw new Error(`Routing failed: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as {
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: { type: 'LineString'; coordinates: Array<[number, number]> };
      }>;
      code?: string;
      message?: string;
    };

    const route = data.routes?.[0];
    if (!route || !route.geometry || route.geometry.type !== 'LineString') {
      const message = data.message || data.code || 'No route found';
      throw new Error(message);
    }

    return {
      distanceMeters: route.distance,
      durationSeconds: route.duration,
      profileUsed,
      geometry: route.geometry,
    };
  } finally {
    if (requestKey && requestController) {
      finishAbortableRequest('route', requestKey, requestController);
    }
  }
}

export async function openInMaps(params: {
  destination: string;
  origin?: string;
  mode?: RouteMode;
  destinationCoords?: LatLng;
  originCoords?: LatLng;
}): Promise<void> {
  const isLatLng = (value: unknown): value is LatLng => {
    if (!value || typeof value !== 'object') return false;
    const v = value as { lat?: unknown; lng?: unknown };
    return (
      typeof v.lat === 'number' &&
      Number.isFinite(v.lat) &&
      typeof v.lng === 'number' &&
      Number.isFinite(v.lng) &&
      v.lat >= -90 &&
      v.lat <= 90 &&
      v.lng >= -180 &&
      v.lng <= 180
    );
  };

  const destination = sanitizeLocation(params.destination);
  if (!destination) {
    throw new Error('Missing destination');
  }

  const mode = params.mode;
  if (
    isLatLng(params.originCoords) &&
    isLatLng(params.destinationCoords) &&
    mode !== 'transit'
  ) {
    const engine = mode === 'walking' ? 'fossgis_osrm_foot' : 'fossgis_osrm_car';
    const route = `${params.originCoords.lat},${params.originCoords.lng};${params.destinationCoords.lat},${params.destinationCoords.lng}`;

    const url = new URL('https://www.openstreetmap.org/directions');
    url.searchParams.set('engine', engine);
    url.searchParams.set('route', route);
    await shell.openExternal(url.toString());
    return;
  }

  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('destination', destination);

  if (params.origin?.trim()) {
    url.searchParams.set('origin', sanitizeLocation(params.origin));
  }

  if (mode === 'driving' || mode === 'transit' || mode === 'walking') {
    url.searchParams.set('travelmode', mode);
  }

  await shell.openExternal(url.toString());
}

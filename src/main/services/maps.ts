import { shell } from 'electron';
import type { GeocodeResult, LatLng, RouteMode as SharedRouteMode, RouteResult } from '../../shared/types';

export type RouteMode = SharedRouteMode;

const USER_AGENT = 'auri/0.1 (https://github.com/esemsc-ss2524/auri)';

const GEOCODE_CACHE_TTL_MS = 30 * 60 * 1000;
const geocodeCache = new Map<string, { value: GeocodeResult | null; expiresAt: number }>();

const MIN_GEOCODE_INTERVAL_MS = 1100;
let geocodeNextAt = 0;
let geocodeGate: Promise<void> = Promise.resolve();

const MIN_ROUTE_INTERVAL_MS = 250;
let routeNextAt = 0;
let routeGate: Promise<void> = Promise.resolve();

async function reserveExternalSlot(kind: 'geocode' | 'route'): Promise<void> {
  const minInterval = kind === 'geocode' ? MIN_GEOCODE_INTERVAL_MS : MIN_ROUTE_INTERVAL_MS;

  let nextAt = kind === 'geocode' ? geocodeNextAt : routeNextAt;
  let gate = kind === 'geocode' ? geocodeGate : routeGate;

  let release!: () => void;
  const next = new Promise<void>((r) => {
    release = r;
  });

  const prev = gate;
  gate = prev.then(() => next);

  if (kind === 'geocode') geocodeGate = gate;
  else routeGate = gate;

  await prev;

  const waitMs = Math.max(0, nextAt - Date.now());
  if (waitMs > 0) {
    await new Promise<void>((r) => {
      setTimeout(r, waitMs);
    });
  }

  nextAt = Date.now() + minInterval;
  if (kind === 'geocode') geocodeNextAt = nextAt;
  else routeNextAt = nextAt;

  release();
}

function sanitizeLocation(input: string, maxLen = 256): string {
  return input
    .slice(0, maxLen)
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

export function validateRouteParams(
  input: unknown
):
  | { ok: true; origin: LatLng; destination: LatLng; mode: RouteMode }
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

  const p = input as { origin?: unknown; destination?: unknown; mode?: unknown };
  if (!isLatLng(p.origin)) {
    return { ok: false, error: 'Invalid origin coordinates' };
  }
  if (!isLatLng(p.destination)) {
    return { ok: false, error: 'Invalid destination coordinates' };
  }
  if (!isMode(p.mode)) {
    return { ok: false, error: 'Invalid travel mode' };
  }

  return { ok: true, origin: p.origin, destination: p.destination, mode: p.mode };
}

export async function geocodeAddress(query: string): Promise<GeocodeResult | null> {
  if (typeof globalThis.fetch !== 'function') {
    throw new Error('Global fetch is not available in this Electron runtime');
  }

  const trimmed = query.trim();
  if (!trimmed) return null;

  const cacheKey = trimmed.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', trimmed);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '1');

  await reserveExternalSlot('geocode');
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
      8000
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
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
    return null;
  }

  const lat = Number(first.lat);
  const lng = Number(first.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    geocodeCache.set(cacheKey, { value: null, expiresAt: Date.now() + GEOCODE_CACHE_TTL_MS });
    return null;
  }

  const result: GeocodeResult = {
    lat,
    lng,
    displayName: first.display_name,
  };

  geocodeCache.set(cacheKey, { value: result, expiresAt: Date.now() + GEOCODE_CACHE_TTL_MS });
  return result;
}

export async function getRoute(
  origin: LatLng,
  destination: LatLng,
  mode: RouteMode
): Promise<RouteResult> {
  if (typeof globalThis.fetch !== 'function') {
    throw new Error('Global fetch is not available in this Electron runtime');
  }

  // OSRM's public demo server always responds with car timings, even for `walking`.
  // Use the OpenStreetMap-hosted OSRM instances that are built with the relevant profile.
  const profileUsed: 'driving' | 'walking' = mode === 'walking' ? 'walking' : 'driving';
  const baseUrl =
    profileUsed === 'walking'
      ? 'https://routing.openstreetmap.de/routed-foot'
      : 'https://routing.openstreetmap.de/routed-car';

  // OSRM's API expects the profile segment, but these hosted instances are already
  // specialized by hostname. Keep the path as `driving`.
  const osrmPathProfile = 'driving';

  const url = new URL(
    `${baseUrl}/route/v1/${osrmPathProfile}/${origin.lng},${origin.lat};${destination.lng},${destination.lat}`
  );
  url.searchParams.set('overview', 'full');
  url.searchParams.set('geometries', 'geojson');

  await reserveExternalSlot('route');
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
      8000
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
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
}

export async function openInMaps(params: {
  destination: string;
  origin?: string;
  mode?: RouteMode;
}): Promise<void> {
  const destination = sanitizeLocation(params.destination);
  if (!destination) {
    throw new Error('Missing destination');
  }

  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('destination', destination);

  if (params.origin?.trim()) {
    url.searchParams.set('origin', sanitizeLocation(params.origin));
  }

  const mode = params.mode;
  if (mode === 'driving' || mode === 'transit' || mode === 'walking') {
    url.searchParams.set('travelmode', mode);
  }

  await shell.openExternal(url.toString());
}

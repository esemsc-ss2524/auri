import { shell } from 'electron';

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
  geometry: {
    type: 'LineString';
    coordinates: Array<[number, number]>; // [lng, lat]
  };
}

type RouteMode = 'driving' | 'transit' | 'walking';

const USER_AGENT = 'auri/0.1 (https://github.com/esemsc-ss2524/auri)';

export async function geocodeAddress(query: string): Promise<GeocodeResult | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', trimmed);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '1');

  const response = await fetch(url.toString(), {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Geocoding failed: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as Array<{ lat: string; lon: string; display_name: string }>;
  const first = data[0];
  if (!first) return null;

  const lat = Number(first.lat);
  const lng = Number(first.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return {
    lat,
    lng,
    displayName: first.display_name,
  };
}

export async function getRoute(
  origin: LatLng,
  destination: LatLng,
  mode: RouteMode
): Promise<RouteResult> {
  // OSRM's public endpoint doesn't support transit. Approximate using driving.
  const profile = mode === 'walking' ? 'walking' : 'driving';

  const url = new URL(
    `https://router.project-osrm.org/route/v1/${profile}/${origin.lng},${origin.lat};${destination.lng},${destination.lat}`
  );
  url.searchParams.set('overview', 'full');
  url.searchParams.set('geometries', 'geojson');

  const response = await fetch(url.toString(), {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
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
    geometry: route.geometry,
  };
}

export async function openInMaps(params: {
  destination: string;
  origin?: string;
  mode?: RouteMode;
}): Promise<void> {
  const destination = params.destination.trim();
  if (!destination) {
    throw new Error('Missing destination');
  }

  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('destination', destination);

  if (params.origin?.trim()) {
    url.searchParams.set('origin', params.origin.trim());
  }

  if (params.mode) {
    url.searchParams.set('travelmode', params.mode);
  }

  await shell.openExternal(url.toString());
}

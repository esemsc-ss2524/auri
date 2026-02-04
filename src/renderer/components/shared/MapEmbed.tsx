import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { LatLng } from '../../../shared/types';

interface MapEmbedProps {
  destination?: LatLng;
  origin?: LatLng;
  route?: LatLng[];
}

/**
* Lightweight map renderer used by the Journey Planner.
* Uses OpenStreetMap tiles + Leaflet so we don't need an external maps API key.
*/
export function MapEmbed({ destination, origin, route }: MapEmbedProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);

  const points = useMemo(() => {
    const out: LatLng[] = [];
    if (origin) out.push(origin);
    if (destination) out.push(destination);
    if (route && route.length > 0) out.push(...route);
    return out;
  }, [destination, origin, route]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors',
    }).addTo(map);

    const overlays = L.layerGroup().addTo(map);
    mapRef.current = map;
    overlayLayerRef.current = overlays;

    // Give Leaflet a tick to compute sizes (Electron windows can start hidden).
    const invalidate = () => map.invalidateSize();
    if (typeof queueMicrotask === 'function') queueMicrotask(invalidate);
    else Promise.resolve().then(invalidate);

    return () => {
      map.remove();
      mapRef.current = null;
      overlayLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const overlays = overlayLayerRef.current;
    if (!map || !overlays) return;

    overlays.clearLayers();

    if (route && route.length > 1) {
      L.polyline(
        route.map((p) => [p.lat, p.lng] as L.LatLngTuple),
        { color: '#6366f1', weight: 4, opacity: 0.9 }
      ).addTo(overlays);
    }

    if (origin) {
      L.circleMarker([origin.lat, origin.lng], {
        radius: 6,
        color: '#10b981',
        fillColor: '#10b981',
        fillOpacity: 1,
      }).addTo(overlays);
    }

    if (destination) {
      L.circleMarker([destination.lat, destination.lng], {
        radius: 6,
        color: '#ef4444',
        fillColor: '#ef4444',
        fillOpacity: 1,
      }).addTo(overlays);
    }

    if (points.length > 0) {
      const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as L.LatLngTuple));
      map.fitBounds(bounds, { padding: [20, 20], maxZoom: 14 });
    } else {
      map.setView([40.7128, -74.006], 11);
    }
  }, [destination, origin, points, route]);

  return <div ref={containerRef} className="map-embed" />;
}

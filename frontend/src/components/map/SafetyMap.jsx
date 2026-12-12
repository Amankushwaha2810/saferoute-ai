import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Layers, LocateFixed } from 'lucide-react';

const DEFAULT_CENTER = [28.6289, 77.2165];

const MAP_LAYERS = [
  {
    id: 'google_streets',
    label: 'Google Streets',
    url: 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    subdomains: ['0', '1', '2', '3'],
    attribution: '&copy; Google Maps',
    className: '',
  },
  {
    id: 'google_hybrid',
    label: 'Google Satellite',
    url: 'https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    subdomains: ['0', '1', '2', '3'],
    attribution: '&copy; Google Maps',
    className: '',
  },
  {
    id: 'osm_dark',
    label: 'Night OSM',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    subdomains: ['a', 'b', 'c'],
    attribution: '&copy; OpenStreetMap contributors',
    className: 'dark-osm-tiles',
  },
];

function getRouteStyle(route, isSelected) {
  const isSafer = route.primaryLabel === 'Safer Recommended Route';
  const isFastest = route.primaryLabel === 'Fastest Route';
  const isShortest = route.primaryLabel === 'Shortest Route';

  if (isSafer) {
    return {
      color: '#10b981',
      weight: isSelected ? 7.5 : 4.5,
      opacity: isSelected ? 0.96 : 0.55,
      dashArray: null,
    };
  }
  if (isFastest) {
    return {
      color: '#0284c7',
      weight: isSelected ? 7.5 : 4,
      opacity: isSelected ? 0.96 : 0.55,
      dashArray: isSelected ? null : '10, 7',
    };
  }
  if (isShortest) {
    return {
      color: '#d97706',
      weight: isSelected ? 7.5 : 4,
      opacity: isSelected ? 0.96 : 0.55,
      dashArray: isSelected ? null : '4, 7',
    };
  }
  return {
    color: '#7c3aed',
    weight: isSelected ? 6.5 : 3.5,
    opacity: isSelected ? 0.92 : 0.5,
    dashArray: '8, 6',
  };
}

function severityColor(severity, status) {
  if (status === 'Pending' || status === 'Under Review') return '#f59e0b';
  if (severity === 'Critical' || severity === 'High') return '#ef4444';
  if (severity === 'Medium') return '#f97316';
  return '#eab308';
}

export default function SafetyMap({
  gpsPosition,
  origin,
  destination,
  routes = [],
  selectedRouteIndex = null,
  onSelectRoute,
  reports = [],
  highlightedReportIds = null,
  facilities = [],
  pickMode = null,
  onMapClick,
  recenterSignal = 0,
  heightClass = 'h-[520px] lg:h-[640px]',
}) {
  const mapElRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const layersRef = useRef({
    gps: null,
    endpoints: null,
    routes: null,
    reports: null,
    facilities: null,
  });
  const onMapClickRef = useRef(onMapClick);
  const pickModeRef = useRef(pickMode);
  const lastFittedRouteKeyRef = useRef('');
  const [layerIndex, setLayerIndex] = useState(0);

  onMapClickRef.current = onMapClick;
  pickModeRef.current = pickMode;

  const activeLayer = MAP_LAYERS[layerIndex];

  const highlightedSet = useMemo(
    () => (highlightedReportIds ? new Set(highlightedReportIds) : null),
    [highlightedReportIds]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: DEFAULT_CENTER,
      zoom: 14,
      zoomControl: true,
    });

    const initialLayer = MAP_LAYERS[0];
    const tiles = L.tileLayer(initialLayer.url, {
      subdomains: initialLayer.subdomains,
      attribution: initialLayer.attribution,
      maxZoom: 20,
      className: initialLayer.className,
    }).addTo(map);

    tileLayerRef.current = tiles;
    layersRef.current = {
      routes: L.layerGroup().addTo(map),
      facilities: L.layerGroup().addTo(map),
      reports: L.layerGroup().addTo(map),
      endpoints: L.layerGroup().addTo(map),
      gps: L.layerGroup().addTo(map),
    };

    map.on('click', (e) => {
      if (pickModeRef.current && onMapClickRef.current) {
        onMapClickRef.current(e.latlng.lat, e.latlng.lng, pickModeRef.current);
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch map tile layer smoothly
  useEffect(() => {
    if (!mapRef.current) return;
    if (tileLayerRef.current) {
      mapRef.current.removeLayer(tileLayerRef.current);
    }
    const cfg = MAP_LAYERS[layerIndex];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      subdomains: cfg.subdomains,
      attribution: cfg.attribution,
      maxZoom: 20,
      className: cfg.className,
    }).addTo(mapRef.current);
  }, [layerIndex]);

  useEffect(() => {
    if (!mapElRef.current) return;
    mapElRef.current.style.cursor = pickMode ? 'crosshair' : '';
  }, [pickMode]);

  // Update GPS marker + accuracy circle
  useEffect(() => {
    const group = layersRef.current.gps;
    if (!group || !mapRef.current) return;
    group.clearLayers();

    if (gpsPosition?.lat != null && gpsPosition?.lng != null) {
      if (gpsPosition.accuracy) {
        L.circle([gpsPosition.lat, gpsPosition.lng], {
          radius: Math.min(gpsPosition.accuracy, 1500),
          color: '#0284c7',
          fillColor: '#38bdf8',
          fillOpacity: 0.14,
          weight: 1.5,
        }).addTo(group);
      }

      const icon = L.divIcon({
        className: '',
        html: '<div class="gps-pulse-marker"></div>',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      L.marker([gpsPosition.lat, gpsPosition.lng], { icon })
        .bindPopup(
          `<div class="text-xs">
            <strong class="text-cyan-300">Live GPS Location</strong><br/>
            Lat: ${gpsPosition.lat.toFixed(5)}<br/>
            Lng: ${gpsPosition.lng.toFixed(5)}<br/>
            ${gpsPosition.accuracy ? `Accuracy: ±${Math.round(gpsPosition.accuracy)}m` : ''}
          </div>`
        )
        .addTo(group);
    }
  }, [gpsPosition]);

  // Smooth flyTo on explicit recenter or initial GPS lock without routes
  useEffect(() => {
    if (!mapRef.current || !gpsPosition?.lat) return;
    if (recenterSignal > 0 || (!origin && !destination && routes.length === 0)) {
      mapRef.current.flyTo([gpsPosition.lat, gpsPosition.lng], 15, { duration: 0.85 });
    }
  }, [recenterSignal, gpsPosition?.lat, gpsPosition?.lng]);

  // Update Start (A) & Destination (B) markers with clear labels
  useEffect(() => {
    const group = layersRef.current.endpoints;
    if (!group || !mapRef.current) return;
    group.clearLayers();

    if (origin?.lat != null && origin?.lng != null) {
      const originIcon = L.divIcon({
        className: '',
        html: `<div style="width:24px;height:24px;border-radius:9999px;background:#059669;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#fff">A</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      L.marker([origin.lat, origin.lng], { icon: originIcon })
        .bindTooltip(`Start: ${origin.name || 'Origin'}`, { direction: 'top', offset: [0, -10] })
        .bindPopup(`<div class="text-xs"><strong class="text-emerald-300">Start (A)</strong><br/>${origin.display_name || origin.name || 'Origin'}</div>`)
        .addTo(group);
    }

    if (destination?.lat != null && destination?.lng != null) {
      const destIcon = L.divIcon({
        className: '',
        html: `<div style="width:24px;height:24px;border-radius:9999px;background:#dc2626;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#fff">B</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      L.marker([destination.lat, destination.lng], { icon: destIcon })
        .bindTooltip(`Dest: ${destination.name || 'Destination'}`, { direction: 'top', offset: [0, -10] })
        .bindPopup(`<div class="text-xs"><strong class="text-red-300">Destination (B)</strong><br/>${destination.display_name || destination.name || 'Destination'}</div>`)
        .addTo(group);
    }

    if (routes.length === 0) {
      if (origin?.lat != null && destination?.lat != null) {
        mapRef.current.flyToBounds(
          L.latLngBounds([
            [origin.lat, origin.lng],
            [destination.lat, destination.lng],
          ]),
          { padding: [60, 60], duration: 0.75, maxZoom: 15 }
        );
      } else if (destination?.lat != null) {
        mapRef.current.flyTo([destination.lat, destination.lng], 15, { duration: 0.75 });
      }
    }
  }, [origin, destination, routes.length]);

  // Update Routes polylines cleanly
  useEffect(() => {
    const group = layersRef.current.routes;
    if (!group || !mapRef.current) return;
    group.clearLayers();

    if (!routes.length) {
      lastFittedRouteKeyRef.current = '';
      return;
    }

    const bounds = L.latLngBounds([]);
    const ordered = [...routes].sort((a, b) =>
      a.index === selectedRouteIndex ? 1 : b.index === selectedRouteIndex ? -1 : 0
    );

    for (const r of ordered) {
      const latLngs = (r.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
      if (!latLngs.length) continue;

      const isSelected = r.index === selectedRouteIndex;
      const style = getRouteStyle(r, isSelected);
      const poly = L.polyline(latLngs, style).addTo(group);
      poly.on('click', () => onSelectRoute?.(r.index));
      poly.bindTooltip(
        `${r.primaryLabel} • ${(r.distance / 1000).toFixed(2)} km • ${Math.round(r.duration / 60)} min • Score ${r.safety?.safetyScore ?? 'N/A'}`,
        { sticky: true }
      );
      latLngs.forEach((pt) => bounds.extend(pt));
    }

    const routeKey = routes.map((r) => `${r.index}:${r.distance}`).join('|');
    if (bounds.isValid() && routeKey !== lastFittedRouteKeyRef.current) {
      lastFittedRouteKeyRef.current = routeKey;
      mapRef.current.flyToBounds(bounds, { padding: [48, 48], duration: 0.75 });
    }
  }, [routes, selectedRouteIndex]);

  // Fit bounds smoothly to filtered reports across regions when no route/endpoints override
  useEffect(() => {
    if (!mapRef.current || routes.length > 0 || origin || destination) return;
    if (!reports.length) return;
    const pts = reports
      .filter((r) => r.latitude != null && r.longitude != null)
      .map((r) => [r.latitude, r.longitude]);
    if (pts.length > 0) {
      mapRef.current.flyToBounds(L.latLngBounds(pts), {
        padding: [48, 48],
        duration: 0.7,
        maxZoom: 14,
      });
    }
  }, [reports, routes.length, origin, destination]);

  // Update Community Safety Reports markers (highlight problems along selected route!)
  useEffect(() => {
    const group = layersRef.current.reports;
    if (!group) return;
    group.clearLayers();

    for (const rep of reports) {
      if (rep.latitude == null || rep.longitude == null) continue;
      const color = severityColor(rep.severity, rep.status);
      const isOnSelectedRoute = highlightedSet ? highlightedSet.has(rep.id) : false;
      const dimmed = highlightedSet !== null && !isOnSelectedRoute;

      if (isOnSelectedRoute) {
        L.circleMarker([rep.latitude, rep.longitude], {
          radius: 14,
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: 0.22,
        }).addTo(group);
      }

      const marker = L.circleMarker([rep.latitude, rep.longitude], {
        radius: isOnSelectedRoute ? 9 : rep.status === 'Verified' ? 7.5 : 6,
        color: '#ffffff',
        weight: isOnSelectedRoute ? 2 : 1.5,
        fillColor: color,
        fillOpacity: dimmed ? 0.35 : 0.92,
      }).addTo(group);

      marker.bindPopup(`
        <div class="max-w-[240px] text-xs space-y-1">
          <div class="flex items-center justify-between gap-2">
            <span style="color:${color};font-weight:700">${rep.category}</span>
            <span class="rounded bg-slate-800 px-1.5 py-0.5 text-[10px]">${rep.status}</span>
          </div>
          ${isOnSelectedRoute ? '<p class="font-semibold text-amber-300">On selected route corridor</p>' : ''}
          <p class="font-medium text-slate-100">${rep.title || rep.category}</p>
          <p class="text-slate-300">${rep.description}</p>
          <p class="text-[10px] text-slate-400">Severity: ${rep.severity} ${rep.is_sample ? '• Sample Record' : ''}</p>
        </div>
      `);
    }
  }, [reports, highlightedSet]);

  // Update Public Facilities markers (police/hospitals)
  useEffect(() => {
    const group = layersRef.current.facilities;
    if (!group) return;
    group.clearLayers();

    for (const f of facilities) {
      const isPolice = f.type === 'police';
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:22px;height:22px;border-radius:6px;background:${
          isPolice ? '#1d4ed8' : '#059669'
        };border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;color:#fff">${
          isPolice ? 'P' : 'H'
        }</div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      L.marker([f.lat, f.lng], { icon })
        .bindPopup(`<div class="text-xs"><strong>${f.name}</strong><br/>${f.type.toUpperCase()}</div>`)
        .addTo(group);
    }
  }, [facilities]);

  function handleRecenter() {
    if (!mapRef.current) return;
    if (gpsPosition?.lat != null) {
      mapRef.current.flyTo([gpsPosition.lat, gpsPosition.lng], 16, { duration: 0.7 });
    } else if (origin?.lat != null) {
      mapRef.current.flyTo([origin.lat, origin.lng], 15, { duration: 0.7 });
    }
  }

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-slate-800 bg-navy-900 shadow-2xl ${heightClass}`}>
      <div ref={mapElRef} className="h-full w-full" />

      {pickMode && (
        <div className="pointer-events-none absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded-full border border-amber-400/60 bg-navy-950/90 px-4 py-1.5 text-xs font-semibold text-amber-300 shadow-xl backdrop-blur">
          <span className="inline-flex items-center gap-1.5">
            <Crosshair className="h-3.5 w-3.5" />
            Click on map to set {pickMode} location
          </span>
        </div>
      )}

      {/* Map controls */}
      <div className="absolute right-3 top-3 z-[500] flex flex-col items-end gap-2">
        <button
          type="button"
          onClick={handleRecenter}
          title="Recenter map to GPS"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-navy-950/90 text-cyan-300 shadow-lg backdrop-blur transition hover:border-cyan-400 hover:bg-navy-800"
        >
          <LocateFixed className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setLayerIndex((i) => (i + 1) % MAP_LAYERS.length)}
          title="Switch map style (Google Streets / Google Satellite / Night OSM)"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-navy-950/90 px-2.5 py-2 text-[11px] font-semibold text-slate-200 shadow-lg backdrop-blur transition hover:border-cyan-400 hover:text-white"
        >
          <Layers className="h-3.5 w-3.5 text-cyan-400" />
          <span>{activeLayer.label}</span>
        </button>
      </div>

      {/* Live GPS & Legend Footer Overlay */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-[500] flex flex-wrap items-end justify-between gap-2">
        {gpsPosition?.lat != null && (
          <div className="pointer-events-auto rounded-xl border border-slate-700/80 bg-navy-950/90 px-3 py-1.5 font-mono text-[11px] text-slate-300 backdrop-blur">
            <span className="text-cyan-400">GPS:</span> {gpsPosition.lat.toFixed(5)}, {gpsPosition.lng.toFixed(5)}
            {gpsPosition.accuracy ? ` (±${Math.round(gpsPosition.accuracy)}m)` : ''}
          </div>
        )}

        <div className="pointer-events-auto ml-auto hidden flex-wrap items-center gap-3 rounded-xl border border-slate-700/80 bg-navy-950/90 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur sm:flex">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-1 w-4 rounded bg-emerald-500" /> Safer
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-1 w-4 border-b-2 border-dashed border-sky-500" /> Fastest
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-1 w-4 border-b-2 border-dotted border-amber-500" /> Shortest
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500" /> Problem
          </span>
        </div>
      </div>
    </div>
  );
}

import { env } from '../config/env.js';

const EARTH_RADIUS_M = 6371000;

export function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Minimum distance in meters from point (lat, lng) to segment AB ([lng, lat])
function pointToSegmentMeters(lat, lng, [lngA, latA], [lngB, latB]) {
  const cosLat = Math.cos(toRad(lat));
  const px = lng * cosLat * 111320;
  const py = lat * 110540;
  const ax = lngA * cosLat * 111320;
  const ay = latA * 110540;
  const bx = lngB * cosLat * 111320;
  const by = latB * 110540;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function pointToPolylineMeters(lat, lng, coords) {
  if (!coords || coords.length === 0) return Infinity;
  if (coords.length === 1) return haversineMeters(lat, lng, coords[0][1], coords[0][0]);

  let min = Infinity;
  const step = coords.length > 400 ? 2 : 1;
  for (let i = 0; i < coords.length - 1; i += step) {
    const nextIdx = Math.min(i + step, coords.length - 1);
    const d = pointToSegmentMeters(lat, lng, coords[i], coords[nextIdx]);
    if (d < min) min = d;
  }
  return min;
}

export function polylineBoundingBox(coords, bufferMeters = 350) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const [lng, lat] of coords) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  const latPad = bufferMeters / 110540;
  const midLat = (minLat + maxLat) / 2;
  const lngPad = bufferMeters / (111320 * Math.max(0.2, Math.cos(toRad(midLat))));
  return {
    minLat: minLat - latPad,
    maxLat: maxLat + latPad,
    minLng: minLng - lngPad,
    maxLng: maxLng + lngPad,
  };
}

function normalizeSteps(osrmRoute) {
  const legs = osrmRoute.legs || [];
  const steps = [];
  for (const leg of legs) {
    for (const s of leg.steps || []) {
      steps.push({
        instruction: buildReadableInstruction(s),
        name: s.name || '',
        distance: s.distance,
        duration: s.duration,
        maneuver: {
          type: s.maneuver?.type || 'turn',
          modifier: s.maneuver?.modifier || '',
          location: s.maneuver?.location || null, // [lng, lat]
        },
      });
    }
  }
  return steps;
}

function buildReadableInstruction(step) {
  const type = step.maneuver?.type || 'continue';
  const mod = step.maneuver?.modifier ? `${step.maneuver.modifier} ` : '';
  const road = step.name ? ` onto ${step.name}` : '';
  if (type === 'depart') return `Head ${mod.trim() || 'forward'}${road}`;
  if (type === 'arrive') return `Arrive at destination${step.name ? ` (${step.name})` : ''}`;
  if (type === 'roundabout' || type === 'rotary') return `Enter roundabout${road}`;
  if (type === 'new name') return `Continue${road}`;
  return `${type.charAt(0).toUpperCase() + type.slice(1)} ${mod.trim()}${road}`.replace(/\s+/g, ' ').trim();
}

async function fetchOsrmRaw(coordPairs, profile = 'driving', alternatives = true) {
  const osrmProfile = profile === 'foot' || profile === 'walking' ? 'foot' : 'driving';
  const coordStr = coordPairs.map(([lng, lat]) => `${lng},${lat}`).join(';');
  const url = `${env.osrmBaseUrl}/route/v1/${osrmProfile}/${coordStr}?alternatives=${alternatives ? '3' : 'false'}&steps=true&geometries=geojson&overview=full`;

  const res = await fetch(url, {
    headers: { 'User-Agent': env.nominatimUserAgent },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error(`OSRM routing error (${res.status})`);
  }
  const json = await res.json();
  if (json.code !== 'Ok' || !json.routes?.length) {
    throw new Error(json.message || 'No drivable or walkable route found between these points.');
  }
  return json.routes;
}

function areRoutesSimilar(r1, r2) {
  const distRatio = Math.abs(r1.distance - r2.distance) / Math.max(1, Math.min(r1.distance, r2.distance));
  const durRatio = Math.abs(r1.duration - r2.duration) / Math.max(1, Math.min(r1.duration, r2.duration));
  if (distRatio < 0.025 && durRatio < 0.025) {
    // Also check midpoint separation
    const c1 = r1.geometry.coordinates;
    const c2 = r2.geometry.coordinates;
    const m1 = c1[Math.floor(c1.length / 2)];
    const m2 = c2[Math.floor(c2.length / 2)];
    if (m1 && m2 && haversineMeters(m1[1], m1[0], m2[1], m2[0]) < 80) {
      return true;
    }
  }
  return false;
}

function extractRoadProfile(osrmRoute) {
  const legs = osrmRoute.legs || [];
  let totalDist = 0;
  let namedDist = 0;
  let serviceOrTrackDist = 0;
  let intersectionCount = 0;
  let tunnelCount = 0;
  const streetDistMap = new Map();

  for (const leg of legs) {
    for (const s of leg.steps || []) {
      const dist = Number(s.distance) || 0;
      totalDist += dist;
      const name = (s.name || '').trim();
      if (name) {
        namedDist += dist;
        streetDistMap.set(name, (streetDistMap.get(name) || 0) + dist);
      }
      const intersections = s.intersections || [];
      intersectionCount += intersections.length;
      const classes = intersections.flatMap((i) => i.classes || []);
      if (classes.includes('tunnel')) tunnelCount++;
      if (!name || s.maneuver?.type === 'fork' || classes.includes('restricted')) {
        serviceOrTrackDist += dist * 0.25;
      }
    }
  }

  const keyStreets = [...streetDistMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([street]) => street);

  const arterialSharePct =
    totalDist > 0 ? Math.max(0, Math.min(100, Math.round(((namedDist - serviceOrTrackDist) / totalDist) * 100))) : 50;

  return {
    keyStreets,
    arterialSharePct,
    intersectionCount,
    tunnelCount,
  };
}

export async function generateCandidateRoutes({ origin, destination, mode = 'driving' }) {
  const directRoutes = await fetchOsrmRaw(
    [
      [origin.lng, origin.lat],
      [destination.lng, destination.lat],
    ],
    mode,
    true
  );

  let candidates = [...directRoutes];

  // If OSRM returned fewer than 3 alternatives and trip > 500m, probe slight perpendicular corridors to discover genuine alternative streets
  const tripMeters = haversineMeters(origin.lat, origin.lng, destination.lat, destination.lng);
  if (candidates.length < 3 && tripMeters > 500) {
    const midLat = (origin.lat + destination.lat) / 2;
    const midLng = (origin.lng + destination.lng) / 2;
    const dLat = destination.lat - origin.lat;
    const dLng = destination.lng - origin.lng;
    const offsetFactor = 0.22;

    const viaPoints = [
      [midLng - dLat * offsetFactor, midLat + dLng * offsetFactor],
      [midLng + dLat * offsetFactor, midLat - dLng * offsetFactor],
    ];

    const detourResults = await Promise.allSettled(
      viaPoints.map((via) =>
        fetchOsrmRaw(
          [
            [origin.lng, origin.lat],
            via,
            [destination.lng, destination.lat],
          ],
          mode,
          false
        )
      )
    );

    for (const res of detourResults) {
      if (res.status === 'fulfilled' && res.value?.[0]) {
        const candidate = res.value[0];
        // Exclude wildly impractical detours (> 1.85x fastest distance)
        if (candidate.distance <= directRoutes[0].distance * 1.85) {
          const duplicate = candidates.some((existing) => areRoutesSimilar(existing, candidate));
          if (!duplicate) candidates.push(candidate);
        }
      }
    }
  }

  return candidates.slice(0, 4).map((r, index) => ({
    index,
    distance: Math.round(r.distance),
    duration: Math.round(r.duration),
    geometry: r.geometry, // GeoJSON LineString { coordinates: [[lng, lat], ...] }
    steps: normalizeSteps(r),
    roadProfile: extractRoadProfile(r),
  }));
}

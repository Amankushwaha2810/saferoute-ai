import { env } from '../config/env.js';
import { haversineMeters, pointToPolylineMeters, polylineBoundingBox } from './osrm.js';
import { searchBoundedPoi } from './nominatim.js';

const corridorCache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;

const OVERPASS_MIRRORS = [
  env.overpassBaseUrl,
  'https://overpass.private.coffee/api/interpreter',
].filter((v, idx, arr) => v && arr.indexOf(v) === idx);

async function postOverpass(ql, timeoutMs = 5500) {
  let lastErr;
  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'User-Agent': env.nominatimUserAgent,
        },
        body: `data=${encodeURIComponent(ql)}`,
        signal: AbortSignal.timeout(timeoutMs),
      });
      const ct = res.headers.get('content-type') || '';
      const text = await res.text();
      if (!res.ok || !ct.includes('json')) {
        throw new Error(`Overpass non-JSON response (${res.status})`);
      }
      const json = JSON.parse(text);
      if (json.remark && !json.elements?.length) {
        throw new Error(json.remark);
      }
      return json;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Overpass endpoints unavailable');
}

function bboxKey(bbox) {
  return [
    bbox.minLat.toFixed(3),
    bbox.minLng.toFixed(3),
    bbox.maxLat.toFixed(3),
    bbox.maxLng.toFixed(3),
  ].join(',');
}

/**
 * Fetches real OpenStreetMap tags inside the bounding box of all candidate routes:
 * - Street lighting tags (way[highway][lit], node[highway=street_lamp])
 * - Public facilities (police, hospital, clinic, emergency)
 * - Public activity indicators (bus stops, rail/metro stations, open/public amenities)
 * - Pedestrian accessibility tags (sidewalk, footway)
 *
 * Returns { available: false } if Overpass is unreachable or bbox is too huge (> ~0.25 deg),
 * ensuring we NEVER fabricate lighting or facility coverage.
 */
export async function fetchCorridorOsmContext(allCoords) {
  const bbox = polylineBoundingBox(allCoords, 350);
  const latSpan = bbox.maxLat - bbox.minLat;
  const lngSpan = bbox.maxLng - bbox.minLng;

  // Guard against overly huge regional routes timing out Overpass public endpoint
  if (latSpan > 0.35 || lngSpan > 0.35) {
    return {
      available: false,
      reason: 'Corridor exceeds live Overpass query span (>35 km); detailed OSM tag audit skipped.',
      queriedAt: new Date().toISOString(),
      source: 'OpenStreetMap Overpass API',
      elements: [],
    };
  }

  const key = bboxKey(bbox);
  const cached = corridorCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const s = bbox.minLat.toFixed(5);
  const w = bbox.minLng.toFixed(5);
  const n = bbox.maxLat.toFixed(5);
  const e = bbox.maxLng.toFixed(5);

  const ql = `
[out:json][timeout:10];
(
  way["highway"]["lit"](${s},${w},${n},${e});
  node["highway"="street_lamp"](${s},${w},${n},${e});
  way["highway"]["sidewalk"](${s},${w},${n},${e});
  node["amenity"~"^(police|hospital|clinic|pharmacy|fuel|restaurant|cafe|convenience|bank)$"](${s},${w},${n},${e});
  way["amenity"~"^(police|hospital|clinic)$"](${s},${w},${n},${e});
  node["public_transport"](${s},${w},${n},${e});
  node["highway"="bus_stop"](${s},${w},${n},${e});
  node["railway"~"^(station|halt|subway_entrance)$"](${s},${w},${n},${e});
);
out center 300;
  `.trim();

  try {
    const json = await postOverpass(ql, 5500);
    const elements = json.elements || [];
    const data = {
      available: true,
      queriedAt: new Date().toISOString(),
      source: 'OpenStreetMap Overpass API',
      elements,
    };

    if (corridorCache.size > 100) {
      corridorCache.delete(corridorCache.keys().next().value);
    }
    corridorCache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
    return data;
  } catch {
    return {
      available: false,
      reason: 'OpenStreetMap Overpass tag query unavailable or rate-limited; street lighting & amenity tag coverage cannot be verified automatically.',
      queriedAt: new Date().toISOString(),
      source: 'OpenStreetMap Overpass API',
      elements: [],
    };
  }
}

export function extractRouteOsmSignals(routeCoords, osmContext) {
  if (!osmContext?.available) {
    return {
      osmAvailable: false,
      osmReason: osmContext?.reason || 'OpenStreetMap context unavailable.',
      litYesWays: 0,
      litNoWays: 0,
      streetLamps: 0,
      sidewalkTaggedWays: 0,
      publicFacilities: [],
      activityIndicators: [],
    };
  }

  let litYesWays = 0;
  let litNoWays = 0;
  let streetLamps = 0;
  let sidewalkTaggedWays = 0;
  const publicFacilities = [];
  const activityIndicators = [];

  for (const el of osmContext.elements) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (lat == null || lng == null) continue;

    const dist = pointToPolylineMeters(lat, lng, routeCoords);
    if (dist > 250) continue;

    const tags = el.tags || {};

    if (tags.highway === 'street_lamp' && dist <= 100) {
      streetLamps++;
    }
    if (tags.lit && dist <= 120) {
      if (['yes', '24/7', 'automatic', 'sunset-sunrise'].includes(tags.lit)) litYesWays++;
      else if (['no', 'disused'].includes(tags.lit)) litNoWays++;
    }
    if (tags.sidewalk && tags.sidewalk !== 'no' && dist <= 120) {
      sidewalkTaggedWays++;
    }

    const amenity = tags.amenity;
    if (['police', 'hospital', 'clinic'].includes(amenity)) {
      publicFacilities.push({
        id: `${el.type}-${el.id}`,
        type: amenity,
        name: tags.name || `${amenity.charAt(0).toUpperCase() + amenity.slice(1)}`,
        lat,
        lng,
        distanceFromRouteMeters: Math.round(dist),
      });
    } else if (
      ['pharmacy', 'fuel', 'restaurant', 'cafe', 'convenience', 'bank'].includes(amenity) ||
      tags.public_transport ||
      tags.highway === 'bus_stop' ||
      tags.railway
    ) {
      activityIndicators.push({
        id: `${el.type}-${el.id}`,
        type: amenity || tags.public_transport || tags.railway || 'bus_stop',
        name: tags.name || tags.highway || tags.railway || amenity || 'Transit Stop',
        lat,
        lng,
        distanceFromRouteMeters: Math.round(dist),
      });
    }
  }

  return {
    osmAvailable: true,
    litYesWays,
    litNoWays,
    streetLamps,
    sidewalkTaggedWays,
    publicFacilities: publicFacilities.slice(0, 25),
    activityIndicators: activityIndicators.slice(0, 40),
  };
}

export async function findNearbyEmergencyServices(lat, lng, radiusMeters = 3500) {
  const ql = `
[out:json][timeout:10];
(
  node["amenity"="police"](around:${radiusMeters},${lat},${lng});
  way["amenity"="police"](around:${radiusMeters},${lat},${lng});
  node["amenity"~"^(hospital|clinic)$"](around:${radiusMeters},${lat},${lng});
  way["amenity"~"^(hospital|clinic)$"](around:${radiusMeters},${lat},${lng});
);
out center 30;
  `.trim();

  try {
    const json = await postOverpass(ql, 5500);

    const items = (json.elements || [])
      .map((el) => {
        const elLat = el.lat ?? el.center?.lat;
        const elLng = el.lon ?? el.center?.lon;
        if (elLat == null || elLng == null) return null;
        const type = el.tags?.amenity || 'facility';
        return {
          id: `${el.type}-${el.id}`,
          type,
          name: el.tags?.name || (type === 'police' ? 'Police Station' : 'Hospital / Clinic'),
          phone: el.tags?.phone || el.tags?.['contact:phone'] || null,
          address: el.tags?.['addr:street'] || el.tags?.['addr:full'] || null,
          lat: elLat,
          lng: elLng,
          distanceMeters: Math.round(haversineMeters(lat, lng, elLat, elLng)),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.distanceMeters - b.distanceMeters);

    return {
      available: true,
      source: 'OpenStreetMap Overpass API',
      queriedAt: new Date().toISOString(),
      policeStations: items.filter((i) => i.type === 'police').slice(0, 6),
      hospitals: items.filter((i) => i.type === 'hospital' || i.type === 'clinic').slice(0, 6),
    };
  } catch {
    // Fallback to OpenStreetMap Nominatim bounded POI search
    try {
      const latPad = radiusMeters / 110540;
      const lngPad = radiusMeters / (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
      const bbox = {
        minLat: lat - latPad,
        maxLat: lat + latPad,
        minLng: lng - lngPad,
        maxLng: lng + lngPad,
      };
      const policeRaw = await searchBoundedPoi('police', bbox, 6);
      const hospRaw = await searchBoundedPoi('hospital', bbox, 6);

      const enrich = (arr, kind) => {
        const seen = new Set();
        return arr
          .map((item) => ({
            ...item,
            type: kind,
            phone: null,
            distanceMeters: Math.round(haversineMeters(lat, lng, item.lat, item.lng)),
          }))
          .filter((item) => {
            if (item.distanceMeters > radiusMeters) return false;
            const key = `${item.name}:${item.lat.toFixed(4)}:${item.lng.toFixed(4)}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          })
          .sort((a, b) => a.distanceMeters - b.distanceMeters);
      };

      return {
        available: true,
        source: 'OpenStreetMap Nominatim',
        queriedAt: new Date().toISOString(),
        policeStations: enrich(policeRaw, 'police'),
        hospitals: enrich(hospRaw, 'hospital'),
      };
    } catch (nomErr) {
      return {
        available: false,
        reason: `Unable to fetch nearby facilities from OpenStreetMap (${nomErr.message}).`,
        source: 'OpenStreetMap',
        queriedAt: new Date().toISOString(),
        policeStations: [],
        hospitals: [],
      };
    }
  }
}

import { env } from '../config/env.js';

const cache = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;
let lastRequestAt = 0;
let queue = Promise.resolve();

function scheduleNominatim(fn) {
  const run = async () => {
    const elapsed = Date.now() - lastRequestAt;
    if (elapsed < 1100) {
      await new Promise((r) => setTimeout(r, 1100 - elapsed));
    }
    lastRequestAt = Date.now();
    return fn();
  };
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
}

function getCached(key) {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    cache.delete(key);
    return null;
  }
  return item.data;
}

function setCached(key, data) {
  if (cache.size > 500) {
    const firstKey = cache.keys().next().value;
    cache.delete(firstKey);
  }
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

export async function searchLocations(query, limit = 6) {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const cacheKey = `search:${trimmed.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const url = new URL('/search', env.nominatimBaseUrl);
  url.searchParams.set('q', trimmed);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('limit', String(limit));

  const results = await scheduleNominatim(async () => {
    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent': env.nominatimUserAgent,
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      throw new Error(`Nominatim search failed (${res.status})`);
    }
    return res.json();
  });

  const normalized = (results || []).map((item) => ({
    place_id: item.place_id,
    display_name: item.display_name,
    short_name:
      item.name ||
      item.address?.road ||
      item.address?.neighbourhood ||
      item.address?.suburb ||
      item.address?.city ||
      item.display_name.split(',')[0],
    area: item.address?.suburb || item.address?.neighbourhood || item.address?.city_district || item.address?.city || '',
    city: item.address?.city || item.address?.town || item.address?.village || item.address?.state_district || '',
    lat: Number(item.lat),
    lng: Number(item.lon),
    type: item.type,
    category: item.category,
  }));

  setCached(cacheKey, normalized);
  return normalized;
}

export async function reverseGeocode(lat, lng) {
  const roundedLat = Number(lat).toFixed(5);
  const roundedLng = Number(lng).toFixed(5);
  const cacheKey = `rev:${roundedLat}:${roundedLng}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const url = new URL('/reverse', env.nominatimBaseUrl);
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('lon', String(lng));
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '1');

  const data = await scheduleNominatim(async () => {
    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent': env.nominatimUserAgent,
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      throw new Error(`Nominatim reverse geocode failed (${res.status})`);
    }
    return res.json();
  });

  const result = {
    display_name: data.display_name || `${roundedLat}, ${roundedLng}`,
    short_name:
      data.name ||
      data.address?.road ||
      data.address?.neighbourhood ||
      data.address?.suburb ||
      `${roundedLat}, ${roundedLng}`,
    area: data.address?.suburb || data.address?.neighbourhood || data.address?.city || '',
    lat: Number(lat),
    lng: Number(lng),
  };

  setCached(cacheKey, result);
  return result;
}

export async function searchBoundedPoi(query, bbox, limit = 6) {
  const cacheKey = `poi:${query}:${bbox.minLat.toFixed(3)},${bbox.minLng.toFixed(3)},${bbox.maxLat.toFixed(3)},${bbox.maxLng.toFixed(3)}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const url = new URL('/search', env.nominatimBaseUrl);
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('bounded', '1');
  url.searchParams.set(
    'viewbox',
    `${bbox.minLng.toFixed(5)},${bbox.maxLat.toFixed(5)},${bbox.maxLng.toFixed(5)},${bbox.minLat.toFixed(5)}`
  );
  url.searchParams.set('limit', String(limit));

  const results = await scheduleNominatim(async () => {
    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent': env.nominatimUserAgent,
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Nominatim POI search failed (${res.status})`);
    return res.json();
  });

  const normalized = (results || []).map((item) => ({
    id: `nom-${item.place_id}`,
    name: item.name || item.display_name.split(',')[0],
    address: item.display_name,
    lat: Number(item.lat),
    lng: Number(item.lon),
    type: item.type,
  }));

  setCached(cacheKey, normalized);
  return normalized;
}


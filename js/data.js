import { validateHourly } from './plan.js';

// Data layer: live Open-Meteo Air Quality API (keyless, CORS-enabled) with cached-snapshot fallback.
const AQ = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';

// How long the live forecast may take before a preset city switches to its saved sample.
export const LIVE_TIMEOUT_MS = 8000;

async function getJson(url, ms = LIVE_TIMEOUT_MS) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

function validate(j) {
  validateHourly(j?.hourly);
  return j;
}

export async function fetchLive(lat, lon) {
  const url = `${AQ}?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}` +
    '&hourly=pm10,pm2_5,us_aqi&current=pm2_5,pm10,us_aqi&timezone=auto&forecast_days=2';
  const j = validate(await getJson(url, LIVE_TIMEOUT_MS));
  return { source: 'live', fetchedAt: new Date().toISOString(), fetchedAtMs: Date.now(), timezone: j.timezone, current: j.current, hourly: j.hourly };
}

let snapshotPromise;
export function loadSnapshots() {
  snapshotPromise ??= getJson('./data/snapshots.json', 8000).catch((err) => {
    snapshotPromise = undefined; // allow a retry after a transient failure
    throw err;
  });
  return snapshotPromise;
}

export async function fetchCached(id) {
  const snap = await loadSnapshots();
  const c = snap.cities?.[id];
  if (!c) throw new Error('no cached snapshot for this place');
  return { source: 'cached', fetchedAt: snap.generatedAt, timezone: c.timezone, current: c.current, hourly: validate(c).hourly };
}

// Preset places fall back to the cached snapshot; searched places cannot. An automatic fallback
// records why (timeout vs unreachable/invalid) so the page can tell the teacher what happened.
export async function loadPlace(place, { forceCached = false } = {}) {
  if (forceCached && place.id) return fetchCached(place.id);
  try {
    return await fetchLive(place.lat, place.lon);
  } catch (err) {
    if (!place.id) throw err;
    const cached = await fetchCached(place.id);
    const fallback = err?.name === 'AbortError'
      ? { reason: 'timeout', seconds: LIVE_TIMEOUT_MS / 1000 }
      : { reason: 'unavailable' };
    return { ...cached, fallback };
  }
}

export async function searchPlaces(query) {
  const q = query.trim();
  if (q.length < 2) return [];
  const j = await getJson(`${GEO}?name=${encodeURIComponent(q)}&count=6&language=en&format=json`);
  return (j.results ?? []).map((r) => ({
    name: r.name,
    state: [r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

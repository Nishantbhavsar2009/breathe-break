// Running clock for the displayed location. The API gives the place's local time at fetch
// (current.time, no zone suffix); we advance it by the elapsed device time since the fetch,
// so "now", Today/Tomorrow and staleness stay right in a tab left open.
export const STALE_MS = 30 * 60 * 1000;

export function localNow(result, nowMs) {
  const c = result?.current?.time;
  if (!c || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(c) || typeof result.fetchedAtMs !== 'number') return null;
  const base = Date.parse(`${c}:00Z`); // treated as a naive clock reading, not a real UTC instant
  if (Number.isNaN(base)) return null;
  const iso = new Date(base + Math.max(0, nowMs - result.fetchedAtMs)).toISOString();
  return { date: iso.slice(0, 10), hour: Number(iso.slice(11, 13)), minute: Number(iso.slice(14, 16)) };
}

export const isStale = (result, nowMs) =>
  result?.source === 'live' && typeof result.fetchedAtMs === 'number' && nowMs - result.fetchedAtMs > STALE_MS;

export const addDay = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

// Relative word for a date against the place's local date; null when unknown or for cached data.
export function relativeDay(result, date, nowMs) {
  if (result?.source !== 'live') return null;
  const n = localNow(result, nowMs);
  if (!n) return null;
  if (date === n.date) return 'Today';
  if (date === addDay(n.date)) return 'Tomorrow';
  if (date < n.date) return 'Past';
  return null;
}

// Changes whenever something time-dependent on screen must be redrawn (hour, date, staleness).
export function tickSignature(result, nowMs) {
  const n = localNow(result, nowMs);
  return `${n ? `${n.date}T${n.hour}` : 'x'}|${isStale(result, nowMs) ? 'stale' : 'fresh'}`;
}

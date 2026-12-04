// Location clock uses the device instant and the API's IANA timezone, not the
// API sample time (which can lag). This also follows daylight-saving transitions.
export const STALE_MS = 30 * 60 * 1000;

export function localNow(result, nowMs) {
  if (!result?.timezone || !Number.isFinite(nowMs)) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: result.timezone, calendar: 'gregory', numberingSystem: 'latn',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(nowMs));
    const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
  } catch {
    return null; // An unavailable/invalid zone must not silently use the device zone.
  }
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
// Live data also redraws every quarter hour, because "better slot" suggestions must not offer a
// start time that has already passed (they use 15-minute steps).
export function tickSignature(result, nowMs) {
  const n = localNow(result, nowMs);
  const q = n && result?.source === 'live' ? `:${Math.floor(n.minute / 15)}` : '';
  return `${n ? `${n.date}T${n.hour}${q}` : 'x'}|${isStale(result, nowMs) ? 'stale' : 'fresh'}`;
}

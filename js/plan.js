// Turns hourly particulate data into a school-day plan. Pure functions, no DOM.
import { naqi, naqiCategory } from './naqi.js';

export const MODES = {
  // Thresholds are on the NAQI scale. These are this app's school-policy choices,
  // NOT official CPCB advice: green <= greenMax, amber <= amberMax, else red.
  standard: { greenMax: 100, amberMax: 200 },
  cautious: { greenMax: 50, amberMax: 150 }, // e.g. asthma / young children
};

export function statusFor(index, mode = 'standard') {
  if (index === null || index === undefined) return 'unknown';
  const m = MODES[mode] ?? MODES.standard;
  if (index <= m.greenMax) return 'green';
  if (index <= m.amberMax) return 'amber';
  return 'red';
}

// 'unknown' (missing data) ranks above amber and below red, so a gap can never read as green.
const RANK = { green: 0, amber: 1, unknown: 2, red: 3 };
export const worst = (list) =>
  list.length ? list.reduce((w, s) => (RANK[s] > RANK[w] ? s : w), 'green') : 'unknown';

const TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const epochHour = (t) => Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10), +t.slice(11, 13)) / 3600000;
// A usable concentration is a finite, non-negative number; anything else counts as missing.
const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

function validCalendar(t) {
  const d = new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10), +t.slice(11, 13)));
  return d.toISOString().slice(0, 13) === t.slice(0, 13) && +t.slice(11, 13) < 24;
}

// Rejects malformed payloads (they then reach the caller's error/fallback path).
export function validateHourly(h) {
  if (!h || !Array.isArray(h.time) || h.time.length === 0) throw new Error('empty forecast');
  if (!Array.isArray(h.pm2_5) || !Array.isArray(h.pm10)) throw new Error('missing particulate series');
  if (h.pm2_5.length !== h.time.length || h.pm10.length !== h.time.length) throw new Error('misaligned series');
  if (!h.time.every((t) => typeof t === 'string' && TS.test(t) && t.endsWith(':00') && validCalendar(t))) throw new Error('bad timestamps');
  for (let i = 1; i < h.time.length; i++) if (epochHour(h.time[i]) <= epochHour(h.time[i - 1])) throw new Error('timestamps not strictly increasing');
  return h;
}

// data: { time:[ 'YYYY-MM-DDTHH:MM' ], pm2_5:[], pm10:[], us_aqi:[] } (local time of the place).
// Each hour uses a trailing 3-hour mean (by clock time, so omitted timestamps are not bridged).
// Coverage rule: the current hour must have a reading and at least half of the window
// (2 of 3; fewer only at the very start of the series). Both PM2.5 and PM10 must pass, otherwise
// the hour's index is null (unknown). The official NAQI uses 24-hour means, so this is indicative only.
export function buildHours(data, window = 3) {
  validateHourly(data);
  const byEpoch = new Map(data.time.map((t, i) => [epochHour(t), i]));
  const first = Math.min(...byEpoch.keys());
  const mean = (arr, e) => {
    const needed = Math.min(window, e - first + 1);
    const cur = byEpoch.get(e);
    if (cur === undefined || !isNum(arr[cur])) return null;
    let sum = 0;
    let n = 0;
    for (let k = e - window + 1; k <= e; k++) {
      const idx = byEpoch.get(k);
      if (idx !== undefined && isNum(arr[idx])) { sum += arr[idx]; n++; }
    }
    return n >= Math.ceil(needed / 2) ? sum / n : null;
  };
  return data.time.map((t, i) => {
    const e = epochHour(t);
    const pm25 = mean(data.pm2_5, e);
    const pm10 = mean(data.pm10, e);
    const index = pm25 !== null && pm10 !== null ? naqi(pm25, pm10) : null;
    return {
      time: t, date: t.slice(0, 10), hour: Number(t.slice(11, 13)),
      pm25, pm10, usAqi: data.us_aqi?.[i] ?? null, naqi: index, category: naqiCategory(index),
    };
  });
}

export const hoursForDate = (hours, date) => hours.filter((h) => h.date === date);

export const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
export const fmt = (min) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export const DEFAULT_SCHEDULE = [
  { id: 'assembly', start: '08:00', minutes: 20, kind: 'assembly' },
  { id: 'recess', start: '10:30', minutes: 20, kind: 'recess' },
  { id: 'lunch', start: '12:30', minutes: 40, kind: 'recess' },
  { id: 'pe', start: '14:00', minutes: 45, kind: 'pe' },
  { id: 'dismissal', start: '15:30', minutes: 20, kind: 'dismissal' },
];

// Status of one block = worst status of every clock hour it overlaps. Any overlapped hour with
// no usable reading makes the block 'unknown' (never green) and is listed in missingHours.
export function evaluateBlock(dayHours, block, mode) {
  const s = toMin(block.start);
  const e = s + block.minutes;
  const expected = [];
  for (let hr = Math.floor(s / 60); hr < Math.ceil(e / 60); hr++) expected.push(hr);
  const statuses = [];
  const missingHours = [];
  let peak = null;
  for (const hr of expected) {
    const x = dayHours.find((d) => d.hour === hr);
    if (!x || x.naqi === null) { missingHours.push(hr); statuses.push('unknown'); continue; }
    statuses.push(statusFor(x.naqi, mode));
    if (!peak || x.naqi > peak.naqi) peak = x;
  }
  return {
    ...block, end: fmt(e), status: worst(statuses),
    peakNaqi: peak ? peak.naqi : null, peak, hours: expected,
    missingHours, incomplete: missingHours.length > 0,
  };
}

export const evaluateSchedule = (dayHours, schedule, mode) =>
  schedule.map((b) => evaluateBlock(dayHours, b, mode));

// Contiguous runs of green hours inside the school day, e.g. [{from:7,to:10}] (to is exclusive).
export function greenWindows(dayHours, mode, fromHour = 7, toHour = 17) {
  const out = [];
  let run = null;
  for (let hr = fromHour; hr < toHour; hr++) {
    const h = dayHours.find((x) => x.hour === hr);
    const ok = h && statusFor(h.naqi, mode) === 'green';
    if (ok) {
      if (!run) run = { from: hr, to: hr + 1 };
      else run.to = hr + 1;
    } else if (run) {
      out.push(run);
      run = null;
    }
  }
  if (run) out.push(run);
  return out;
}

// One summary of the scheduled periods; hero, cards, notices and kids' page all read from this.
export function planSummary(blocks) {
  if (!blocks.length) return null;
  const counts = { green: 0, amber: 0, red: 0, unknown: 0 };
  for (const b of blocks) counts[b.status]++;
  const withPeak = blocks.filter((b) => b.peak);
  const peak = withPeak.length ? withPeak.reduce((a, b) => (b.peak.naqi > a.peak.naqi ? b : a)).peak : null;
  return { status: worst(blocks.map((b) => b.status)), counts, peak, incomplete: blocks.some((b) => b.incomplete) };
}

// Audience-level headline key. Play periods drive the "play" message; a dismissal-only change
// is reported as 'pickup' so no audience is told play moved when only pickup changed.
export function audienceKey(blocks, fallback = 'unknown') {
  if (!blocks?.length) return fallback;
  const play = worst(blocks.filter((b) => b.kind !== 'dismissal').map((b) => b.status));
  const pickup = worst(blocks.filter((b) => b.kind === 'dismissal').map((b) => b.status));
  const hasPlay = blocks.some((b) => b.kind !== 'dismissal');
  if (!hasPlay) return pickup === 'green' ? 'green' : 'pickup';
  if (play !== 'green') return play;
  return blocks.some((b) => b.kind === 'dismissal') && pickup !== 'green' ? 'pickup' : 'green';
}

// "Better slot" for one amber/red/incomplete play period: the free start time (15-minute steps,
// school day 07:00-16:00 by default, not overlapping any other scheduled period, not before
// `notBefore`, not before assembly ends, not after dismissal starts) whose forecast gives a strictly better complete colour under the SAME thresholds.
// Best colour wins, then the lowest worst-hour index, then the start closest to the current one.
// Assembly and dismissal are not moved. Returns null when nothing is better. Arithmetic only:
// it adds no new health rule, and a teacher still decides.
const MOVABLE = new Set(['recess', 'pe']);
export function betterSlot(dayHours, block, schedule, mode, { notBefore = null, dayStart = '07:00', dayEnd = '16:00', step = 15 } = {}) {
  if (!block || !MOVABLE.has(block.kind) || block.status === 'green') return null;
  const others = schedule.filter((b) => b.id !== block.id).map((b) => [toMin(b.start), toMin(b.start) + b.minutes]);
  const cur = toMin(block.start);
  const assemblyEnd = Math.max(0, ...schedule.filter((b) => b.kind === 'assembly').map((b) => toMin(b.start) + b.minutes));
  const dismissalStart = Math.min(toMin(dayEnd), ...schedule.filter((b) => b.kind === 'dismissal').map((b) => toMin(b.start)));
  const first = Math.max(toMin(dayStart), assemblyEnd, notBefore ? toMin(notBefore) : 0);
  let best = null;
  for (let s = Math.ceil(first / step) * step; s + block.minutes <= dismissalStart; s += step) {
    const e = s + block.minutes;
    if (s === cur || others.some(([a, b]) => s < b && e > a)) continue;
    const c = evaluateBlock(dayHours, { ...block, start: fmt(s) }, mode);
    if (c.status !== 'green' && c.status !== 'amber') continue; // incomplete is never an improvement
    if (RANK[c.status] >= RANK[block.status]) continue;
    const key = [RANK[c.status], c.peakNaqi, Math.abs(s - cur)];
    if (!best || cmp(key, best.key) < 0) best = { key, slot: c };
  }
  return best ? { start: best.slot.start, end: best.slot.end, status: best.slot.status, peakNaqi: best.slot.peakNaqi } : null;
}
const cmp = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };

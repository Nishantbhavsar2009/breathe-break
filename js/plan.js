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

const RANK = { green: 0, amber: 1, red: 2, unknown: -1 };
export const worst = (list) =>
  list.reduce((w, s) => (RANK[s] > RANK[w] ? s : w), 'unknown');

function trailingMean(arr, i, window) {
  let sum = 0;
  let n = 0;
  for (let k = Math.max(0, i - window + 1); k <= i; k++) {
    if (typeof arr[k] === 'number' && Number.isFinite(arr[k])) {
      sum += arr[k];
      n++;
    }
  }
  return n ? sum / n : null;
}

// data: { time:[ 'YYYY-MM-DDTHH:MM' ], pm2_5:[], pm10:[], us_aqi:[] } (local time of the place).
// Each hour uses a trailing 3-hour mean to damp single-hour spikes; the official NAQI
// uses 24-hour means, so the result is an indicative index for planning, not a regulatory AQI.
export function buildHours(data, window = 3) {
  return data.time.map((t, i) => {
    const pm25 = trailingMean(data.pm2_5, i, window);
    const pm10 = trailingMean(data.pm10, i, window);
    const index = naqi(pm25, pm10);
    return {
      time: t,
      date: t.slice(0, 10),
      hour: Number(t.slice(11, 13)),
      pm25,
      pm10,
      usAqi: data.us_aqi?.[i] ?? null,
      naqi: index,
      category: naqiCategory(index),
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

// Status of one outdoor block = worst status of every clock hour it overlaps.
export function evaluateBlock(dayHours, block, mode) {
  const s = toMin(block.start);
  const e = s + block.minutes;
  const overlapped = dayHours.filter((h) => h.hour * 60 < e && h.hour * 60 + 60 > s);
  const statuses = overlapped.map((h) => statusFor(h.naqi, mode));
  const peak = overlapped.reduce((m, h) => (h.naqi !== null && h.naqi > m ? h.naqi : m), -1);
  return {
    ...block,
    end: fmt(e),
    status: statuses.length ? worst(statuses) : 'unknown',
    peakNaqi: peak < 0 ? null : peak,
    hours: overlapped.map((h) => h.hour),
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

// Summary for the day across the school hours (07:00-16:59).
export function daySummary(dayHours, mode, fromHour = 7, toHour = 17) {
  const school = dayHours.filter((h) => h.hour >= fromHour && h.hour < toHour && h.naqi !== null);
  if (!school.length) return null;
  const peak = school.reduce((a, b) => (b.naqi > a.naqi ? b : a));
  const mean = (k) => school.reduce((s, h) => s + h[k], 0) / school.length;
  return {
    peak,
    avgPm25: mean('pm25'),
    avgPm10: mean('pm10'),
    avgNaqi: Math.round(school.reduce((s, h) => s + h.naqi, 0) / school.length),
    status: worst(school.map((h) => statusFor(h.naqi, mode))),
    greenHours: school.filter((h) => statusFor(h.naqi, mode) === 'green').length,
    total: school.length,
  };
}

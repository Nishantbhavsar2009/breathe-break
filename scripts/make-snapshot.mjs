// Fetches live data for the preset cities and saves a cached snapshot (fallback when the API is down).
import { writeFileSync } from 'node:fs';
import { PRESETS } from '../js/presets.js';

const out = { generatedAt: new Date().toISOString(), source: 'Open-Meteo Air Quality API (CAMS model)', cities: {} };
for (const p of PRESETS) {
  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${p.lat}&longitude=${p.lon}&hourly=pm10,pm2_5,us_aqi&current=pm2_5,pm10,us_aqi&timezone=auto&forecast_days=2`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${p.id}: HTTP ${r.status}`);
  const j = await r.json();
  out.cities[p.id] = { timezone: j.timezone, current: j.current, hourly: j.hourly };
  console.log(p.id, j.current.time, 'pm2.5', j.current.pm2_5);
}
writeFileSync(new URL('../data/snapshots.json', import.meta.url), JSON.stringify(out));

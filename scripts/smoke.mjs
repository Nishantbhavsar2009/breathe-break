// Headless regression suite. Usage: node scripts/smoke.mjs <baseUrl> [outDir]
// Correctness checks run against deterministic fixtures (intercepted API); a separate
// real-feed check at the end confirms the live API still works end to end.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const base = process.argv[2] ?? 'http://localhost:48217';
const out = process.argv[3] ?? 'screenshots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
let failed = false;
const fail = (m) => { console.error('FAIL', m); failed = true; process.exitCode = 1; };
const ok = (m) => console.log('ok  ', m);
const check = (cond, m) => (cond ? ok(m) : fail(m));
const AQ = '**/air-quality-api.open-meteo.com/**';
const GEO = '**/geocoding-api.open-meteo.com/**';
const RANK = { green: 0, amber: 1, unknown: 2, red: 3 };

// Fixture: two days from `day1`; hours 6-11 red, 12-14 amber, rest clean. `now` = current.time at fetch.
function fixture(day1, now, mutate) {
  const d2 = new Date(Date.parse(`${day1}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  const time = [], pm2_5 = [], pm10 = [], us_aqi = [];
  for (const day of [day1, d2]) for (let h = 0; h < 24; h++) {
    time.push(`${day}T${String(h).padStart(2, '0')}:00`);
    const band = h >= 6 && h < 12 ? [200, 220] : h >= 12 && h < 15 ? [70, 80] : [10, 12];
    pm2_5.push(band[0]); pm10.push(band[1]); us_aqi.push(60);
  }
  const j = { timezone: 'Asia/Kolkata', current: { time: now, pm2_5: 10, pm10: 12, us_aqi: 40 }, hourly: { time, pm2_5, pm10, us_aqi } };
  mutate?.(j);
  return j;
}
async function newPage({ w = 1280, h = 900, day1 = '2026-12-02', now = '2026-12-02T10:10', mutate, noApi, clock = true, perms = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(perms ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}) });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errors.push(m.text()); });
  if (clock) await p.clock.install({ time: new Date('2026-12-02T04:40:00Z') });
  if (noApi === 'abort') await p.route(AQ, (r) => r.abort());
  else if (noApi) await p.route(AQ, (r) => r.fulfill({ json: noApi }));
  else if (noApi !== false && day1) await p.route(AQ, (r) => r.fulfill({ json: fixture(day1, now, mutate) }));
  await p.route(GEO, (r) => r.fulfill({ json: { results: [{ name: 'Pune', latitude: 18.5, longitude: 73.8, admin1: 'Maharashtra', country: 'India' }] } }));
  return p;
}
const ready = (p) => p.waitForSelector('#plan:not([hidden])', { timeout: 25000 });
const heroStatus = async (p) => (await p.getAttribute('#hero', 'class')).split(' ')[1];
const tick = (p) => p.evaluate(() => window.__breatheTick());
const nowMarker = (p) => p.$$eval('#strip .cell.now', (c) => c.map((x) => x.textContent));
const pageText = (p) => p.textContent('main');

// ---- 1. Plan, consistency (per-period match in both languages) ----
let p = await newPage();
await p.goto(base);
await ready(p);
check((await p.locator('#banner.cached').count()) === 0, 'fixture plan loaded as live');
await p.screenshot({ path: `${out}/01-delhi-plan.png`, fullPage: true });
const cards = await p.$$eval('#blocks .block:has(.dec)', (els) => els.map((e) => ({
  cls: e.className.split(' ')[1], name: e.querySelector('h3 span').textContent, nameHi: e.querySelector('.hi').textContent,
  decEn: e.querySelector('.dec span:nth-child(1)').textContent, decHi: e.querySelector('.dec .hi').textContent.replace(/^ · /, ''),
  start: e.querySelector('input[type=time]').value, ends: e.querySelector('.time').textContent.match(/ends (\d\d:\d\d)/)[1],
})));
const fmt12 = (t) => t;
const worstCard = cards.reduce((w, c) => (RANK[c.cls] > RANK[w] ? c.cls : w), 'green');
check((await heroStatus(p)) === worstCard, `hero status (${await heroStatus(p)}) == worst card (${worstCard})`);
const nEn = await p.textContent('#noticeEn'); const nHi = await p.textContent('#noticeHi');
const toHHMM = async (c) => c; // card start is HH:MM in the input value already
check(cards.every((c) => nEn.includes(`• ${c.name} (${c.start}–${c.ends}): ${c.decEn}`) && nHi.includes(`• ${c.nameHi} (${c.start}–${c.ends}): ${c.decHi}`)), 'each period line (name, time, decision) matches its card in EN and HI');
check(!/\btoday\b|NAQI/i.test(nEn) && !/आज/.test(nHi), 'notices contain no "today"/"NAQI"');
check(!/\bfalse\b|undefined|NaN/.test(await pageText(p)), 'no stray false/undefined/NaN text');
check(/Forecast source: live, fetched/.test(nEn), 'notice carries fetch source/time');

// ---- 2. Modes, school name, keyboard tabs, kids ----
await p.click('#modes button[data-mode=cautious]');
await p.fill('#school', 'Sunrise Public School');
check((await p.textContent('#noticeEn')).includes('Sunrise Public School') && (await p.textContent('#noticeHi')).includes('अभिभावक'), 'school name flows into EN + HI notices');
await p.screenshot({ path: `${out}/03-parent-notice.png`, fullPage: true });
await p.focus('#tab-notice');
await p.keyboard.press('ArrowRight');
check(await p.evaluate(() => document.activeElement.id === 'tab-kids' && !document.getElementById('pane-kids').hidden), 'ArrowRight reaches Kids tab');
await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Enter');
check(await p.evaluate(() => document.querySelector('#kidLang [data-lang=hi]').getAttribute('aria-pressed') === 'true'), 'Hindi kids page via keyboard');
await p.screenshot({ path: `${out}/04-kids-page-hindi.png` });
await p.focus('#tab-kids'); await p.keyboard.press('ArrowLeft');
check(await p.evaluate(() => document.activeElement.id === 'tab-notice' && !document.getElementById('pane-notice').hidden), 'ArrowLeft returns to notice');
await p.click('#tab-kids');
const kidsText = await p.textContent('#kids');
check(/2 Dec 2026/.test(kidsText) && /\(\d\d:\d\d\):/.test(kidsText) && !/\btoday\b/i.test(kidsText), 'kids page names the date and periods, no "today"');

// ---- 3. Tomorrow ----
const dayBtns = await p.$$eval('#days button', (b) => b.map((x) => x.textContent));
check(/^Today, Wed 2 Dec 2026/.test(dayBtns[0]) && /^Tomorrow, Thu 3 Dec 2026/.test(dayBtns[1]), `day labels: ${dayBtns.join(' | ')}`);
await p.click('#days button >> nth=1');
const dateStr = (await p.textContent('#ttHead')).replace('Timetable for ', '');
const tEn = await p.textContent('#noticeEn'); const tHi = await p.textContent('#noticeHi');
check(tEn.includes(`Plan for ${dateStr}:`) && tHi.includes(`${dateStr} की योजना:`) && !/\btoday\b/i.test(tEn) && !/आज/.test(tHi), `tomorrow notice names ${dateStr}, no "today"`);
check(/3 Dec 2026/.test(await p.textContent('#kids')), 'kids panel shows tomorrow\'s date');

// ---- 4. Freshness: hour crossing, stale, copy + print ----
p = await newPage({ perms: true });
await p.goto(base); await ready(p);
check((await nowMarker(p)).length === 1 && /10h/.test((await nowMarker(p))[0]), 'now marker at 10h');
await p.clock.fastForward(45 * 60 * 1000); await tick(p); // 10:55, stale (>30 min)
check(/more than 30 minutes old/.test(await p.textContent('#fresh')), 'fetch line warns after 30 minutes');
const stale = await p.textContent('#noticeEn');
check(stale.startsWith('*** FORECAST MAY BE OUT OF DATE') && (await p.textContent('#noticeHi')).startsWith('*** पूर्वानुमान पुराना'), 'stale warning is inside both exported notices');
check(/may be out of date/.test(await p.textContent('#kids')), 'kids panel shows stale warning');
check(/10h/.test((await nowMarker(p))[0]), 'now marker still 10h at 10:55');
await p.clock.fastForward(10 * 60 * 1000); await tick(p); // 11:05
check(/11h/.test((await nowMarker(p))[0] ?? ''), 'now marker moves to 11h after the hour is crossed (no click)');
await p.click('#tab-notice');
await p.click('[data-copy=noticeEn]');
const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => null);
check(clip === null || clip.startsWith('*** FORECAST MAY BE OUT OF DATE'), clip === null ? 'clipboard unavailable here (skipped)' : 'copied notice keeps the stale warning');
await p.emulateMedia({ media: 'print' });
check(await p.evaluate(() => { const el = document.getElementById('noticeEn'); return el.offsetParent !== null && /OUT OF DATE/.test(el.textContent); }), 'print view still shows the notice with its warning');
await p.emulateMedia({ media: 'screen' });
await p.click('#refreshBtn');
await p.waitForFunction(() => !/more than 30 minutes/.test(document.getElementById('fresh').textContent));
ok('Refresh clears the stale state');

// ---- 5. Local midnight crossing ----
p = await newPage({ day1: '2026-12-01', now: '2026-12-01T23:50' });
await p.goto(base); await ready(p);
let d = await p.$$eval('#days button', (b) => b.map((x) => x.textContent));
check(/^Today, .*1 Dec/.test(d[0]) && /^Tomorrow, .*2 Dec/.test(d[1]), `before midnight: ${d.join(' | ')}`);
await p.clock.fastForward(15 * 60 * 1000); await tick(p);
d = await p.$$eval('#days button', (b) => b.map((x) => x.textContent));
check(/\(past\)/.test(d[0]) && /^Today, .*2 Dec/.test(d[1]), `after midnight: ${d.join(' | ')}`);

// ---- 6. Invalid / partial data ----
p = await newPage({ mutate: (j) => { j.hourly.pm2_5[10] = -100; for (let i = 0; i < j.hourly.time.length; i++) { const hr = +j.hourly.time[i].slice(11, 13); if (hr >= 12 && hr <= 13) j.hourly.pm2_5[i] = null; } } });
await p.goto(base); await ready(p);
const lunch = await p.$$eval('#blocks .block:has(.dec)', (els) => els.map((e) => ({ cls: e.className.split(' ')[1], t: e.textContent })));
check(lunch.some((c) => c.cls === 'unknown' && /Missing forecast hour/.test(c.t)), 'missing / negative readings -> incomplete block, flagged');
check((await heroStatus(p)) !== 'green', 'hero is not green with invalid data');
p = await newPage({ noApi: { hourly: { time: ['2026-12-01T00:00'], pm2_5: [1, 2], pm10: [1] } } });
await p.goto(base); await p.waitForSelector('#banner.cached', { timeout: 20000 });
ok('malformed live payload -> cached fallback');
p = await newPage({ mutate: (j) => { j.hourly.pm2_5[9] = -1; j.hourly.pm10[9] = 12; } });
await p.goto(base); await ready(p);
const strip9 = await p.$$eval('#strip .cell', (c) => c.map((x) => ({ cls: x.className, t: x.textContent })));
check(strip9.find((c) => /09h/.test(c.t))?.cls.includes('unknown'), 'negative PM2.5 hour shows as unknown in the strip');

// ---- 7. Slow first load: controls guarded ----
p = await newPage({ clock: false });
await p.route(AQ, async (r) => { await new Promise((s) => setTimeout(s, 2500)); r.fulfill({ json: fixture('2026-12-02', '2026-12-02T10:10') }); });
await p.goto(base);
check(await p.evaluate(() => [...document.querySelectorAll('#modes button')].every((b) => b.disabled)), 'mode buttons disabled while loading');
await p.fill('#school', 'Early Bird School');
await ready(p);
check((await p.textContent('#noticeEn')).includes('Early Bird School'), 'school text typed during load is preserved');

// ---- 8. Search, outage simulation, return to live ----
p = await newPage();
await p.goto(base); await ready(p);
await p.fill('#q', 'Pune'); await p.click('#searchForm button');
await p.click('#results button >> nth=0');
await p.waitForFunction(() => document.querySelector('#hero h2')?.textContent.startsWith('Pune'));
ok('search -> Pune plan');
await p.click('#presets button[data-id=delhi]');
await p.waitForFunction(() => document.querySelector('#hero h2')?.textContent.startsWith('Delhi'));
await p.click('#cachedBtn');
await p.waitForSelector('#banner.cached', { timeout: 10000 });
check(/HISTORICAL SAMPLE/.test(await p.textContent('#banner')), 'outage -> historical sample banner');
const cd = await p.$$eval('#days button', (b) => b.map((x) => x.textContent));
check(cd.every((t) => /historical sample/.test(t) && /2026/.test(t) && !/Today|Tomorrow/.test(t)), `cached day labels: ${cd.join(' | ')}`);
check((await p.textContent('#noticeEn')).startsWith('*** HISTORICAL SAMPLE') && !/\btoday\b/i.test(await p.textContent('#noticeEn')), 'cached notice flagged, no "today"');
await p.click('#tab-kids');
check(/saved example/.test(await p.textContent('#kids')), 'cached kids panel says saved example');
await p.screenshot({ path: `${out}/05-cached-fallback.png`, fullPage: true });
await p.click('#cachedBtn');
await p.waitForFunction(() => document.querySelector('#banner').hidden, null, { timeout: 15000 });
ok('return to live data hides banner');

// ---- 9. Mobile ----
p = await newPage({ w: 390, h: 844, noApi: 'abort' });
await p.goto(base); await p.waitForSelector('#banner.cached', { timeout: 20000 });
ok('API blocked -> auto cached fallback (mobile)');
await p.screenshot({ path: `${out}/06-mobile-cached.png`, fullPage: true });
p = await newPage({ w: 390, h: 844 });
await p.goto(base); await ready(p);
await p.screenshot({ path: `${out}/07-mobile-live.png`, fullPage: true });

// ---- 10. Real feed (not deterministic: reports, fails only on page errors) ----
p = await newPage({ noApi: false, clock: false });
await p.unroute?.(AQ);
await p.goto(base); await ready(p);
const real = (await p.locator('#banner.cached').count()) ? 'cached fallback' : 'live';
console.log(`info real-feed check: ${real}; hero ${await heroStatus(p)}; fresh line: ${(await p.textContent('#fresh')).slice(0, 60)}`);

if (errors.length) fail('console/page errors: ' + errors.join(' | ')); else ok('no console/page errors');
await browser.close();
if (failed) process.exit(1);

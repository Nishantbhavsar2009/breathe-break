// Usage: node scripts/smoke.mjs [baseUrl] [outDir] [--real-feed]
// Default: deterministic fixtures, no external requests. --real-feed adds an explicitly
// network-dependent diagnostic; cached fallback never counts as a verified live feed.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const args = process.argv.slice(2).filter((arg) => arg !== '--real-feed');
const realFeed = process.argv.includes('--real-feed');
const base = args[0] ?? 'http://localhost:48217';
const out = args[1] ?? `/private/tmp/breathe-break-smoke-${Date.now()}`;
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
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', ...(perms ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}) });
  if (noApi !== false) await ctx.route('**/*', (r) => {
    if (new URL(r.request().url()).origin === new URL(base).origin) return r.continue();
    fail(`unexpected external request in fixture suite: ${new URL(r.request().url()).origin}`);
    return r.abort();
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errors.push(m.text()); });
  // Keep the browser instant consistent with the fixture's local India clock, including midnight.
  if (clock) await p.clock.install({ time: new Date(`${now}:00+05:30`) });
  if (noApi === 'abort') await p.route(AQ, (r) => r.abort());
  else if (noApi) await p.route(AQ, (r) => r.fulfill({ json: noApi }));
  else if (noApi !== false && day1) await p.route(AQ, (r) => r.fulfill({ json: fixture(day1, now, mutate) }));
  await p.route(GEO, (r) => r.fulfill({ json: { results: [{ name: 'Pune', latitude: 18.5, longitude: 73.8, admin1: 'Maharashtra', country: 'India' }] } }));
  return p;
}
const ready = (p) => p.waitForSelector('#plan:not([hidden])', { timeout: 25000 });
const heroStatus = async (p) => (await p.getAttribute('#hero', 'class')).split(' ')[1];
const nowMarker = (p) => p.$$eval('#strip .cell.now', (c) => c.map((x) => x.textContent));
const pageText = (p) => p.textContent('main');
async function checkConsistency(p, label) {
  const cards = await p.$$eval('#blocks .block:has(.dec)', (els) => els.map((e) => ({
    cls: e.className.split(' ')[1], name: e.querySelector('h3 span').textContent, nameHi: e.querySelector('.hi').textContent,
    decEn: e.querySelector('.dec span:nth-child(1)').textContent, decHi: e.querySelector('.dec .hi').textContent.replace(/^ · /, ''),
    start: e.querySelector('input[type=time]').value, ends: e.querySelector('.time').textContent.match(/ends (\d\d:\d\d)/)[1],
  })));
  const worstCard = cards.reduce((w, c) => (RANK[c.cls] > RANK[w] ? c.cls : w), 'green');
  check((await heroStatus(p)) === worstCard, `${label}: hero agrees with worst scheduled card`);
  const en = await p.textContent('#noticeEn'); const hi = await p.textContent('#noticeHi');
  check(cards.length === 5 && cards.every((c) => en.split('\n').includes(`• ${c.name} (${c.start}–${c.ends}): ${c.decEn}`) && hi.split('\n').includes(`• ${c.nameHi} (${c.start}–${c.ends}): ${c.decHi}`)), `${label}: each EN/HI notice line matches its own period`);
  return cards;
}
async function checkCopy(p, id, label) {
  const expected = await p.textContent(`#${id}`);
  await p.click(`[data-copy=${id}]`);
  await p.waitForFunction((target) => document.querySelector(`[data-copy=${target}]`).textContent === 'Copied', id);
  const copied = await p.evaluate(() => navigator.clipboard.readText());
  check(copied === expected, label);
}

try {

// ---- 1. Plan, consistency (per-period match in both languages) ----
let p = await newPage();
await p.goto(base);
await ready(p);
check((await p.locator('#banner.cached').count()) === 0, 'fixture plan loaded as live');
const cls = await p.evaluate(() => new Promise((res) => { let v = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) v += e.value; }).observe({ type: 'layout-shift', buffered: true }); setTimeout(() => res(v), 300); }));
check(cls < 0.1, `first plan render keeps layout shift low (CLS ${cls.toFixed(3)} < 0.1)`);
await p.screenshot({ path: `${out}/01-delhi-plan.png`, fullPage: true });
await checkConsistency(p, 'initial plan');
check(await p.$$eval('#strip .cell.past', (c) => c.length > 0 && c.every((x) => getComputedStyle(x).opacity === '1' && /, past$/.test(x.getAttribute('aria-label')))), 'past hours keep full text contrast and are labelled "past"');
const liveSlots = await p.$$eval('#blocks .better', (els) => els.map((e) => e.textContent.match(/Better slot this day: (\d\d:\d\d)/)?.[1]));
check(liveSlots.length > 0 && liveSlots.every((t) => t && t >= '10:10'), `today's live better-slot suggestions never start in the past (now 10:10): ${liveSlots.join(', ')}`);
const nEn = await p.textContent('#noticeEn'); const nHi = await p.textContent('#noticeHi');
check(!/\btoday\b|NAQI/i.test(nEn) && !/आज/.test(nHi), 'notices contain no "today"/"NAQI"');
check(!/\bfalse\b|undefined|NaN/.test(await pageText(p)), 'no stray false/undefined/NaN text');
check(/Forecast source: live, fetched/.test(nEn), 'notice carries fetch source/time');
const peBefore = await p.locator('#blocks .block:has(.dec)').nth(3).getAttribute('class');
await p.locator('#blocks input[type=time]').nth(3).fill('08:30');
await p.locator('#blocks input[type=time]').nth(3).dispatchEvent('change');
const editedCards = await checkConsistency(p, 'edited PE');
check(editedCards[3].start === '08:30' && editedCards[3].cls === 'red' && !peBefore.includes('red'), 'editing PE changes its time and decision');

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

// The API sample timestamp can lag the actual location clock or be absent.
p = await newPage({ mutate: (j) => { j.current.time = '2026-12-02T09:45'; } });
await p.goto(base); await ready(p);
check(/10h/.test((await nowMarker(p))[0] ?? ''), 'location now marker ignores an older current-reading timestamp');
p = await newPage({ mutate: (j) => { delete j.current; } });
await p.goto(base); await ready(p);
check(/10h/.test((await nowMarker(p))[0] ?? '') && /^Today,/.test(await p.locator('#days button').first().textContent()), 'location timezone supplies the running clock without current readings');

// ---- 4. Freshness: hour crossing, stale, copy + print ----
p = await newPage({ perms: true });
await p.goto(base); await ready(p);
check((await nowMarker(p)).length === 1 && /10h/.test((await nowMarker(p))[0]), 'now marker at 10h');
await p.clock.fastForward(45 * 60 * 1000); // Automatic interval tick: 10:55, stale (>30 min).
check(/more than 30 minutes old/.test(await p.textContent('#fresh')), 'fetch line warns after 30 minutes');
const stale = await p.textContent('#noticeEn');
check(stale.startsWith('*** FORECAST MAY BE OUT OF DATE') && (await p.textContent('#noticeHi')).startsWith('*** पूर्वानुमान पुराना'), 'stale warning is inside both exported notices');
check(/may be out of date/.test(await p.textContent('#kids')), 'kids panel shows stale warning');
check(/10h/.test((await nowMarker(p))[0]), 'now marker still 10h at 10:55');
await p.clock.fastForward(10 * 60 * 1000); // Automatic interval tick: 11:05.
check(/11h/.test((await nowMarker(p))[0] ?? ''), 'now marker moves to 11h after the hour is crossed (no click)');
await p.click('#tab-notice');
await checkCopy(p, 'noticeEn', 'copied English notice exactly preserves the stale warning');
await checkCopy(p, 'noticeHi', 'copied Hindi notice exactly preserves the stale warning');
await p.emulateMedia({ media: 'print' });
check(await p.evaluate(() => ['noticeEn', 'noticeHi'].every((id) => { const el = document.getElementById(id); return el.offsetParent !== null && el.textContent.startsWith('*** '); })), 'print view keeps both notices and warnings visible');
await p.emulateMedia({ media: 'screen' });
await p.click('#refreshBtn');
await p.waitForFunction(() => !/more than 30 minutes/.test(document.getElementById('fresh').textContent));
ok('Refresh clears the stale state');

// ---- 5. Local midnight crossing ----
p = await newPage({ day1: '2026-12-01', now: '2026-12-01T23:50' });
await p.goto(base); await ready(p);
let d = await p.$$eval('#days button', (b) => b.map((x) => x.textContent));
check(/^Today, .*1 Dec/.test(d[0]) && /^Tomorrow, .*2 Dec/.test(d[1]), `before midnight: ${d.join(' | ')}`);
await p.clock.fastForward(15 * 60 * 1000);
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

// ---- 7b. Slow and timed-out live feed: say what is happening, offer the sample, name the reason ----
p = await newPage({ clock: false });
await p.route(AQ, async (r) => { await new Promise((s) => setTimeout(s, 12000)); r.fulfill({ json: fixture('2026-12-02', '2026-12-02T10:10') }).catch(() => {}); });
await p.goto(base);
await p.waitForSelector('#useSampleBtn', { timeout: 6000 });
check(/Still waiting for the live air-quality feed… If it does not answer soon, Delhi will switch to its saved, clearly labelled historical sample/.test(await p.textContent('#loading')), 'slow live feed: loading message explains the wait and the fallback');
await p.click('#useSampleBtn'); await ready(p);
check(/HISTORICAL SAMPLE/.test(await p.textContent('#banner')) && /Back to live data/.test(await p.textContent('#banner button')) && !/did not respond/.test(await p.textContent('#banner')), '"Use the saved sample now" opens the labelled sample without waiting');
p = await newPage({ clock: false });
await p.route(AQ, async (r) => { await new Promise((s) => setTimeout(s, 12000)); r.fulfill({ json: fixture('2026-12-02', '2026-12-02T10:10') }).catch(() => {}); });
await p.goto(base); await p.waitForSelector('#banner.cached', { timeout: 15000 });
check(/did not respond within 8 seconds/.test(await p.textContent('#banner')) && (await p.textContent('#banner button')) === 'Try live data again', 'timed-out live feed: banner names the reason and offers a retry');
check((await p.textContent('#noticeEn')).startsWith('*** HISTORICAL SAMPLE'), 'timed-out live feed: notice still flagged historical');
p = await newPage({ noApi: 'abort' });
await p.goto(base); await p.waitForSelector('#banner.cached', { timeout: 15000 });
check(/could not be reached or sent unusable data/.test(await p.textContent('#banner')), 'unreachable live feed: banner names the reason');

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

// A retry cannot promise live data when the real outage continues.
p = await newPage({ noApi: 'abort' });
let attempts = 0;
await p.route(AQ, (r) => { attempts++; return r.abort(); });
await p.goto(base); await ready(p);
check(attempts === 1 && await p.locator('#banner.cached').isVisible(), 'initial ongoing outage uses historical fallback');
await p.click('#cachedBtn'); await ready(p); // Explicit sample mode, no API request.
await p.click('#cachedBtn'); await ready(p); // Return-to-live retry still fails.
check(attempts === 2 && await p.locator('#banner.cached').isVisible() && (await p.textContent('#noticeEn')).startsWith('*** HISTORICAL SAMPLE'), 'return to live retries but preserves historical warnings during continuing outage');

// ---- 8a. One-tap smog-day demo (saved Delhi sample) + why lines + back to live ----
for (const [w, h, tag] of [[1280, 900, 'desktop'], [390, 844, 'mobile']]) {
  p = await newPage({ w, h });
  await p.goto(base); await ready(p);
  await p.click('#modes button[data-mode=cautious]');
  await p.locator('#blocks input[type=time]').nth(3).fill('08:30');
  await p.locator('#blocks input[type=time]').nth(3).dispatchEvent('change');
  await p.click('#days button >> nth=1');
  await p.fill('#school', 'Demo Review School');
  await p.click('#tab-kids');
  await p.click('#kidLang [data-lang=hi]');
  await p.click('#demoBtn');
  await p.waitForSelector('#banner.cached', { timeout: 10000 });
  await p.waitForFunction(() => document.querySelector('#hero h2')?.textContent.startsWith('Delhi'));
  check(await p.getAttribute('#demoBtn', 'aria-pressed') === 'true', `${tag}: demo button pressed`);
  check(await p.getAttribute('#modes [data-mode=standard]', 'aria-pressed') === 'true' &&
    JSON.stringify(await p.locator('#blocks input[type=time]').evaluateAll((els) => els.map((el) => el.value))) === JSON.stringify(['08:00', '10:30', '12:30', '14:00', '15:30']), `${tag}: demo resets prior mode and timetable edits`);
  check(await p.locator('#pane-notice').isVisible() && await p.locator('#pane-kids').isHidden() &&
    await p.inputValue('#school') === 'Demo Review School' && await p.getAttribute('#kidLang [data-lang=hi]', 'aria-pressed') === 'true', `${tag}: demo opens parent notice and retains school/language`);
  check(/30 Nov 2026/.test(await p.textContent('#ttHead')) && (await heroStatus(p)) === 'red', `${tag}: demo shows red Delhi sample for 30 Nov 2026`);
  const whys = await p.$$eval('#blocks .block .why', (e) => e.map((x) => x.textContent));
  check(whys.length === 5 && /^Why red: at \d\d:00 /.test(whys[0]) && /red line of 200/.test(whys[0]) && /लाल क्यों/.test(whys[0]), `${tag}: why-red explanation per period (EN+HI)`);
  check(/Plan loaded for Delhi.*historical sample/.test(await p.textContent('#announce')), `${tag}: screen-reader announcement`);
  await p.locator('#blocks input[type=time]').nth(3).fill('08:30');
  await p.locator('#blocks input[type=time]').nth(3).dispatchEvent('change');
  let demoCards = await checkConsistency(p, `${tag}: historical morning PE`);
  check(demoCards[3].cls === 'red' && /index 361/.test(await p.locator('#blocks .block').nth(3).textContent()), `${tag}: historical PE at 08:30 is red, index 361`);
  const morningEn = await p.textContent('#noticeEn'); const morningHi = await p.textContent('#noticeHi');
  await p.locator('#blocks input[type=time]').nth(3).fill('14:00');
  await p.locator('#blocks input[type=time]').nth(3).dispatchEvent('change');
  demoCards = await checkConsistency(p, `${tag}: historical afternoon PE`);
  check(demoCards[3].cls === 'amber' && /index 137/.test(await p.locator('#blocks .block').nth(3).textContent()) &&
    await p.textContent('#noticeEn') !== morningEn && await p.textContent('#noticeHi') !== morningHi, `${tag}: 14:00 PE is amber, index 137; both notices change`);
  check((await p.textContent('#noticeEn')).startsWith('*** HISTORICAL SAMPLE') && (await p.textContent('#noticeHi')).startsWith('*** ऐतिहासिक नमूना'), `${tag}: both historical warnings survive the edit`);
  const recessCard = p.locator('#blocks .block').nth(1);
  const recessText = await recessCard.textContent();
  check(/Better slot this day: 15:00–15:20 would be Amber \(worst hour index 120\)\. Moving it changes this period on every day shown\./.test(recessText) && /इस दिन बेहतर समय: 15:00–15:20 पर पीला/.test(recessText), `${tag}: red recess offers a better slot (EN+HI) from the sample's own numbers`);
  await recessCard.locator('button[data-move]').click();
  demoCards = await checkConsistency(p, `${tag}: recess moved by the better-slot button`);
  check(demoCards[1].cls === 'amber' && demoCards[1].start === '15:00' && /index 120/.test(await p.locator('#blocks .block').nth(1).textContent()), `${tag}: one tap moves recess to 15:00 and it turns amber, index 120`);
  check(/Short recess moved to 15:00 on every day shown: Amber/.test(await p.textContent('#announce')) && await p.evaluate(() => document.activeElement === document.querySelectorAll('#blocks input[type=time]')[1]), `${tag}: move is announced and focus lands on the moved period's time`);
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag}: better-slot row keeps the viewport width`);
  await p.screenshot({ path: `${out}/demo-${tag}.png`, fullPage: false });
  await p.click('#banner button');
  await p.waitForFunction(() => document.querySelector('#banner').hidden, null, { timeout: 15000 });
  check(await p.getAttribute('#demoBtn', 'aria-pressed') === 'false', `${tag}: banner "Back to live data" returns to live`);
}
// A feed outage is distinct from losing access to the same-origin saved sample.
p = await newPage();
await p.goto(base); await ready(p);
await p.route('**/*', (r) => r.abort());
await p.click('#demoBtn');
await p.waitForSelector('#banner.error');
check(await p.locator('#plan').isHidden() && (await p.textContent('#noticeEn')) === '' && (await p.textContent('#noticeHi')) === '', 'unreachable sample file clears old live notices and shows failure');
await p.emulateMedia({ media: 'print' });
check(await p.locator('#printNone').isVisible() && await p.locator('#noticeEn').isHidden(), 'sample-file failure prints only the unavailable message');
await p.emulateMedia({ media: 'screen' });
await p.unroute('**/*');
await p.click('#demoBtn'); await ready(p);
check(await p.locator('#banner.cached').isVisible(), 'sample-file failure recovers on retry');
p = await newPage({ noApi: 'abort' });
await p.goto(`${base}/?demo=1`); await ready(p);
check(/30 Nov 2026/.test(await p.textContent('#ttHead')), '?demo=1 opens the saved Delhi sample');

// ---- 8b. R3: dismissal-only change, and print safety while loading / after failure ----
p = await newPage({ mutate: (j) => { for (let i = 0; i < j.hourly.time.length; i++) { const late = +j.hourly.time[i].slice(11, 13) >= 15; j.hourly.pm2_5[i] = late ? 1000 : 10; j.hourly.pm10[i] = late ? 1000 : 12; } } });
await p.goto(base); await ready(p);
const dcards = await p.$$eval('#blocks .block:has(.dec)', (els) => els.map((e) => e.className.split(' ')[1]));
check(dcards.slice(0, 4).every((c) => c === 'green') && dcards[4] === 'red', `dismissal-only red (${dcards.join(',')})`);
const dh = await p.textContent('#hero h2');
const dn = await p.textContent('#noticeEn'); const dnh = await p.textContent('#noticeHi');
check(!/indoor|Limit/i.test(dh) && !/moved indoors|limited|Some or all/.test(dn) && !/अंदर होंगी|सीमित/.test(dnh), 'hero and notices do not claim play moved');
await p.click('#tab-kids');
const kt = await p.textContent('#kids .kidhero');
check(/Play is outside as normal/.test(kt) && !/some play is inside/i.test(kt), 'kids headline says play is outside, pickup differs');
// print while a second place is loading
await p.route(AQ, () => {}); // never answers
await p.click('#presets button[data-id=mumbai]');
await p.emulateMedia({ media: 'print' });
check(!(await p.locator('#noticeEn').isVisible()) && !(await p.locator('#plan').isVisible()), 'print during loading shows no previous notice');
check(await p.locator('#printNone').isVisible(), 'print shows the unavailable message');
await p.emulateMedia({ media: 'screen' });
// print after a failed searched place
await p.unroute(AQ);
await p.route(AQ, (r) => r.abort());
await p.fill('#q', 'Pune'); await p.click('#searchForm button'); await p.click('#results button >> nth=0');
await p.waitForSelector('#banner.error', { timeout: 15000 });
await p.emulateMedia({ media: 'print' });
check(!(await p.locator('#noticeEn').isVisible()) && (await p.textContent('#noticeEn')) === '' && await p.locator('#printNone').isVisible(), 'print after failed place shows no previous notice');
await p.emulateMedia({ media: 'screen' });

// ---- 9. Mobile ----
p = await newPage({ w: 390, h: 844, noApi: 'abort' });
await p.goto(base); await p.waitForSelector('#banner.cached', { timeout: 20000 });
ok('API blocked -> auto cached fallback (mobile)');
await p.screenshot({ path: `${out}/06-mobile-cached.png`, fullPage: true });
p = await newPage({ w: 390, h: 844, perms: true });
await p.goto(base); await ready(p);
check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'mobile plan has no horizontal overflow');
check(await p.locator('#blocks details').count() > 0 && await p.locator('#blocks details[open]').count() === 0, 'mobile activity swaps start collapsed');
await p.click('a[href="#messages"]');
check(await p.evaluate(() => { const r = document.getElementById('messages').getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1; /* subpixel tolerance */ }), 'mobile notice jump brings Messages into the viewport');
await checkCopy(p, 'noticeEn', 'mobile English copy matches the full notice');
await checkCopy(p, 'noticeHi', 'mobile Hindi copy matches the full notice');
await p.click('#tab-kids');
await p.click('#kidLang [data-lang=hi]');
check(await p.locator('#pane-kids').isVisible() && await p.locator('#kids [lang=hi]').count() > 0, 'mobile Kids tab and Hindi switch work');
await p.click('#tab-notice');
check(await p.locator('#pane-notice').isVisible() && await p.locator('#pane-kids').isHidden(), 'mobile returns to the parent notice');
check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'mobile notices and kids interactions preserve the viewport width');
await p.screenshot({ path: `${out}/07-mobile-live.png`, fullPage: true });

// ---- 10. Optional network diagnostic; never required by fixture correctness tests ----
if (realFeed) {
  p = await newPage({ noApi: false, clock: false });
  await p.goto(base); await ready(p);
  if (await p.locator('#banner.cached').isVisible()) {
    console.log('diagnostic real-feed: HISTORICAL FALLBACK; live feed NOT verified (API may be unavailable).');
  } else {
    const fresh = await p.textContent('#fresh');
    check(/Live forecast fetched/.test(fresh), 'real-feed diagnostic identifies a live result');
    console.log(`diagnostic real-feed: LIVE; hero ${await heroStatus(p)}; ${fresh}`);
  }
}

if (errors.length) fail('console/page errors: ' + errors.join(' | ')); else ok('no console/page errors');
console.log(`Fixture screenshots: ${out}`);
} catch (error) {
  fail(error.stack ?? String(error));
} finally {
  await browser.close();
}
if (failed) process.exitCode = 1;

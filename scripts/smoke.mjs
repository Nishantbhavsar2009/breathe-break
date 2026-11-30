// Headless smoke + regression test. Usage: node scripts/smoke.mjs <baseUrl> [outDir]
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
const API = '**/air-quality-api.open-meteo.com/**';
async function newPage(w = 1280, h = 900) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errors.push(m.text()); });
  return p;
}
const ready = (p) => p.waitForSelector('#plan:not([hidden])', { timeout: 25000 });
const heroStatus = async (p) => (await p.getAttribute('#hero', 'class')).split(' ')[1];
const RANK = { green: 0, amber: 1, unknown: 2, red: 3 };

// 1. Live (or auto-fallback) plan: hero, cards, notices agree
let p = await newPage();
await p.goto(base);
await ready(p);
const cachedAuto = await p.locator('#banner.cached').count();
ok(`Delhi loaded (${cachedAuto ? 'CACHED fallback' : 'live'})`);
if (!cachedAuto) check(/Live forecast fetched/.test(await p.textContent('#fresh')), 'live freshness line shown');
await p.screenshot({ path: `${out}/01-delhi-plan.png`, fullPage: true });
const cards = await p.$$eval('#blocks .block:not(.unknown), #blocks .block.unknown:has(.dec)', (els) => els.map((e) => ({ cls: e.className.split(' ')[1], name: e.querySelector('h3 span').textContent, dec: e.querySelector('.dec span').textContent })));
const worstCard = cards.reduce((w, c) => (RANK[c.cls] > RANK[w] ? c.cls : w), 'green');
check((await heroStatus(p)) === worstCard, `hero status (${await heroStatus(p)}) == worst card (${worstCard})`);
const noticeEn = await p.textContent('#noticeEn');
check(cards.every((c) => noticeEn.includes(`${c.name} (`) && noticeEn.includes(c.dec)), 'every card decision appears in the English notice');
check(!/NAQI|Today's plan/.test(noticeEn), 'notice has no NAQI / "Today" wording');
check(!/\bfalse\b|undefined|NaN/.test(await p.textContent('main')), 'no stray false/undefined/NaN text in page');
check(/not a school sensor and not the official AQI/.test(noticeEn), 'notice carries prototype caveat');

// 2. Presets recolour; cautious mode; notices
await p.click('#presets button[data-id=bengaluru]');
await p.waitForFunction(() => document.querySelector('#hero h2')?.textContent.startsWith('Bengaluru'));
await p.screenshot({ path: `${out}/02-bengaluru-plan.png`, fullPage: true });
await p.click('#presets button[data-id=delhi]');
await p.waitForFunction(() => document.querySelector('#hero h2')?.textContent.startsWith('Delhi'));
await p.click('#modes button[data-mode=cautious]');
await p.fill('#school', 'Sunrise Public School');
check((await p.textContent('#noticeEn')).includes('Sunrise Public School') && (await p.textContent('#noticeHi')).includes('अभिभावक'), 'school name flows into EN + HI notices');
await p.screenshot({ path: `${out}/03-parent-notice.png`, fullPage: true });

// 3. Keyboard-only tabs
await p.focus('#tab-notice');
await p.keyboard.press('ArrowRight');
check(await p.evaluate(() => document.activeElement.id === 'tab-kids' && document.getElementById('pane-kids').hidden === false), 'ArrowRight reaches Kids tab');
await p.keyboard.press('Tab'); // -> English language button
await p.keyboard.press('Tab'); // -> Hindi
await p.keyboard.press('Enter');
check(await p.evaluate(() => document.querySelector('#kidLang [data-lang=hi]').getAttribute('aria-pressed') === 'true'), 'Hindi kids page via keyboard');
await p.screenshot({ path: `${out}/04-kids-page-hindi.png` });
await p.focus('#tab-kids');
await p.keyboard.press('ArrowLeft');
check(await p.evaluate(() => document.activeElement.id === 'tab-notice' && document.getElementById('pane-notice').hidden === false), 'ArrowLeft returns to notice');
await p.click('#tab-kids');
check(/\(\d\d:\d\d\):/.test(await p.textContent('#kids')), 'kids page lists the same periods');

// 4. Tomorrow view: truthful dates
const dayBtns = await p.$$eval('#days button', (b) => b.map((x) => x.textContent));
if (!cachedAuto) check(/^Today, /.test(dayBtns[0]) && /^Tomorrow, /.test(dayBtns[1]) && /20\d\d/.test(dayBtns[1]), `day labels: ${dayBtns.join(' | ')}`);
await p.click('#days button >> nth=1');
const tHead = await p.textContent('#ttHead');
const dateStr = tHead.replace('Timetable for ', '');
const nEn = await p.textContent('#noticeEn'); const nHi = await p.textContent('#noticeHi');
check(nEn.includes(`Plan for ${dateStr}:`) && nHi.includes(`${dateStr} की योजना:`) && !/Today's plan/.test(nEn), `tomorrow notice names ${dateStr}`);

// 5. Search + judge walkthrough: search Pune, select Delhi, simulate outage, return to live
await p.fill('#q', 'Pune');
await p.click('#searchForm button');
await p.waitForSelector('#results button');
await p.click('#results button >> nth=0');
await p.waitForFunction(() => document.querySelector('#hero h2')?.textContent.startsWith('Pune'));
ok('search -> Pune plan');
await p.click('#presets button[data-id=delhi]');
await p.waitForFunction(() => document.querySelector('#hero h2')?.textContent.startsWith('Delhi'));
await p.click('#cachedBtn');
await p.waitForSelector('#banner.cached', { timeout: 10000 });
check(/HISTORICAL SAMPLE/.test(await p.textContent('#banner')), 'outage -> historical sample banner');
const cd = await p.$$eval('#days button', (b) => b.map((x) => x.textContent));
check(cd.every((t) => /historical sample/.test(t) && /2026/.test(t) && !/Today|Tomorrow/.test(t)), `cached day labels truthful: ${cd.join(' | ')}`);
check((await p.textContent('#noticeEn')).startsWith('*** HISTORICAL SAMPLE'), 'cached notice flagged');
await p.screenshot({ path: `${out}/05-cached-fallback.png`, fullPage: true });
await p.click('#cachedBtn');
await p.waitForFunction(() => document.querySelector('#banner').hidden, null, { timeout: 15000 });
check(await p.evaluate(() => document.querySelector('#banner').hidden), 'return to live data hides banner');

// 6. Controls guarded during slow first load
p = await newPage();
await p.route(API, async (r) => { await new Promise((s) => setTimeout(s, 3000)); r.continue(); });
await p.goto(base);
check(await p.evaluate(() => [...document.querySelectorAll('#modes button')].every((b) => b.disabled)), 'mode buttons disabled while loading');
await p.fill('#school', 'Early Bird School');
await p.click('#modes button[data-mode=cautious]', { force: true, timeout: 1000 }).catch(() => {});
await ready(p);
check((await p.textContent('#noticeEn')).includes('Early Bird School'), 'school text typed during load is preserved');

// 7. Partial data never shows green
p = await newPage();
await p.route(API, async (r) => {
  const res = await r.fetch();
  const j = await res.json();
  for (let i = 0; i < j.hourly.time.length; i++) { const hr = +j.hourly.time[i].slice(11, 13); if (hr >= 9 && hr <= 13) j.hourly.pm2_5[i] = null; }
  r.fulfill({ response: res, json: j });
});
await p.goto(base);
await ready(p);
const partial = await p.$$eval('#blocks .block:has(.dec)', (els) => els.map((e) => ({ cls: e.className.split(' ')[1], t: e.textContent })));
check(partial.some((c) => c.cls === 'unknown' && /Missing forecast hour/.test(c.t)), 'missing hours -> incomplete block, flagged');
check((await heroStatus(p)) !== 'green', 'hero is not green with missing data');

// 8. Malformed payload -> cached fallback
p = await newPage();
await p.route(API, (r) => r.fulfill({ json: { hourly: { time: ['2026-12-01T00:00'], pm2_5: [1, 2], pm10: [1] } } }));
await p.goto(base);
await p.waitForSelector('#banner.cached', { timeout: 20000 });
ok('malformed live payload -> cached fallback');

// 9. API blocked -> auto fallback on mobile
p = await newPage(390, 844);
await p.route(API, (r) => r.abort());
await p.goto(base);
await p.waitForSelector('#banner.cached', { timeout: 20000 });
ok('API blocked -> auto cached fallback (mobile)');
await p.screenshot({ path: `${out}/06-mobile-cached.png`, fullPage: true });
p = await newPage(390, 844);
await p.goto(base);
await ready(p);
await p.screenshot({ path: `${out}/07-mobile-live.png`, fullPage: true });

if (errors.length) fail('console/page errors: ' + errors.join(' | ')); else ok('no console/page errors');
await browser.close();
if (failed) process.exit(1);

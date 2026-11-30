// Headless smoke test + screenshots. Usage: node scripts/smoke.mjs <baseUrl> [outDir]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const base = process.argv[2] ?? 'http://localhost:48217';
const out = process.argv[3] ?? 'screenshots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
const fail = (m) => { console.error('FAIL', m); process.exitCode = 1; };
const ok = (m) => console.log('ok  ', m);
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(base);
await page.waitForSelector('#plan:not([hidden])', { timeout: 20000 });
const heroClass = async () => (await page.getAttribute('#hero', 'class')).split(' ')[1];
const delhi = await heroClass();
ok(`Delhi live hero: ${delhi}`);
await page.screenshot({ path: `${out}/01-delhi-plan.png`, fullPage: true });

await page.click('#presets button[data-id=bengaluru]');
await page.waitForFunction(() => document.querySelector('#hero h2')?.textContent.startsWith('Bengaluru'));
ok(`Bengaluru hero: ${await heroClass()}`);
await page.screenshot({ path: `${out}/02-bengaluru-plan.png`, fullPage: true });

await page.click('#presets button[data-id=delhi]');
await page.waitForFunction(() => document.querySelector('#hero h2')?.textContent.startsWith('Delhi'));
await page.click('#modes button[data-mode=cautious]');
ok(`Delhi cautious hero: ${await heroClass()}`);

await page.fill('#school', 'Sunrise Public School');
const en = await page.textContent('#noticeEn');
const hi = await page.textContent('#noticeHi');
if (!en.includes('Sunrise Public School') || !hi.includes('अभिभावक')) fail('notice content'); else ok('notices render (EN + HI)');
await page.screenshot({ path: `${out}/03-parent-notice.png`, fullPage: true });

await page.click('#tab-kids');
await page.click('#kidLang button[data-lang=hi]');
await page.waitForSelector('#kids .kidhero');
await page.locator('#pane-kids').scrollIntoViewIfNeeded();
await page.screenshot({ path: `${out}/04-kids-page-hindi.png` });

// Search flow
await page.fill('#q', 'Pune');
await page.click('#searchForm button');
await page.waitForSelector('#results button');
await page.click('#results button >> nth=0');
await page.waitForFunction(() => document.querySelector('#hero h2')?.textContent.startsWith('Pune'));
ok('search -> Pune plan');

// Outage fallback
await page.click('#cachedBtn');
await page.click('#presets button[data-id=delhi]');
await page.waitForSelector('#banner.cached', { timeout: 10000 });
ok('cached banner shown when outage simulated');
await page.screenshot({ path: `${out}/05-cached-fallback.png`, fullPage: true });

// Real API blocked -> automatic cached fallback
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const m = await ctx.newPage();
await m.route('**/air-quality-api.open-meteo.com/**', (r) => r.abort());
await m.goto(base);
await m.waitForSelector('#banner.cached', { timeout: 20000 });
ok('API blocked -> auto cached fallback (mobile)');
await m.screenshot({ path: `${out}/06-mobile-cached.png`, fullPage: true });
const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
const m2 = await ctx2.newPage();
await m2.goto(base);
await m2.waitForSelector('#plan:not([hidden])');
await m2.screenshot({ path: `${out}/07-mobile-live.png`, fullPage: true });

if (errors.length) fail('console/page errors: ' + errors.join(' | ')); else ok('no console errors');
await browser.close();

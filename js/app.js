import { PRESETS } from './presets.js';
import { loadPlace, searchPlaces } from './data.js';
import { buildHours, hoursForDate, evaluateSchedule, planSummary, statusFor, audienceKey, betterSlot, fmt, DEFAULT_SCHEDULE } from './plan.js';
import { naqiCategory } from './naqi.js';
import { localNow, isStale, relativeDay, tickSignature } from './clock.js';
import { BLOCK_NAMES, DAY_VERDICT, STATUS_LABEL, SWAPS, SAFETY_NOTES, KID, KID_SAMPLE, KID_FACTS, PROTOTYPE_NOTE, parentNotice, whyLine, summaryLine, decisionFor, kidDecisionFor, betterSlotLine, fallbackNote } from './content.js';

const $ = (id) => document.getElementById(id);
const state = {
  place: null,
  result: null, // {source, fetchedAt, hourly, current, timezone}
  hours: [],
  dates: [],
  date: null,
  mode: 'standard',
  schedule: DEFAULT_SCHEDULE.map((b) => ({ ...b })),
  kidLang: 'en',
  forceCached: ['cached', 'demo'].some((k) => new URLSearchParams(location.search).get(k) === '1'),
  token: 0,
  searchToken: 0, // only the most recent search may write to the results list
};

// Safe DOM builder: text always goes through textContent, never innerHTML.
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dateLabel(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WD[wd]} ${d} ${MO[m - 1]} ${y}`;
}

const both = (obj) => [h('span', { text: obj.en }), h('span', { class: 'hi', lang: 'hi', text: ` · ${obj.hi}` })];
const ICON = { green: '●', amber: '▲', red: '■', unknown: '?' }; // shape + colour, not colour alone
const ready = () => Boolean(state.result && state.date);

// Absolute dates always; Today/Tomorrow only for live data, from the running local clock of the place.
function dayLabel(d) {
  const abs = dateLabel(d);
  if (state.result.source === 'cached') return `${abs} (historical sample)`;
  const rel = relativeDay(state.result, d, Date.now());
  return rel === 'Past' ? `${abs} (past)` : rel ? `${rel}, ${abs}` : abs;
}

function init() {
  const presets = $('presets');
  for (const p of PRESETS) {
    presets.append(h('button', { type: 'button', 'data-id': p.id, 'aria-pressed': 'false', onclick: () => select(p, { reveal: true }), text: p.name }));
  }
  $('searchForm').addEventListener('submit', onSearch);
  $('modes').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-mode]');
    if (!b) return;
    if (!ready()) return;
    state.mode = b.dataset.mode;
    for (const x of $('modes').children) x.setAttribute('aria-pressed', String(x === b));
    render();
  });
  $('school').addEventListener('input', () => { if (ready()) renderMessages(); });
  $('kidLang').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-lang]');
    if (!b) return;
    state.kidLang = b.dataset.lang;
    for (const x of $('kidLang').children) x.setAttribute('aria-pressed', String(x === b));
    renderKids();
  });
  for (const t of ['notice', 'kids']) {
    $('tab-' + t).addEventListener('click', () => showTab(t));
  }
  // Roving-tabindex tab keyboard support: arrows, Home, End.
  $('tab-notice').parentElement.addEventListener('keydown', (e) => {
    const order = ['notice', 'kids'];
    const cur = order.findIndex((t) => $('tab-' + t) === document.activeElement);
    if (cur < 0) return;
    let next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (cur + 1) % order.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (cur - 1 + order.length) % order.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = order.length - 1;
    if (next === null) return;
    e.preventDefault();
    showTab(order[next]);
    $('tab-' + order[next]).focus();
  });
  document.querySelectorAll('[data-copy]').forEach((b) =>
    b.addEventListener('click', async () => {
      renderMessages(); // Refresh export warnings even between scheduled clock ticks.
      const txt = $(b.dataset.copy).textContent;
      const old = b.textContent;
      try { await navigator.clipboard.writeText(txt); b.textContent = 'Copied'; } catch { b.textContent = 'Select the text and copy'; }
      setTimeout(() => (b.textContent = old), 1600);
    }));
  $('printBtn').addEventListener('click', () => window.print());
  window.addEventListener('beforeprint', () => { if (ready()) renderMessages(); });
  $('cachedBtn').addEventListener('click', () => setCached(!state.forceCached));
  $('demoBtn')?.addEventListener('click', startDemo);
  setInterval(tick, 30000);
  select(PRESETS[0]);
  syncCachedLabels();
}

// Explicit demo entry resets exploratory choices; ordinary city/source changes keep teacher settings.
function startDemo() {
  state.mode = 'standard';
  state.schedule = DEFAULT_SCHEDULE.map((b) => ({ ...b }));
  for (const b of $('modes').children) b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode));
  showTab('notice');
  setCached(true, PRESETS[0], { reveal: true });
}

function syncCachedLabels() {
  $('cachedBtn').textContent = state.forceCached ? 'Return to live data' : 'Simulate API outage (use cached snapshot)';
  $('demoBtn')?.setAttribute('aria-pressed', String(state.forceCached && state.place?.id === 'delhi'));
}

function setCached(on, place = state.place, opts = {}) {
  state.forceCached = on;
  if (place) select(place, opts);
  syncCachedLabels();
}

// Redraw only when something time-dependent changed (hour, date, stale), so editing is not disturbed.
function tick() {
  if (!ready() || tickSignature(state.result, Date.now()) === state.sig) return;
  render();
}

// No previous place's decisions may stay in the DOM (screen or print) while a new plan loads or after a failure.
function invalidateExports() {
  $('noticeEn').textContent = '';
  $('noticeHi').textContent = '';
  $('kids').replaceChildren();
  $('blocks').replaceChildren();
  $('hero').replaceChildren();
  state.status = null;
  state.kidBlocks = [];
  $('printNone').hidden = false;
}

function setControls(on) {
  for (const b of $('modes').children) b.disabled = !on;
  for (const b of $('days').children) b.disabled = !on;
  $('refreshBtn') && ($('refreshBtn').disabled = !on);
}

function showTab(t) {
  for (const x of ['notice', 'kids']) {
    $('tab-' + x).setAttribute('aria-selected', String(x === t));
    $('tab-' + x).tabIndex = x === t ? 0 : -1;
    $('pane-' + x).hidden = x !== t;
  }
}

async function onSearch(e) {
  e.preventDefault();
  const token = ++state.searchToken;
  const list = $('results');
  list.replaceChildren(h('li', { class: 'muted', text: 'Searching…' }));
  try {
    const res = await searchPlaces($('q').value);
    if (token !== state.searchToken) return; // a newer search won
    list.replaceChildren(...(res.length
      ? res.map((r) => h('li', {}, h('button', { type: 'button', onclick: () => { list.replaceChildren(); select(r, { reveal: true }); }, text: `${r.name}, ${r.state}` })))
      : [h('li', { class: 'muted', text: 'No places found.' })]));
  } catch {
    if (token !== state.searchToken) return; // an older failure must not hide newer results
    list.replaceChildren(h('li', { class: 'muted', text: 'Search is unavailable offline. Pick a preset city.' }));
  }
}

async function select(place, { reveal = false } = {}) {
  const token = ++state.token;
  state.place = place;
  syncCachedLabels();
  state.result = null;
  invalidateExports();
  setControls(false);
  for (const b of $('presets').children) b.setAttribute('aria-pressed', String(b.dataset.id === place.id));
  $('loading').textContent = 'Loading air quality…';
  $('loading').hidden = false;
  $('plan').hidden = true;
  $('banner').hidden = true;
  // On a slow connection, say what is happening and offer the labelled sample instead of a silent wait.
  clearTimeout(state.slowTimer);
  state.slowTimer = setTimeout(() => { if (token === state.token && !state.result) slowNotice(place); }, 3000);
  try {
    const res = await loadPlace(place, { forceCached: state.forceCached });
    if (token !== state.token) return; // a newer selection won
    state.result = res;
    state.hours = buildHours(res.hourly);
    state.dates = [...new Set(state.hours.map((x) => x.date))];
    state.date = state.dates[0];
    $('loading').hidden = true;
    $('plan').hidden = false;
    $('printNone').hidden = true;
    renderDays();
    render();
    setControls(true);
    announce();
    if (reveal) revealHero();
  } catch (err) {
    if (token !== state.token) return;
    console.warn('load failed:', err);
    $('loading').hidden = true;
    const b = $('banner');
    b.className = 'banner error';
    b.textContent = place.id
      ? 'Could not load live or cached data. Please try again.'
      : 'Could not load live air data for that place, and no cached copy exists for it. Please try a preset city or try again.';
    b.hidden = false;
  }
}

function slowNotice(place) {
  const box = $('loading');
  if (state.forceCached && place.id) {
    box.textContent = 'Still loading the saved sample…';
    return;
  }
  if (!place.id) {
    box.textContent = 'Still waiting for the live air-quality feed…';
    return;
  }
  box.replaceChildren(
    `Still waiting for the live air-quality feed… If it does not answer soon, ${place.name} will switch to its saved, clearly labelled historical sample. `,
    h('button', { type: 'button', class: 'link', id: 'useSampleBtn', onclick: () => setCached(true, place), text: 'Use the saved sample now' }));
}

function updateDayLabels() {
  [...$('days').children].forEach((b, i) => { b.textContent = dayLabel(state.dates[i]); });
}

function renderDays() {
  const box = $('days');
  box.replaceChildren(...state.dates.map((d, i) =>
    h('button', {
      type: 'button',
      'aria-pressed': String(d === state.date),
      onclick: () => { state.date = d; for (const x of box.children) x.setAttribute('aria-pressed', String(x === box.children[i])); render(); },
      text: dayLabel(d),
    })));
}

function nowHour() {
  const n = localNow(state.result, Date.now());
  return n ? { date: n.date, hour: n.hour } : null;
}

function computePlan() {
  const day = hoursForDate(state.hours, state.date);
  const blocks = evaluateSchedule(day, state.schedule, state.mode);
  return { day, blocks, summary: planSummary(blocks) };
}

function render() {
  if (!ready()) return;
  state.sig = tickSignature(state.result, Date.now());
  updateDayLabels();
  const { day, blocks, summary } = computePlan();
  renderBanner();
  renderFresh();
  renderHero(summary, blocks);
  renderStrip(day);
  $('ttHead').textContent = `Timetable for ${dateLabel(state.date)}`;
  renderBlocks(blocks);
  renderMessages();
}

// After a tap on a city or the demo, bring the verdict on screen if it is below the fold (mainly phones).
function revealHero() {
  const hero = $('hero');
  if (typeof hero.getBoundingClientRect !== 'function' || typeof window.innerHeight !== 'number') return;
  if (hero.getBoundingClientRect().top > window.innerHeight - 160) hero.scrollIntoView({ block: 'start' });
}

// One short screen-reader announcement per loaded plan (the plan itself is not a live region).
function announce() {
  const el = $('announce');
  if (!el || !ready()) return;
  const { blocks } = computePlan();
  el.textContent = `Plan loaded for ${state.place.name}, ${dateLabel(state.date)}${state.result.source === 'cached' ? ' (historical sample)' : ''}. ${summaryLine(blocks, 'en')}`;
}

function renderBanner() {
  const b = $('banner');
  if (state.result.source === 'cached') {
    const when = new Date(state.result.fetchedAt).toUTCString().replace('GMT', 'UTC');
    b.className = 'banner cached';
    const why = fallbackNote(state.result.fallback);
    b.replaceChildren(`HISTORICAL SAMPLE, not live and not for current decisions. ${why}This is data saved on ${when} (used for the demo, or when the live feed is unavailable). The dates shown are that sample's own days. `,
      h('button', { type: 'button', class: 'link', onclick: () => setCached(false), text: why ? 'Try live data again' : 'Back to live data' }));
    b.hidden = false;
  } else b.hidden = true;
}

function renderFresh() {
  if (!ready()) return;
  const r = state.result;
  const box = $('fresh');
  const note = r.source === 'cached'
    ? `Historical sample saved ${new Date(r.fetchedAt).toUTCString().replace('GMT', 'UTC')}. Times are local to ${r.timezone}.`
    : `Live forecast fetched ${new Date(r.fetchedAtMs).toISOString()} (UTC). Hours are local to ${r.timezone}.${isStale(r, Date.now()) ? ' This is more than 30 minutes old: refresh before relying on it.' : ''}`;
  box.replaceChildren(note + ' ', h('button', { type: 'button', class: 'link', id: 'refreshBtn', onclick: () => select(state.place), text: 'Refresh' }));
}

function renderHero(s, blocks) {
  const hero = $('hero');
  if (!s) {
    hero.className = 'hero unknown';
    hero.replaceChildren(h('div', { class: 'big', 'aria-hidden': 'true', text: '?' }), h('div', {}, h('h2', {}, ...both(DAY_VERDICT.unknown))));
    return;
  }
  const cat = s.peak ? naqiCategory(s.peak.naqi) : null;
  hero.className = `hero ${s.status}`;
  hero.replaceChildren(
    h('div', { class: 'big', 'aria-hidden': 'true', text: KID[s.status].icon }),
    h('div', {},
      h('h2', {}, `${state.place.name}: `, ...both(DAY_VERDICT[audienceKey(blocks, s.status)])),
      h('p', {}, h('strong', {}, `${dateLabel(state.date)}${state.result.source === 'cached' ? ' (historical sample, not live)' : ''}. `), summaryLine(blocks, 'en')),
      h('div', { class: 'stats' },
        s.peak && h('span', {}, `Worst scheduled hour ${String(s.peak.hour).padStart(2, '0')}:00: indicative particulate index ${s.peak.naqi} (CPCB band: ${cat.en}); 3-hour PM2.5 estimate ${Math.round(s.peak.pm25)} µg/m³`),
        s.incomplete && h('span', {}, 'Some forecast hours are missing, so affected periods are marked incomplete.')),
      h('p', { class: 'small' }, PROTOTYPE_NOTE.en),
    ));
}

function renderStrip(day) {
  const now = nowHour();
  const live = state.result.source === 'live';
  const cells = [];
  for (let hr = 6; hr < 18; hr++) {
    const x = day.find((d) => d.hour === hr);
    const st = x && x.naqi !== null ? statusFor(x.naqi, state.mode) : 'unknown';
    const isNow = live && now && now.date === state.date && now.hour === hr;
    const past = live && now && (state.date < now.date || (state.date === now.date && hr < now.hour));
    cells.push(h('div', {
      class: `cell ${st}${isNow ? ' now' : ''}${past ? ' past' : ''}`, role: 'listitem',
      'aria-label': `${String(hr).padStart(2, '0')}:00 ${STATUS_LABEL[st].en}${x?.naqi != null ? `, index ${x.naqi}` : ''}${past ? ', past' : ''}`,
    }, h('span', { class: 'ic', 'aria-hidden': 'true', text: `${ICON[st]} ${String(hr).padStart(2, '0')}h` }), h('b', { text: x?.naqi ?? '–' })));
  }
  $('strip').replaceChildren(...cells);
}

// Earliest allowed start for a "better slot": now (place's local clock) when viewing today's live
// forecast. Returns false when no suggestion may be made (live data whose local time is unknown).
function notBefore() {
  if (state.result.source !== 'live') return null;
  const n = localNow(state.result, Date.now());
  if (!n) return false; // without the place's clock we cannot rule out past times
  if (state.date > n.date) return null;
  return state.date < n.date ? false : fmt(n.hour * 60 + n.minute);
}

function slotFor(blocks, i) {
  const earliest = notBefore();
  if (earliest === false) return null;
  return betterSlot(hoursForDate(state.hours, state.date), blocks[i], state.schedule, state.mode, { notBefore: earliest });
}

// Re-check at click time: a button rendered earlier may offer a start that has since passed.
function moveBlock(i, start) {
  const name = BLOCK_NAMES[state.schedule[i].id].en;
  const fresh = slotFor(computePlan().blocks, i);
  if (!fresh || fresh.start !== start) {
    render();
    $('announce').textContent = `${start} is no longer available for ${name}; suggestions were updated.`;
    return;
  }
  state.schedule = state.schedule.map((entry, index) => index === i ? { ...entry, start } : entry);
  render();
  const { blocks } = computePlan();
  $('announce').textContent = `${name} moved to ${start} on every day shown: ${STATUS_LABEL[blocks[i].status].en}.`;
  $('blocks').children[i]?.querySelector?.('input')?.focus();
}

function renderBlocks(blocks) {
  $('blocks').replaceChildren(...blocks.map((b, i) => {
    const slot = slotFor(blocks, i);
    const swaps = (SWAPS[b.status]?.[b.kind] ?? []);
    const input = h('input', { type: 'time', value: b.start, min: '06:00', max: '17:30', step: '300', 'aria-label': `Start time for ${BLOCK_NAMES[b.id].en}`,
      onchange: (e) => {
        const value = e.target.value;
        if (/^\d\d:\d\d$/.test(value) && value >= '06:00' && value <= '17:30') {
          state.schedule = state.schedule.map((entry, index) => index === i ? { ...entry, start: value } : entry);
          render();
        } else e.target.value = state.schedule[i].start;
      } });
    return h('article', { class: `block ${b.status}` },
      h('h3', {}, h('span', {}, BLOCK_NAMES[b.id].en), h('span', { class: 'badge', text: `${ICON[b.status]} ${STATUS_LABEL[b.status].en}` })),
      h('div', { class: 'hi', lang: 'hi', text: BLOCK_NAMES[b.id].hi }),
      h('div', { class: 'time' }, 'Starts', input, `ends ${b.end}`),
      h('div', { class: 'dec' }, ...both({ en: decisionFor(b, 'en'), hi: decisionFor(b, 'hi') })),
      slot && h('div', { class: 'better' },
        h('p', {}, h('span', { text: betterSlotLine(slot, 'en') }), h('span', { class: 'hi', lang: 'hi', text: betterSlotLine(slot, 'hi') })),
        h('button', { type: 'button', 'data-move': b.id, 'aria-label': `Move to ${slot.start}: ${BLOCK_NAMES[b.id].en}`, onclick: () => moveBlock(i, slot.start), text: `Move to ${slot.start}` })),
      h('p', { class: 'why' }, h('span', { text: whyLine(b, state.mode, 'en') }), h('span', { class: 'hi', lang: 'hi', text: whyLine(b, state.mode, 'hi') })),
      b.incomplete && h('div', { class: 'small' }, `Missing forecast hour(s): ${b.missingHours.map((x) => String(x).padStart(2, '0') + ':00').join(', ')}`),
      swaps.length ? h('details', {}, h('summary', { text: `${b.status === 'red' ? 'Indoor swaps' : 'Lighter options'} (${swaps.length})` }),
        h('ul', {}, swaps.map((s) => h('li', {}, h('span', { text: s.en }), h('span', { class: 'hi', lang: 'hi', text: ` · ${s.hi}` }))))) : null);
  }));
  if (blocks.some((b) => b.status !== 'green')) {
    $('blocks').append(h('article', { class: 'block unknown' }, h('h3', { text: 'For teachers' }),
      h('ul', {}, SAFETY_NOTES.map((n) => h('li', {}, h('span', { text: n.en }), h('span', { class: 'hi', lang: 'hi', text: ` · ${n.hi}` }))))));
  }
}

function renderMessages() {
  if (!ready()) return;
  const { blocks, summary: s } = computePlan();
  const status = s?.status ?? 'unknown';
  const cat = s?.peak ? naqiCategory(s.peak.naqi) : null;
  const ctx = {
    school: $('school').value, dateLabel: dateLabel(state.date), status,
    aqi: s?.peak?.naqi ?? null, categoryEn: cat?.en, categoryHi: cat?.hi, pm25: s?.peak?.pm25 ?? null,
    blocks, cached: state.result.source === 'cached',
    fresh: { fetchedLabel: new Date(state.result.fetchedAt).toISOString(), timezone: state.result.timezone, stale: isStale(state.result, Date.now()) },
  };
  $('noticeEn').textContent = parentNotice(ctx, 'en');
  $('noticeHi').textContent = parentNotice(ctx, 'hi');
  state.status = audienceKey(blocks, status);
  state.kidBlocks = blocks;
  state.kidDate = dateLabel(state.date);
  state.kidStale = isStale(state.result, Date.now());
  renderKids();
}

function renderKids() {
  const L = state.kidLang;
  const st = state.status ?? 'unknown';
  const k = KID[st];
  const cached = state.result?.source === 'cached';
  $('kids').replaceChildren(
    h('div', { class: `kidhero ${st}`, lang: L }, h('div', { class: 'big', 'aria-hidden': 'true', text: k.icon }), h('h3', { text: k.title[L] }), h('p', { text: k.text[L] }),
      h('p', { class: 'small', text: `${state.kidDate}${cached ? ' · ' + KID_SAMPLE[L] : ''}` }),
      state.kidStale && h('p', { class: 'small', text: L === 'hi' ? 'यह पूर्वानुमान पुराना हो सकता है; टीचर रिफ़्रेश करें।' : 'This forecast may be out of date; teacher to refresh.' }),
      h('ul', { class: 'kidlist' }, (state.kidBlocks ?? []).map((b) => h('li', { text: `${BLOCK_NAMES[b.id][L]} (${b.start}): ${kidDecisionFor(b, L)}` })))),
    h('div', { class: 'facts', lang: L }, KID_FACTS.map((f) => h('div', { class: 'fact' }, h('h4', { text: f.q[L] }), h('p', { text: f.a[L] })))));
}

init();

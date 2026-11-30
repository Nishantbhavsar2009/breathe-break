import { PRESETS } from './presets.js';
import { loadPlace, searchPlaces } from './data.js';
import { buildHours, hoursForDate, evaluateSchedule, daySummary, statusFor, DEFAULT_SCHEDULE } from './plan.js';
import { naqiCategory, WHO_24H } from './naqi.js';
import { BLOCK_NAMES, DECISIONS, DAY_VERDICT, STATUS_LABEL, SWAPS, SAFETY_NOTES, KID, KID_FACTS, parentNotice } from './content.js';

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
  forceCached: new URLSearchParams(location.search).get('cached') === '1',
  token: 0,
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
  for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dateLabel(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WD[wd]} ${d} ${MO[m - 1]}`;
}
const both = (obj) => [h('span', { text: obj.en }), h('span', { class: 'hi', lang: 'hi', text: ` · ${obj.hi}` })];
const ICON = { green: '●', amber: '▲', red: '■', unknown: '?' }; // shape + colour, not colour alone

function init() {
  const presets = $('presets');
  for (const p of PRESETS) {
    presets.append(h('button', { type: 'button', 'data-id': p.id, 'aria-pressed': 'false', onclick: () => select(p), text: p.name }));
  }
  $('searchForm').addEventListener('submit', onSearch);
  $('modes').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-mode]');
    if (!b) return;
    state.mode = b.dataset.mode;
    for (const x of $('modes').children) x.setAttribute('aria-pressed', String(x === b));
    render();
  });
  $('school').addEventListener('input', renderMessages);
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
  document.querySelectorAll('[data-copy]').forEach((b) =>
    b.addEventListener('click', async () => {
      const txt = $(b.dataset.copy).textContent;
      const old = b.textContent;
      try { await navigator.clipboard.writeText(txt); b.textContent = 'Copied'; } catch { b.textContent = 'Select the text and copy'; }
      setTimeout(() => (b.textContent = old), 1600);
    }));
  $('printBtn').addEventListener('click', () => window.print());
  $('cachedBtn').addEventListener('click', () => {
    state.forceCached = true;
    if (state.place) select(state.place);
  });
  select(PRESETS[0]);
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
  const list = $('results');
  list.replaceChildren(h('li', { class: 'muted', text: 'Searching…' }));
  try {
    const res = await searchPlaces($('q').value);
    list.replaceChildren(...(res.length
      ? res.map((r) => h('li', {}, h('button', { type: 'button', onclick: () => { list.replaceChildren(); select(r); }, text: `${r.name}, ${r.state}` })))
      : [h('li', { class: 'muted', text: 'No places found.' })]));
  } catch {
    list.replaceChildren(h('li', { class: 'muted', text: 'Search is unavailable offline. Pick a preset city.' }));
  }
}

async function select(place) {
  const token = ++state.token;
  state.place = place;
  for (const b of $('presets').children) b.setAttribute('aria-pressed', String(b.dataset.id === place.id));
  $('loading').hidden = false;
  $('plan').hidden = true;
  $('banner').hidden = true;
  try {
    const res = await loadPlace(place, { forceCached: state.forceCached });
    if (token !== state.token) return; // a newer selection won
    state.result = res;
    state.hours = buildHours(res.hourly);
    state.dates = [...new Set(state.hours.map((x) => x.date))];
    state.date = state.dates[0];
    $('loading').hidden = true;
    $('plan').hidden = false;
    renderDays();
    render();
  } catch (err) {
    if (token !== state.token) return;
    $('loading').hidden = true;
    const b = $('banner');
    b.className = 'banner error';
    b.textContent = place.id
      ? 'Could not load live or cached data. Please try again.'
      : 'Could not load live air data for that place, and no cached copy exists for it. Please try a preset city or try again.';
    b.hidden = false;
  }
}

function renderDays() {
  const box = $('days');
  box.replaceChildren(...state.dates.map((d, i) =>
    h('button', {
      type: 'button',
      'aria-pressed': String(d === state.date),
      onclick: () => { state.date = d; for (const x of box.children) x.setAttribute('aria-pressed', String(x === box.children[i])); render(); },
      text: `${i === 0 ? 'Today' : 'Tomorrow'} (${dateLabel(d)})`,
    })));
}

function nowHour() {
  const c = state.result?.current?.time;
  return c ? { date: c.slice(0, 10), hour: Number(c.slice(11, 13)) } : null;
}

function render() {
  const day = hoursForDate(state.hours, state.date);
  const blocks = evaluateSchedule(day, state.schedule, state.mode);
  const summary = daySummary(day, state.mode);
  renderBanner();
  renderHero(summary, day);
  renderStrip(day);
  renderBlocks(blocks);
  renderMessages();
}

function renderBanner() {
  const b = $('banner');
  if (state.result.source === 'cached') {
    const when = new Date(state.result.fetchedAt).toUTCString().replace('GMT', 'UTC');
    b.className = 'banner cached';
    b.textContent = `CACHED SNAPSHOT, not live. The live air-quality feed was unavailable or switched off, so this is data saved on ${when}. Dates below are the snapshot's own days. Do not use it for real decisions.`;
    b.hidden = false;
  } else b.hidden = true;
}

function renderHero(s, day) {
  const hero = $('hero');
  if (!s) {
    hero.className = 'hero unknown';
    hero.replaceChildren(h('div', { class: 'big', 'aria-hidden': 'true', text: '?' }), h('div', {}, h('h2', {}, ...both(DAY_VERDICT.unknown))));
    return;
  }
  const cat = s.peak.category;
  const whoX = (s.peak.pm25 / WHO_24H.pm25).toFixed(1);
  hero.className = `hero ${s.status}`;
  hero.replaceChildren(
    h('div', { class: 'big', 'aria-hidden': 'true', text: KID[s.status].icon }),
    h('div', {},
      h('h2', {}, `${state.place.name}: `, ...both(DAY_VERDICT[s.status])),
      h('p', {}, h('strong', {}, `${STATUS_LABEL[s.status].en} day`), ` for ${dateLabel(state.date)}. `,
        `Worst school hour ${String(s.peak.hour).padStart(2, '0')}:00, NAQI ${s.peak.naqi} (${cat.en}).`),
      h('div', { class: 'stats' },
        h('span', {}, `PM2.5 at the peak hour: ${Math.round(s.peak.pm25)} µg/m³ (${whoX}× WHO's 24-hour guideline of ${WHO_24H.pm25})`),
        h('span', {}, `Green hours in the school day: ${s.greenHours} of ${s.total}`)),
    ));
}

function renderStrip(day) {
  const now = nowHour();
  const cells = [];
  for (let hr = 6; hr < 18; hr++) {
    const x = day.find((d) => d.hour === hr);
    const st = x ? statusFor(x.naqi, state.mode) : 'unknown';
    const isNow = state.result.source === 'live' && now && now.date === state.date && now.hour === hr;
    const past = state.result.source === 'live' && now && (state.date < now.date || (state.date === now.date && hr < now.hour));
    cells.push(h('div', {
      class: `cell ${st}${isNow ? ' now' : ''}${past ? ' past' : ''}`, role: 'listitem',
      'aria-label': `${String(hr).padStart(2, '0')}:00 ${STATUS_LABEL[st].en}${x?.naqi != null ? `, NAQI ${x.naqi}` : ''}`,
    }, h('span', { class: 'ic', 'aria-hidden': 'true', text: `${ICON[st]} ${String(hr).padStart(2, '0')}h` }), h('b', { text: x?.naqi ?? '–' })));
  }
  $('strip').replaceChildren(...cells);
}

function renderBlocks(blocks) {
  $('blocks').replaceChildren(...blocks.map((b, i) => {
    const swaps = (SWAPS[b.status]?.[b.kind] ?? []);
    const input = h('input', { type: 'time', value: b.start, min: '06:00', max: '17:30', step: '300', 'aria-label': `Start time for ${BLOCK_NAMES[b.id].en}`,
      onchange: (e) => {
        if (/^\d\d:\d\d$/.test(e.target.value) && e.target.value >= '06:00' && e.target.value <= '17:30') { state.schedule[i].start = e.target.value; render(); } else e.target.value = state.schedule[i].start;
      } });
    return h('article', { class: `block ${b.status}` },
      h('h3', {}, h('span', {}, BLOCK_NAMES[b.id].en), h('span', { class: 'badge', text: `${ICON[b.status]} ${STATUS_LABEL[b.status].en}` })),
      h('div', { class: 'hi', lang: 'hi', text: BLOCK_NAMES[b.id].hi }),
      h('div', { class: 'time' }, 'Starts', input, `ends ${b.end}`),
      h('div', { class: 'dec' }, ...both(DECISIONS[b.status])),
      b.peakNaqi != null && h('div', { class: 'small' }, `Peak NAQI in this slot: ${b.peakNaqi}`),
      swaps.length ? h('div', {}, h('div', { class: 'small', text: b.status === 'red' ? 'Indoor swaps:' : 'Lighter options:' }),
        h('ul', {}, swaps.map((s) => h('li', {}, h('span', { text: s.en }), h('span', { class: 'hi', lang: 'hi', text: ` · ${s.hi}` }))))) : null);
  }));
  // Safety notes appended once when anything is not green.
  if (blocks.some((b) => b.status === 'amber' || b.status === 'red')) {
    $('blocks').append(h('article', { class: 'block unknown' }, h('h3', { text: 'For teachers today' }),
      h('ul', {}, SAFETY_NOTES.map((n) => h('li', {}, h('span', { text: n.en }), h('span', { class: 'hi', lang: 'hi', text: ` · ${n.hi}` }))))));
  }
}

function renderMessages() {
  const day = hoursForDate(state.hours, state.date);
  const blocks = evaluateSchedule(day, state.schedule, state.mode);
  const s = daySummary(day, state.mode);
  const status = s?.status ?? 'unknown';
  const cat = s ? naqiCategory(s.peak.naqi) : null;
  const ctx = {
    school: $('school').value, dateLabel: dateLabel(state.date), status,
    aqi: s?.peak.naqi ?? null, categoryEn: cat?.en, categoryHi: cat?.hi, pm25: s?.peak.pm25 ?? null,
    blocks, cached: state.result.source === 'cached',
  };
  $('noticeEn').textContent = parentNotice(ctx, 'en');
  $('noticeHi').textContent = parentNotice(ctx, 'hi');
  state.status = status;
  renderKids();
}

function renderKids() {
  const L = state.kidLang;
  const k = KID[state.status ?? 'unknown'];
  $('kids').replaceChildren(
    h('div', { class: `kidhero ${state.status ?? 'unknown'}`, lang: L }, h('div', { class: 'big', 'aria-hidden': 'true', text: k.icon }), h('h3', { text: k.title[L] }), h('p', { text: k.text[L] })),
    h('div', { class: 'facts', lang: L }, KID_FACTS.map((f) => h('div', { class: 'fact' }, h('h4', { text: f.q[L] }), h('p', { text: f.a[L] })))));
}

init();

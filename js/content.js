// All user-facing text that is not layout: block names, decisions, swaps, parent notices, kid explainer.
// Every string exists in English (en) and Hindi (hi).

import { audienceKey, MODES } from './plan.js';
import { pm25SubIndex, pm10SubIndex } from './naqi.js';

export const BLOCK_NAMES = {
  assembly: { en: 'Morning assembly', hi: 'सुबह की सभा (असेंबली)' },
  recess: { en: 'Short recess', hi: 'छोटा रिसेस' },
  lunch: { en: 'Lunch recess', hi: 'लंच ब्रेक' },
  pe: { en: 'PE / sports period', hi: 'पीटी / खेल का पीरियड' },
  dismissal: { en: 'Dismissal and walk home', hi: 'छुट्टी और घर वापसी' },
};

export const DECISIONS = {
  green: { en: 'Outdoors as normal', hi: 'सामान्य रूप से बाहर' },
  amber: {
    en: 'Outdoors: light play for up to 20 minutes (walking, stretching), then indoors for the rest of the period',
    hi: 'बाहर: अधिकतम 20 मिनट हल्का खेल (टहलना, स्ट्रेचिंग), बाकी समय अंदर',
  },
  red: { en: 'Move indoors', hi: 'अंदर (कक्षा या हॉल में)' },
  unknown: { en: 'Forecast incomplete: teacher decides, check a local monitor', hi: 'पूर्वानुमान अधूरा: शिक्षक तय करें, स्थानीय मॉनिटर देखें' },
};

// Dismissal needs its own wording: the school (not this app) decides transport and pickup arrangements.
export const DISMISSAL_DECISIONS = {
  green: { en: 'Normal dismissal', hi: 'सामान्य छुट्टी' },
  amber: { en: 'Supervised pickup; keep waiting outdoors short, use an indoor waiting area if possible', hi: 'निगरानी में बच्चों को सौंपना; बाहर इंतज़ार कम रखें, संभव हो तो अंदर इंतज़ार कराएँ' },
  red: { en: 'Supervised indoor waiting until pickup; the school decides transport arrangements', hi: 'लेने आने तक निगरानी में अंदर इंतज़ार; आवागमन की व्यवस्था स्कूल तय करे' },
  unknown: DECISIONS.unknown,
};

export const decisionFor = (block, lang) => (block.kind === 'dismissal' ? DISMISSAL_DECISIONS : DECISIONS)[block.status][lang];

export const STATUS_LABEL = {
  green: { en: 'Green', hi: 'हरा' },
  amber: { en: 'Amber', hi: 'पीला' },
  red: { en: 'Red', hi: 'लाल' },
  unknown: { en: 'Incomplete', hi: 'अधूरा' },
};

// Headline for the whole plan, derived from the worst scheduled period (same source as cards and notices).
export const DAY_VERDICT = {
  pickup: { en: 'Play as scheduled; supervise dismissal', hi: 'खेल निर्धारित अनुसार; छुट्टी निगरानी में' },
  green: { en: 'Outdoor play looks fine in all periods', hi: 'सभी अवधियों में बाहर खेलना ठीक लगता है' },
  amber: { en: 'Limit outdoor play', hi: 'बाहर का खेल सीमित रखें' },
  red: { en: 'Move some or all periods indoors', hi: 'कुछ या सभी अवधियाँ अंदर रखें' },
  unknown: { en: 'Forecast incomplete for some periods', hi: 'कुछ अवधियों का पूर्वानुमान अधूरा' },
};

export const PROTOTYPE_NOTE = {
  en: 'Indicative plan from a regional model forecast (Open-Meteo / CAMS), not a school sensor and not the official AQI. Thresholds and the 20-minute limit are project suggestions; teachers should review before use.',
  hi: 'यह क्षेत्रीय मॉडल पूर्वानुमान (Open-Meteo / CAMS) पर आधारित सांकेतिक योजना है, स्कूल के सेंसर या आधिकारिक AQI पर नहीं। सीमाएँ और 20 मिनट की शर्त परियोजना के सुझाव हैं; उपयोग से पहले शिक्षक जाँच लें।',
};

// Group play periods by status; dismissal keeps its pickup/waiting decision.
export function summaryLine(blocks, lang) {
  const names = (st) => blocks.filter((b) => b.kind !== 'dismissal' && b.status === st).map((b) => BLOCK_NAMES[b.id][lang]).join(', ');
  const labels = {
    en: { red: 'Indoors', amber: 'Light outdoor play only (20 minutes at most)', green: 'Outdoors as normal', unknown: 'Forecast incomplete (teacher decides)' },
    hi: { red: 'अंदर', amber: 'बाहर केवल हल्का खेल (अधिकतम 20 मिनट)', green: 'सामान्य रूप से बाहर', unknown: 'पूर्वानुमान अधूरा (शिक्षक तय करें)' },
  }[lang];
  const play = ['red', 'unknown', 'amber', 'green'].filter((st) => names(st)).map((st) => `${labels[st]}: ${names(st)}.`);
  const dismissal = blocks.filter((b) => b.kind === 'dismissal').map((b) => `${BLOCK_NAMES[b.id][lang]}: ${decisionFor(b, lang)}.`);
  return [...play, ...dismissal].join(' ');
}

// "Why this colour?" for one period: shows the arithmetic behind the decision (both 3-hour means, their
// CPCB sub-indices, which one is higher, and the mode's cut-off) so a teacher can check it by hand.
export function whyLine(block, mode, lang) {
  const hh = (x) => `${String(x).padStart(2, '0')}:00`;
  if (block.status === 'unknown' || !block.peak) {
    const hrs = block.missingHours?.length ? block.missingHours.map(hh).join(', ') : '';
    return lang === 'hi'
      ? `अधूरा क्यों: ${hrs || 'इस अवधि'} के लिए उपयोगी पूर्वानुमान नहीं है; जिस घंटे का डेटा न हो, वह कभी हरा नहीं माना जाता।`
      : `Why incomplete: no usable forecast for ${hrs || 'this period'}; an hour with missing data never counts as green.`;
  }
  const m = MODES[mode] ?? MODES.standard;
  const p = block.peak;
  const a = pm25SubIndex(p.pm25);
  const b = pm10SubIndex(p.pm10);
  const driver = a >= b ? 'PM2.5' : 'PM10';
  const top = Math.max(a, b);
  const pm25 = Math.round(p.pm25);
  const pm10 = Math.round(p.pm10);
  if (lang === 'hi') {
    const head = { red: 'लाल क्यों', amber: 'पीला क्यों', green: 'हरा क्यों' }[block.status];
    const modeHi = mode === 'cautious' ? 'सतर्क स्तर' : 'सामान्य स्तर';
    const tail = {
      red: `लाल सीमा ${m.amberMax} से ऊपर है (${modeHi})।`,
      amber: `हरी सीमा ${m.greenMax} से ऊपर है, पर ${m.amberMax} से ऊपर नहीं (${modeHi})।`,
      green: `हरी सीमा ${m.greenMax} के भीतर है (${modeHi})।`,
    }[block.status];
    return `${head}: ${hh(p.hour)} बजे PM2.5 का 3 घंटे का औसत लगभग ${pm25} µg/m³ (सूचकांक ${a}) और PM10 लगभग ${pm10} µg/m³ (सूचकांक ${b}) है। ज़्यादा वाला, ${driver} सूचकांक ${top}, ${tail}`;
  }
  const modeEn = mode === 'cautious' ? 'Cautious' : 'Standard';
  const tail = {
    red: `is above the red line of ${m.amberMax} (${modeEn}).`,
    amber: `is above the green limit of ${m.greenMax} but not above ${m.amberMax} (${modeEn}).`,
    green: `is within the green limit of ${m.greenMax} (${modeEn}).`,
  }[block.status];
  return `Why ${block.status}: at ${hh(p.hour)} the 3-hour PM2.5 average is about ${pm25} µg/m³ (index ${a}) and PM10 about ${pm10} µg/m³ (index ${b}). The higher one, ${driver} index ${top}, ${tail}`;
}

// A free slot on the same day that scores better under the same thresholds (see betterSlot in plan.js).
// The timetable is shared by every day shown, so moving a period moves it on all of them.
// HINDI NEEDS FLUENT REVIEW: the Hindi sentence below was AI-drafted (4 Dec 2026) and is listed in
// the owner's Hindi-review checklist; it has not been checked by a fluent speaker.
export function betterSlotLine(slot, lang) {
  const label = STATUS_LABEL[slot.status][lang];
  return lang === 'hi'
    ? `इस दिन बेहतर समय: ${slot.start}–${slot.end} पर ${label} (सबसे खराब घंटे का सूचकांक ${slot.peakNaqi})। इसे बदलने से यह अवधि दिखाए गए सभी दिनों में बदल जाएगी।`
    : `Better slot this day: ${slot.start}–${slot.end} would be ${label} (worst hour index ${slot.peakNaqi}). Moving it changes this period on every day shown.`;
}

// Why a preset city is showing the saved sample instead of live data (automatic fallback only).
export function fallbackNote(fallback) {
  if (!fallback) return '';
  return fallback.reason === 'timeout'
    ? `The live forecast did not respond within ${fallback.seconds} seconds, so this is the saved sample instead. `
    : 'The live forecast could not be reached or sent unusable data, so this is the saved sample instead. ';
}

// Indoor / lighter swaps. Shown per block kind when status is amber or red.
export const SWAPS = {
  red: {
    recess: [
      { en: 'Freeze dance in the classroom', hi: 'कक्षा में फ्रीज़ डांस' },
      { en: 'Board games: ludo, carrom, chess', hi: 'बोर्ड गेम: लूडो, कैरम, शतरंज' },
      { en: 'Antakshari or story circle', hi: 'अंताक्षरी या कहानी का घेरा' },
    ],
    pe: [
      { en: 'Yoga and stretching in the hall', hi: 'हॉल में योग और स्ट्रेचिंग' },
      { en: 'Bean-bag relay between desks', hi: 'डेस्क के बीच बीन-बैग रिले' },
      { en: 'Simon Says and movement games', hi: 'साइमन सेज़ और मूवमेंट गेम' },
    ],
    assembly: [
      { en: 'Hold assembly by class, indoors', hi: 'असेंबली कक्षा में ही करें' },
    ],
    dismissal: [
      { en: 'Wait indoors until parents arrive; stagger exits', hi: 'अभिभावकों के आने तक अंदर इंतज़ार; बच्चों को बारी-बारी से छोड़ें' },
    ],
  },
  amber: {
    recess: [
      { en: 'Walking games and hopscotch', hi: 'टहलने वाले खेल और लंगड़ी' },
      { en: 'Shorter outdoor time, then indoor games', hi: 'कम समय बाहर, फिर अंदर के खेल' },
    ],
    pe: [
      { en: 'Stretching, throw-and-catch, walking relay', hi: 'स्ट्रेचिंग, गेंद पकड़ना-फेंकना, वॉकिंग रिले' },
      { en: 'No races, no long-distance running', hi: 'दौड़ और लंबी दौड़ नहीं' },
    ],
    assembly: [
      { en: 'Keep assembly under 10 minutes', hi: 'असेंबली 10 मिनट से कम रखें' },
    ],
    dismissal: [
      { en: 'Keep outdoor queues short', hi: 'बाहर की कतारें छोटी रखें' },
    ],
  },
};

export const SAFETY_NOTES = [
  { en: 'Keep doors and windows near the playground closed while the air is poor.', hi: 'हवा खराब होने पर मैदान की ओर के दरवाज़े-खिड़कियाँ बंद रखें।' },
  { en: 'Children with asthma or breathing problems should follow their doctor\'s advice; let them stay in whenever they ask.', hi: 'अस्थमा या साँस की तकलीफ़ वाले बच्चे डॉक्टर की सलाह मानें; वे कहें तो उन्हें अंदर रहने दें।' },
  { en: 'Always keep drinking water available.', hi: 'पीने का पानी हमेशा उपलब्ध रखें।' },
];

function planLines(blocks, lang) {
  return blocks
    .map((b) => `• ${BLOCK_NAMES[b.id][lang]} (${b.start}–${b.end}): ${decisionFor(b, lang)}`)
    .join('\n');
}

const HEAD = {
  pickup: { en: 'Outdoor play and PE can go ahead as scheduled. Dismissal needs supervised arrangements (see the plan below).', hi: 'बाहर का खेल और पीटी निर्धारित अनुसार हो सकते हैं। छुट्टी के समय निगरानी वाली व्यवस्था चाहिए (नीचे योजना देखें)।' },
  green: { en: 'The forecast looks suitable for normal outdoor play in every scheduled period.', hi: 'पूर्वानुमान के अनुसार सभी निर्धारित अवधियों में सामान्य रूप से बाहर खेलना ठीक लगता है।' },
  amber: { en: 'Outdoor play will be limited.', hi: 'बाहर का खेल सीमित रहेगा।' },
  red: { en: 'Some or all outdoor periods will be moved indoors.', hi: 'कुछ या सभी बाहरी अवधियाँ अंदर होंगी।' },
  unknown: { en: 'The forecast is incomplete for some periods, so teachers will decide on the spot.', hi: 'कुछ अवधियों का पूर्वानुमान अधूरा है, इसलिए शिक्षक मौके पर निर्णय लेंगे।' },
};

function srcLine(ctx, lang) {
  if (!ctx.fresh) return '';
  const f = ctx.fresh;
  return lang === 'hi'
    ? `पूर्वानुमान स्रोत: ${ctx.cached ? 'ऐतिहासिक नमूना' : 'लाइव'}, ${f.fetchedLabel} पर लिया गया (UTC); घंटे ${f.timezone} के स्थानीय समय में।`
    : `Forecast source: ${ctx.cached ? 'historical sample, saved' : 'live, fetched'} ${f.fetchedLabel} (UTC); hours are local to ${f.timezone}.`;
}

// ctx: { school, dateLabel, status, aqi, categoryEn, categoryHi, pm25, blocks, cached,
//        fresh: { fetchedLabel (ISO UTC), timezone, stale } }
export function parentNotice(ctx, lang) {
  const hi = lang === 'hi';
  const school = ctx.school?.trim() || (hi ? 'हमारा स्कूल' : 'Our school');
  const pm = ctx.pm25 === null || ctx.pm25 === undefined ? null : Math.round(ctx.pm25);
  const est = ctx.aqi == null ? '' : hi
    ? ` सबसे ख़राब घंटे का सांकेतिक कण-सूचकांक: ${ctx.aqi} (CPCB श्रेणी: ${ctx.categoryHi}${pm != null ? `; PM2.5 का 3-घंटे का अनुमान लगभग ${pm} µg/m³` : ''}).`
    : ` Worst-hour indicative particulate index: ${ctx.aqi} (CPCB band: ${ctx.categoryEn}${pm != null ? `; 3-hour PM2.5 estimate about ${pm} µg/m³` : ''}).`;
  const lines = [];
  if (ctx.fresh?.stale) lines.push(hi ? '*** पूर्वानुमान पुराना हो सकता है (30 मिनट से अधिक पहले लिया गया): भेजने से पहले ऐप में रिफ़्रेश करें ***' : '*** FORECAST MAY BE OUT OF DATE (fetched over 30 minutes ago): refresh in the app before sending ***', '');
  if (ctx.cached) lines.push(hi ? '*** ऐतिहासिक नमूना: वर्तमान निर्णयों के लिए नहीं ***' : '*** HISTORICAL SAMPLE: NOT FOR CURRENT DECISIONS ***', '');
  if (hi) {
    lines.push(`विषय: वायु गुणवत्ता और बाहर खेल – ${ctx.dateLabel}`, '', 'प्रिय अभिभावक,', '',
      `${school} बाहर की गतिविधि तय करने से पहले वायु गुणवत्ता का पूर्वानुमान देखता है।${est}`,
      HEAD[audienceKey(ctx.blocks, ctx.status)].hi, summaryLine(ctx.blocks, 'hi'), '', `${ctx.dateLabel} की योजना:`, planLines(ctx.blocks, 'hi'), '',
      'यह एहतियात है, घबराने की बात नहीं। यदि आपके बच्चे को अस्थमा या साँस की कोई अन्य समस्या है, तो कृपया डॉक्टर की सलाह क्लास टीचर को बताएँ।', '',
      PROTOTYPE_NOTE.hi, srcLine(ctx, 'hi'), '', 'धन्यवाद,', school);
  } else {
    lines.push(`Subject: Air quality and outdoor play – ${ctx.dateLabel}`, '', 'Dear parents and guardians,', '',
      `${school} checks the air-quality forecast before deciding on outdoor activity.${est}`,
      HEAD[audienceKey(ctx.blocks, ctx.status)].en, summaryLine(ctx.blocks, 'en'), '', `Plan for ${ctx.dateLabel}:`, planLines(ctx.blocks, 'en'), '',
      "This is a precaution, not a cause for alarm. If your child has asthma or another breathing problem, please share the doctor's advice with the class teacher.", '',
      PROTOTYPE_NOTE.en, srcLine(ctx, 'en'), '', 'Thank you,', school);
  }
  return lines.join('\n').trim();
}

export const KID = {
  pickup: {
    icon: '🟢',
    title: { en: 'Play is outside as normal', hi: 'खेल सामान्य रूप से बाहर होगा' },
    text: { en: 'Home time is different this time: your teacher will tell you where to wait for pickup.', hi: 'घर जाने का समय इस बार अलग है: पिकअप के लिए कहाँ इंतज़ार करना है, यह आपके टीचर बताएँगे।' },
  },
  green: {
    icon: '🟢',
    title: { en: 'Green day! Let\'s play outside', hi: 'हरा दिन! चलो बाहर खेलें' },
    text: { en: 'The air looks fine for outdoor play. Run, jump and play. Drink water too!', hi: 'बाहर खेलने के लिए हवा ठीक लगती है। दौड़ो, कूदो और खेलो। पानी भी पीते रहना!' },
  },
  amber: {
    icon: '🟡',
    title: { en: 'Yellow day: play gently', hi: 'पीला दिन: आराम से खेलो' },
    text: { en: 'There is some tiny dust in the air. Outside play will be short and gentle: walking, stretching and easy games.', hi: 'हवा में थोड़ी बारीक धूल है। बाहर का खेल छोटा और हल्का होगा: टहलना, स्ट्रेचिंग और आसान खेल।' },
  },
  red: {
    icon: '🔴',
    title: { en: 'Red day: some play is inside', hi: 'लाल दिन: कुछ खेल अंदर होंगे' },
    text: { en: 'At some times the air outside has a lot of tiny dust. We will play some games indoors to keep our lungs happy. Your teacher will tell you when.', hi: 'कुछ समय बाहर की हवा में बहुत बारीक धूल है। अपने फेफड़ों को खुश रखने के लिए हम कुछ खेल अंदर खेलेंगे। कब, यह आपके टीचर बताएँगे।' },
  },
  unknown: {
    icon: '⚪',
    title: { en: 'Ask your teacher', hi: 'अपने टीचर से पूछो' },
    text: { en: 'We do not have complete air information for this date. Your teacher will decide.', hi: 'इस तारीख़ की हवा की पूरी जानकारी हमारे पास नहीं है। आपके टीचर तय करेंगे।' },
  },
};

export const KID_DEC = {
  green: { en: 'outside', hi: 'बाहर' },
  amber: { en: 'a little outside, gently', hi: 'थोड़ा बाहर, आराम से' },
  red: { en: 'inside', hi: 'अंदर' },
  unknown: { en: 'ask your teacher', hi: 'टीचर से पूछो' },
};

const KID_DISMISSAL = {
  green: { en: 'go home as your teacher directs', hi: 'टीचर के निर्देश के अनुसार घर जाओ' },
  amber: { en: 'wait with your teacher; keep outdoor waiting short', hi: 'टीचर के साथ इंतज़ार करो; बाहर कम इंतज़ार करो' },
  red: { en: 'wait inside with your teacher until pickup', hi: 'लेने आने तक अंदर टीचर के साथ इंतज़ार करो' },
  unknown: KID_DEC.unknown,
};

export const kidDecisionFor = (block, lang) => (block.kind === 'dismissal' ? KID_DISMISSAL : KID_DEC)[block.status][lang];

export const KID_SAMPLE = {
  en: 'This is a saved example from an earlier day, not current air quality.',
  hi: 'यह पहले के किसी दिन का सहेजा हुआ उदाहरण है, मौजूदा हवा नहीं।',
};

export const KID_FACTS = [
  {
    q: { en: 'What is PM2.5?', hi: 'PM2.5 क्या है?' },
    a: { en: 'Tiny specks of dust and smoke, too small to see. They are much thinner than a hair. When we breathe hard, more of them get into our lungs.', hi: 'धूल और धुएँ के बहुत बारीक कण, जो दिखाई नहीं देते। ये बाल से भी बहुत पतले होते हैं। जब हम तेज़ साँस लेते हैं तो ज़्यादा कण फेफड़ों में चले जाते हैं।' },
  },
  {
    q: { en: 'Why do kids need extra care?', hi: 'बच्चों का ज़्यादा ध्यान क्यों रखा जाता है?' },
    a: { en: 'Children breathe faster than grown-ups, and their lungs are still growing. That is why UNICEF asks everyone to protect children from dirty air.', hi: 'बच्चे बड़ों से तेज़ साँस लेते हैं और उनके फेफड़े अभी बढ़ रहे होते हैं। इसीलिए UNICEF सबसे कहता है कि बच्चों को गंदी हवा से बचाएँ।' },
  },
  {
    q: { en: 'What can I do?', hi: 'मैं क्या कर सकता/सकती हूँ?' },
    a: { en: 'Drink water. Play indoor games on red days. Stay away from smoke from fires and burning rubbish. Tell your teacher if you cough, wheeze or your chest feels tight.', hi: 'पानी पियो। लाल दिन पर अंदर के खेल खेलो। आग और कचरा जलाने के धुएँ से दूर रहो। खाँसी, घरघराहट हो या सीने में जकड़न लगे तो टीचर को बताओ।' },
  },
];

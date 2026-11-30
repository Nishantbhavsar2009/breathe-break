// All user-facing text that is not layout: block names, decisions, swaps, parent notices, kid explainer.
// Every string exists in English (en) and Hindi (hi).

export const BLOCK_NAMES = {
  assembly: { en: 'Morning assembly', hi: 'सुबह की सभा (असेंबली)' },
  recess: { en: 'Short recess', hi: 'छोटा रिसेस' },
  lunch: { en: 'Lunch recess', hi: 'लंच ब्रेक' },
  pe: { en: 'PE / sports period', hi: 'पीटी / खेल का पीरियड' },
  dismissal: { en: 'Dismissal and walk home', hi: 'छुट्टी और घर वापसी' },
};

export const DECISIONS = {
  green: { en: 'Outdoors as normal', hi: 'सामान्य रूप से बाहर' },
  amber: { en: 'Light play outdoors, 20 minutes at most', hi: 'बाहर केवल हल्का खेल, अधिकतम 20 मिनट' },
  red: { en: 'Move indoors', hi: 'अंदर (कक्षा या हॉल में)' },
  unknown: { en: 'No data: use judgement, check a local monitor', hi: 'आँकड़े नहीं: स्थानीय मॉनिटर देखें' },
};

export const STATUS_LABEL = {
  green: { en: 'Green', hi: 'हरा' },
  amber: { en: 'Amber', hi: 'पीला' },
  red: { en: 'Red', hi: 'लाल' },
  unknown: { en: 'No data', hi: 'आँकड़े नहीं' },
};

export const DAY_VERDICT = {
  green: { en: 'Good to play outside', hi: 'बाहर खेलने के लिए ठीक' },
  amber: { en: 'Take it easy outside', hi: 'बाहर आराम से खेलें' },
  red: { en: 'Keep recess and PE indoors', hi: 'रिसेस और पीटी अंदर रखें' },
  unknown: { en: 'No data for this day', hi: 'इस दिन के आँकड़े नहीं' },
};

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

const hiTime = (t) => t; // times are written as 24h digits in both languages

function planLines(blocks, lang) {
  return blocks
    .map((b) => `• ${BLOCK_NAMES[b.id][lang]} (${hiTime(b.start)}–${hiTime(b.end)}): ${DECISIONS[b.status][lang]}`)
    .join('\n');
}

const BODY = {
  green: {
    en: 'The air is good enough for children to play outside, so recess and PE will go ahead outdoors as usual. Please send a water bottle with your child.',
    hi: 'हवा बच्चों के बाहर खेलने के लिए ठीक है, इसलिए रिसेस और पीटी सामान्य रूप से बाहर होंगे। कृपया बच्चे को पानी की बोतल के साथ भेजें।',
  },
  amber: {
    en: 'The air is moderately polluted. Outdoor play will be shorter and lighter (walking games, stretching), and strenuous sport will move indoors.',
    hi: 'हवा मध्यम रूप से प्रदूषित है। बाहर का खेल छोटा और हल्का रखा जाएगा (टहलने वाले खेल, स्ट्रेचिंग) और भारी खेल अंदर होंगे।',
  },
  red: {
    en: 'The air is poor. Recess and PE will be held indoors, and outdoor activity will be avoided for the periods marked below.',
    hi: 'हवा खराब है। रिसेस और पीटी अंदर होंगे, और नीचे चिह्नित अवधियों में बाहर की गतिविधि नहीं होगी।',
  },
  unknown: {
    en: 'We could not get an air-quality forecast for this day, so teachers will decide on the spot.',
    hi: 'इस दिन का वायु गुणवत्ता पूर्वानुमान नहीं मिल सका, इसलिए शिक्षक मौके पर निर्णय लेंगे।',
  },
};

// ctx: { school, dateLabel, status, aqi, categoryEn, categoryHi, pm25, blocks, cached }
export function parentNotice(ctx, lang) {
  const school = ctx.school?.trim() || (lang === 'hi' ? 'हमारा स्कूल' : 'Our school');
  const pm = ctx.pm25 === null || ctx.pm25 === undefined ? null : Math.round(ctx.pm25);
  if (lang === 'hi') {
    return [
      `विषय: वायु गुणवत्ता और बाहर खेल – ${ctx.dateLabel}`,
      '',
      'प्रिय अभिभावक,',
      '',
      `${school} हर सुबह बाहर की गतिविधि तय करने से पहले वायु गुणवत्ता का पूर्वानुमान देखता है। आज स्कूल के आसपास का अनुमान: ${ctx.categoryHi ?? '—'}${ctx.aqi != null ? ` (भारतीय NAQI ${ctx.aqi}` + (pm != null ? `, PM2.5 लगभग ${pm} µg/m³` : '') + ')' : ''}।`,
      BODY[ctx.status].hi,
      '',
      'आज की योजना:',
      planLines(ctx.blocks, 'hi'),
      '',
      'यह एहतियात है, घबराने की बात नहीं। यदि आपके बच्चे को अस्थमा या साँस की कोई अन्य समस्या है, तो कृपया डॉक्टर की सलाह क्लास टीचर को बताएँ।',
      '',
      'धन्यवाद,',
      `${school}`,
      ctx.cached ? '\n(नोट: यह नोटिस सहेजे गए पुराने आँकड़ों पर आधारित है, लाइव डेटा पर नहीं।)' : '',
    ].join('\n').trim();
  }
  return [
    `Subject: Air quality and outdoor play – ${ctx.dateLabel}`,
    '',
    'Dear parents and guardians,',
    '',
    `${school} checks the air-quality forecast each morning before deciding on outdoor activity. Today's estimate near school: ${ctx.categoryEn ?? 'n/a'}${ctx.aqi != null ? ` (India NAQI ${ctx.aqi}` + (pm != null ? `, PM2.5 about ${pm} µg/m³` : '') + ')' : ''}.`,
    BODY[ctx.status].en,
    '',
    "Today's plan:",
    planLines(ctx.blocks, 'en'),
    '',
    "This is a precaution, not a cause for alarm. If your child has asthma or another breathing problem, please share the doctor's advice with the class teacher.",
    '',
    'Thank you,',
    `${school}`,
    ctx.cached ? '\n(Note: this notice is based on saved older data, not the live feed.)' : '',
  ].join('\n').trim();
}

export const KID = {
  green: {
    icon: '🟢',
    title: { en: 'Green day! Let\'s play outside', hi: 'हरा दिन! चलो बाहर खेलें' },
    text: { en: 'The air is clean enough today. Run, jump and play. Drink water too!', hi: 'आज हवा काफ़ी साफ़ है। दौड़ो, कूदो और खेलो। पानी भी पीते रहना!' },
  },
  amber: {
    icon: '🟡',
    title: { en: 'Yellow day: play gently', hi: 'पीला दिन: आराम से खेलो' },
    text: { en: 'The air has some tiny dust today. We will walk, stretch and play easy games outside for a short time.', hi: 'आज हवा में थोड़ी बारीक धूल है। हम थोड़ी देर बाहर टहलेंगे, स्ट्रेचिंग करेंगे और आसान खेल खेलेंगे।' },
  },
  red: {
    icon: '🔴',
    title: { en: 'Red day: we play inside', hi: 'लाल दिन: आज अंदर खेलेंगे' },
    text: { en: 'The air outside has a lot of tiny dust today. We will dance, do yoga and play games indoors to keep our lungs happy.', hi: 'आज बाहर की हवा में बहुत बारीक धूल है। अपने फेफड़ों को खुश रखने के लिए हम अंदर नाचेंगे, योग करेंगे और खेल खेलेंगे।' },
  },
  unknown: {
    icon: '⚪',
    title: { en: 'Ask your teacher', hi: 'अपने टीचर से पूछो' },
    text: { en: 'We do not have air information for this day. Your teacher will decide.', hi: 'इस दिन की हवा की जानकारी हमारे पास नहीं है। आपके टीचर तय करेंगे।' },
  },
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

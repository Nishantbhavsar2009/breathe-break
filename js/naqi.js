// India CPCB National Air Quality Index (NAQI, 2014) sub-index for particulate matter.
// Breakpoints in ug/m3 (CPCB defines PM10 and PM2.5 on 24-hour averages).
// Source: CPCB "National Air Quality Index" report (2014) and CPCB AQI calculator.

// [concLow, concHigh, indexLow, indexHigh]
export const PM25_BREAKPOINTS = [
  [0, 30, 0, 50],
  [31, 60, 51, 100],
  [61, 90, 101, 200],
  [91, 120, 201, 300],
  [121, 250, 301, 400],
  [251, 380, 401, 500],
];

export const PM10_BREAKPOINTS = [
  [0, 50, 0, 50],
  [51, 100, 51, 100],
  [101, 250, 101, 200],
  [251, 350, 201, 300],
  [351, 430, 301, 400],
  [431, 510, 401, 500],
];

export const NAQI_CATEGORIES = [
  { max: 50, key: 'good', en: 'Good', hi: 'अच्छी' },
  { max: 100, key: 'satisfactory', en: 'Satisfactory', hi: 'संतोषजनक' },
  { max: 200, key: 'moderate', en: 'Moderate', hi: 'मध्यम' },
  { max: 300, key: 'poor', en: 'Poor', hi: 'खराब' },
  { max: 400, key: 'verypoor', en: 'Very Poor', hi: 'बहुत खराब' },
  { max: 500, key: 'severe', en: 'Severe', hi: 'गंभीर' },
];

// Linear interpolation inside the matching band. CPCB bands have 1 ug/m3 gaps
// (e.g. 30 -> 31); a value inside a gap is lifted to the next band's lower edge.
// Values above the top band are capped at 500. Invalid input returns null.
export function subIndex(conc, breakpoints) {
  if (typeof conc !== 'number' || !Number.isFinite(conc) || conc < 0) return null;
  for (const [cLo, cHi, iLo, iHi] of breakpoints) {
    if (conc <= cHi) {
      const c = Math.max(conc, cLo);
      return Math.round(((iHi - iLo) / (cHi - cLo)) * (c - cLo) + iLo);
    }
  }
  return 500;
}

export const pm25SubIndex = (c) => subIndex(c, PM25_BREAKPOINTS);
export const pm10SubIndex = (c) => subIndex(c, PM10_BREAKPOINTS);

// Overall particulate NAQI = the worse of the PM2.5 and PM10 sub-indices.
// (Full NAQI also uses gases; this app deliberately covers particulates only.)
export function naqi(pm25, pm10) {
  const a = pm25SubIndex(pm25);
  const b = pm10SubIndex(pm10);
  if (a === null && b === null) return null;
  return Math.max(a ?? 0, b ?? 0);
}

export function naqiCategory(index) {
  if (index === null || index === undefined || !Number.isFinite(index)) return null;
  return NAQI_CATEGORIES.find((c) => index <= c.max) ?? NAQI_CATEGORIES[NAQI_CATEGORIES.length - 1];
}

// WHO 2021 Global Air Quality Guidelines, 24-hour means (ug/m3).
export const WHO_24H = { pm25: 15, pm10: 45 };

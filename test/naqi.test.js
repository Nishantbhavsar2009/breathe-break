import test from 'node:test';
import assert from 'node:assert/strict';
import { pm25SubIndex, pm10SubIndex, naqi, naqiCategory } from '../js/naqi.js';

test('PM2.5 band edges match CPCB breakpoints', () => {
  const cases = [[0, 0], [30, 50], [31, 51], [60, 100], [61, 101], [90, 200], [91, 201], [120, 300], [121, 301], [250, 400], [251, 401], [380, 500]];
  for (const [c, i] of cases) assert.equal(pm25SubIndex(c), i, `PM2.5 ${c}`);
});

test('PM10 band edges match CPCB breakpoints', () => {
  const cases = [[0, 0], [50, 50], [51, 51], [100, 100], [101, 101], [250, 200], [251, 201], [350, 300], [351, 301], [430, 400], [431, 401], [510, 500]];
  for (const [c, i] of cases) assert.equal(pm10SubIndex(c), i, `PM10 ${c}`);
});

test('interpolation inside a band', () => {
  assert.equal(pm25SubIndex(45), 75); // 51 + (49/29)*14 = 74.66
  assert.equal(pm10SubIndex(175), 150); // 101 + (99/149)*74 = 150.17
  assert.equal(pm25SubIndex(75), 149); // 101 + (99/29)*14 = 148.79
});

test('gap values lift to next band, caps at 500, invalid -> null', () => {
  assert.equal(pm25SubIndex(30.5), 51);
  assert.equal(pm25SubIndex(900), 500);
  assert.equal(pm10SubIndex(2000), 500);
  assert.equal(pm25SubIndex(-1), null);
  assert.equal(pm25SubIndex(NaN), null);
  assert.equal(pm25SubIndex(null), null);
  assert.equal(pm10SubIndex(undefined), null);
});

test('overall NAQI is the worse sub-index; tolerates one missing pollutant', () => {
  assert.equal(naqi(30, 100), 100); // 50 vs 100
  assert.equal(naqi(121, 50), 301);
  assert.equal(naqi(null, 100), 100);
  assert.equal(naqi(60, null), 100);
  assert.equal(naqi(null, null), null);
});

test('categories', () => {
  const k = (i) => naqiCategory(i).key;
  assert.equal(k(0), 'good'); assert.equal(k(50), 'good'); assert.equal(k(51), 'satisfactory');
  assert.equal(k(100), 'satisfactory'); assert.equal(k(101), 'moderate'); assert.equal(k(200), 'moderate');
  assert.equal(k(201), 'poor'); assert.equal(k(300), 'poor'); assert.equal(k(301), 'verypoor');
  assert.equal(k(400), 'verypoor'); assert.equal(k(401), 'severe'); assert.equal(k(500), 'severe');
  assert.equal(naqiCategory(null), null);
});

// Builds game/js/shapes-data.js: radial "shape signatures" of countries, US states and fun shapes.
// Source data: Natural Earth (public domain) via npm world-atlas, US Census via npm us-atlas (ISC).
// Run: npm run shapes
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';

const SAMPLES = 128;

// Curated list: [name in world-atlas, display name, ISO alpha-2, famous?]
// Countries with actively disputed borders are left out on purpose, so the game never draws a
// contested map outline.
const COUNTRIES = [
  ['Italy', 'Italy', 'IT', 1], ['Brazil', 'Brazil', 'BR', 1], ['Australia', 'Australia', 'AU', 1],
  ['United States of America', 'the USA', 'US', 1], ['Canada', 'Canada', 'CA', 1],
  ['Mexico', 'Mexico', 'MX', 1], ['France', 'France', 'FR', 1], ['Spain', 'Spain', 'ES', 1],
  ['Germany', 'Germany', 'DE', 1], ['United Kingdom', 'the UK', 'GB', 1], ['Ireland', 'Ireland', 'IE', 1],
  ['Japan', 'Japan', 'JP', 1], ['South Korea', 'South Korea', 'KR', 0], ['Sri Lanka', 'Sri Lanka', 'LK', 1],
  ['Bangladesh', 'Bangladesh', 'BD', 1], ['Thailand', 'Thailand', 'TH', 1], ['Vietnam', 'Vietnam', 'VN', 1],
  ['Malaysia', 'Malaysia', 'MY', 0], ['Myanmar', 'Myanmar', 'MM', 0], ['Mongolia', 'Mongolia', 'MN', 1],
  ['Kazakhstan', 'Kazakhstan', 'KZ', 0], ['Uzbekistan', 'Uzbekistan', 'UZ', 0], ['Turkey', 'Turkey', 'TR', 1],
  ['Iran', 'Iran', 'IR', 0], ['Iraq', 'Iraq', 'IQ', 0], ['Saudi Arabia', 'Saudi Arabia', 'SA', 1],
  ['United Arab Emirates', 'the UAE', 'AE', 1], ['Oman', 'Oman', 'OM', 0], ['Yemen', 'Yemen', 'YE', 0],
  ['Jordan', 'Jordan', 'JO', 0], ['Egypt', 'Egypt', 'EG', 1], ['Libya', 'Libya', 'LY', 0],
  ['Algeria', 'Algeria', 'DZ', 0], ['Tunisia', 'Tunisia', 'TN', 0], ['Nigeria', 'Nigeria', 'NG', 1],
  ['Ghana', 'Ghana', 'GH', 0], ['Ethiopia', 'Ethiopia', 'ET', 0], ['Kenya', 'Kenya', 'KE', 1],
  ['Tanzania', 'Tanzania', 'TZ', 0], ['Uganda', 'Uganda', 'UG', 0], ['South Africa', 'South Africa', 'ZA', 1],
  ['Namibia', 'Namibia', 'NA', 0], ['Botswana', 'Botswana', 'BW', 0], ['Zimbabwe', 'Zimbabwe', 'ZW', 0],
  ['Zambia', 'Zambia', 'ZM', 0], ['Angola', 'Angola', 'AO', 0], ['Madagascar', 'Madagascar', 'MG', 1],
  ['Mozambique', 'Mozambique', 'MZ', 0], ['Cameroon', 'Cameroon', 'CM', 0], ['Chad', 'Chad', 'TD', 0],
  ['Niger', 'Niger', 'NE', 0], ['Mali', 'Mali', 'ML', 0], ['Senegal', 'Senegal', 'SN', 0],
  ['Dem. Rep. Congo', 'DR Congo', 'CD', 0], ['Central African Rep.', 'Central African Rep.', 'CF', 0],
  ['Argentina', 'Argentina', 'AR', 1], ['Chile', 'Chile', 'CL', 1], ['Peru', 'Peru', 'PE', 1],
  ['Colombia', 'Colombia', 'CO', 1], ['Venezuela', 'Venezuela', 'VE', 0], ['Bolivia', 'Bolivia', 'BO', 0],
  ['Paraguay', 'Paraguay', 'PY', 0], ['Uruguay', 'Uruguay', 'UY', 0], ['Ecuador', 'Ecuador', 'EC', 0],
  ['Cuba', 'Cuba', 'CU', 1], ['Jamaica', 'Jamaica', 'JM', 0], ['Panama', 'Panama', 'PA', 0],
  ['Nicaragua', 'Nicaragua', 'NI', 0], ['Honduras', 'Honduras', 'HN', 0], ['Guatemala', 'Guatemala', 'GT', 0],
  ['Portugal', 'Portugal', 'PT', 1], ['Switzerland', 'Switzerland', 'CH', 1], ['Austria', 'Austria', 'AT', 0],
  ['Poland', 'Poland', 'PL', 0], ['Czechia', 'Czechia', 'CZ', 0], ['Hungary', 'Hungary', 'HU', 0],
  ['Romania', 'Romania', 'RO', 0], ['Bulgaria', 'Bulgaria', 'BG', 0], ['Greece', 'Greece', 'GR', 1],
  ['Netherlands', 'the Netherlands', 'NL', 0], ['Belgium', 'Belgium', 'BE', 0], ['Denmark', 'Denmark', 'DK', 0],
  ['Norway', 'Norway', 'NO', 1], ['Sweden', 'Sweden', 'SE', 1], ['Finland', 'Finland', 'FI', 1],
  ['Iceland', 'Iceland', 'IS', 1], ['Estonia', 'Estonia', 'EE', 0], ['Latvia', 'Latvia', 'LV', 0],
  ['Lithuania', 'Lithuania', 'LT', 0], ['Belarus', 'Belarus', 'BY', 0], ['Croatia', 'Croatia', 'HR', 0],
  ['Slovakia', 'Slovakia', 'SK', 0], ['Slovenia', 'Slovenia', 'SI', 0], ['New Zealand', 'New Zealand', 'NZ', 1],
  ['Papua New Guinea', 'Papua New Guinea', 'PG', 0], ['Philippines', 'the Philippines', 'PH', 0],
  ['Cambodia', 'Cambodia', 'KH', 0], ['Laos', 'Laos', 'LA', 0], ['Bhutan', 'Bhutan', 'BT', 0],
  ['Afghanistan', 'Afghanistan', 'AF', 0], ['Turkmenistan', 'Turkmenistan', 'TM', 0],
  ['Greenland', 'Greenland', 'GL', 1], ['Haiti', 'Haiti', 'HT', 0], ['Dominican Rep.', 'the Dominican Republic', 'DO', 0],
  ['Trinidad and Tobago', 'Trinidad', 'TT', 0], ['Qatar', 'Qatar', 'QA', 0], ['Kuwait', 'Kuwait', 'KW', 0],
  ['Mauritius', 'Mauritius', 'MU', 0], ['Fiji', 'Fiji', 'FJ', 0], ['Malta', 'Malta', 'MT', 0],
];

const FAMOUS_STATES = new Set(['Texas', 'California', 'Florida', 'New York', 'Ohio', 'Michigan', 'Alaska',
  'Hawaii', 'Nevada', 'Oklahoma', 'Louisiana', 'Idaho', 'Tennessee', 'Kentucky', 'Massachusetts',
  'Illinois', 'Washington', 'Oregon', 'Utah', 'Colorado', 'New Jersey', 'Georgia', 'Arizona']);

function flagEmoji(iso2) {
  return [...iso2.toUpperCase()].map(c => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65)).join('');
}

// --- geometry helpers -------------------------------------------------------------------------
function ringsOf(geom) {
  if (geom.type === 'Polygon') return [geom.coordinates[0]];
  if (geom.type === 'MultiPolygon') return geom.coordinates.map(p => p[0]);
  return [];
}

function project(ring) {
  // unwrap longitudes across the antimeridian
  const pts = [];
  let prev = null;
  for (const [lon0, lat] of ring) {
    let lon = lon0;
    if (prev !== null) {
      while (lon - prev > 180) lon -= 360;
      while (lon - prev < -180) lon += 360;
    }
    prev = lon;
    pts.push([lon, lat]);
  }
  const latC = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const k = Math.cos(latC * Math.PI / 180);
  return pts.map(([lon, lat]) => [lon * k, -lat]);
}

function polyArea(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

function centroid(p) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
    const c = x1 * y2 - x2 * y1;
    a += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c;
  }
  a /= 2;
  return [cx / (6 * a), cy / (6 * a)];
}

// Same algorithm as game/js/matcher.js: farthest ray/edge hit from the centroid, mean-normalised.
export function radialSignature(poly, n = SAMPLES) {
  const [cx, cy] = centroid(poly);
  const out = new Array(n).fill(0);
  for (let k = 0; k < n; k++) {
    const th = (k / n) * Math.PI * 2;
    const dx = Math.cos(th), dy = Math.sin(th);
    let best = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
      const ex = x2 - x1, ey = y2 - y1;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const qx = x1 - cx, qy = y1 - cy;
      const t = (qx * ey - qy * ex) / den;
      const u = (qx * dy - qy * dx) / den;
      if (t > 0 && u >= 0 && u <= 1 && t > best) best = t;
    }
    out[k] = best;
  }
  // fill rays that missed (centroid outside polygon) from neighbours
  for (let k = 0; k < n; k++) {
    if (out[k] > 0) continue;
    let a = 1; while (out[(k - a + n) % n] === 0 && a < n) a++;
    let b = 1; while (out[(k + b) % n] === 0 && b < n) b++;
    out[k] = (out[(k - a + n) % n] + out[(k + b) % n]) / 2;
  }
  const mean = out.reduce((s, v) => s + v, 0) / n;
  return out.map(v => v / mean);
}

function largestRing(geom) {
  let best = null, bestA = 0;
  for (const ring of ringsOf(geom)) {
    const p = project(ring);
    const a = Math.abs(polyArea(p));
    if (a > bestA) { bestA = a; best = p; }
  }
  return best;
}

function encode(sig) {
  // r/mean in [0, ~4] (x64) -> one byte each, base64
  const bytes = Buffer.from(sig.map(v => Math.max(0, Math.min(255, Math.round(v * 64)))));
  return bytes.toString('base64');
}

// --- fun shapes (parametric) ------------------------------------------------------------------
function polyFromFn(fn, n = 360) {
  const p = [];
  for (let i = 0; i < n; i++) p.push(fn((i / n) * Math.PI * 2));
  return p;
}
const FUN = [
  ['a heart', '❤️', polyFromFn(t => [16 * Math.sin(t) ** 3,
    -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))])],
  ['an egg', '🥚', polyFromFn(t => [Math.cos(t) * (1 + 0.18 * Math.sin(t)) * 0.8, Math.sin(t)])],
  ['a mango', '🥭', polyFromFn(t => [Math.cos(t) * (1 + 0.25 * Math.sin(t)) * 0.72 + 0.15 * Math.sin(t) ** 2, Math.sin(t)])],
  ['a cloud', '☁️', polyFromFn(t => { const r = 1 + 0.12 * Math.abs(Math.sin(3 * t)); return [r * Math.cos(t) * 1.4, r * Math.sin(t) * 0.8]; })],
  ['Pac-Man', '🟡', polyFromFn(t => { const a = ((t + Math.PI) % (Math.PI * 2)) - Math.PI; const r = Math.abs(a) < 0.55 ? 0.15 : 1; return [r * Math.cos(t), r * Math.sin(t)]; })],
  ['a star', '⭐', polyFromFn(t => { const r = 0.62 + 0.38 * Math.cos(5 * t) ** 2; return [r * Math.cos(t), r * Math.sin(t)]; })],
  ['a flower', '🌸', polyFromFn(t => { const r = 0.75 + 0.25 * Math.cos(6 * t); return [r * Math.cos(t), r * Math.sin(t)]; })],
  ['a guitar pick', '🎸', polyFromFn(t => { const r = 1 + 0.16 * Math.cos(3 * t); return [r * Math.cos(t), r * Math.sin(t)]; })],
  ['a rugby ball', '🏉', polyFromFn(t => [Math.cos(t) * 1.6, Math.sin(t) * 0.85])],
  ['a kidney bean', '🫘', polyFromFn(t => { const r = 1 - 0.3 * Math.exp(-((t - Math.PI / 2) ** 2) * 3); return [r * Math.cos(t) * 1.35, r * Math.sin(t)]; })],
  ['a pizza slice', '🍕', [[0, -1.5], [0.8, 0.75], [0.4, 0.9], [0, 0.95], [-0.4, 0.9], [-0.8, 0.75]]],
  ['a lemon', '🍋', polyFromFn(t => { const r = 1 + 0.25 * Math.exp(-((Math.cos(t) - 1) ** 2) * 40) + 0.25 * Math.exp(-((Math.cos(t) + 1) ** 2) * 40); return [r * Math.cos(t) * 1.15, r * Math.sin(t) * 0.85]; })],
];

// --- build ------------------------------------------------------------------------------------
const shapes = [];

const world = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url)));
const countries = feature(world, world.objects.countries).features;
const byName = new Map(countries.map(f => [f.properties.name, f]));
for (const [src, disp, iso, famous] of COUNTRIES) {
  const f = byName.get(src);
  if (!f) { console.warn('missing country', src); continue; }
  const ring = largestRing(f.geometry);
  if (!ring || ring.length < 12) { console.warn('too small', src); continue; }
  shapes.push({ n: disp, e: flagEmoji(iso), k: 'c', f: famous, s: encode(radialSignature(ring)) });
}

const us = JSON.parse(readFileSync(new URL('../node_modules/us-atlas/states-10m.json', import.meta.url)));
const states = feature(us, us.objects.states).features;
for (const f of states) {
  const name = f.properties.name;
  if (['District of Columbia', 'Puerto Rico', 'United States Virgin Islands', 'Guam',
    'Commonwealth of the Northern Mariana Islands', 'American Samoa'].includes(name)) continue;
  const ring = largestRing(f.geometry);
  if (!ring || ring.length < 12) continue;
  shapes.push({ n: name, e: '🇺🇸', k: 's', f: FAMOUS_STATES.has(name) ? 1 : 0, s: encode(radialSignature(ring)) });
}

for (const [name, emoji, poly] of FUN) {
  shapes.push({ n: name, e: emoji, k: 'f', f: 1, s: encode(radialSignature(poly)) });
}

const header = '// GENERATED by tools/build-shapes.mjs. Do not edit by hand.\n' +
  '// Shape signatures: Natural Earth (public domain) via world-atlas, US Census via us-atlas.\n';
writeFileSync(new URL('../game/js/shapes-data.js', import.meta.url),
  header + 'window.RIR_SHAPES = ' + JSON.stringify(shapes) + ';\n');
console.log(`wrote ${shapes.length} shapes (${shapes.filter(s => s.k === 'c').length} countries, ` +
  `${shapes.filter(s => s.k === 's').length} states, ${shapes.filter(s => s.k === 'f').length} fun)`);

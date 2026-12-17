// Headless checks for the dough model and the shape matcher. Run: npm test
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { console, Buffer, Math, Float32Array, Array, Object, Infinity, Number };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['shapes-data.js', 'matcher.js', 'dough.js', 'modes.js']) {
  vm.runInContext(readFileSync(new URL(`../game/js/${f}`, import.meta.url), 'utf8'), ctx, { filename: f });
}
const RIR = ctx.RIR;
let failed = 0;
function check(name, cond, extra) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!cond) failed++;
}

// 1. every shape matches itself, at any rotation
const shapes = RIR.shapes();
check('shape data loaded', shapes.length > 150, `${shapes.length} shapes`);
let selfOk = 0;
for (const s of shapes) {
  const k = 37;
  const rotated = Array.from({ length: 128 }, (_, i) => s.sig[(i + k) % 128]);
  const m = RIR.matchShape(rotated);
  if (m.name === s.name || m.similarity > 0.97) selfOk++;
}
check('rotated shapes match themselves', selfOk >= shapes.length - 3, `${selfOk}/${shapes.length}`);

// 2. a fresh dough is lumpy and small
const mk = (seed) => new RIR.Dough({ seed, startR: 0.3, targetR: 0.62, ease: 1.4, minT: 0.2 });
const d0 = mk(7);
const m0 = d0.metrics();
check('fresh dough is not already perfect', m0.roundness < 0.93 && m0.size < 0.5,
  `roundness ${(m0.roundness * 100).toFixed(1)}%, size ${(m0.size * 100).toFixed(1)}%`);
check('same seed gives same dough', mk(7).metrics().score === m0.score);

// 3. a careful roller (centre outwards, many directions, shortest radius first) gets a high score
function rollOut(d, dirs, stepsPerStroke) {
  for (let pass = 0; pass < 400; pass++) {
    const m = d.metrics();
    if (m.sizeRatio > 0.985) break;
    // roll toward the shortest edge
    let minI = 0;
    for (let i = 0; i < d.N; i++) if (d.r[i] < d.r[minI]) minI = i;
    const th = minI * d.dth + (dirs ? 0 : 0);
    const dx = Math.cos(th), dy = Math.sin(th);
    d.beginStroke();
    for (let s = 0; s < stepsPerStroke; s++) {
      const p = (s / stepsPerStroke) * d.r[minI] * 0.8;
      d.roll(dx * p, dy * p, dx, dy, 0.01, 0.3);
    }
    d.endStroke();
  }
  return d.metrics();
}
const good = rollOut(mk(7), 0, 20);
check('careful rolling reaches a high score', good.score > 880 && good.roundness > 0.9,
  `score ${good.score}, roundness ${(good.roundness * 100).toFixed(1)}%, size ${(good.size * 100).toFixed(1)}%, even ${(good.evenness * 100).toFixed(1)}%`);

// 4. lazy one-direction rolling makes an oval with a worse score, and the matcher names something
const lazy = mk(7);
for (let i = 0; i < 60; i++) {
  lazy.beginStroke();
  for (let s = 0; s < 15; s++) lazy.roll(0, -0.2 + s * 0.02, 0, 1, 0.012, 0.3);
  lazy.endStroke();
}
const ml = lazy.metrics();
const match = RIR.matchShape(ml.sig);
check('one-direction rolling is less round', ml.roundness < good.roundness,
  `roundness ${(ml.roundness * 100).toFixed(1)}%, looks like ${match.emoji} ${match.name} (${(match.similarity * 100).toFixed(0)}%)`);

// 5. random scribbling stays numerically sane
const rnd = RIR.rng(99);
const wild = mk(3);
for (let i = 0; i < 3000; i++) {
  const a = rnd() * Math.PI * 2;
  wild.roll((rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6, Math.cos(a), Math.sin(a), rnd() * 0.05, 0.9);
}
const mw = wild.metrics();
const finite = [...wild.r].every(Number.isFinite) && [...wild.vol].every(v => Number.isFinite(v) && v > 0);
check('random scribbling stays finite', finite && Number.isFinite(mw.score),
  `score ${mw.score}, eqR ${mw.eqR.toFixed(2)}, min thickness ${Math.min(...Array.from({ length: wild.N }, (_, i) => wild.thickness(i))).toFixed(3)}`);
const mm = RIR.matchShape(mw.sig);
console.log(`      scribble looks like ${mm.emoji} ${mm.name} (${(mm.similarity * 100).toFixed(0)}%)`);

// 6. timing of the matcher
const t0 = Date.now();
for (let i = 0; i < 5; i++) RIR.matchShape(mw.sig);
check('matcher is fast', (Date.now() - t0) / 5 < 150, `${((Date.now() - t0) / 5).toFixed(0)} ms per match`);

// 7. every mode can reach its target size before the dough hits its thinnest allowed thickness,
//    and a careful roller scores well in every mode
for (const id of Object.keys(RIR.MODES)) {
  const M = RIR.MODES[id];
  const tAtTarget = (M.startR / M.targetR) ** 2;
  const d = new RIR.Dough({ seed: 5, startR: M.startR, targetR: M.targetR, ease: M.ease, minT: M.minT, spring: M.spring });
  for (let pass = 0; pass < 400 && d.metrics().sizeRatio < 0.99; pass++) {
    let minI = 0;
    for (let i = 0; i < d.N; i++) if (d.r[i] < d.r[minI]) minI = i;
    const th = minI * d.dth, dx = Math.cos(th), dy = Math.sin(th);
    d.beginStroke();
    for (let s = 0; s < 25; s++) { const p = (s / 25) * d.r[minI] * 0.9; d.roll(dx * p, dy * p, dx, dy, 0.012, 0.3); }
    d.endStroke();
  }
  const m = d.metrics();
  check(`${id}: target size is reachable and a careful roll scores well`, tAtTarget > M.minT && m.score > 880,
    `thickness at target ${tAtTarget.toFixed(2)} > min ${M.minT}, score ${m.score}`);
}
const seeds = [1, 2, 3, 400].map(n => RIR.dailySeed(n));
check('daily seeds are positive and differ', seeds.every(s => s > 0) && new Set(seeds).size === seeds.length, seeds.join(', '));

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nall checks passed');

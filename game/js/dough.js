/* Roll It Round - dough model.
 * The dough is stored as N radial sectors around its centre. Each sector keeps a radius and a
 * fixed volume, so stretching a sector outwards makes it thinner (volume is conserved).
 * Rolling pushes the edge that lies ahead of the pin, along the rolling direction.
 */
(function (global) {
  'use strict';
  const RIR = global.RIR = global.RIR || {};

  // Small seeded RNG (mulberry32) so Daily Dough is identical for everyone.
  RIR.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const TAU = Math.PI * 2;

  class Dough {
    /**
     * @param {object} o
     * @param {number} o.seed      lump shape seed
     * @param {number} o.startR    starting mean radius (board units, board radius = 1)
     * @param {number} o.targetR   radius of a perfect result
     * @param {number} o.ease      how easily it spreads (1 = roti)
     * @param {number} o.minT      thinnest the dough can get (relative to start thickness 1)
     * @param {number} o.spring    0..1, how much a stroke springs back when released (pizza)
     */
    constructor(o) {
      this.N = 180;
      this.dth = TAU / this.N;
      this.startR = o.startR;
      this.targetR = o.targetR;
      this.ease = o.ease || 1;
      this.minT = o.minT || 0.2;
      this.spring = o.spring || 0;
      this.r = new Float32Array(this.N);
      this.vol = new Float32Array(this.N);
      this.strokeStart = new Float32Array(this.N);
      this.rolled = 0; // total rolling distance, for stats
      const rnd = RIR.rng(o.seed || 1);
      // lumpy start: a few low-frequency wobbles
      const waves = [];
      for (let k = 2; k <= 5; k++) {
        waves.push({ k, a: (0.05 + rnd() * 0.07) / (k * 0.6), p: rnd() * TAU });
      }
      const stretch = 1 + (rnd() * 0.25 + 0.1), stretchDir = rnd() * TAU;
      for (let i = 0; i < this.N; i++) {
        const th = i * this.dth;
        let f = 1;
        for (const w of waves) f += w.a * Math.cos(w.k * th + w.p);
        f *= 1 + (stretch - 1) * Math.cos(th - stretchDir) ** 2 * 0.6;
        this.r[i] = this.startR * f;
      }
      // normalise so the mean radius is startR, then give every sector thickness 1
      let m = 0;
      for (let i = 0; i < this.N; i++) m += this.r[i];
      m /= this.N;
      for (let i = 0; i < this.N; i++) {
        this.r[i] *= this.startR / m;
        this.vol[i] = 0.5 * this.r[i] * this.r[i] * this.dth; // thickness 1
      }
    }

    thickness(i) {
      const a = 0.5 * this.r[i] * this.r[i] * this.dth;
      return this.vol[i] / a;
    }

    radiusAt(theta) {
      let x = ((theta % TAU) + TAU) % TAU / this.dth;
      const i = Math.floor(x) % this.N, j = (i + 1) % this.N, f = x - Math.floor(x);
      return this.r[i] * (1 - f) + this.r[j] * f;
    }

    contains(x, y, margin) {
      const d = Math.hypot(x, y);
      return d <= this.radiusAt(Math.atan2(y, x)) + (margin || 0);
    }

    beginStroke() {
      this.strokeStart.set(this.r);
    }

    endStroke() {
      if (this.spring <= 0) return;
      for (let i = 0; i < this.N; i++) {
        const grow = this.r[i] - this.strokeStart[i];
        if (grow > 0) this.r[i] -= grow * this.spring;
      }
    }

    /**
     * Roll the pin from (px,py) by distance s in unit direction (dx,dy).
     * Coordinates are relative to the dough centre. pinHalf = half the pin length.
     * Returns how much dough actually moved (for sound / particles).
     */
    roll(px, py, dx, dy, s, pinHalf) {
      if (!this.contains(px, py, 0.02)) return 0;
      const N = this.N;
      // thickness under the pin (sector the pin sits in)
      const pinIdx = Math.round(((Math.atan2(py, px) % TAU + TAU) % TAU) / this.dth) % N;
      const tPin = this.thickness(pinIdx);
      let moved = 0;
      const delta = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const th = i * this.dth;
        const ux = Math.cos(th), uy = Math.sin(th);
        const bx = ux * this.r[i], by = uy * this.r[i];
        const rx = bx - px, ry = by - py;
        const ahead = rx * dx + ry * dy;
        if (ahead <= 0) continue;
        const lateral = Math.abs(rx * dy - ry * dx);
        if (lateral > pinHalf) continue;
        const band = 1 - Math.pow(lateral / pinHalf, 6);
        const radial = ux * dx + uy * dy;
        if (radial <= 0) continue;
        const t = 0.5 * (this.thickness(i) + tPin);
        const give = Math.max(0, (t - this.minT) / (1 - this.minT));
        const d = s * this.ease * 0.55 * Math.pow(give, 0.8) * band * radial;
        delta[i] = d;
      }
      for (let i = 0; i < N; i++) {
        if (delta[i] > 0) { this.r[i] += delta[i]; moved += delta[i]; }
      }
      // cohesion: dough edges pull towards their neighbours a little
      // (a soft triangle kernel over +-12 degrees, scaled by how far the pin moved)
      const smooth = Math.min(0.2, s * 3) * 1.1;
      const old = Float32Array.from(this.r);
      for (let i = 0; i < N; i++) {
        let acc = 0, wsum = 0;
        for (let k = -6; k <= 6; k++) {
          const w = 1 - Math.abs(k) / 7;
          acc += old[(i + k + N) % N] * w; wsum += w;
        }
        this.r[i] += smooth * (acc / wsum - old[i]);
      }
      // dough under the pin spreads thickness to its neighbours a little
      const vold = Float32Array.from(this.vol);
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        const ti = vold[i] / (0.5 * this.r[i] * this.r[i] * this.dth);
        const tj = vold[j] / (0.5 * this.r[j] * this.r[j] * this.dth);
        const flow = (ti - tj) * 0.02 * Math.min(vold[i], vold[j]);
        this.vol[i] -= flow; this.vol[j] += flow;
      }
      this.rolled += s;
      return moved;
    }

    /** Outline points (board units, relative to dough centre). */
    points() {
      const p = new Array(this.N);
      for (let i = 0; i < this.N; i++) {
        const th = i * this.dth;
        p[i] = [Math.cos(th) * this.r[i], Math.sin(th) * this.r[i]];
      }
      return p;
    }

    area() {
      let a = 0;
      for (let i = 0; i < this.N; i++) a += 0.5 * this.r[i] * this.r[i] * this.dth;
      return a;
    }

    /** Scores in 0..1 plus raw numbers. */
    metrics() {
      const sig = RIR.radialSignature(this.points(), 128);
      let mad = 0;
      for (const v of sig) mad += Math.abs(v - 1);
      mad /= sig.length;
      const roundness = Math.max(0, Math.min(1, 1 - mad * 4));
      const eqR = Math.sqrt(this.area() / Math.PI);
      const sizeRatio = eqR / this.targetR;
      const size = Math.max(0, 1 - Math.abs(sizeRatio - 1) * 2.5);
      let mean = 0;
      const t = new Array(this.N);
      for (let i = 0; i < this.N; i++) { t[i] = this.thickness(i); mean += t[i]; }
      mean /= this.N;
      let v = 0;
      for (let i = 0; i < this.N; i++) v += (t[i] - mean) ** 2;
      const cv = Math.sqrt(v / this.N) / mean;
      const evenness = Math.max(0, Math.min(1, 1 - cv * 2.2));
      const score = Math.round(1000 * (0.6 * roundness + 0.25 * size + 0.15 * evenness));
      return { roundness, size, sizeRatio, evenness, score, sig, eqR, meanT: mean };
    }
  }

  RIR.Dough = Dough;
})(typeof window !== 'undefined' ? window : globalThis);

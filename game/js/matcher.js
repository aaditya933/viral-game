/* Roll It Round - shape signatures and "what does your roti look like?" matching. */
(function (global) {
  'use strict';
  const RIR = global.RIR = global.RIR || {};

  function centroid(p) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < p.length; i++) {
      const x1 = p[i][0], y1 = p[i][1];
      const q = p[(i + 1) % p.length];
      const c = x1 * q[1] - q[0] * y1;
      a += c; cx += (x1 + q[0]) * c; cy += (y1 + q[1]) * c;
    }
    a /= 2;
    if (Math.abs(a) < 1e-12) return [0, 0];
    return [cx / (6 * a), cy / (6 * a)];
  }
  RIR.centroid = centroid;

  /** Farthest ray hit from the centroid at n angles, divided by the mean. Same as the build tool. */
  RIR.radialSignature = function (poly, n) {
    n = n || 128;
    const c = centroid(poly), cx = c[0], cy = c[1];
    const out = new Array(n).fill(0);
    for (let k = 0; k < n; k++) {
      const th = (k / n) * Math.PI * 2;
      const dx = Math.cos(th), dy = Math.sin(th);
      let best = 0;
      for (let i = 0; i < poly.length; i++) {
        const x1 = poly[i][0], y1 = poly[i][1];
        const q = poly[(i + 1) % poly.length];
        const ex = q[0] - x1, ey = q[1] - y1;
        const den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-12) continue;
        const qx = x1 - cx, qy = y1 - cy;
        const t = (qx * ey - qy * ex) / den;
        const u = (qx * dy - qy * dx) / den;
        if (t > 0 && u >= 0 && u <= 1 && t > best) best = t;
      }
      out[k] = best;
    }
    for (let k = 0; k < n; k++) {
      if (out[k] > 0) continue;
      let a = 1; while (out[(k - a + n) % n] === 0 && a < n) a++;
      let b = 1; while (out[(k + b) % n] === 0 && b < n) b++;
      out[k] = (out[(k - a + n) % n] + out[(k + b) % n]) / 2;
    }
    let mean = 0;
    for (const v of out) mean += v;
    mean /= n;
    const sig = out.map(v => v / (mean || 1));
    sig.mean = mean; sig.cx = cx; sig.cy = cy; // for drawing overlays
    return sig;
  };

  let decoded = null;
  function shapes() {
    if (decoded) return decoded;
    const src = global.RIR_SHAPES || [];
    decoded = src.map(s => {
      const bin = (typeof atob === 'function') ? atob(s.s) : Buffer.from(s.s, 'base64').toString('binary');
      const sig = new Float32Array(bin.length);
      for (let i = 0; i < bin.length; i++) sig[i] = bin.charCodeAt(i) / 64;
      let dev = 0;
      for (let i = 0; i < sig.length; i++) dev += (sig[i] - 1) ** 2;
      return { name: s.n, emoji: s.e, kind: s.k, famous: !!s.f, sig, dev: Math.sqrt(dev) };
    });
    return decoded;
  }
  RIR.shapes = shapes;

  /**
   * Find the shape the dough signature looks most like.
   * Returns {name, emoji, kind, similarity 0..1, rot (sample offset), sig} or null.
   * similarity = 1 - |a - b| / (|a - 1| + |b - 1|): 1 is identical, ~0 is unrelated.
   */
  RIR.matchShape = function (sig, opts) {
    opts = opts || {};
    const n = sig.length;
    const a = new Float32Array(n);
    let devA = 0;
    for (let i = 0; i < n; i++) { a[i] = sig[i] - 1; devA += a[i] * a[i]; }
    devA = Math.sqrt(devA);
    const found = [];
    for (const s of shapes()) {
      if (opts.exclude && opts.exclude(s)) continue;
      const b = s.sig;
      if (b.length !== n) continue;
      // best rotation by pattern correlation of the bumps and dents
      let bestC = -2, bestK = 0;
      for (let k = 0; k < n; k++) {
        let dot = 0;
        for (let i = 0; i < n; i++) dot += a[i] * (b[(i + k) % n] - 1);
        const c = dot / (devA * s.dev + 1e-9);
        if (c > bestC) { bestC = c; bestK = k; }
      }
      let d = 0;
      for (let i = 0; i < n; i++) { const e = sig[i] - b[(i + bestK) % n]; d += e * e; }
      const close = 1 - Math.sqrt(d) / (devA + s.dev + 1e-6);
      // similarity: mostly "same pattern of bumps", partly "same amount of bumpiness"
      const sim = Math.max(0, 0.65 * bestC + 0.35 * close);
      // countries and US states are the joke, so they win close calls; famous ones a bit more
      const ranked = sim + (s.kind === 'f' ? -0.06 : 0) + (s.famous ? 0.04 : 0);
      found.push({ name: s.name, emoji: s.emoji, kind: s.kind, similarity: sim, ranked, rot: bestK, sig: b });
    }
    if (!found.length) return null;
    found.sort((x, y) => y.ranked - x.ranked);
    // near-ties: pick one of them with the dough's own seed, so results vary but stay repeatable
    const top = found.filter(f => f.ranked >= found[0].ranked - 0.04).slice(0, 5);
    const pick = opts.rnd ? top[Math.floor(opts.rnd() * top.length)] : top[0];
    return pick;
  };
})(typeof window !== 'undefined' ? window : globalThis);

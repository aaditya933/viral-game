/* Roll It Round - main game: rendering, input, flow, results and sharing. */
(function () {
  'use strict';
  const RIR = window.RIR;
  const TAU = Math.PI * 2;
  const PIN_HALF = 0.3; // effective half length of the rolling pin (board units)
  const $ = (id) => document.getElementById(id);

  // ---------- storage helpers ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('rir_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('rir_' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };

  // ---------- canvas & layout ----------
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  const L = { cx: 0, cy: 0, sc: 100 };
  let counterCache = null, counterKey = '';

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    const top = 128, bottom = 84;
    const avail = Math.max(200, H - top - bottom);
    L.sc = Math.max(90, Math.min(W * 0.46, avail * 0.5));
    L.cx = W / 2;
    L.cy = top + avail / 2;
    counterKey = '';
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- game state ----------
  const S = {
    screen: 'menu',       // menu | play | cook | results
    mode: RIR.MODES.roti,
    daily: 0,             // daily number when playing Daily Dough, else 0
    seed: 1,
    dough: null,
    deco: null,           // per-dough decoration (flour speckles, cooked spots)
    pointer: { x: 0, y: 0, down: false, inside: false, lastW: null, seen: false },
    pin: { ang: Math.PI / 2, roll: 0, alpha: 0 },
    particles: [],
    cook: { t: 0, browning: 0, puff: 0, puffs: false, panMix: 0 },
    result: null,
    challenge: null,      // { score } from a friend's link
    hudTimer: 0,
    lastMetrics: null,
    menuT: 0,
  };

  function makeDeco(seed) {
    const rnd = RIR.rng(seed ^ 0x9e3779b9);
    const speck = [], spots = [];
    for (let i = 0; i < 240; i++) speck.push([rnd() * TAU, Math.sqrt(rnd()) * 0.96, 0.6 + rnd() * 1.2]);
    for (let i = 0; i < 46; i++) spots.push([rnd() * TAU, Math.sqrt(rnd()) * 0.9, 0.025 + rnd() * 0.06, 0.25 + rnd() * 0.55]);
    return { speck, spots };
  }

  function newDough(mode, seed) {
    S.mode = mode;
    S.seed = seed >>> 0 || 1;
    S.dough = new RIR.Dough({
      seed: S.seed, startR: mode.startR, targetR: mode.targetR,
      ease: mode.ease, minT: mode.minT, spring: mode.spring,
    });
    S.deco = makeDeco(S.seed);
    S.particles.length = 0;
    S.cook = { t: 0, browning: 0, puff: 0, puffs: false, panMix: 0 };
    S.result = null;
    S.lastMetrics = S.dough.metrics();
    counterKey = '';
  }

  // ---------- drawing ----------
  function drawCounter(mode) {
    const key = mode.id + W + 'x' + H + '@' + DPR;
    if (key !== counterKey) {
      counterKey = key;
      counterCache = document.createElement('canvas');
      counterCache.width = canvas.width; counterCache.height = canvas.height;
      const c = counterCache.getContext('2d');
      c.setTransform(DPR, 0, 0, DPR, 0, 0);
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, mode.counter[0]); g.addColorStop(1, mode.counter[1]);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      // subtle kitchen tiles
      const t = Math.max(48, Math.min(W, H) / 9);
      c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 2;
      for (let x = (W / 2) % t; x < W; x += t) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
      for (let y = 0; y < H; y += t) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      // flour dust around the board
      const rnd = RIR.rng(7);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 160; i++) {
        const a = rnd() * TAU, r = L.sc * (1.05 + rnd() * 0.6);
        c.beginPath(); c.arc(L.cx + Math.cos(a) * r, L.cy + Math.sin(a) * r, 0.6 + rnd() * 1.8, 0, TAU); c.fill();
      }
      const v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(80,40,10,0.22)');
      c.fillStyle = v; c.fillRect(0, 0, W, H);
    }
    ctx.drawImage(counterCache, 0, 0, W, H);
  }

  function drawBoard(c, mode, x, y, sc, alpha) {
    if (alpha <= 0) return;
    const R = sc;
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = 'rgba(70,35,5,0.28)';
    c.beginPath(); c.ellipse(x, y + R * 0.06, R * 1.02, R * 1.0, 0, 0, TAU); c.fill();
    const b = mode.board;
    const g = c.createRadialGradient(x - R * 0.3, y - R * 0.35, R * 0.1, x, y, R);
    g.addColorStop(0, b.a); g.addColorStop(1, b.b);
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill();
    if (b.kind === 'wood') {
      c.strokeStyle = 'rgba(90,45,10,0.10)';
      for (let i = 1; i < 9; i++) {
        c.lineWidth = 1 + (i % 3);
        c.beginPath(); c.ellipse(x + R * 0.03 * Math.sin(i), y, R * i / 9.4, R * i / 9.8, 0.2, 0, TAU); c.stroke();
      }
    } else {
      const rnd = RIR.rng(11);
      c.strokeStyle = 'rgba(110,120,130,0.18)';
      for (let i = 0; i < 7; i++) {
        c.lineWidth = 1 + rnd() * 2;
        c.beginPath();
        const a = rnd() * TAU;
        c.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
        c.bezierCurveTo(x + (rnd() - 0.5) * R, y + (rnd() - 0.5) * R, x + (rnd() - 0.5) * R, y + (rnd() - 0.5) * R,
          x + Math.cos(a + 2.5) * R, y + Math.sin(a + 2.5) * R);
        c.stroke();
      }
      c.save(); c.beginPath(); c.arc(x, y, R, 0, TAU); c.restore();
    }
    c.lineWidth = R * 0.045;
    c.strokeStyle = b.rim;
    c.beginPath(); c.arc(x, y, R * 0.98, 0, TAU); c.stroke();
    c.restore();
  }

  function drawPan(c, mode, x, y, sc, alpha) {
    if (alpha <= 0) return;
    const R = sc;
    c.save();
    c.globalAlpha = alpha;
    if (mode.pan === 'oven') {
      const g = c.createRadialGradient(x, y, R * 0.2, x, y, R * 1.5);
      g.addColorStop(0, 'rgba(255,140,40,0.55)'); g.addColorStop(1, 'rgba(120,30,0,0.0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, R * 1.5, 0, TAU); c.fill();
      c.fillStyle = '#6b4632';
      c.beginPath(); c.arc(x, y, R * 1.0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.25)';
      const rnd = RIR.rng(5);
      for (let i = 0; i < 60; i++) { c.beginPath(); c.arc(x + (rnd() - 0.5) * 1.8 * R, y + (rnd() - 0.5) * 1.8 * R, 1 + rnd() * 3, 0, TAU); c.fill(); }
    } else {
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.beginPath(); c.ellipse(x, y + R * 0.07, R * 1.02, R * 1.0, 0, 0, TAU); c.fill();
      c.fillStyle = '#2a2a2a';
      c.fillRect(x + R * 0.85, y - R * 0.07, R * 0.6, R * 0.14);
      const g = c.createRadialGradient(x - R * 0.3, y - R * 0.3, R * 0.1, x, y, R);
      g.addColorStop(0, mode.pan === 'comal' ? '#4a3b34' : '#4b4b4b');
      g.addColorStop(1, '#151515');
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, R * 0.98, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = R * 0.03;
      c.beginPath(); c.arc(x, y, R * 0.9, -2.6, -1.2); c.stroke();
    }
    c.restore();
  }

  function doughPath(c, dough, x, y, sc, k) {
    const N = dough.N, pts = new Array(N);
    for (let i = 0; i < N; i++) {
      const th = i * dough.dth, r = dough.r[i] * sc * k;
      pts[i] = [x + Math.cos(th) * r, y + Math.sin(th) * r];
    }
    c.beginPath();
    const last = pts[N - 1];
    c.moveTo((last[0] + pts[0][0]) / 2, (last[1] + pts[0][1]) / 2);
    for (let i = 0; i < N; i++) {
      const p = pts[i], n = pts[(i + 1) % N];
      c.quadraticCurveTo(p[0], p[1], (p[0] + n[0]) / 2, (p[1] + n[1]) / 2);
    }
    c.closePath();
  }

  /** Draw the dough. o: {cook 0..1, puff 0..1, flour 0..1} */
  function drawDough(c, dough, deco, mode, x, y, sc, o) {
    o = o || {};
    const cook = o.cook || 0, puff = o.puff || 0;
    const k = 1 + 0.06 * puff;
    const meanR = Math.sqrt(dough.area() / Math.PI) * sc;
    const col = mode.dough;
    c.save();
    // shadow + base
    c.save();
    c.shadowColor = 'rgba(70,35,5,0.35)';
    c.shadowBlur = 12 + 10 * puff; c.shadowOffsetY = 4 + 6 * puff;
    doughPath(c, dough, x, y, sc, k);
    c.fillStyle = col.base; c.fill();
    c.restore();
    doughPath(c, dough, x, y, sc, k);
    c.save();
    c.clip();
    const g = c.createRadialGradient(x - meanR * 0.25, y - meanR * 0.3, meanR * 0.1, x, y, meanR * 1.3);
    g.addColorStop(0, col.light); g.addColorStop(0.6, col.base); g.addColorStop(1, col.edge);
    c.fillStyle = g;
    c.fillRect(x - meanR * 3, y - meanR * 3, meanR * 6, meanR * 6);
    // thickness shading: thin = lighter, thick = darker
    let meanT = 0;
    for (let i = 0; i < dough.N; i++) meanT += dough.thickness(i);
    meanT /= dough.N;
    const grp = 3;
    for (let i = 0; i < dough.N; i += grp) {
      let t = 0;
      for (let j = 0; j < grp; j++) t += dough.thickness((i + j) % dough.N);
      t /= grp;
      const rel = t / meanT;
      if (Math.abs(rel - 1) < 0.04) continue;
      const a0 = i * dough.dth - 0.01, a1 = (i + grp) * dough.dth + 0.01;
      const rr = dough.r[i] * sc * k * 1.3;
      const wg = c.createRadialGradient(x, y, 0, x, y, rr);
      if (rel < 1) {
        const a = Math.min(0.6, (1 - rel) * 1.1);
        wg.addColorStop(0, 'rgba(255,252,240,0)'); wg.addColorStop(0.55, `rgba(255,252,240,${a * 0.5})`); wg.addColorStop(1, `rgba(255,252,240,${a})`);
      } else {
        const a = Math.min(0.35, (rel - 1) * 0.7);
        wg.addColorStop(0, 'rgba(150,100,40,0)'); wg.addColorStop(0.6, `rgba(150,100,40,${a * 0.5})`); wg.addColorStop(1, `rgba(150,100,40,${a})`);
      }
      c.fillStyle = wg;
      c.beginPath(); c.moveTo(x, y); c.arc(x, y, rr, a0, a1); c.closePath(); c.fill();
    }
    // cooking: browning + spots
    if (cook > 0) {
      c.globalAlpha = Math.min(1, cook) * 0.8;
      c.fillStyle = mode.cooked.base;
      c.fillRect(x - meanR * 3, y - meanR * 3, meanR * 6, meanR * 6);
      c.globalAlpha = 1;
      for (const s of deco.spots) {
        const rr = dough.radiusAt(s[0]) * s[1] * sc * k;
        const px = x + Math.cos(s[0]) * rr, py = y + Math.sin(s[0]) * rr;
        const sz = s[2] * sc;
        const sg = c.createRadialGradient(px, py, 0, px, py, sz);
        const al = s[3] * Math.min(1, cook);
        sg.addColorStop(0, hexA(mode.cooked.spot, al)); sg.addColorStop(1, hexA(mode.cooked.spot, 0));
        c.fillStyle = sg;
        c.beginPath(); c.arc(px, py, sz, 0, TAU); c.fill();
      }
    }
    // flour speckles stretch with the dough
    const flourA = (1 - Math.min(1, cook)) * 0.6;
    if (flourA > 0.02) {
      c.fillStyle = `rgba(255,255,255,${flourA})`;
      for (const s of deco.speck) {
        const rr = dough.radiusAt(s[0]) * s[1] * sc * k;
        c.beginPath(); c.arc(x + Math.cos(s[0]) * rr, y + Math.sin(s[0]) * rr, s[2], 0, TAU); c.fill();
      }
    }
    if (puff > 0) {
      const hg = c.createRadialGradient(x - meanR * 0.2, y - meanR * 0.35, 0, x, y, meanR);
      hg.addColorStop(0, `rgba(255,255,255,${0.45 * puff})`); hg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = hg; c.fillRect(x - meanR * 2, y - meanR * 2, meanR * 4, meanR * 4);
    }
    c.restore();
    doughPath(c, dough, x, y, sc, k);
    c.lineWidth = 1.5;
    c.strokeStyle = cook > 0.5 ? hexA(mode.cooked.spot, 0.45) : col.dark;
    c.stroke();
    c.restore();
  }

  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function drawTarget(c, mode, x, y, sc, good) {
    c.save();
    c.setLineDash([8, 9]);
    c.lineWidth = 2.5;
    c.strokeStyle = good ? 'rgba(47,158,68,0.85)' : 'rgba(59,36,20,0.35)';
    c.beginPath(); c.arc(x, y, mode.targetR * sc, 0, TAU); c.stroke();
    c.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function drawPin(c, x, y, ang, sc, roll, alpha, pressed) {
    if (alpha <= 0.01) return;
    const Lh = PIN_HALF * sc, R = Math.max(7, 0.05 * sc), hL = 0.16 * sc, hR = R * 0.5;
    c.save();
    c.globalAlpha = alpha;
    c.translate(x, y);
    // shadow
    c.save();
    c.rotate(ang);
    c.fillStyle = 'rgba(60,30,5,0.22)';
    roundRect(c, -Lh - hL, pressed ? R * 0.15 : R * 0.6, 2 * (Lh + hL), R * 1.4, R * 0.7); c.fill();
    c.restore();
    c.translate(0, pressed ? 0 : -R * 0.5);
    c.rotate(ang);
    const hg = c.createLinearGradient(0, -hR, 0, hR);
    hg.addColorStop(0, '#6e4220'); hg.addColorStop(0.4, '#b77e47'); hg.addColorStop(1, '#5a3418');
    c.fillStyle = hg;
    roundRect(c, -Lh - hL, -hR, hL + 2, 2 * hR, hR); c.fill();
    roundRect(c, Lh - 2, -hR, hL + 2, 2 * hR, hR); c.fill();
    const bg = c.createLinearGradient(0, -R, 0, R);
    bg.addColorStop(0, '#c99258'); bg.addColorStop(0.3, '#f7dcb0'); bg.addColorStop(0.65, '#dcaa6f'); bg.addColorStop(1, '#a56c35');
    c.fillStyle = bg;
    roundRect(c, -Lh, -R, 2 * Lh, 2 * R, R * 0.55); c.fill();
    // grain lines that move as it rolls
    c.save();
    roundRect(c, -Lh, -R, 2 * Lh, 2 * R, R * 0.55); c.clip();
    c.strokeStyle = 'rgba(120,70,25,0.35)'; c.lineWidth = 1.2;
    const spacing = R * 0.9;
    const off = ((roll * sc) % spacing + spacing) % spacing;
    for (let yy = -R - spacing + off; yy < R + spacing; yy += spacing) {
      c.beginPath();
      c.moveTo(-Lh, yy); c.bezierCurveTo(-Lh * 0.3, yy - R * 0.15, Lh * 0.3, yy + R * 0.15, Lh, yy);
      c.stroke();
    }
    c.restore();
    c.restore();
  }

  function drawParticles(c, dt) {
    const ps = S.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt / p.max;
      if (p.life <= 0) { ps.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.96; p.vy *= 0.96;
      if (p.kind === 'steam') { p.vy -= 20 * dt; p.size += 14 * dt; }
      const sx = L.cx + p.x * L.sc, sy = L.cy + p.y * L.sc;
      c.fillStyle = p.kind === 'steam' ? `rgba(255,255,255,${p.life * 0.28})` : `rgba(255,255,255,${p.life * 0.7})`;
      c.beginPath(); c.arc(sx, sy, p.size, 0, TAU); c.fill();
    }
  }

  function addFlour(wx, wy, amount) {
    const n = Math.min(6, Math.floor(amount * 600 + Math.random()));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = 0.1 + Math.random() * 0.4;
      S.particles.push({ kind: 'flour', x: wx, y: wy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, max: 0.4 + Math.random() * 0.5, size: 1 + Math.random() * 2.2 });
    }
    if (S.particles.length > 400) S.particles.splice(0, S.particles.length - 400);
  }

  // ---------- main loop ----------
  let lastT = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const mode = S.mode;
    drawCounter(mode);

    if (S.screen === 'menu' || !S.dough) {
      drawMenuScene(dt);
    } else {
      const ck = S.cook;
      if (S.screen === 'cook') updateCook(dt);
      const boardA = 1 - ck.panMix;
      drawBoard(ctx, mode, L.cx, L.cy, L.sc, boardA);
      drawPan(ctx, mode, L.cx, L.cy, L.sc, ck.panMix);
      if (S.screen === 'play') drawTarget(ctx, mode, L.cx, L.cy, L.sc, S.lastMetrics && Math.abs(S.lastMetrics.sizeRatio - 1) < 0.04);
      drawDough(ctx, S.dough, S.deco, mode, L.cx, L.cy, L.sc, { cook: ck.browning, puff: ck.puff });
      drawParticles(ctx, dt);
      if (S.screen === 'play') {
        const p = S.pointer;
        const target = p.down ? 1 : (p.inside && p.mouse ? 0.75 : 0);
        S.pin.alpha += (target - S.pin.alpha) * Math.min(1, dt * 14);
        drawPin(ctx, p.x, p.y, S.pin.ang, L.sc, S.pin.roll, S.pin.alpha, p.down);
        S.hudTimer -= dt;
        if (S.hudTimer <= 0) { S.hudTimer = 0.12; updateHud(); }
      }
    }
    requestAnimationFrame(frame);
  }

  // decorative menu scene: a dough slowly rolled by a ghost pin
  let menuDough = null, menuDeco = null;
  function drawMenuScene(dt) {
    S.menuT += dt;
    const mode = RIR.MODES.roti;
    if (!menuDough) {
      menuDough = new RIR.Dough({ seed: 42, startR: 0.58, targetR: 0.62, ease: 1.4, minT: 0.2 });
      menuDeco = makeDeco(42);
    }
    ctx.save();
    ctx.translate(L.cx, L.cy);
    ctx.rotate(S.menuT * 0.15);
    drawBoard(ctx, mode, 0, 0, L.sc, 1);
    drawDough(ctx, menuDough, menuDeco, mode, 0, 0, L.sc, {});
    ctx.restore();
  }

  // ---------- input ----------
  function toWorld(sx, sy) { return [(sx - L.cx) / L.sc, (sy - L.cy) / L.sc]; }

  canvas.addEventListener('pointerdown', (e) => {
    if (S.screen !== 'play') return;
    RIR.audio.init();
    canvas.setPointerCapture(e.pointerId);
    const p = S.pointer;
    p.down = true; p.mouse = e.pointerType === 'mouse';
    p.x = e.clientX; p.y = e.clientY;
    p.lastW = toWorld(p.x, p.y);
    p.inside = true;
    S.dough.beginStroke();
    RIR.audio.rollStart();
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = S.pointer;
    p.mouse = e.pointerType === 'mouse';
    p.x = e.clientX; p.y = e.clientY;
    p.inside = true;
    if (S.screen !== 'play' || !p.down) return;
    const w = toWorld(p.x, p.y);
    const dx = w[0] - p.lastW[0], dy = w[1] - p.lastW[1];
    let dist = Math.hypot(dx, dy);
    if (dist < 0.002) return;
    const ux = dx / dist, uy = dy / dist;
    // pin turns to stay perpendicular to the rolling direction
    const targetAng = Math.atan2(uy, ux) + Math.PI / 2;
    let diff = targetAng - S.pin.ang;
    diff = ((diff + Math.PI / 2) % Math.PI + Math.PI) % Math.PI - Math.PI / 2;
    S.pin.ang += diff * 0.35;
    S.pin.roll += dist;
    const capped = Math.min(dist, 0.2);
    const steps = Math.max(1, Math.ceil(capped / 0.01));
    let moved = 0;
    for (let i = 0; i < steps; i++) {
      const f = (i + 0.5) / steps;
      moved += S.dough.roll(p.lastW[0] + dx * f, p.lastW[1] + dy * f, ux, uy, capped / steps, PIN_HALF);
    }
    if (moved > 0) {
      addFlour(w[0], w[1], moved);
      if (!S.pointer.seen) { S.pointer.seen = true; store.set('seen_hint', true); $('hint').classList.add('hidden'); }
    }
    const dtMove = Math.max(0.008, (e.timeStamp - (p.lastTime || e.timeStamp - 16)) / 1000);
    p.lastTime = e.timeStamp;
    RIR.audio.rollSpeed(moved > 0 ? Math.min(1, dist / dtMove / 2.2) : 0);
    p.lastW = w;
  });

  function endStroke() {
    const p = S.pointer;
    if (!p.down) return;
    p.down = false;
    if (S.dough) S.dough.endStroke();
    RIR.audio.rollStop();
  }
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);
  canvas.addEventListener('pointerleave', () => { S.pointer.inside = false; endStroke(); });

  // ---------- HUD ----------
  function updateHud() {
    const m = S.dough.metrics();
    S.lastMetrics = m;
    $('round-val').textContent = (m.roundness * 100).toFixed(1);
    const fill = Math.max(0, Math.min(1, m.sizeRatio / 1.3));
    const sf = $('size-fill');
    sf.style.width = (fill * 100).toFixed(1) + '%';
    const r = m.sizeRatio;
    let label, cls = '';
    if (r < 0.85) label = 'Roll it bigger';
    else if (r < 0.96) label = 'Almost the right size';
    else if (r <= 1.04) { label = 'Perfect size! Cook it 🔥'; cls = 'good'; }
    else if (r <= 1.12) { label = 'A little too big'; cls = 'big'; }
    else { label = 'Way too big!'; cls = 'big'; }
    sf.className = cls;
    $('size-label').textContent = label;
    $('btn-done').classList.toggle('ready', cls === 'good');
  }

  // ---------- flow ----------
  function show(id, on) { $(id).classList.toggle('hidden', !on); }

  function setScreen(name) {
    S.screen = name;
    document.body.classList.toggle('in-menu', name === 'menu');
    show('menu', name === 'menu');
    show('results', name === 'results');
    show('hud', name === 'play' || name === 'cook');
    show('controls', name === 'play');
    if (name !== 'play') show('hint', false);
    if (name !== 'play') show('banner', false);
  }

  function startMode(modeId, opts) {
    opts = opts || {};
    RIR.audio.init();
    let mode, seed;
    S.daily = 0;
    if (modeId === 'daily') {
      const n = RIR.dailyNumber();
      S.daily = n;
      mode = RIR.MODES[RIR.DAILY_CYCLE[(n - 1 + 3000) % 3]];
      seed = RIR.dailySeed(n);
    } else {
      mode = RIR.MODES[modeId] || RIR.MODES.roti;
      seed = opts.seed || ((Math.random() * 2 ** 31) | 0);
    }
    if (opts.challenge === undefined && !opts.keepChallenge) S.challenge = null;
    newDough(mode, seed);
    $('hud-mode').textContent = S.daily ? `Daily Dough #${S.daily} · ${mode.emoji} ${mode.name}` : `${mode.emoji} ${mode.name}`;
    setScreen('play');
    updateHud();
    S.pointer.seen = store.get('seen_hint', false);
    show('hint', !S.pointer.seen);
    const banner = $('banner');
    if (S.challenge) {
      banner.textContent = `⚔️ A friend scored ${S.challenge.score} on this exact dough. Beat it!`;
      show('banner', true);
    } else if (S.daily && store.get('daily_' + S.daily, null)) {
      banner.textContent = `Practice roll: your Daily score (${store.get('daily_' + S.daily).score}) is already locked in`;
      show('banner', true);
    }
  }

  function cookIt() {
    if (S.screen !== 'play') return;
    endStroke();
    RIR.audio.init();
    const m = S.dough.metrics();
    S.result = buildResult(m);
    S.cook = { t: 0, browning: 0, puff: 0, puffs: S.mode.puff && m.evenness >= 0.7 && m.roundness >= 0.82, panMix: 0, puffed: false, steam: 0 };
    setScreen('cook');
    RIR.audio.sizzle(2.2);
    if (navigator.vibrate) { try { navigator.vibrate(20); } catch (e) { /* ignore */ } }
  }

  function updateCook(dt) {
    const ck = S.cook;
    ck.t += dt;
    ck.panMix = Math.min(1, ck.t / 0.35);
    ck.browning = Math.max(0, Math.min(1, (ck.t - 0.3) / 1.4));
    ck.steam -= dt;
    if (ck.t > 0.5 && ck.steam <= 0) {
      ck.steam = 0.06;
      const a = Math.random() * TAU, r = Math.random() * S.dough.radiusAt(a) * 0.8;
      S.particles.push({ kind: 'steam', x: Math.cos(a) * r, y: Math.sin(a) * r, vx: (Math.random() - 0.5) * 0.05, vy: -0.05, life: 1, max: 1.2, size: 4 + Math.random() * 6 });
    }
    if (ck.t > 1.5) {
      const target = ck.puffs ? 1 : 0.25;
      if (!ck.puffed) { ck.puffed = true; if (ck.puffs) RIR.audio.puff(); }
      const u = Math.min(1, (ck.t - 1.5) / 0.35);
      const over = Math.sin(u * Math.PI) * 0.25;
      ck.puff = target * (u + over);
    }
    if (ck.t > 2.3) showResults();
  }

  function buildResult(m) {
    const mode = S.mode;
    let looks = null;
    if (m.roundness >= 0.95) {
      looks = { name: 'the Full Moon', emoji: '🌕', similarity: m.roundness, circle: true };
    } else {
      const best = RIR.matchShape(m.sig, { rnd: RIR.rng((S.seed ^ (m.score * 7919)) >>> 0) });
      if (best && best.similarity >= 0.3) looks = best;
      else looks = { name: 'a potato', emoji: '🥔', similarity: 0, potato: true };
    }
    const label = looks.circle ? null : looks.name;
    const rnd = RIR.rng(S.seed + m.score);
    const line = RIR.judgeLine(mode, m.score, label, rnd);
    return { m, looks, line, mode, daily: S.daily, seed: S.seed };
  }

  function showResults() {
    const R = S.result;
    const m = R.m, mode = R.mode;
    setScreen('results');
    RIR.audio.ding(m.score);
    // records
    const bestKey = 'best_' + mode.id;
    let isBest = false;
    if (!R.daily) {
      const prev = store.get(bestKey, 0);
      if (m.score > prev) { store.set(bestKey, m.score); isBest = prev > 0; }
    }
    let lockedText = '';
    if (R.daily) {
      const key = 'daily_' + R.daily;
      const prev = store.get(key, null);
      if (!prev) {
        store.set(key, { score: m.score, round: +(m.roundness * 100).toFixed(1), looks: R.looks.name, emoji: R.looks.emoji });
        const st = store.get('streak', { last: 0, count: 0 });
        st.count = st.last === R.daily - 1 ? st.count + 1 : 1;
        st.last = R.daily;
        store.set('streak', st);
      } else {
        lockedText = `Practice roll. Your Daily score is ${prev.score}.`;
      }
    }
    $('res-title').textContent = R.daily ? `Daily Dough #${R.daily} · ${mode.emoji} ${mode.name}` : `${mode.emoji} ${mode.name}${isBest ? ' · New best!' : ''}`;
    animateNumber($('res-score'), m.score, 700);
    $('res-rank').textContent = RIR.rankTitle(m.score);
    $('res-round').textContent = (m.roundness * 100).toFixed(1) + '%';
    $('res-size').textContent = Math.round(m.size * 100) + '%';
    $('res-even').textContent = Math.round(m.evenness * 100) + '%';
    const lk = R.looks;
    $('res-looks').innerHTML = '';
    const lkMain = document.createElement('span');
    lkMain.textContent = `Looks like ${lk.emoji} ${lk.name}`;
    $('res-looks').appendChild(lkMain);
    const lkSub = document.createElement('small');
    lkSub.textContent = lk.circle ? 'Perfectly round!' : lk.potato ? 'No country matched. Respect.' : `${Math.round(lk.similarity * 100)}% shape match${lk.kind === 's' ? ' · US state' : lk.kind === 'c' ? ' · country' : ''}`;
    $('res-looks').appendChild(lkSub);
    $('judge-face').textContent = mode.face;
    $('judge-name').textContent = mode.judge;
    $('judge-line').textContent = R.line;
    const vs = $('res-versus');
    if (S.challenge) {
      const diff = m.score - S.challenge.score;
      vs.textContent = diff > 0 ? `🏆 You beat your friend by ${diff} points!` : diff === 0 ? '🤝 Exact tie with your friend!' : `Your friend wins by ${-diff} points. Try again!`;
      vs.classList.toggle('lose', diff < 0);
      show('res-versus', true);
    } else show('res-versus', false);
    drawResultArt($('res-canvas'));
    updateDailyNext(lockedText);
  }

  function animateNumber(el, to, ms) {
    const t0 = performance.now();
    const step = (t) => {
      const u = Math.min(1, (t - t0) / ms);
      el.textContent = Math.round(to * (1 - Math.pow(1 - u, 3)));
      if (u < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  let dailyTimer = null;
  function updateDailyNext(prefix) {
    clearInterval(dailyTimer);
    const el = $('daily-next');
    if (!S.result || !S.result.daily) { el.textContent = ''; return; }
    const tick = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const s = Math.max(0, Math.floor((next - now) / 1000));
      const hh = String(Math.floor(s / 3600)).padStart(2, '0');
      const mm = String(Math.floor(s / 60) % 60).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      el.textContent = (prefix ? prefix + ' ' : '') + `Next Daily Dough in ${hh}:${mm}:${ss}`;
    };
    tick();
    dailyTimer = setInterval(tick, 1000);
  }

  // result picture: cooked dough on a plate with the matched map outline
  function drawResultArt(cv, opts) {
    opts = opts || {};
    const c = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    const R = S.result, d = S.dough;
    c.clearRect(0, 0, w, h);
    if (!opts.transparent) {
      c.fillStyle = '#fff1d6';
      c.beginPath(); c.arc(w / 2, h / 2, Math.min(w, h) * 0.48, 0, TAU); c.fill();
      c.strokeStyle = '#f0d9ae'; c.lineWidth = Math.min(w, h) * 0.02;
      c.beginPath(); c.arc(w / 2, h / 2, Math.min(w, h) * 0.44, 0, TAU); c.stroke();
    }
    let maxR = 0;
    for (let i = 0; i < d.N; i++) maxR = Math.max(maxR, d.r[i]);
    const sc = (Math.min(w, h) * 0.4) / Math.max(maxR, 0.3);
    drawDough(c, d, S.deco, R.mode, w / 2, h / 2, sc, { cook: 1, puff: R.mode.puff ? 0.15 : 0 });
    const lk = R.looks;
    if (lk && !lk.circle && !lk.potato && lk.sig) {
      const sig = R.m.sig, n = sig.length;
      const cx = w / 2 + sig.cx * sc, cy = h / 2 + sig.cy * sc;
      c.save();
      c.setLineDash([Math.max(4, w * 0.012), Math.max(3, w * 0.009)]);
      c.lineWidth = Math.max(2, w * 0.007);
      c.strokeStyle = 'rgba(20,60,140,0.9)';
      c.fillStyle = 'rgba(40,110,220,0.12)';
      c.beginPath();
      for (let j = 0; j <= n; j++) {
        const jj = j % n;
        const th = ((jj - lk.rot) / n) * TAU;
        const rr = lk.sig[jj] * sig.mean * sc;
        const px = cx + Math.cos(th) * rr, py = cy + Math.sin(th) * rr;
        if (j === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath(); c.fill(); c.stroke();
      c.restore();
    }
  }

  // ---------- sharing ----------
  // Where share and challenge links point. Set this when you host the game (for example on your own
  // domain); inside a portal iframe the page's own address is not shareable, so it stays empty there.
  const CANONICAL_URL = '';
  const IN_FRAME = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  function gameUrl() {
    if (CANONICAL_URL) return CANONICAL_URL;
    if (IN_FRAME || !/^https?:$/.test(location.protocol)) return '';
    return location.origin + location.pathname;
  }

  function challengeUrl() {
    const base = gameUrl();
    if (!base || !S.result) return '';
    return `${base}?m=${S.result.mode.id}&s=${S.result.seed}&b=${S.result.m.score}`;
  }

  function emojiGrid() {
    const d = S.dough, n = 9;
    let maxR = S.mode.targetR;
    for (let i = 0; i < d.N; i++) maxR = Math.max(maxR, d.r[i]);
    const half = maxR * 1.05;
    const fillE = S.mode.id === 'tortilla' ? '🟨' : S.mode.id === 'pizza' ? '🟧' : '🟫';
    const rows = [];
    for (let r = 0; r < n; r++) {
      let row = '', any = false;
      for (let col = 0; col < n; col++) {
        const x = -half + (col + 0.5) * (2 * half / n), y = -half + (r + 0.5) * (2 * half / n);
        const inside = d.contains(x, y, 0);
        any = any || inside;
        row += inside ? fillE : '⬜';
      }
      if (any) rows.push(row);
    }
    return rows.join('\n');
  }

  function shareText(withChallenge) {
    const R = S.result, m = R.m;
    const head = R.daily ? `${R.mode.emoji} Roll It Round · Daily Dough #${R.daily}` : `${R.mode.emoji} Roll It Round · ${R.mode.name}`;
    const st = store.get('streak', { count: 0 });
    const streak = R.daily && st.count > 1 ? ` · 🔥${st.count}` : '';
    const lines = [
      head,
      `${m.score}/1000 · ${(m.roundness * 100).toFixed(1)}% round${streak}`,
      `Looks like ${R.looks.emoji} ${R.looks.name}`,
      emojiGrid(),
    ];
    const url = withChallenge ? challengeUrl() : gameUrl();
    if (withChallenge) lines.push(url ? `Beat my ${m.score} on the same dough 👉 ${url}` : `Beat my ${m.score}!`);
    else if (url) lines.push(url);
    return lines.join('\n');
  }

  function shareImage() {
    const R = S.result, m = R.m, mode = R.mode;
    const cv = document.createElement('canvas');
    cv.width = 1080; cv.height = 1350;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, 1350);
    g.addColorStop(0, mode.counter[0]); g.addColorStop(1, mode.counter[1]);
    c.fillStyle = g; c.fillRect(0, 0, 1080, 1350);
    c.textAlign = 'center';
    c.fillStyle = '#7a5638';
    c.font = '800 44px ui-rounded, system-ui, sans-serif';
    c.fillText('ROLL IT', 540, 96);
    c.fillStyle = '#e2572b';
    c.font = '900 110px ui-rounded, system-ui, sans-serif';
    c.fillText('Round', 540, 200);
    c.fillStyle = '#3b2414';
    c.font = '700 40px ui-rounded, system-ui, sans-serif';
    c.fillText(R.daily ? `Daily Dough #${R.daily} · ${mode.emoji} ${mode.name}` : `${mode.emoji} ${mode.name}`, 540, 262);
    const art = document.createElement('canvas');
    art.width = 760; art.height = 620;
    drawResultArt(art);
    c.drawImage(art, 160, 290);
    c.font = '800 50px ui-rounded, system-ui, sans-serif';
    c.fillText(`Looks like ${R.looks.emoji} ${R.looks.name}`, 540, 975);
    c.fillStyle = '#e2572b';
    c.font = '900 150px ui-rounded, system-ui, sans-serif';
    c.fillText(String(m.score), 540, 1125);
    c.fillStyle = '#7a5638';
    c.font = '800 40px ui-rounded, system-ui, sans-serif';
    c.fillText(`/1000 · ${(m.roundness * 100).toFixed(1)}% round · ${RIR.rankTitle(m.score)}`, 540, 1180);
    c.fillStyle = '#3b2414';
    c.font = 'italic 600 34px ui-rounded, system-ui, sans-serif';
    wrapText(c, `${mode.judge}: "${R.line}"`, 540, 1240, 940, 42);
    c.font = '700 30px ui-rounded, system-ui, sans-serif';
    c.fillStyle = '#7a5638';
    c.fillText('Can you roll it rounder?', 540, 1325);
    return cv;
  }

  function wrapText(c, text, x, y, maxW, lh) {
    const words = text.split(' ');
    let line = '', yy = y;
    for (const wd of words) {
      const test = line ? line + ' ' + wd : wd;
      if (c.measureText(test).width > maxW && line) { c.fillText(line, x, yy); line = wd; yy += lh; }
      else line = test;
    }
    if (line) c.fillText(line, x, yy);
  }

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2200);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      return ok;
    }
  }

  async function doShare() {
    const text = shareText(false);
    const cv = shareImage();
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    const file = blob ? new File([blob], 'roll-it-round.png', { type: 'image/png' }) : null;
    try {
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text });
        return;
      }
      if (navigator.share) { await navigator.share({ text }); return; }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    const ok = await copyText(text);
    if (IN_FRAME) { toast(ok ? 'Result copied! Paste it anywhere.' : 'Could not copy'); return; }
    if (blob) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'roll-it-round.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    toast(ok ? 'Result copied and picture saved. Paste it anywhere!' : 'Picture saved!');
  }

  async function doChallenge() {
    const text = shareText(true);
    if (!challengeUrl()) {
      const ok = await copyText(text);
      toast(ok ? 'Result copied! (Challenge links work once the game is hosted online.)' : 'Could not copy');
      return;
    }
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    const ok = await copyText(text);
    toast(ok ? 'Challenge link copied. Send it to a friend!' : 'Could not copy');
  }

  // ---------- menu ----------
  function refreshMenu() {
    const n = RIR.dailyNumber();
    $('daily-num').textContent = '#' + n;
    const done = store.get('daily_' + n, null);
    const dm = RIR.MODES[RIR.DAILY_CYCLE[(n - 1 + 3000) % 3]];
    $('daily-status').textContent = done
      ? `✓ Done today: ${done.score}/1000 · looked like ${done.emoji} ${done.name || done.looks}`
      : `Today: ${dm.emoji} ${dm.name} · same dough for everyone`;
    document.querySelectorAll('[data-best]').forEach((el) => {
      const b = store.get('best_' + el.dataset.best, 0);
      el.textContent = b ? `Best ${b}` : '';
    });
    const st = store.get('streak', { last: 0, count: 0 });
    $('streak').textContent = st.count > 1 && st.last >= n - 1 ? `🔥 ${st.count}-day Daily Dough streak` : '';
    const sb = RIR.audio.muted ? '🔇' : '🔊';
    $('btn-sound').textContent = sb;
    $('btn-sound-menu').textContent = sb + ' Sound';
  }

  function goMenu() {
    endStroke();
    clearInterval(dailyTimer);
    S.challenge = null;
    S.dough = null;
    if (history.replaceState && location.search) history.replaceState(null, '', location.pathname);
    setScreen('menu');
    refreshMenu();
  }

  // ---------- wire up UI ----------
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { RIR.audio.init(); RIR.audio.click(); startMode(b.dataset.mode); }));
  $('btn-done').addEventListener('click', cookIt);
  $('btn-reset').addEventListener('click', () => {
    RIR.audio.click();
    if (S.daily) startMode('daily');
    else if (S.challenge) startMode(S.mode.id, { seed: S.seed, keepChallenge: true });
    else startMode(S.mode.id);
  });
  $('btn-back').addEventListener('click', goMenu);
  $('btn-menu').addEventListener('click', goMenu);
  $('btn-again').addEventListener('click', () => {
    RIR.audio.click();
    if (S.result && S.result.daily) startMode('daily');
    else if (S.challenge) startMode(S.mode.id, { seed: S.seed, keepChallenge: true });
    else startMode(S.mode.id);
  });
  $('btn-share').addEventListener('click', doShare);
  $('btn-challenge').addEventListener('click', doChallenge);
  $('btn-copy').addEventListener('click', async () => { const ok = await copyText(shareText(false)); toast(ok ? 'Result copied!' : 'Could not copy'); });
  $('btn-how').addEventListener('click', () => { RIR.audio.init(); show('howto', true); });
  $('btn-how-close').addEventListener('click', () => show('howto', false));
  const toggleSound = () => { RIR.audio.init(); RIR.audio.setMuted(!RIR.audio.muted); refreshMenu(); };
  $('btn-sound').addEventListener('click', toggleSound);
  $('btn-sound-menu').addEventListener('click', toggleSound);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && S.screen === 'play') cookIt();
    if (e.key === 'Escape') { if (!$('howto').classList.contains('hidden')) show('howto', false); else if (S.screen !== 'menu') goMenu(); }
  });

  // challenge links: ?m=roti&s=12345&b=912
  (function readChallenge() {
    const q = new URLSearchParams(location.search);
    const m = q.get('m'), s = parseInt(q.get('s'), 10), b = parseInt(q.get('b'), 10);
    refreshMenu();
    if (m && RIR.MODES[m] && s > 0) {
      S.challenge = { score: isFinite(b) ? Math.max(0, Math.min(1000, b)) : 0 };
      startMode(m, { seed: s, challenge: S.challenge, keepChallenge: true });
    } else {
      setScreen('menu');
      if (!store.get('seen_howto', false)) { store.set('seen_howto', true); show('howto', true); }
    }
  })();

  // test hook for automated checks (no effect on gameplay)
  window.__RIR_TEST__ = { S, startMode, cookIt, shareText, shareImage, roll: (x, y, dx, dy, s) => S.dough.roll(x, y, dx, dy, s, PIN_HALF) };

  requestAnimationFrame(frame);
})();

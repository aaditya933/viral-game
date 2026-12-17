/* Roll It Round - all sounds are synthesised with Web Audio (no audio files). */
(function (global) {
  'use strict';
  const RIR = global.RIR = global.RIR || {};

  let ac = null, master = null, noise = null, rollGain = null, rollSrc = null;
  let muted = false;
  try { muted = localStorage.getItem('rir_muted') === '1'; } catch (e) { /* private mode */ }

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(ac.destination);
    const len = ac.sampleRate * 2;
    noise = ac.createBuffer(1, len, ac.sampleRate);
    const ch = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // slightly brown noise: softer, more "doughy"
      const w = Math.random() * 2 - 1;
      last = (last + 0.06 * w) / 1.06;
      ch[i] = last * 3.2 + w * 0.15;
    }
  }

  function noiseSource(loop) {
    const s = ac.createBufferSource();
    s.buffer = noise;
    s.loop = !!loop;
    return s;
  }

  function rollStart() {
    if (!ac) return;
    if (rollSrc) return;
    rollSrc = noiseSource(true);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 320; bp.Q.value = 0.8;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1100;
    rollGain = ac.createGain();
    rollGain.gain.value = 0;
    rollSrc.connect(bp); bp.connect(lp); lp.connect(rollGain); rollGain.connect(master);
    rollSrc.start();
  }

  function rollSpeed(v) {
    if (!ac || !rollGain) return;
    const g = Math.min(0.9, v * 0.9);
    rollGain.gain.setTargetAtTime(g, ac.currentTime, 0.05);
  }

  function rollStop() {
    if (!ac || !rollSrc) return;
    const src = rollSrc, g = rollGain;
    g.gain.setTargetAtTime(0, ac.currentTime, 0.05);
    setTimeout(() => { try { src.stop(); } catch (e) { /* already stopped */ } }, 300);
    rollSrc = null; rollGain = null;
  }

  function tone(freq, start, dur, type, vol) {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(vol || 0.2, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(master);
    o.start(start); o.stop(start + dur + 0.05);
    return o;
  }

  function click() {
    if (!ac) return;
    tone(880, ac.currentTime, 0.05, 'triangle', 0.08);
  }

  function sizzle(dur) {
    if (!ac) return;
    const t = ac.currentTime;
    const s = noiseSource(true);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 2600;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.15);
    g.gain.setValueAtTime(0.35, t + dur - 0.3);
    g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(hp); hp.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.1);
    // crackles
    for (let i = 0; i < 14; i++) {
      const ct = t + 0.1 + Math.random() * (dur - 0.3);
      const c = noiseSource(false);
      const cg = ac.createGain();
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 3000 + Math.random() * 3000;
      cg.gain.setValueAtTime(0.4, ct);
      cg.gain.exponentialRampToValueAtTime(0.0001, ct + 0.03);
      c.connect(bp); bp.connect(cg); cg.connect(master);
      c.start(ct, Math.random()); c.stop(ct + 0.05);
    }
  }

  function puff() {
    if (!ac) return;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.35);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.4, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.45);
    const s = noiseSource(false);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 700;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.5, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    s.connect(lp); lp.connect(ng); ng.connect(master);
    s.start(t); s.stop(t + 0.35);
  }

  function ding(score) {
    if (!ac) return;
    const t = ac.currentTime;
    const notes = score >= 900 ? [523, 659, 784, 1047] : score >= 800 ? [523, 659, 784]
      : score >= 650 ? [440, 523] : [392, 330, 262];
    notes.forEach((f, i) => tone(f, t + i * 0.11, 0.5, 'triangle', 0.18));
  }

  function setMuted(m) {
    muted = !!m;
    try { localStorage.setItem('rir_muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ac.currentTime, 0.02);
  }

  RIR.audio = {
    init, rollStart, rollSpeed, rollStop, click, sizzle, puff, ding, setMuted,
    get muted() { return muted; },
  };
})(typeof window !== 'undefined' ? window : globalThis);

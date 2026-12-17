/* Roll It Round - game modes and the family judges. */
(function (global) {
  'use strict';
  const RIR = global.RIR = global.RIR || {};

  RIR.MODES = {
    roti: {
      id: 'roti', name: 'Roti', emoji: '🫓', judge: 'Mummy', face: '👩🏽‍🍳',
      startR: 0.30, targetR: 0.62, ease: 1.4, minT: 0.20, spring: 0,
      dough: { base: '#f3dcae', edge: '#d9b77a', light: '#fff4d8', dark: '#caa56a' },
      cooked: { base: '#e9c27f', spot: '#8a4b16' },
      board: { kind: 'wood', a: '#c98a4b', b: '#a8682f', rim: '#7d4a1e' },
      counter: ['#ffe3b3', '#f7b97a'], pan: 'tawa', puff: true,
      lines: {
        perfect: ['Ekdum gol! Even the neighbours will ask for your secret.',
          'Wah! Perfectly round. Now make twenty more.',
          'Rounder than the moon. I am so proud of you!'],
        great: ['Very nice, beta! Almost perfect.', 'Good roti! A little practice and you will beat me.'],
        ok: ['Hmm, it is a roti. Mostly.', 'Eat it fast before anyone sees the shape.'],
        bad: ['Beta, this is not a roti, this is {shape}!', 'Who rolled {shape}?? Do it again.',
          'Nice map of {shape}. Now please make a roti.'],
      },
    },
    tortilla: {
      id: 'tortilla', name: 'Tortilla', emoji: '🌮', judge: 'Abuela', face: '👵🏽',
      startR: 0.30, targetR: 0.72, ease: 1.7, minT: 0.14, spring: 0,
      dough: { base: '#f6e7c4', edge: '#dcc48f', light: '#fffaea', dark: '#cfb27a' },
      cooked: { base: '#efd39a', spot: '#7a4a1c' },
      board: { kind: 'wood', a: '#b9773d', b: '#94592a', rim: '#6a3a16' },
      counter: ['#ffd9b8', '#e98d62'], pan: 'comal', puff: true,
      lines: {
        perfect: ['¡Perfecta, cariño! Round like the sun.', '¡Qué bonita! You can feed the whole family.'],
        great: ['Very good! Almost like mine.', 'Casi perfecta. Keep rolling, cariño.'],
        ok: ['It is... a tortilla. Kind of.', 'We will fold it. Nobody will notice.'],
        bad: ['¿Qué es esto? It looks like {shape}!', 'Cariño, that is not a tortilla, that is {shape}.'],
      },
    },
    pizza: {
      id: 'pizza', name: 'Pizza', emoji: '🍕', judge: 'Nonna', face: '👵🏻',
      startR: 0.36, targetR: 0.80, ease: 1.25, minT: 0.15, spring: 0.1,
      dough: { base: '#f7ecd6', edge: '#e2cfa8', light: '#fffdf6', dark: '#d8c193' },
      cooked: { base: '#f0c27a', spot: '#6e3510' },
      board: { kind: 'marble', a: '#eef0f2', b: '#cfd5db', rim: '#9aa3ab' },
      counter: ['#e7f0d8', '#b9cf96'], pan: 'oven', puff: false,
      lines: {
        perfect: ['Perfetto! Bellissima!', 'Mamma mia, what a beautiful circle!'],
        great: ['Brava! Almost perfect.', 'Molto bene! Nonna approves.'],
        ok: ['Eh... it is a pizza. A rustic pizza.', 'Put lots of cheese on it. Nobody will notice.'],
        bad: ['Mamma mia! This pizza looks like {shape}!', 'Nonna asked for a pizza, not {shape}!'],
      },
    },
  };

  RIR.DAILY_CYCLE = ['roti', 'tortilla', 'pizza'];
  // Daily #1 is 17 Dec 2026 (local calendar day, like Wordle).
  RIR.dailyNumber = function (date) {
    const d = date || new Date();
    const today = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.floor((today - Date.UTC(2026, 11, 17)) / 86400000) + 1;
  };
  RIR.dailySeed = function (n) {
    let h = (n * 2654435761) >>> 0;
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15;
    return (h >>> 0) || 1;
  };

  RIR.judgeLine = function (mode, score, shapeLabel, rnd) {
    const L = mode.lines;
    const pick = (arr) => arr[Math.floor((rnd ? rnd() : Math.random()) * arr.length)];
    if (score >= 900) return pick(L.perfect);
    if (score >= 800) return pick(L.great);
    if (score >= 650 || !shapeLabel) return pick(L.ok);
    return pick(L.bad).replace('{shape}', shapeLabel);
  };

  RIR.rankTitle = function (score) {
    if (score >= 950) return 'Grandmaster of Gol';
    if (score >= 900) return 'Perfect Circle Chef';
    if (score >= 800) return 'Home Cook Hero';
    if (score >= 650) return 'Rustic Roller';
    if (score >= 450) return 'Accidental Cartographer';
    return 'Map Maker Supreme';
  };
})(typeof window !== 'undefined' ? window : globalThis);

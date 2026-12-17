// Bundles game/ into one self-contained file: dist/roll-it-round.html
// (easy to upload to CrazyGames / Poki / itch.io or to open by double-click). Run: npm run build
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const root = new URL('../game/', import.meta.url);
let html = readFileSync(new URL('index.html', root), 'utf8');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, href) =>
  `<style>\n${readFileSync(new URL(href, root), 'utf8')}</style>`);
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) =>
  `<script>\n${readFileSync(new URL(src, root), 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`);
mkdirSync(new URL('../dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('../dist/roll-it-round.html', import.meta.url), html);
console.log(`dist/roll-it-round.html: ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);

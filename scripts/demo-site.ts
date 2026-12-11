// Writes docs/demo/index.html. Run: npm run demo:build   (--check: fail if the file is out of date; CI runs it)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { buildDemo, renderDemo } from './demo-site-lib.ts';

const OUT = 'docs/demo/index.html';
const NOW = new Date('2026-12-10T00:00:00Z'); // fixed: the page is the same on every build
const rovo = JSON.parse(readFileSync('scripts/demo-rovo.json', 'utf8')).rows;
const html = renderDemo(buildDemo(NOW), rovo);

if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== html) {
    console.error(`${OUT} is out of date: run npm run demo:build`);
    process.exit(1);
  }
  console.log(`${OUT} is up to date`);
} else {
  mkdirSync('docs/demo', { recursive: true });
  writeFileSync(OUT, html);
  console.log(`wrote ${OUT}`);
}

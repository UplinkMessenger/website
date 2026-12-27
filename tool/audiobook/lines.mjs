#!/usr/bin/env node
// What the narration of "Uplink: Under the Hood" says, taken from the built page with the elements the reader marks as
// it reads: headings, paragraphs, lists, table rows (each cell with its column's name), and each picture or example by
// its description (docs/book-tech/pictures.json), where it stands. Footnotes and their numbers are left out.
//   node tool/build-book.mjs --book tech && node tool/audiobook/lines.mjs <lines.json>
// Then tool/audiobook/record.py reads them aloud, and the book is built again with the recordings in it.
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PW = process.env.PLAYWRIGHT ?? `${process.env.HOME}/.npm/_npx/e41f203b7505f1fb/node_modules`;
const { chromium } = createRequire(join(PW, 'x.js'))('playwright');
const pictures = JSON.parse(readFileSync(join(ROOT, 'docs/book-tech/pictures.json'), 'utf8'));
const files = readdirSync(join(ROOT, 'docs/book-tech/chapters')).filter((f) => f.endsWith('.md'));
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto('file://' + join(ROOT, 'public/docs/under_the_hood/index.html'));
const out = await page.evaluate(({ pictures, files }) => [...document.querySelectorAll('.chapter')].flatMap((sec) => {
  const file = files.find((f) => f.startsWith(/(\d+)$/.exec(sec.id)?.[1] + '-'));
  if (!file) return [];
  const flat = (s) => s.replace(/\s+/g, ' ').trim();
  const lines = [];
  let drawn = 0;
  for (const el of sec.querySelectorAll('h1, h2, h3, p, li, tr, pre.code')) {
    if (el.matches('pre')) {
      const p = pictures.find((x) => x.file === file && x.n === drawn);
      drawn++;
      if (p?.text) lines.push({ tag: 'PIC', pic: `${file.replace('.md', '')}-${p.n}`, text: flat(p.text), say: flat(p.text) });
      continue;
    }
    if (el.closest('pre, .meta, .crumb, .outline, .footnotes') || (el.tagName === 'TR' && el.querySelector('th'))) continue;
    const c = el.cloneNode(true);
    c.querySelectorAll('h1, h2, h3, p, li, tr, pre, ul, ol, sup, button').forEach((x) => x.remove());
    c.querySelectorAll('code').forEach((x) => { x.textContent = `\u0001${x.textContent}\u0002`; });
    let say = c.textContent;
    if (el.tagName === 'TR') {
      const heads = [...el.closest('table').querySelectorAll('th')].map((x) => flat(x.textContent));
      say = [...c.children].map((x, i) => { const v = flat(x.textContent); return !v ? '' : i && heads[i] ? `${heads[i]}: ${v}` : v; }).filter(Boolean).join('. ');
    }
    say = flat(say);
    if (/[a-z0-9]/i.test(say)) lines.push({ tag: el.tagName, text: flat(el.textContent), say });
  }
  return [{ file: file.replace('.md', ''), lines }];
}), { pictures, files });
await browser.close();
writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
const all = out.flatMap((c) => c.lines);
console.log(`${out.length} chapters, ${all.length} lines, ${all.filter((l) => l.pic).length} of them pictures and examples, ${all.reduce((n, l) => n + l.say.split(' ').length, 0)} words`);

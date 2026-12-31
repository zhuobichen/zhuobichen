import { readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';

const file = 'profile-3d-contrib/profile-night-rainbow.svg';
const source = readFileSync(file, 'utf8');
// Match the generator's radar transform. Ignore commented-out elements and
// empty groups, and refuse ambiguous layouts before touching the output.
const groups = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\/?g(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/g;
const marker = /\stransform\s*=\s*(["'])translate\(\s*980\s*,\s*284\.5\s*\)\1/;
let start, end;
let depth = 0;
for (const tag of source.matchAll(groups)) {
  const value = tag[0];
  if (value.startsWith('<!') || value.endsWith('/>')) continue;
  if (marker.test(value)) {
    if (start !== undefined) throw new Error('Ambiguous radar chart');
    start = tag.index;
  }
  if (start === undefined || end !== undefined) continue;
  depth += value.startsWith('</') ? -1 : 1;
  if (depth === 0) end = tag.index + value.length;
}
if (end === undefined) throw new Error(`Radar chart missing or incomplete in ${file}`);
const radar = source.slice(start, end).replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g, '');
if (radar.includes('>Contribution metrics</text>')) process.exit(0);

const counts = [...radar.matchAll(/<text\b[^>]*>\s*Commit\s*<title>\s*([^<]*?)\s*<\/title>/g)];
if (counts.length !== 1 || !/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(counts[0][1])) {
  throw new Error('Expected one valid Commit count in the radar chart');
}
const metrics = { Commit: counts[0][1] };

const replacement = `<g transform="translate(980, 284.5)">
  <text x="-150" y="-145" class="fill-fg" style="font-size: 18px; font-weight: bold;">Contribution metrics</text>
  <g transform="translate(-150 -102)"><text class="fill-fg" style="font-size: 14px;">Commit</text><rect x="62" y="-11" width="188" height="14" rx="3" class="stroke-weak" fill="none"/><rect x="62" y="-11" width="18" height="14" rx="3" class="fill-strong"/><text x="260" y="1" class="fill-fg" style="font-size: 14px;">${metrics.Commit}</text></g>
</g>`;

const temp = file + '.' + process.pid + '.tmp';
writeFileSync(temp, source.slice(0, start) + replacement + source.slice(end), { flag: 'wx' });
try {
  renameSync(temp, file);
} catch (error) {
  unlinkSync(temp);
  throw error;
}

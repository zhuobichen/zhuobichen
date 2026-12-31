import { readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { scanRadar } from './radar-slice.mjs';

const file = 'profile-3d-contrib/profile-night-rainbow.svg';
const source = readFileSync(file, 'utf8');
// Which group to rewrite and what it currently says is decided by
// `radar-slice.mjs`; the test imports the same function, so its expectation
// cannot drift onto another `Commit` title in the document.
const { start, end, rendered, count } = scanRadar(source, file);
if (rendered) process.exit(0);
if (count === null) throw new Error('Expected one valid Commit count in the radar chart');

const replacement = `<g transform="translate(980, 284.5)">
  <text x="-150" y="-145" class="fill-fg" style="font-size: 18px; font-weight: bold;">Contribution metrics</text>
  <g transform="translate(-150 -102)"><text class="fill-fg" style="font-size: 14px;">Commit</text><rect x="62" y="-11" width="188" height="14" rx="3" class="stroke-weak" fill="none"/><rect x="62" y="-11" width="18" height="14" rx="3" class="fill-strong"/><text x="260" y="1" class="fill-fg" style="font-size: 14px;">${count}</text></g>
</g>`;

const temp = file + '.' + process.pid + '.tmp';
writeFileSync(temp, source.slice(0, start) + replacement + source.slice(end), { flag: 'wx' });
try {
  renameSync(temp, file);
} catch (error) {
  unlinkSync(temp);
  throw error;
}

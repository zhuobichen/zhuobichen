import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { scanRadar } from './radar-slice.mjs';

for (const value of ['2,720', null]) {
  test(value ? 'second render preserves the count' : 'missing input leaves the original intact', t => {
    const cwd = mkdtempSync(join(tmpdir(), 'profile-'));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    const dir = join(cwd, 'profile-3d-contrib');
    mkdirSync(dir);
    const file = join(dir, 'profile-night-rainbow.svg');
    const metric = value ? '<text>Commit<title>' + value + '</title></text>' : '';
    const svg = '<svg><g transform="translate(980, 284.5)"><g>' + metric + '</g></g></svg>';
    writeFileSync(file, svg);
    const run = () => spawnSync(process.execPath, [fileURLToPath(new URL('./replace-radar-metrics.mjs', import.meta.url))], { cwd });
    const result = run();
    const first = readFileSync(file, 'utf8');
    if (value) {
      assert.equal(result.status, 0);
      assert.ok(first.includes('>2,720</text>'));
      assert.equal(run().status, 0);
      assert.equal(readFileSync(file, 'utf8'), first);
    } else {
      assert.notEqual(result.status, 0);
      assert.equal(first, svg);
    }
  });
}

function render(t, svg) {
  const cwd = mkdtempSync(join(tmpdir(), 'profile-test-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const dir = join(cwd, 'profile-3d-contrib');
  mkdirSync(dir);
  const file = join(dir, 'profile-night-rainbow.svg');
  writeFileSync(file, svg);
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('./replace-radar-metrics.mjs', import.meta.url))], { cwd });
  return { code: result.status, output: readFileSync(file, 'utf8') };
}

const marker = '<g transform="translate(980, 284.5)">';
const metric = '<text>Commit<title>2,720</title></text>';
const other = '<text>Commit<title>88</title></text>';

test('ignores unrelated metrics and commented-out values', t => {
  const svg = '<svg>' + other + marker + '<!--' + other + '-->' + metric + '</g></svg>';
  const { code, output } = render(t, svg);
  assert.equal(code, 0);
  assert.ok(output.includes('>2,720</text>'));
  assert.ok(output.startsWith('<svg>' + other));
});

test('nested empty groups, comments and CDATA cannot change the group boundary', t => {
  const svg = '<svg>' + marker + '<g opacity="0"/><!-- <g> --><![CDATA[<g>]]>' + metric +
    '</g><g id="after"><text>stay</text></g></svg>';
  const { code, output } = render(t, svg);
  assert.equal(code, 0);
  assert.ok(output.endsWith('</g><g id="after"><text>stay</text></g></svg>'));
});

test('accepts formatting changes and preserves the rest of the document', t => {
  const svg = "<svg><g transform='translate(980,284.5)' >" + metric + '</g></svg>';
  const { code, output } = render(t, svg);
  assert.equal(code, 0);
  assert.ok(output.includes('>2,720</text>'));
});

test('expectation comes from the radar group, not the first Commit title in the document', t => {
  // A legend (or any earlier chart) may carry a `Commit` title of its own. The
  // old expectation regex scanned the whole document and took that 88, so a
  // correct rewrite was reported as a failure. Only the radar group is rewritten.
  const legend = '<g id="legend"><text>Commit<title>88</title></text></g>';
  const svg = '<svg>' + legend + marker + metric + '</g></svg>';
  assert.equal(scanRadar(svg).count, '2,720');
  const { code, output } = render(t, svg);
  assert.equal(code, 0);
  assert.ok(output.includes('>2,720</text>'));
  assert.ok(!output.includes('>88</text>'));
  assert.ok(output.startsWith('<svg>' + legend));
});

test('ambiguous or malformed metric input is left untouched', t => {
  for (const content of [metric + other, metric.replace('2,720', '2,,7'), '<!--' + metric + '-->']) {
    const svg = '<svg>' + marker + content + '</g></svg>';
    const result = render(t, svg);
    assert.notEqual(result.code, 0);
    assert.equal(result.output, svg);
  }
});

test('all tracked chart variants keep their own count across two runs', t => {
  const dir = new URL('../profile-3d-contrib/', import.meta.url);
  const charts = readdirSync(dir).filter(file => file.endsWith('.svg'));
  assert.ok(charts.length > 0);
  for (const file of charts) {
    const svg = readFileSync(new URL(file, dir), 'utf8');
    const run = render(t, svg);
    assert.equal(run.code, 0, file);
    // Same slice the script reads, via radar-slice.mjs. A `Commit` title
    // elsewhere in the document is not this document's radar metric.
    const { count } = scanRadar(svg);
    if (count !== null) assert.ok(run.output.includes('>' + count + '</text>'), file);
    else assert.equal(run.output, svg, file);
    const again = render(t, run.output);
    assert.equal(again.code, 0, file);
    assert.equal(again.output, run.output, file);
  }
});

// The radar group in `profile-3d-contrib/*.svg`, shared by the rewrite script
// and its test. The test's expected value has to come from the same slice the
// script rewrites: a `Commit` title elsewhere in the document (a legend, an
// earlier chart, a commented-out block) is not a radar metric.

// Match the generator's radar transform.
const MARKER = /\stransform\s*=\s*(["'])translate\(\s*980\s*,\s*284\.5\s*\)\1/;

// Group tags only. Comments and CDATA are tokenised whole, so the angle brackets
// they contain cannot change the depth count. Self-closing tags cannot either.
const GROUPS = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\/?g(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/g;
const HIDDEN = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g;
const COMMIT = /<text\b[^>]*>\s*Commit\s*<title>\s*([^<]*?)\s*<\/title>/g;
const COUNT = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/;

/** Start and end offsets of the radar group; throws when it is missing. */
export function locateRadar(source, label = 'document') {
  let start, end;
  let depth = 0;
  for (const tag of source.matchAll(GROUPS)) {
    const value = tag[0];
    if (value.startsWith('<!') || value.endsWith('/>')) continue;
    if (MARKER.test(value)) {
      if (start !== undefined) throw new Error('Ambiguous radar chart');
      start = tag.index;
    }
    if (start === undefined || end !== undefined) continue;
    depth += value.startsWith('</') ? -1 : 1;
    if (depth === 0) end = tag.index + value.length;
  }
  if (end === undefined) throw new Error(`Radar chart missing or incomplete in ${label}`);
  return { start, end };
}

/**
 * What the rewrite would do with this document, and where:
 *   rendered: true   the metrics title is already there — leave the file alone
 *   count: '<n>'     the one Commit count the rewrite would copy
 *   count: null      ambiguous or malformed radar — refuse to touch it
 * `label` only appears in the error raised when the radar group is missing.
 */
export function scanRadar(source, label) {
  const { start, end } = locateRadar(source, label);
  const radar = source.slice(start, end).replace(HIDDEN, '');
  if (radar.includes('>Contribution metrics</text>')) return { start, end, rendered: true, count: null };
  const counts = [...radar.matchAll(COMMIT)];
  return {
    start,
    end,
    rendered: false,
    count: counts.length === 1 && COUNT.test(counts[0][1]) ? counts[0][1] : null,
  };
}

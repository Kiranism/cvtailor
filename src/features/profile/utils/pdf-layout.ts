/**
 * Pure PDF text-layout reconstruction (no pdf.js import, so it runs in the
 * browser extractor and in node test harnesses alike).
 *
 * pdf.js returns text runs in content-stream order, which interleaves
 * two-column layouts and drops line breaks. We rebuild visual lines from glyph
 * positions and split detected columns.
 */

export type TextRun = {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export function layoutPage(runs: TextRun[], pageWidth: number): string {
  if (runs.length === 0) return '';
  const gutter = findColumnGutter(runs, pageWidth);
  if (gutter === null) return toLines(runs);

  // Full-width runs (name/header, section rules) are emitted first, then the
  // left column, then the right — the order a human reads them.
  const full: TextRun[] = [];
  const left: TextRun[] = [];
  const right: TextRun[] = [];
  for (const r of runs) {
    if (r.x < gutter && r.x + r.w > gutter) full.push(r);
    else if (r.x + r.w <= gutter) left.push(r);
    else right.push(r);
  }
  return [toLines(full), toLines(left), toLines(right)]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * A vertical band no text crosses, with substantial text on both sides, is a
 * column gutter. Returns its x, or null for single-column pages.
 */
function findColumnGutter(runs: TextRun[], pageWidth: number): number | null {
  const total = runs.length;
  if (total < 20) return null;
  let best: { x: number; crossing: number } | null = null;
  for (let x = pageWidth * 0.25; x <= pageWidth * 0.75; x += 4) {
    let crossing = 0;
    let leftCount = 0;
    let rightCount = 0;
    for (const r of runs) {
      if (r.x < x && r.x + r.w > x) crossing++;
      else if (r.x + r.w <= x) leftCount++;
      else rightCount++;
    }
    if (leftCount < total * 0.2 || rightCount < total * 0.2) continue;
    if (!best || crossing < best.crossing) best = { x, crossing };
  }
  // Allow a few crossings (a full-width name or header line).
  return best && best.crossing <= Math.max(2, total * 0.04) ? best.x : null;
}

/** Group runs into visual lines (top→bottom, left→right). */
function toLines(runs: TextRun[]): string {
  if (runs.length === 0) return '';
  const sorted = [...runs].sort((a, b) => b.y - a.y || a.x - b.x);
  const heights = sorted.map((r) => r.h).sort((a, b) => a - b);
  const medianH = heights[Math.floor(heights.length / 2)] || 10;

  const lines: { y: number; runs: TextRun[] }[] = [];
  for (const r of sorted) {
    const line = lines.find((l) => Math.abs(l.y - r.y) <= medianH * 0.5);
    if (line) line.runs.push(r);
    else lines.push({ y: r.y, runs: [r] });
  }
  lines.sort((a, b) => b.y - a.y);

  const out: string[] = [];
  let prevY: number | null = null;
  for (const line of lines) {
    line.runs.sort((a, b) => a.x - b.x);
    let text = '';
    let prevEnd: number | null = null;
    for (const r of line.runs) {
      const gap = prevEnd === null ? 0 : r.x - prevEnd;
      // A wide gap inside one line is usually a right-aligned date/location.
      if (prevEnd !== null)
        text += gap > medianH * 3 ? '  |  ' : gap > medianH * 0.15 ? ' ' : '';
      text += r.str;
      prevEnd = r.x + r.w;
    }
    // A bigger-than-usual vertical gap separates sections/paragraphs.
    if (prevY !== null && prevY - line.y > medianH * 2.2) out.push('');
    out.push(text.replace(/\s+/g, ' ').trim());
    prevY = line.y;
  }
  return out.join('\n');
}

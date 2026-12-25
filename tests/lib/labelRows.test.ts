/**
 * A label with a hint beside it («Kommentar · Valgfritt», «Bilder av jobben · Valgfritt, opptil 4»): with large
 * text on a small phone the hint ran off the screen when the row could not wrap (2026-11-18).
 */
import fs from 'fs';
import path from 'path';

const ROWS = ['labelRow', 'pLabelRow', 'photosHead', 'shotLabel'];

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return p.endsWith('.tsx') ? [p] : [];
  });
}

test('every label-and-hint row may wrap', () => {
  const stuck: string[] = [];
  for (const f of files(path.join(__dirname, '..', '..', 'src'))) {
    const src = fs.readFileSync(f, 'utf8');
    for (const name of ROWS) {
      const m = src.match(new RegExp(`\\n  ${name}: \\{([^}]*)\\}`));
      if (m && /flexDirection: 'row'/.test(m[1]) && !/flexWrap: 'wrap'/.test(m[1])) stuck.push(`${path.relative(process.cwd(), f)} ${name}`);
    }
  }
  expect(stuck).toEqual([]);
});

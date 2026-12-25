/**
 * Android draws the app edge to edge, and every Modal pads itself with the safe-area insets. A Modal that
 * stops at the status bar or the navigation bar then got that padding twice: an empty strip at the top or
 * the bottom (2026-11-18). So every Modal goes under both bars.
 */
import fs from 'fs';
import path from 'path';

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return p.endsWith('.tsx') ? [p] : [];
  });
}

test('every Modal goes under the status bar and the navigation bar on Android', () => {
  const missing: string[] = [];
  for (const f of files(path.join(__dirname, '..', '..', 'src'))) {
    const src = fs.readFileSync(f, 'utf8');
    // the whole line: a `>` inside the props (`list.length > 0`) ends a [^>]* match too early
    for (const m of src.matchAll(/<Modal\b[^\n]*/g)) {
      if (!/statusBarTranslucent/.test(m[0]) || !/navigationBarTranslucent/.test(m[0])) {
        missing.push(`${path.relative(process.cwd(), f)}: ${m[0].slice(0, 60)}`);
      }
    }
  }
  expect(missing).toEqual([]);
});

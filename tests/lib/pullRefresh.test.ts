/**
 * The pull-to-refresh spinner shows only while someone is pulling (usePullRefresh). Screens that tied it to
 * every background refetch (`isFetching && !isLoading`) made Android draw the spinner over the screen by
 * itself, as a white circle under the header (Varsler, 2026-11-18).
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

test('no RefreshControl spins for a background refetch', () => {
  const found: string[] = [];
  for (const f of files(path.join(__dirname, '..', '..', 'src'))) {
    const src = fs.readFileSync(f, 'utf8');
    // directly, or through a variable first (`const refreshing = jobs.isFetching && …`, home)
    if (/refreshing=\{[^}]*isFetching/.test(src) || /refreshing\s*=\s*[^;\n]*isFetching/.test(src)) found.push(path.relative(process.cwd(), f));
  }
  expect(found).toEqual([]);
});

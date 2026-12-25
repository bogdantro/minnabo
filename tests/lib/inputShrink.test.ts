/**
 * A text field that fills a row (flex: 1) next to a button or an icon must be allowed to shrink below its own
 * width (minWidth: 0). Without it the field kept its built-in width on the web and Safari, and pushed
 * «Legg til» out of the card on an iPhone SE (Jobbdag, 2026-11-19).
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

test('every text field that fills a row may shrink', () => {
  const stiff: string[] = [];
  for (const f of files(path.join(__dirname, '..', '..', 'src'))) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/<(TextInput|NativeInput|BottomSheetTextInput)\b([\s\S]*?)\/>/g)) {
      for (const [, name] of m[2].matchAll(/styles\.(\w+)/g)) {
        const def = src.match(new RegExp(`\\n  ${name}:\\s*\\{([^}]*)\\}`));
        if (def && /\bflex: 1\b/.test(def[1]) && !/minWidth/.test(def[1])) stiff.push(`${path.relative(process.cwd(), f)} ${name}`);
      }
    }
  }
  expect([...new Set(stiff)]).toEqual([]);
});

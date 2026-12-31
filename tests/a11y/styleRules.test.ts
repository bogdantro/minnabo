/**
 * Static style checks (step 7) over every StyleSheet in `src/**\/*.tsx`:
 *
 *   4. Large text: a pill, button or row that holds text uses `minHeight`, never a fixed `height` – at 130 % text a
 *      fixed height clips the label. A style counts as text-holding when it has horizontal padding, or is a bordered
 *      or rounded box that centres its content, 16–64 pt high and without a fixed width (fixed width + height =
 *      an icon circle or tile, which may keep its size).
 *   5. 360 pt width: no fixed width wider than a 360 pt phone minus the 20 pt screen padding on each side.
 *
 * Reviewed exceptions are listed with their reason; a new one needs a reason too.
 */
import fs from 'fs';
import path from 'path';

const SRC = path.join(__dirname, '..', '..', 'src');
const NARROW_CONTENT = 360 - 2 * 20;

/** `file:key` → why the fixed height stays. */
const FIXED_HEIGHT_OK: Record<string, string> = {
  'components/ui/VippsButton.tsx:btn': 'Vipps\' official button is a fixed 55 pt (asked for 2026-12-31, above their 44 pt minimum); its one line fits at 130 %',
  'components/ui/WheelPicker.tsx:item': 'the wheel snaps by a fixed row height',
  'components/ui/TimeField.tsx:band': 'the wheel\'s selection band must match the fixed wheel row',
  'components/profile/PortfolioManager.tsx:pick': 'a photo/camera tile, no text',
  'components/AreaSearch.tsx:loading': 'spinner box, no text',
  'components/rescue/RescuePanel.tsx:loading': 'spinner box, no text',
  'screens/youth/YouthMeg.tsx:loading': 'spinner box, no text',
};

type Entry = { file: string; key: string; body: string };

function tsxFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return tsxFiles(p);
    return p.endsWith('.tsx') ? [p] : [];
  });
}

/** The top-level entries of every `StyleSheet.create({ … })` in a file, nested objects (transforms, shadows) left out. */
function styleEntries(file: string): Entry[] {
  const src = fs.readFileSync(file, 'utf8');
  const rel = path.relative(SRC, file).split(path.sep).join('/');
  const out: Entry[] = [];
  const OPEN = 'StyleSheet.create({';
  for (let i = src.indexOf(OPEN); i !== -1; i = src.indexOf(OPEN, i + 1)) {
    let depth = 1;
    let start = i + OPEN.length;
    let entryStart = -1;
    for (let j = start; j < src.length && depth > 0; j++) {
      const c = src[j];
      if (c === '/' && src[j + 1] === '/') {
        j = src.indexOf('\n', j);
        continue;
      }
      if (c === '{') {
        if (depth === 1) entryStart = j;
        depth++;
      } else if (c === '}') {
        depth--;
        if (depth === 1 && entryStart >= 0) {
          const key = src.slice(start, entryStart).match(/([A-Za-z0-9_]+)\s*:\s*$/)?.[1] ?? '?';
          const body = src.slice(entryStart, j + 1).replace(/\{[^{}]*\{[^{}]*\}[^{}]*\}/g, '');
          out.push({ file: rel, key, body });
          start = j + 1;
          entryStart = -1;
        }
      }
    }
  }
  return out;
}

const entries = tsxFiles(SRC).flatMap(styleEntries);
const prop = (body: string, name: string) => body.match(new RegExp(`(?:^|[^A-Za-z])${name}:\\s*([^,}\\n]+)`))?.[1]?.trim();
const numberOf = (v: string | undefined) => (v && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : undefined);

test('the style scan finds the app\'s StyleSheets', () => {
  // guards the parser: if it found nothing, every rule below would pass by accident
  expect(entries.length).toBeGreaterThan(2000);
});

test('rows, buttons and pills that hold text use minHeight, never a fixed height', () => {
  const fixed = entries.filter(({ file, key, body }) => {
    const height = prop(body, 'height');
    if (!height || height.startsWith("'") || prop(body, 'minHeight') || prop(body, 'width')) return false;
    if (FIXED_HEIGHT_OK[`${file}:${key}`]) return false;
    const h = numberOf(height);
    const sideways = /(?:^|[^A-Za-z])padding(Horizontal|Left|Right)?:/.test(body);
    const boxed = /(alignItems|justifyContent):\s*'center'/.test(body) && /border(Radius|Width):/.test(body);
    const rowSized = h == null || (h >= 16 && h <= 64);
    return rowSized && (sideways || boxed);
  });
  expect(fixed.map(({ file, key }) => `${file}:${key}`)).toEqual([]);
});

test('no fixed width is wider than a 360 pt phone\'s content area', () => {
  const wide = entries.filter(({ body }) => {
    if (/position:\s*'absolute'/.test(body)) return false;
    const w = numberOf(prop(body, 'width')) ?? 0;
    const min = numberOf(prop(body, 'minWidth')) ?? 0;
    return Math.max(w, min) > NARROW_CONTENT;
  });
  expect(wide.map(({ file, key }) => `${file}:${key}`)).toEqual([]);
});

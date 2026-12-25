import { render, screen } from '@testing-library/react-native';
import { Icon } from '@/components/ui/Icon';
import { icons2027 } from '@/components/ui/icons2027';
import { colors } from '@/theme/theme';

/** The props of every shape (path, circle, rect) the rendered icon draws. */
async function shapes(ui: React.ReactElement) {
  await render(ui);
  const found: { d?: string; strokeWidth?: number; fill?: string; stroke?: string }[] = [];
  const walk = (n: any) => {
    if (!n) return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.props?.d || n.props?.r || n.props?.rx !== undefined) found.push(n.props);
    (n.children ?? []).forEach(walk);
  };
  walk(screen.toJSON());
  return found;
}

const d = (name: keyof typeof icons2027) => (icons2027[name].e as [string, Record<string, string>][]).map(([, a]) => a.d).filter(Boolean);

test('a 2027 name draws the glyph from design/2027/icons with its 1.7 stroke', async () => {
  const s = await shapes(<Icon name="bell" />);
  expect(s.map((p) => p.d)).toEqual(d('bell'));
  expect(s.every((p) => p.strokeWidth === 1.7 && p.fill === 'none')).toBe(true);
});

test('check keeps its heavier 2.6 stroke', async () => {
  expect((await shapes(<Icon name="check" />))[0].strokeWidth).toBe(2.6);
});

test('a filled heart is the solid 2027 heart, an outline star is staro', async () => {
  expect((await shapes(<Icon name="heart" filled />)).map((p) => p.d)).toEqual(d('heartf'));
  expect((await shapes(<Icon name="star" filled={false} />)).map((p) => p.d)).toEqual(d('staro'));
});

test('a solid glyph is painted with fill, not stroke, in the given colour', async () => {
  const [star] = await shapes(<Icon name="star" color={colors.ink} />);
  expect(star.fill).toBe(colors.ink);
  expect(star.stroke).toBeUndefined();
});

test('verified is the ink badge with a lime tick; filled={false} is the inline outline', async () => {
  const badge = await shapes(<Icon name="verified" />);
  expect(badge.some((p) => p.fill === colors.ink)).toBe(true);
  expect(badge.some((p) => p.stroke === colors.lime)).toBe(true);
  expect((await shapes(<Icon name="verified" filled={false} />)).map((p) => p.d)).toEqual(d('verified'));
});

test('a name the 2027 set lacks still renders through Lucide instead of disappearing', async () => {
  await render(<Icon name="userX" />);
  expect(screen.toJSON()).toBeTruthy();
});

import { Feather } from '@expo/vector-icons';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { tokens, type ColorToken } from '@/theme';
import { colors } from '@/theme/theme';
import { iconComponents, type IconKey } from './iconMap';
import { icons2027, type Icon27, type Icon27Name } from './icons2027';

type FeatherName = keyof typeof Feather.glyphMap;

/**
 * Design 2027 draws its own icon set (design/2027/icons, mirrored in icons2027.ts); those glyphs win.
 * Keys of `theme.icons` the 2027 set lacks still come from Lucide, and plain Feather names are still
 * accepted so screens that have not been re-skinned keep working.
 */
export type IconName = Icon27Name | IconKey | FeatherName;
export type { IconKey, Icon27Name };

export type IconProps = {
  name: IconName;
  size?: number;
  /** A colour value (use `colors.*` from the theme). Legacy token names still resolve. */
  color?: ColorToken | (string & {});
  /** Solid version: heart → heartf, thumb → thumbf. `false` on star gives the outline (staro). */
  filled?: boolean;
  /** Only to emphasise a glyph; by default every 2027 icon uses the stroke drawn in its SVG (1.7, check 2.6). */
  strokeWidth?: number;
};

/** Lucide glyphs the old design drew solid (mn.css used fill for these). */
const FILLED: ReadonlySet<string> = new Set(['star', 'play', 'pause', 'sparkle']);

/** The 2027 «verified» mark is an ink badge with a lime tick (.vb / .vchk). */
export function VerifiedIcon({ size = 16, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={12} fill={color} />
      <Path d="m7.5 12.2 3 3 6-6.4" fill="none" stroke={colors.lime} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function resolveColor(color: string): string {
  return color in tokens.color ? tokens.color[color as ColorToken] : color;
}

/** heart + filled → heartf; star + filled=false → staro. */
function glyphName(name: string, filled: boolean | undefined): string {
  if (name === 'verified') return name;
  if (filled && `${name}f` in icons2027) return `${name}f`;
  // the final set names some solid versions with a dash (home-f, msg-f, users-f: active tab icons)
  if (filled && `${name}-f` in icons2027) return `${name}-f`;
  if (filled === false && `${name}o` in icons2027) return `${name}o`;
  return name;
}

export function Glyph27({ icon, size, color, strokeWidth }: { icon: Icon27; size: number; color: string; strokeWidth?: number }) {
  // A glyph can be filled, stroked or both (heartf, bookmarkf); an element's own `fill` wins (home-f, users-f).
  const stroke =
    icon.w != null
      ? { stroke: color, strokeWidth: strokeWidth ?? icon.w, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
      : null;
  const glyphFill = icon.f ? color : 'none';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {icon.e.map(([tag, a], i) => {
        const paint = {
          ...stroke,
          fill: a.fill === 'none' ? 'none' : a.fill ? color : glyphFill,
          fillRule: a.fillRule as 'evenodd' | 'nonzero' | undefined,
        };
        if (tag === 'circle') return <Circle key={i} {...paint} cx={a.cx} cy={a.cy} r={a.r} />;
        if (tag === 'rect') return <Rect key={i} {...paint} x={a.x} y={a.y} width={a.width} height={a.height} rx={a.rx} ry={a.ry} />;
        return <Path key={i} {...paint} d={a.d} />;
      })}
    </Svg>
  );
}

export function Icon({ name, size = 20, color = colors.ink, filled, strokeWidth }: IconProps) {
  const c = resolveColor(color);
  // `verified` is the avatar mark (.vb); `filled={false}` gives the outline badge drawn inline (i-verified)
  if (name === 'verified' && filled !== false) return <VerifiedIcon size={size} color={c} />;
  const g27 = (icons2027 as Record<string, Icon27>)[glyphName(name, filled)];
  if (g27) return <Glyph27 icon={g27} size={size} color={c} strokeWidth={strokeWidth} />;
  const Lucide = iconComponents[name as IconKey];
  if (Lucide) {
    return (
      <Lucide
        size={size}
        color={c}
        strokeWidth={strokeWidth ?? 1.7}
        fill={(filled ?? FILLED.has(name)) ? c : 'none'}
        absoluteStrokeWidth={false}
      />
    );
  }
  return <Feather name={name as FeatherName} size={size} color={c} />;
}

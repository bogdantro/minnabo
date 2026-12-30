import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, shadow, sizes, text } from '@/theme/theme';
import { Icon, type IconName } from './Icon';

/**
 * `.xpill` colour variants (final 2027): `lime`, `green`, `warn`, `red`, `sand`, `ink`, `blue`, `white`.
 * Earlier names still work: accent = lime, ok = green, danger = red, neutral = sand, dark = ink, line = white;
 * `need` = lime tint, `offer` = blue tint.
 */
export type PillTone =
  | 'lime' | 'green' | 'warn' | 'red' | 'sand' | 'ink' | 'blue' | 'white'
  | 'need' | 'offer' | 'neutral' | 'line' | 'dark' | 'ok' | 'danger' | 'accent';

export type PillProps = {
  label: string;
  tone?: PillTone;
  /** sm = 20 px (collage / dense cards), md = 24 (`.xpill`), lg = 32. */
  size?: 'sm' | 'md' | 'lg';
  /** A badge on a photo: capped at 1.2× text size so it never outgrows the photo (change log round 12). */
  onPhoto?: boolean;
  /** Leading status dot (need/offer tones get a white ring). */
  dot?: boolean;
  /** Override the dot colour (e.g. lime dot on the dark "Nytt tilbud" pill). */
  dotColor?: string;
  icon?: IconName;
  /** Passed to Icon: `false` draws the outline version (e.g. the green «Vipps» pill's outline tick). */
  iconFilled?: boolean;
  /** Custom leading element (e.g. a brand mark). */
  leading?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

type Look = { bg: string; fg: string; shadow?: boolean; dot: string };
const LIME: Look = { bg: colors.lime, fg: colors.ink, dot: colors.ink };
const GREEN: Look = { bg: colors.okT, fg: colors.ok, dot: colors.ok };
const RED: Look = { bg: colors.dangerT, fg: colors.danger, dot: colors.danger };
const SAND: Look = { bg: colors.sand, fg: colors.ink2, dot: colors.ink2 };
const INK: Look = { bg: colors.ink, fg: colors.white, dot: colors.lime };
const WHITE: Look = { bg: colors.white, fg: colors.ink, dot: colors.ink2 };

const TONES: Record<PillTone, Look> = {
  lime: LIME,
  green: GREEN,
  warn: { bg: colors.warnT, fg: colors.warn, dot: colors.warn },
  red: RED,
  sand: SAND,
  ink: INK,
  blue: { bg: colors.blueT, fg: colors.blue, dot: colors.blue },
  white: WHITE,
  need: { bg: colors.limeT, fg: colors.limeD, dot: colors.limeD },
  offer: { bg: colors.blueT, fg: colors.blue, dot: colors.blue },
  neutral: SAND,
  line: WHITE,
  dark: INK,
  ok: GREEN,
  danger: RED,
  accent: LIME,
};

/** `.xpill` (final 2027) – 24 high, radius 12, Figtree 600 12, icon 13; never wraps. */
export function Pill({ label, tone = 'neutral', size = 'md', onPhoto, dot, dotColor, icon, iconFilled, leading, style, testID }: PillProps) {
  const t = TONES[tone];
  const lg = size === 'lg';
  const sm = size === 'sm';
  return (
    <View
      testID={testID}
      style={[
        styles.base,
        { backgroundColor: t.bg, minHeight: lg ? 32 : sm ? 20 : sizes.pill, paddingHorizontal: lg ? 13 : sm ? 8 : 9, borderRadius: lg ? 16 : sm ? 10 : 12 },
        t.shadow ? shadow.sh1 : null,
        style,
      ]}
    >
      {dot ? (
        <View
          style={[
            styles.dot,
            { backgroundColor: dotColor ?? t.dot },
          ]}
        />
      ) : null}
      {leading}
      {icon ? <Icon name={icon} size={13} color={t.fg} filled={iconFilled} /> : null}
      <Text numberOfLines={1} maxFontSizeMultiplier={onPhoto ? 1.2 : undefined} style={[lg ? text.pillLg : text.pill, sm && styles.smText, { color: t.fg }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    flexShrink: 0,
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  // lineHeight above the font size: at 10.5 the ring on «Å» was cut off («Apent oppdrag», 2026-11-17)
  smText: { fontSize: 10.5, lineHeight: 14 },
});

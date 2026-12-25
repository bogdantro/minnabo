import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, shadow, sizes, text } from '@/theme/theme';
import { Icon, type IconName } from './Icon';

/** mn27.css `.pill.*`. `neutral` = fill, `line` = white with sh-1, `dark` = ink, `accent` = lime. */
export type PillTone = 'need' | 'offer' | 'neutral' | 'line' | 'dark' | 'warn' | 'ok' | 'danger' | 'accent';

export type PillProps = {
  label: string;
  tone?: PillTone;
  /** sm = 20 px (collage / dense cards), md = 26, lg = 32. */
  size?: 'sm' | 'md' | 'lg';
  /** Leading status dot (need/offer tones get a white ring). */
  dot?: boolean;
  /** Override the dot colour (e.g. lime dot on the dark "Nytt tilbud" pill). */
  dotColor?: string;
  icon?: IconName;
  /** Custom leading element (e.g. a brand mark). */
  leading?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const TONES: Record<PillTone, { bg: string; fg: string; shadow?: boolean; dot: string }> = {
  need: { bg: colors.limeT, fg: colors.limeD, dot: colors.tagNeed },
  offer: { bg: colors.blueT, fg: colors.blueD, dot: colors.blue },
  neutral: { bg: colors.fill, fg: colors.ink2, dot: colors.soft },
  line: { bg: colors.white, fg: colors.ink, shadow: true, dot: colors.soft },
  dark: { bg: colors.ink, fg: colors.white, dot: colors.lime },
  warn: { bg: colors.warnT, fg: colors.warn, dot: colors.tagWarn },
  ok: { bg: colors.okT, fg: colors.ok, dot: colors.ok },
  danger: { bg: colors.dangerT, fg: colors.danger, dot: colors.red },
  accent: { bg: colors.lime, fg: colors.ink, dot: colors.ink },
};

/** `.pill` (design 2027) – 26 px, radius 13, 12.5/600; at most one per card. See docs/COMPONENTS.md › Pills. */
export function Pill({ label, tone = 'neutral', size = 'md', dot, dotColor, icon, leading, style, testID }: PillProps) {
  const t = TONES[tone];
  const lg = size === 'lg';
  const sm = size === 'sm';
  return (
    <View
      testID={testID}
      style={[
        styles.base,
        { backgroundColor: t.bg, height: lg ? 32 : sm ? 20 : sizes.pill, paddingHorizontal: lg ? 13 : sm ? 8 : 10 },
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
      {icon ? <Icon name={icon} size={14} color={t.fg} /> : null}
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[lg ? text.pillLg : text.pill, sm && styles.smText, { color: t.fg }]}>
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
    borderRadius: 13,
    alignSelf: 'flex-start',
    flexShrink: 0,
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  // lineHeight above the font size: at 10.5 the ring on «Å» was cut off («Apent oppdrag», 2026-11-17)
  smText: { fontSize: 10.5, lineHeight: 14 },
});

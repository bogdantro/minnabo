import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, shadow } from '@/theme/theme';
import { PressableScale } from './PressableScale';

export type CardProps = {
  children: ReactNode;
  onPress?: () => void;
  /** @deprecated every white card is outlined now (`.xcard`); kept so old call sites compile. */
  flat?: boolean;
  /**
   * `white` = `.xcard` (white, 1 px #E3E3E7 ring) · `warm` = `.xcard.warm` (warm fill, sand ring) ·
   * `fill` = line2, no ring · `dark` = ink, white text (at most one per screen).
   */
  tone?: 'white' | 'warm' | 'fill' | 'dark';
  /** Floating card: the soft `--sh` shadow instead of the ring. */
  lift?: boolean;
  /** `hero` = radius 24 (hero/feature cards); default 20. */
  size?: 'default' | 'hero';
  /** `.card.pad` – 18 px padding. */
  pad?: boolean;
  /** @deprecated use `pad` */
  padded?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** `.xcard` (final 2027) – white, radius 20, a 1 px #E3E3E7 ring (no shadow on the white page). */
export function Card({ children, onPress, tone = 'white', lift = false, size = 'default', pad, padded, accessibilityLabel, testID, style }: CardProps) {
  const padding = pad ?? padded ?? false;
  const depth = tone === 'white' ? (lift ? shadow.sh : shadow.ringCard) : tone === 'warm' ? shadow.ringWarm : null;
  const s = [
    styles.base,
    size === 'hero' && styles.hero,
    tone === 'warm' && styles.warm,
    tone === 'fill' && styles.fill,
    tone === 'dark' && styles.dark,
    depth,
    padding ? styles.pad : null,
    style,
  ];
  if (onPress) {
    return (
      <PressableScale
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        scaleTo={0.985}
        style={s}
      >
        {children}
      </PressableScale>
    );
  }
  return (
    <View testID={testID} style={s}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: colors.card, borderRadius: radius.card },
  hero: { borderRadius: radius.hero },
  warm: { backgroundColor: colors.warm },
  fill: { backgroundColor: colors.fill },
  dark: { backgroundColor: colors.ink },
  pad: { padding: 18 },
});

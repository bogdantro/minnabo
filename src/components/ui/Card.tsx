import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, shadow } from '@/theme/theme';
import { PressableScale } from './PressableScale';

export type CardProps = {
  children: ReactNode;
  onPress?: () => void;
  /** `.card.flat` – no shadow, 1px line border. */
  flat?: boolean;
  /** `.card.fill` (neutral, no shadow) or `.card.dark` (ink, white text – at most one per screen). */
  tone?: 'white' | 'fill' | 'dark';
  /** `.card.lift` – the stronger sh-2 shadow (floating cards). */
  lift?: boolean;
  /** `.card.pad` – 18 px padding. */
  pad?: boolean;
  /** @deprecated use `pad` */
  padded?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** `.card` (design 2027) – white, radius 22, sh-1. */
export function Card({ children, onPress, flat = false, tone = 'white', lift = false, pad, padded, accessibilityLabel, testID, style }: CardProps) {
  const padding = pad ?? padded ?? false;
  const depth = tone !== 'white' ? null : flat ? styles.flat : lift ? shadow.sh2 : shadow.sh1;
  const s = [styles.base, tone === 'fill' && styles.fill, tone === 'dark' && styles.dark, depth, padding ? styles.pad : null, style];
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
  flat: { borderWidth: 1, borderColor: colors.line },
  fill: { backgroundColor: colors.fill },
  dark: { backgroundColor: colors.ink },
  pad: { padding: 18 },
});

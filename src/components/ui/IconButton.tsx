import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { colors, shadow, sizes, text } from '@/theme/theme';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';

/**
 * `.ib` (design 2027): `default` = `.ib.card` (white circle, soft shadow), `ghost` = bare `.ib`,
 * `fill` = `.ib.fill`, `dark` = `.ib.dark`, `glass` = white over photos.
 */
export type IconButtonVariant = 'default' | 'card' | 'fill' | 'dark' | 'glass' | 'ghost';

export type IconButtonProps = {
  icon: IconName;
  /** Required: icon-only buttons must have a Norwegian label. */
  accessibilityLabel: string;
  onPress?: () => void;
  variant?: IconButtonVariant;
  /** Red unread dot (bell). */
  dot?: boolean;
  /** Red count badge (`.cnt`), e.g. unread messages. Hidden at 0. */
  count?: number;
  dotTestID?: string;
  iconSize?: number;
  /** Override the icon colour (e.g. red heart when saved). */
  iconColor?: string;
  /** Solid icon (filled heart). */
  iconFilled?: boolean;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** `.ib` – 44 circle, icon centred. Press scales to 92 %. */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'default',
  dot = false,
  count = 0,
  dotTestID,
  iconSize = 22,
  iconColor,
  iconFilled,
  disabled,
  testID,
  style,
}: IconButtonProps) {
  const fg = variant === 'dark' ? colors.white : colors.ink;
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      disabled={disabled}
      scaleTo={0.92}
      style={[styles.base, styles[variant], style]}
    >
      {variant === 'glass' ? (
        <BlurView intensity={24} tint="light" style={[StyleSheet.absoluteFill, styles.round]} />
      ) : null}
      {/* Positioned wrapper so the icon paints above the absolute blur layer (web stacking). */}
      <View style={styles.iconLayer}>
        <Icon name={icon} size={iconSize} color={iconColor ?? fg} filled={iconFilled} />
      </View>
      {dot ? <View style={styles.dot} testID={dotTestID} /> : null}
      {count > 0 ? (
        <View style={styles.cnt}>
          <Text style={text.count}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: sizes.iconButton / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  round: { borderRadius: sizes.iconButton / 2, overflow: 'hidden' },
  iconLayer: { position: 'relative', zIndex: 1 },
  default: { backgroundColor: colors.white, ...shadow.sh1 },
  card: { backgroundColor: colors.white, ...shadow.sh1 },
  fill: { backgroundColor: colors.fill },
  dark: { backgroundColor: colors.ink },
  glass: { backgroundColor: colors.glassLight, overflow: 'hidden' },
  ghost: { backgroundColor: 'transparent' },
  dot: {
    position: 'absolute',
    top: 10,
    right: 11,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.red,
    ...shadow.whiteRing2,
  },
  cnt: {
    position: 'absolute',
    top: 3,
    right: 1,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.whiteRing2,
  },
});

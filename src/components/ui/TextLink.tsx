import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { colors, sizes, text } from '@/theme/theme';
import { Icon, type IconName } from './Icon';

export type TextLinkProps = {
  label: string;
  onPress: () => void;
  /** Trailing icon, 16 px. Defaults to the arrow; pass `null` for none. */
  icon?: IconName | null;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** `.lnk` (final 2027) – ink, underlined, 600; min height 44; optional trailing arrow. */
export function TextLink({ label, onPress, icon = 'arrow', accessibilityLabel, testID, style }: TextLinkProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.base, pressed && styles.pressed, style]}
    >
      {/* shrink so a long link wraps inside its container instead of running past the edge */}
      <Text style={[text.link, styles.label]}>
        {label}
      </Text>
      {icon ? <Icon name={icon} size={16} color={colors.ink} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: sizes.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  pressed: { opacity: 0.6 },
  label: { flexShrink: 1 },
});

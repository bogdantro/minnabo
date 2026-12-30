import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { CHIP_HIT_SLOP, colors, fonts, radius, screenPadding, shadow, sizes, text, type CategoryId } from '@/theme/theme';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { haptics } from '@/lib/haptics';

export type ChipProps = {
  label: string;
  onPress?: () => void;
  /** Hold to act (e.g. remove a saved quick reply). The chip itself takes the touch, so a wrapper can't. */
  onLongPress?: () => void;
  accessibilityHint?: string;
  selected?: boolean;
  /** Category chip: the category's 16 px icon before the label (2027 chips are never coloured). */
  category?: CategoryId;
  /** Leading 16 px icon. */
  icon?: IconName;
  size?: 'md' | 'sm';
  /** @deprecated 2027 has one selected look (ink); kept so old call sites compile. */
  tone?: 'ink' | 'lime' | 'cyan';
  /** `.xchip .n` – a count after the label (600, 60 % opacity), e.g. «Venter 2». */
  count?: number;
  /** Trailing element, e.g. an X. */
  trailing?: ReactNode;
  accessibilityLabel?: string;
  /** `radio` inside a `radiogroup` (one choice, e.g. Varsler › Vis); default `button`. */
  role?: 'button' | 'radio';
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Extra tap area: at most 3 pt per side, so two chips 8 pt apart never share a tap (change log › tap areas). */
const HIT = { top: CHIP_HIT_SLOP, bottom: CHIP_HIT_SLOP, left: CHIP_HIT_SLOP, right: CHIP_HIT_SLOP };

/**
 * `.xchip` (final 2027) – 38 high, radius 19, white with a 1 px #CFD1D8 ring, Figtree 500 14; selected = ink fill,
 * white text, no ring. `sm` = 32 / 13 px. Never wraps. Press scales to 95 %.
 */
export function Chip({
  label,
  onPress,
  onLongPress,
  accessibilityHint,
  selected = false,
  category,
  icon,
  size = 'md',
  tone = 'ink',
  count,
  trailing,
  accessibilityLabel,
  role = 'button',
  testID,
  style,
}: ChipProps) {
  const lead = category ?? icon;
  const sm = size === 'sm';
  const bg = selected ? colors.ink : colors.white;
  const fg = selected ? colors.white : colors.ink;
  void tone;

  return (
    <PressableScale
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? (count != null ? `${label}, ${count}` : label)}
      hitSlop={HIT}
      accessibilityHint={accessibilityHint}
      accessibilityState={role === 'radio' ? { checked: selected } : { selected }}
      onLongPress={onLongPress}
      onPress={
        onPress
          ? () => {
              haptics.select();
              onPress();
            }
          : undefined
      }
      scaleTo={0.95}
      style={[
        styles.base,
        {
          minHeight: sm ? sizes.chipSm : sizes.chip,
          paddingHorizontal: sm ? 13 : 15,
          backgroundColor: bg,
        },
        selected ? null : shadow.ringChip,
        style,
      ]}
    >
      {lead ? <Icon name={lead as IconName} size={16} color={fg} /> : null}
      <Text numberOfLines={1} style={[sm ? styles.smText : text.chip, { color: fg }]}>
        {label}
        {count != null ? <Text style={styles.count}>{` ${count}`}</Text> : null}
      </Text>
      {trailing != null ? <View style={styles.trailing}>{trailing}</View> : null}
    </PressableScale>
  );
}

/** `.chips` – horizontal chip scroller with the 20 px screen gutter. */
export function ChipRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.row, style]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Pills default to alignSelf flex-start; keep trailing counts centred in the chip.
  trailing: { alignSelf: 'center', justifyContent: 'center' },
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: radius.pill,
    flexShrink: 0,
  },
  smText: { ...text.chip, fontSize: 13, lineHeight: 13 },
  count: { fontFamily: fonts.bodySemi, opacity: 0.6 },
  row: { gap: 8, paddingHorizontal: screenPadding, paddingTop: 2, paddingBottom: 6 },
});

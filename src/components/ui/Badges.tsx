import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import nb from '@/i18n/nb';
import { colors, text } from '@/theme/theme';
import { Icon, VerifiedIcon } from './Icon';
import { plural } from '@/i18n/plural';

export { VerifiedIcon };

/** «✓ Møter alltid opp» – a small green line next to a helper's name (see domain/reliability). */
export function ReliableLine({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.reliable, style]} accessibilityLabel={nb.reliability.alwaysA11y} testID="reliable-badge">
      <Icon name="check" size={13} color={colors.ok} />
      <Text style={styles.reliableText} numberOfLines={1}>
        {nb.reliability.always}
      </Text>
    </View>
  );
}

/** `.badge` – red unread counter (20 high, 11/700). Position it yourself (absolute) on the host. */
export function CountBadge({ count, style }: { count: number; style?: StyleProp<ViewStyle> }) {
  if (count <= 0) return null;
  return (
    <View style={[styles.count, style]} accessibilityElementsHidden importantForAccessibility="no">
      <Text style={text.count} maxFontSizeMultiplier={1.2}>
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
}

export type VerifiedBadgeProps = {
  label?: string;
  size?: 14 | 16;
  /** Opens the "Hva ble sjekket?" sheet. */
  onPress?: () => void;
};

/** `.vchk` + label – ink badge with a lime tick, then the text in ink (design 2027). */
export function VerifiedBadge({ label = nb.badge.verified, size = 16, onPress }: VerifiedBadgeProps) {
  const content = (
    <>
      <VerifiedIcon size={size} />
      <Text style={[text.verified, { color: colors.ink }]}>{label}</Text>
    </>
  );
  if (!onPress) {
    return <View style={styles.vbadge}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. Se hva som ble sjekket`}
      hitSlop={12}
      onPress={onPress}
      style={styles.vbadge}
    >
      {content}
    </Pressable>
  );
}

/** `.stars` – filled star + rating, optional "(32)" count. */
export function Stars({ rating, count, style }: { rating: number; count?: number; style?: StyleProp<ViewStyle> }) {
  const value = rating.toFixed(1).replace('.', ',');
  return (
    <View
      style={[styles.stars, style]}
      accessible
      accessibilityLabel={`${value} av 5 stjerner${count != null ? `, ${plural(count, 'vurdering', 'vurderinger')}` : ''}`}
    >
      <Icon name="star" size={14} color={colors.ink} />
      <Text style={text.stars}>
        {value}
        {count != null ? <Text style={styles.starsCount}> ({count})</Text> : null}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  reliable: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reliableText: { ...text.tag, color: colors.ok },
  count: {
    minWidth: 20,
    minHeight: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vbadge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  starsCount: { color: colors.mute, fontFamily: text.body.fontFamily },
});

export type StatusTagTone = 'need' | 'offer' | 'urgent' | 'ok' | 'warn' | 'plain';

const TAG_DOT: Record<StatusTagTone, string> = {
  need: colors.tagNeed,
  offer: colors.blue,
  urgent: colors.red,
  ok: colors.ok,
  warn: colors.tagWarn,
  plain: colors.soft,
};

/** `.tag` – quiet status: 7 px dot + 13/500 mute text («Trenger hjelp», «Tilbyr hjelp», «Haster»). */
export function StatusTag({ label, tone = 'plain', onDark = false, style, testID }: {
  label: string;
  tone?: StatusTagTone;
  /** On an ink card: lighter text, warmer red dot (`.fc.dark .tag`). */
  onDark?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const dot = onDark && tone === 'urgent' ? colors.urgentOnInk : TAG_DOT[tone];
  const fg = onDark ? colors.onInk86 : tone === 'urgent' ? colors.danger : colors.mute;
  return (
    <View style={[tagStyles.tag, style]} testID={testID}>
      <View style={[tagStyles.dot, { backgroundColor: dot }]} />
      <Text style={[text.tag, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const tagStyles = StyleSheet.create({
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
});

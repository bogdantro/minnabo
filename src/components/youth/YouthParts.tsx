/**
 * Small pieces shared by the youth screens (final 2027, group G14): the blue «Ungdomskonto» badge and the
 * «Låst til 18» sheet (`<!--@UNGLOCK-->` in the design pack). What a youth account may do is decided on the
 * backend (0038, 0094); these only tell the youth about it.
 */
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import nb from '@/i18n/nb';
import { colors, fonts, radius } from '@/theme/theme';
import { Button, Icon, OptionRow, Sheet } from '@/components/ui';

const t = nb.xUng;

/** `.uh-badge` – blue-t pill with a shield, «Ungdomskonto». */
export function YouthBadge({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.badge, style]}>
      <Icon name="shield" size={13} color={colors.blue} />
      <Text style={styles.badgeText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {t.badge}
      </Text>
    </View>
  );
}

/** «Låst til 18»: what opens by itself on the 18th birthday. An information sheet, so it has the ✕. */
export function YouthLockSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={t.lock.title} testID="youth-lock-sheet">
      <Text style={styles.lockBody}>{t.lock.body}</Text>
      {t.lock.rows.map((r, i) => (
        <OptionRow key={r} icon="lock" title={r} last={i === t.lock.rows.length - 1} />
      ))}
      <Button label={t.ok} onPress={onClose} style={styles.ok} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // `.uh-badge`: 26 high, 0 10, radius 13, blue-t, 700 12
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    minHeight: 26,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    backgroundColor: colors.blueT,
  },
  badgeText: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.blue },
  lockBody: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute, marginBottom: 8 },
  ok: { marginTop: 14 },
});

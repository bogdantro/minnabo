/**
 * «Hvem ser innlegget?» – the dropdown under the audience chip in both writing sheets (Fellesskap and
 * Oppslagstavla): a floating card with a caption, and each choice with an icon, who sees it and a radio.
 * It floats over the form, so put it in a wrapper with `zIndex` right after the row with the chip.
 */
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, radius, shadow } from '@/theme/theme';
import { Icon, type IconName } from '@/components/ui';
import { haptics } from '@/lib/haptics';

export type AudienceChoice = { key: string; label: string; sub: string; icon: IconName };

export function AudienceMenu({
  caption,
  choices,
  value,
  onPick,
  style,
  testID,
}: {
  caption: string;
  choices: AudienceChoice[];
  value: string;
  onPick: (key: string) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View style={[styles.menu, style]} accessibilityRole="radiogroup" accessibilityLabel={caption} testID={testID}>
      <Text style={styles.cap}>{caption}</Text>
      {choices.map((o) => {
        const on = value === o.key;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.label}
            accessibilityHint={o.sub}
            onPress={() => {
              haptics.select();
              onPick(o.key);
            }}
            style={({ pressed }) => [styles.row, on && styles.rowSel, pressed && styles.rowPressed]}
          >
            <View style={[styles.tile, on && styles.tileOn]}>
              <Icon name={o.icon} size={18} color={on ? colors.limeDeep : colors.ink2} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.label} numberOfLines={1}>
                {o.label}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {o.sub}
              </Text>
            </View>
            <View style={[styles.radio, on && styles.radioOn]}>{on ? <Icon name="check" size={12} color={colors.white} /> : null}</View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  menu: {
    position: 'absolute',
    top: '100%',
    left: 56,
    right: 0,
    marginTop: 8,
    padding: 6,
    gap: 2,
    borderRadius: radius.m,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    ...shadow.large,
  },
  cap: { paddingHorizontal: 10, paddingTop: 6, paddingBottom: 4, fontFamily: fonts.bodySemi, fontSize: 12, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.mute },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.s },
  rowSel: { backgroundColor: colors.bg },
  rowPressed: { backgroundColor: colors.line2 },
  tile: { width: 36, height: 36, borderRadius: radius.s, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.line2 },
  tileOn: { backgroundColor: colors.limeTint },
  label: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 19, color: colors.ink },
  sub: { marginTop: 1, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16, color: colors.mute },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.ringIb, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.ink, backgroundColor: colors.ink },
});

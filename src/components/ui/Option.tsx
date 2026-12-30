import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, text } from '@/theme/theme';
import { Icon, type IconName } from './Icon';
import { Radio } from './Controls';

export type OptionRowProps = {
  title: string;
  /** Small mute line under the title. */
  sub?: string;
  /** 20 px icon in the 40 px warm tile. */
  icon?: IconName;
  /** Anything in place of the icon tile (e.g. initials on a coloured tile). */
  leading?: ReactNode;
  /** Without it the row is plain information (`div.xopt`, e.g. the «Låst til 18» list), not a button. */
  onPress?: () => void;
  /** Single choice: shows the radio on the right and reads out as a radio. */
  selected?: boolean;
  /** Anything else on the right (e.g. a decorative `Toggle`). */
  right?: ReactNode;
  /** Red title and tile (`.xopt.dng`, «Slett», «Blokker»). */
  danger?: boolean;
  /** The last row in a sheet has no divider. */
  last?: boolean;
  /** Red icon tile with an ink title (Trygghetssenter «Nødnumre» 112 / 113). `danger` also turns the title red. */
  iconDanger?: boolean;
  accessibilityLabel?: string;
  testID?: string;
};

/**
 * `.xopt` (final 2027) – a sheet option row: 40 px warm icon tile (radius 12), title 15.5/600, sub 13.5 mute,
 * line2 divider, radio or a control on the right. Tall enough (≥ 48 pt) to need no extra hit area.
 */
export function OptionRow({ title, sub, icon, leading, onPress, selected, right, danger = false, last = false, iconDanger = false, accessibilityLabel, testID }: OptionRowProps) {
  const radio = selected != null;
  const content = (
    <>
      {leading ?? (icon ? (
        <View style={[styles.ic, (danger || iconDanger) && styles.icDanger]}>
          <Icon name={icon} size={20} color={danger || iconDanger ? colors.danger : colors.ink} />
        </View>
      ) : null)}
      <View style={styles.tx}>
        <Text style={[text.optTitle, danger && styles.danger]}>{title}</Text>
        {sub ? <Text style={[text.optSub, styles.sub]}>{sub}</Text> : null}
      </View>
      {right}
      {radio ? <Radio selected={!!selected} /> : null}
    </>
  );
  if (!onPress) {
    return (
      <View testID={testID} style={[styles.row, !last && styles.divider]} accessible accessibilityLabel={accessibilityLabel ?? (sub ? `${title}, ${sub}` : title)}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole={radio ? 'radio' : 'button'}
      accessibilityState={radio ? { checked: selected } : undefined}
      accessibilityLabel={accessibilityLabel ?? (sub ? `${title}, ${sub}` : title)}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !last && styles.divider, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // `.xopt`: padding 15 2, gap 14
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, paddingHorizontal: 2 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  pressed: { backgroundColor: colors.pressTint },
  ic: { width: sizes.optIcon, height: sizes.optIcon, borderRadius: radius.rowIcon, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  icDanger: { backgroundColor: colors.dangerT },
  tx: { flex: 1, minWidth: 0 },
  sub: { marginTop: 2 },
  danger: { color: colors.danger },
});

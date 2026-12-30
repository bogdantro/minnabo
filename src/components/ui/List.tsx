import { Children, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, radius, shadow, sizes, text } from '@/theme/theme';
import { Icon, type IconName } from './Icon';

/**
 * A group of rows. `white` (default) = an outlined `.xcard` (radius 20, #E3E3E7 ring); `flat` = `.xsetg`, the
 * settings list: full width, a line2 hairline on top, no card; `page` = line2 fill (a group inside a sheet).
 * Rows are split by a full-width line2 hairline.
 */
export function ListGroup({
  children,
  tone = 'white',
  style,
}: {
  children: ReactNode;
  tone?: 'white' | 'flat' | 'page';
  style?: StyleProp<ViewStyle>;
}) {
  const rows = Children.toArray(children).filter(isValidElement);
  const look = tone === 'page' ? styles.groupPage : tone === 'flat' ? styles.groupFlat : shadow.ringCard;
  return (
    <View style={[styles.group, look, style]}>
      {rows.map((row, i) => (
        <View key={row.key ?? i}>
          {i > 0 ? <View style={styles.divider} /> : null}
          {row}
        </View>
      ))}
    </View>
  );
}

export type ListRowProps = {
  title: string;
  subtitle?: string;
  /** Leading icon: bare 21 px ink glyph (`.r > .i`). */
  icon?: IconName;
  /** Show the icon in a neutral 40 px tile (`.th.s40`) instead of bare. */
  tile?: boolean;
  /** @deprecated 2027 icons are ink; kept for call sites not yet re-skinned (still applied). */
  iconColor?: string;
  /** @deprecated 2027 tiles are never coloured; passing it only switches the neutral tile on. */
  iconBg?: string;
  /** Muted value on the right (`.rv`, e.g. «Bokmål»). */
  value?: string;
  /** Custom leading element instead of the icon tile (e.g. an Avatar). */
  leading?: ReactNode;
  /** Right side: badge, toggle, value. Chevron is shown when `onPress` is set and `chevron` isn't false. */
  right?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  /** Red title (Logg ut, Slett konto). */
  danger?: boolean;
  accessibilityLabel?: string;
  testID?: string;
};

/** `.xset` (final 2027) – ≥ 56 px row: 36 px warm icon tile (or a bare icon), title 15.5/500, sub 13, value, chevron 16. */
export function ListRow({
  title,
  subtitle,
  icon,
  tile,
  iconColor,
  iconBg,
  value,
  leading,
  right,
  chevron,
  onPress,
  danger = false,
  accessibilityLabel,
  testID,
}: ListRowProps) {
  const showChevron = chevron ?? !!onPress;
  const content = (
    <>
      {leading ??
        (icon ? (
          tile || iconBg ? (
            <View style={[styles.ri, danger && styles.riDanger]}>
              <Icon name={icon} size={18} color={iconColor ?? (danger ? colors.danger : colors.ink)} />
            </View>
          ) : (
            <Icon name={icon} size={21} color={iconColor ?? (danger ? colors.danger : colors.ink)} />
          )
        ) : null)}
      <View style={styles.rt}>
        <Text style={[text.rowTitle, danger && { color: colors.danger }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? <Text style={[text.rowSub, styles.sub]}>{subtitle}</Text> : null}
      </View>
      {value ? <Text style={styles.rv} numberOfLines={1}>{value}</Text> : null}
      {right}
      {showChevron ? <Icon name="right" size={16} color={colors.mute} /> : null}
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.row} testID={testID}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${title}, ${subtitle}` : title)}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

/** `.kv` – label left (mute), bold value right, line2 divider. */
/** A value longer than this goes under its label, left-aligned and in normal weight: a description set
 *  right-aligned in bold over five lines was hard to read (Avtalesammendrag, 2026-11-17). */
const KV_STACK_AT = 40;

export function KeyValueRow({ label, value, last = false }: { label: string; value: ReactNode; last?: boolean }) {
  const stacked = typeof value === 'string' && value.length > KV_STACK_AT;
  return (
    <View style={[styles.kv, stacked && styles.kvStacked, last && styles.kvLast]}>
      {/* the label never shrinks; a long value wraps right-aligned instead (change log round 12) */}
      <Text style={[text.kvLabel, styles.kvLabel]}>{label}</Text>
      {stacked ? (
        <Text style={[text.body, styles.kvLong]}>{value}</Text>
      ) : typeof value === 'string' ? (
        <Text style={[text.kvValue, styles.kvValue]}>{value}</Text>
      ) : (
        value
      )}
    </View>
  );
}

/** `.stat` – KPI tile: display value + small label. */
export function StatTile({ value, label, style }: { value: string; label: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.stat, shadow.ringCard, style]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={text.stat}>{value}</Text>
      <Text style={text.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { backgroundColor: colors.card, borderRadius: radius.card, overflow: 'hidden' },
  groupPage: { backgroundColor: colors.line2, borderRadius: radius.sheetGroup },
  groupFlat: { borderRadius: 0, borderTopWidth: 1, borderTopColor: colors.line2 },
  divider: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: colors.line2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
    minHeight: sizes.rowMin,
  },
  pressed: { backgroundColor: colors.pressTint },
  // `.xset .ic` – 36, radius 10, warm
  ri: {
    width: sizes.setIcon,
    height: sizes.setIcon,
    borderRadius: 10,
    backgroundColor: colors.warm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rt: { flex: 1, minWidth: 0 },
  sub: { marginTop: 2 },
  riDanger: { backgroundColor: colors.dangerT },
  rv: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.mute },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line2,
  },
  kvLast: { borderBottomWidth: 0 },
  kvLabel: { flexShrink: 0 },
  kvValue: { textAlign: 'right', flexShrink: 1 },
  kvStacked: { flexDirection: 'column', justifyContent: 'flex-start', gap: 4 },
  kvLong: { fontSize: 15, lineHeight: 21 },
  stat: {
    flex: 1,
    padding: 16,
    borderRadius: radius.fact,
    backgroundColor: colors.card,
    gap: 4,
  },
});

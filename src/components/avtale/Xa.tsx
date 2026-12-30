import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { HEADING_2 } from '@/lib/a11yLevel';
import { formatTime, shortDate } from '@/lib/datetime';
import { colors, radius, shadow, text } from '@/theme/theme';
import { Checkbox, ErrorText, Icon, Shake, type IconName } from '@/components/ui';

/**
 * Small building blocks shared by the final 2027 «Tilbud og avtale» screens (group G7):
 * `.xd-facts`, `.xd-sec`, `.xrow` and the payment tick panel (`.td-chk`) from design/final-2027/source.
 */

const DAY_MS = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** 0 = today, 1 = tomorrow, -1 = yesterday … (calendar days, not 24-hour blocks). */
export function dayOffset(iso: string, now: Date = new Date()): number {
  return Math.round((startOfDay(new Date(iso)) - startOfDay(now)) / DAY_MS);
}

/** «I dag 07:12», «I går 21:10», «Søn 27. des 21:10». `lower` for the middle of a line («Sendt i går 21:10»). */
export function dayStamp(iso: string, now: Date = new Date(), lower = false): string {
  const off = dayOffset(iso, now);
  const day = off === 0 ? nb.xa.today : off === -1 ? nb.xa.yesterday : shortDate(iso);
  const s = nb.xa.stamp(day, formatTime(iso));
  return lower ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

/** «Søn 27. des kl. 09:00» (copy standard: weekday, date, kl. HH:MM). `lower` for mid-line use. */
export function dayAt(iso: string, lower = false): string {
  const s = nb.xa.dayAt(shortDate(iso), formatTime(iso));
  return lower ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

/** «Jonas» from «Jonas Lie». */
export const firstName = (name?: string) => (name ?? '').split(' ')[0];

/** «4,9» from an average rating. */
export const ratingText = (avg: number) => avg.toFixed(1).replace('.', ',');

// ------------------------------------------------------------------
// `.xd-facts` – icon, bold line, quiet line
// ------------------------------------------------------------------

export type Fact = { icon: IconName; title: string; sub?: string };

export function Facts({ items, line = true, style }: { items: Fact[]; line?: boolean; style?: StyleProp<ViewStyle> }) {
  if (!items.length) return null;
  return (
    <View style={[styles.facts, line && styles.lineB, style]}>
      {items.map((f) => (
        <View key={`${f.icon}-${f.title}`} style={styles.fact} accessible accessibilityLabel={f.sub ? `${f.title}, ${f.sub}` : f.title}>
          <Icon name={f.icon} size={22} color={colors.ink} />
          <View style={styles.flex}>
            <Text style={text.xaFactB}>{f.title}</Text>
            {f.sub ? <Text style={[text.xaFactSmall, styles.mt2]}>{f.sub}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

// ------------------------------------------------------------------
// `.xd-sec` – a section with a Bricolage level-2 heading (the top bar is the screen's level-1 header)
// ------------------------------------------------------------------

export function Sec({ title, right, children, line = true, style }: { title?: string; right?: ReactNode; children: ReactNode; line?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.sec, line && styles.lineB, style]}>
      {title ? (
        <View style={styles.secHead}>
          <Text style={[text.sectionTitle, styles.flex]} {...HEADING_2}>
            {title}
          </Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

// ------------------------------------------------------------------
// `.xrow` – icon, title, quiet line, chevron; the whole row is the button
// ------------------------------------------------------------------

export function Row({
  icon,
  title,
  sub,
  onPress,
  line = true,
  padded = true,
  testID,
}: {
  icon: IconName;
  title: string;
  sub?: string;
  onPress: () => void;
  line?: boolean;
  /** `.xrow` has 12 px top/bottom; Tilbud's «Historikk» row sits flush (`padding: 0`). */
  padded?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sub ? `${title}, ${sub}` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, padded && styles.rowPad, line && styles.rowLine, pressed && styles.dim]}
      testID={testID}
    >
      <Icon name={icon} size={22} color={colors.ink} />
      <View style={styles.flex}>
        <Text style={text.xaRowB}>{title}</Text>
        {sub ? <Text style={[text.xaRowSmall, styles.mt2]}>{sub}</Text> : null}
      </View>
      <Icon name="right" size={18} color={colors.mute} />
    </Pressable>
  );
}

// ------------------------------------------------------------------
// `.td-chk` – «Jeg forstår at pris og betaling avtales direkte med …» (Godta tilbudet)
// ------------------------------------------------------------------

export function PayTick({ checked, onToggle, label, error, shakeKey }: { checked: boolean; onToggle: () => void; label: string; error?: string; shakeKey?: number }) {
  return (
    <>
      <Shake shakeKey={shakeKey ?? 0}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
          accessibilityLabel={label}
          onPress={onToggle}
          style={styles.chk}
          testID="pay-tick"
        >
          <Checkbox checked={checked} />
          <Text style={[text.xaChk, styles.flex]}>{label}</Text>
        </Pressable>
      </Shake>
      {error ? (
        <View style={styles.mt6}>
          <ErrorText>{error}</ErrorText>
        </View>
      ) : null}
    </>
  );
}

// ------------------------------------------------------------------
// `.td-bar` / `.sm-bar` / `.jd-bar` – the fixed white bar at the bottom with a hairline on top
// ------------------------------------------------------------------

/** Height of the bar above the home indicator, for the scroll padding and the toast offset (`.xsc` padding-bottom 130). */
export const BAR_SPACE = 130;

export function BottomBar({ children, style, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(30, insets.bottom + 14) }, style]} testID={testID}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  // `.td-bar`: padding 14 20 30, white, 0 -1px 0 line
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 14, paddingHorizontal: 20, backgroundColor: colors.white, ...shadow.hairlineTop },
  mt2: { marginTop: 2 },
  mt6: { marginTop: 6 },
  dim: { opacity: 0.7 },
  lineB: { borderBottomWidth: 1, borderBottomColor: colors.line },
  // `.xd-facts`: gap 18, padding 22 0; a fact: gap 16
  facts: { gap: 18, paddingVertical: 22 },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  // `.xd-sec`: padding 24 0; h2 margin-bottom 12
  sec: { paddingVertical: 24 },
  secHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 12 },
  // `.xrow`: gap 16, min-height 56, padding 12 0, line2 divider
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56 },
  rowPad: { paddingVertical: 12 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  // `.td-chk`: gap 12, margin-top 14, padding 14, radius 14, warm + sand ring
  chk: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 14,
    padding: 14,
    borderRadius: radius.xaChkBox,
    backgroundColor: colors.warm,
    borderWidth: 1,
    borderColor: colors.sand,
  },
});

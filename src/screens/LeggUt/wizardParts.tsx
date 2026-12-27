import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, screenPadding, shadow, sizes, text } from '@/theme/theme';
import { ErrorText, Icon, ListGroup, ListRow, type IconName } from '@/components/ui';
import type { DayItem, WizardError, WizardState } from './wizardModel';

/** What every LeggUt 2027 step gets from the wizard. */
export type StepCtx = {
  s: WizardState;
  edit: (patch: Partial<WizardState>) => void;
  err: WizardError | null;
  errN: number;
  days: DayItem[];
  editing: boolean;
  sheet: string | null;
  setSheet: (name: string | null) => void;
  /** a marker just above a field, so «Neste» can scroll its error into view */
  target: (key: string) => (el: View | null) => void;
};

/** `.lu-lab` – label left, a small mute note or a `.more` link right. */
export function Lab({ label, small, action, onAction, style }: { label: string; small?: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.lab, style]}>
      <Text style={text.luLab} accessibilityRole="header">
        {label}
      </Text>
      {small ? <Text style={text.luLabSmall}>{small}</Text> : null}
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8} style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
          <Text style={text.luLabAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** `.fld .err` under a field – shakes again on every failed «Neste». */
export function ErrLine({ ctx, field, style }: { ctx: { err: { field: string; message: string } | null; errN: number }; field: string; style?: StyleProp<ViewStyle> }) {
  if (ctx.err?.field !== field) return null;
  return (
    <View style={[styles.err, style]}>
      <ErrorText shakeKey={ctx.errN}>{ctx.err.message}</ErrorText>
    </View>
  );
}

/** `.group > button.r` – one row that opens a sheet («Legg til detaljer», «Varighet og dato» …). */
export function GroupRow({ icon, title, sub, onPress, style }: { icon: IconName; title: string; sub: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <ListGroup style={style}>
      <ListRow icon={icon} title={title} subtitle={sub} onPress={onPress} />
    </ListGroup>
  );
}

/** `.lu-stp` – − value + with 40 px round buttons. */
export function StepperCtl({ value, onMinus, onPlus, minusLabel, plusLabel }: { value: string; onMinus: () => void; onPlus: () => void; minusLabel: string; plusLabel: string }) {
  return (
    <View style={styles.stp}>
      <Pressable accessibilityRole="button" accessibilityLabel={minusLabel} onPress={onMinus} hitSlop={2} style={({ pressed }) => [styles.stpB, pressed && styles.pressed]}>
        <Icon name="minus" size={18} color={colors.ink} />
      </Pressable>
      <Text style={[text.luStp, styles.stpV]}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={plusLabel} onPress={onPlus} hitSlop={2} style={({ pressed }) => [styles.stpB, pressed && styles.pressed]}>
        <Icon name="plus" size={18} color={colors.ink} />
      </Pressable>
    </View>
  );
}

/** `.lu-yn` – Ja / Nei pill pair. */
export function YesNo({ label, value, onChange, yes, no }: { label: string; value: boolean; onChange: (v: boolean) => void; yes: string; no: string }) {
  return (
    <View style={styles.yn} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {[true, false].map((v) => {
        const on = value === v;
        return (
          <Pressable
            key={String(v)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(v)}
            style={[styles.ynB, on && [styles.ynOn, shadow.segment]]}
          >
            <Text style={on ? text.luYnOn : text.luYn}>{v ? yes : no}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** `.chips` – one row that scrolls sideways, running to the screen edges. */
export function HChips({ children, label, role, style }: { children: ReactNode; label?: string; role?: 'radiogroup'; style?: StyleProp<ViewStyle> }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.hchips, style]}
      contentContainerStyle={styles.hchipsIn}
      accessibilityLabel={label}
      accessibilityRole={role}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

/** `.lu-q` – one question row in a sheet, with a hairline between rows. */
export function QRow({ children, first }: { children: ReactNode; first?: boolean }) {
  return <View style={[styles.q, !first && styles.qLine]}>{children}</View>;
}

export type { DayItem };

const styles = StyleSheet.create({
  lab: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 28, marginHorizontal: 2, minHeight: 18 },
  more: { minHeight: sizes.minTouch, justifyContent: 'center', marginVertical: -14 },
  pressed: { opacity: 0.6 },
  err: { marginTop: 8 },
  stp: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  stpB: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  stpV: { minWidth: 84, textAlign: 'center' },
  yn: { flexDirection: 'row', backgroundColor: colors.fill, borderRadius: 999, padding: 3, flexShrink: 0 },
  ynB: { height: 38, minWidth: 56, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  ynOn: { backgroundColor: colors.white },
  hchips: { marginHorizontal: -screenPadding, flexGrow: 0 },
  hchipsIn: { flexDirection: 'row', gap: 8, paddingHorizontal: screenPadding, paddingVertical: 2 },
  q: { gap: 10, paddingVertical: 16 },
  qLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
});

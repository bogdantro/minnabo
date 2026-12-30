import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, text } from '@/theme/theme';
import { Button, type ButtonVariant } from './Button';
import type { IconName } from './Icon';
import { Sheet } from './Sheet';
import nb from '@/i18n/nb';

export type DialogProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  body?: string;
  /** @deprecated confirm sheets in the final design have no icon; kept so old call sites compile. */
  icon?: IconName;
  /** @deprecated the confirm button's colour comes from `confirmVariant`. */
  tone?: 'danger' | 'neutral' | 'ok';
  cancelLabel?: string;
  /** Custom action area (stacked buttons etc.) instead of Avbryt + confirm. */
  actions?: ReactNode;
  confirmLabel?: string;
  /** `danger` (default) for destructive actions, `ink` for a harmless confirm (Blokkerte «Opphev»). */
  confirmVariant?: ButtonVariant;
  onConfirm?: () => void | Promise<void>;
  loading?: boolean;
  /** Extra content between the text and the buttons (e.g. reason chips when cancelling an avtale). */
  children?: ReactNode;
  testID?: string;
};

/**
 * Confirm sheet (final 2027, e.g. Blokkerte «Oppheve blokkering av …?»): a menu-kind bottom sheet – grabber,
 * Bricolage 20 title, no ✕, a 15 px mute line, then «Avbryt» (outline) and the red action side by side.
 * Tap outside, drag down or «Avbryt» closes it. Used for every destructive action that asks first
 * (change log › Destructive actions). The name `Dialog` stays so existing screens keep working.
 */
export function Dialog({
  visible,
  onClose,
  title,
  body,
  cancelLabel = nb.ui.cancel,
  actions,
  confirmLabel = '',
  confirmVariant = 'danger',
  onConfirm,
  loading,
  children,
  testID,
}: DialogProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title} kind="menu" testID={testID}>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {children ? <View style={styles.extra}>{children}</View> : null}
      {actions ? (
        <View style={styles.stackActions}>{actions}</View>
      ) : (
        <View style={styles.actions}>
          <Button label={cancelLabel} variant="outline" onPress={onClose} style={styles.flex} />
          <Button label={confirmLabel} variant={confirmVariant} onPress={() => onConfirm?.()} loading={loading} style={styles.flex} />
        </View>
      )}
    </Sheet>
  );
}

/** The design's name for it. Same component as `Dialog`. */
export const ConfirmSheet = Dialog;
export type ConfirmSheetProps = DialogProps;

const styles = StyleSheet.create({
  // `.xsm` at 15 px, margin 0 0 16
  body: { ...text.meta, fontSize: 15, lineHeight: 21, color: colors.mute, marginBottom: 16 },
  extra: { marginBottom: 16 },
  actions: { flexDirection: 'row', gap: 8 },
  stackActions: { gap: 10 },
  flex: { flex: 1 },
});

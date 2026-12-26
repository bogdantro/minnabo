import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { colors, motion, radius, shadow, text } from '@/theme/theme';
import { Button, type ButtonVariant } from './Button';
import { Icon, type IconName } from './Icon';
import nb from '@/i18n/nb';

export type DialogProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  body?: string;
  /** Round icon above the title. */
  icon?: IconName;
  tone?: 'danger' | 'neutral' | 'ok';
  cancelLabel?: string;
  /** Custom action area (stacked buttons etc.) instead of Avbryt + confirm. */
  actions?: ReactNode;
  confirmLabel?: string;
  confirmVariant?: ButtonVariant;
  onConfirm?: () => void | Promise<void>;
  loading?: boolean;
  /** Extra content between the text and the buttons (e.g. reason chips when cancelling an avtale). */
  children?: ReactNode;
};

const TONE = {
  danger: { bg: colors.dangerTint, fg: colors.danger },
  neutral: { bg: colors.fill, fg: colors.ink },
  ok: { bg: colors.okTint, fg: colors.okText },
};

/** `.dialog` (2027) – centred card, radius 28, padding 24, left-aligned text, springs in; two buttons side by side. */
export function Dialog({
  visible,
  onClose,
  title,
  body,
  icon,
  tone = 'danger',
  cancelLabel = 'Avbryt',
  actions,
  confirmLabel = '',
  confirmVariant = 'danger',
  onConfirm,
  loading,
  children,
}: DialogProps) {
  const [mounted, setMounted] = useState(visible);
  const p = useSharedValue(0);
  // Mount immediately when opened; unmount only after the close animation.
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible) {
      p.set(withSpring(1, motion.spring));
      return;
    }
    p.set(
      withTiming(0, { duration: 180 }, (done) => {
        if (done) runOnJS(setMounted)(false);
      }),
    );
    // The full-screen Modal must never outlive a close: if the animation is
    // interrupted its callback reports done=false and an invisible scrim would
    // keep swallowing every tap in the app.
    const t = setTimeout(() => setMounted(false), 260);
    return () => clearTimeout(t);
  }, [visible, p]);

  const card = useAnimatedStyle(() => ({
    opacity: Math.min(p.value * 1.4, 1),
    transform: [{ translateY: (1 - p.value) * 24 }, { scale: 0.9 + 0.1 * p.value }],
  }));
  const scrim = useAnimatedStyle(() => ({ opacity: Math.min(p.value, 1) }));
  const t = TONE[tone];

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrim]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={nb.common.close} />
      </Animated.View>
      <View style={styles.center} pointerEvents="box-none">
        <Animated.View style={[styles.card, shadow.large, card]} accessibilityViewIsModal accessibilityRole="alert">
          {icon ? (
            <View style={[styles.icon, { backgroundColor: t.bg }]}>
              <Icon name={icon} size={22} color={t.fg} />
            </View>
          ) : null}
          <Text style={text.h3} accessibilityRole="header">
            {title}
          </Text>
          {body ? <Text style={[text.body, styles.body]}>{body}</Text> : null}
          {children ? <View style={styles.extra}>{children}</View> : null}
          {actions ? (
            <View style={styles.stackActions}>{actions}</View>
          ) : (
            <View style={styles.actions}>
              <Button label={cancelLabel} variant="fill" onPress={onClose} style={styles.flex} />
              <Button
                label={confirmLabel}
                variant={confirmVariant}
                onPress={() => onConfirm?.()}
                loading={loading}
                style={styles.flex}
              />
            </View>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: colors.scrim },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.dialog,
    padding: 24,
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  body: { marginTop: 6, color: colors.mute },
  extra: { marginTop: 16 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  stackActions: { gap: 10, marginTop: 20 },
  flex: { flex: 1 },
});

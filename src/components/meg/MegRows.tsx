/**
 * Shared rows for the final-2027 «Meg» sub-screens (Mine oppføringer, Lagrede).
 * `.xlr` = a 64 pt photo (or the category icon on warm), title, one quiet line, a status line, and one button on
 * the right. The photo and text are one link; the right button is a sibling, never nested (RN-web makes both
 * `<button>`s).
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from '@/components/ui/Image';
import { Icon, type IconName } from '@/components/ui';
import { colors, radius, screenPadding, sizes, text } from '@/theme/theme';

/** Off rows (paused, ended, taken) fade their photo: `.xlr.off .ph{opacity:.55}`. */
const OFF_OPACITY = 0.55;

export type LrRowProps = {
  title: string;
  sub?: string;
  /** The status line under the sub line (dot + text, or price + type). */
  status?: ReactNode;
  photoUri?: string;
  icon: IconName;
  /** Paused / ended / taken: faded photo, mute title. */
  off?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  /** The button on the right (⋯ or the heart). */
  right?: ReactNode;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

export function LrRow({ title, sub, status, photoUri, icon, off = false, onPress, accessibilityLabel, right, testID, style }: LrRowProps) {
  return (
    <View style={[styles.row, style]} testID={testID}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <View style={[styles.ph, off && styles.off]}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} accessibilityLabel={title} />
          ) : (
            <Icon name={icon} size={26} color={colors.ink2} />
          )}
        </View>
        <View style={styles.tx}>
          <Text style={[text.lrTitle, off && styles.muteText]} numberOfLines={1}>
            {title}
          </Text>
          {sub ? <Text style={text.lrSub}>{sub}</Text> : null}
          {status ? <View style={styles.st}>{status}</View> : null}
        </View>
      </Pressable>
      {right}
    </View>
  );
}

/** `.xlr .tx .st` – an 8 pt dot in the status colour and the status words. */
export function StatusDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.dotRow}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[text.lrStatus, styles.flex]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** `.mo-div` – the line between rows, inset 20 on both sides. */
export function RowDivider() {
  return <View style={styles.div} />;
}

const styles = StyleSheet.create({
  flex: { flexShrink: 1, minWidth: 0 },
  // `.xlr{padding:12px 8px 12px 20px;gap:14px}`
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 8 },
  main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingLeft: screenPadding },
  pressed: { opacity: 0.7 },
  ph: {
    width: sizes.lrPhoto,
    height: sizes.lrPhoto,
    borderRadius: radius.lr,
    backgroundColor: colors.warm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  off: { opacity: OFF_OPACITY },
  tx: { flex: 1, minWidth: 0, gap: 3 },
  muteText: { color: colors.mute },
  st: { marginTop: 2 },
  dotRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  div: { height: 1, backgroundColor: colors.line2, marginHorizontal: screenPadding },
});

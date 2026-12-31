import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, radius } from '@/theme/theme';
import { VippsIcon } from '../VippsLogo';
import nb from '@/i18n/nb';

/**
 * Vipps' rules: at least 44 pt high and never smaller than other buttons, full width, at least 24 pt either side of
 * the text (assets/official/README.md). 55 pt = 25 % taller than the design's 44, asked for on 2026-12-31.
 */
const HEIGHT = 55;
const SIDE_PADDING = 24;
/** Vipps' round icon before the text, as on the button before the 2027 redesign. */
const ICON_SIZE = 24;

export type VippsButtonProps = {
  onPress: () => void;
  /** «Fortsett med Vipps» (default) or «Logg inn med Vipps» – the two approved button texts. */
  verb?: 'continue' | 'login';
  /** While the Vipps hand-off starts. The button keeps its colour (no transparency, per Vipps' rules). */
  loading?: boolean;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * The Vipps login button (final 2027 «Offisiell Vipps-knapp» slot): Vipps orange, Vipps' round icon from the repo's own
 * Vipps file (white circle, orange smile) and the full white «Fortsett med Vipps», 55 pt high, radius 12, full width.
 * Not the wordmark picture: that file has its own lighter orange background, which showed as a box (QUESTIONS 339).
 * Never drawn differently: no hover, stroke, shadow, transparency or press effect. Only for starting a Vipps login –
 * «Åpne Vipps igjen» is a normal `Button`.
 */
export function VippsButton({ onPress, verb = 'continue', loading = false, disabled = false, testID, style }: VippsButtonProps) {
  const a11y = verb === 'login' ? nb.ui.vippsLoginA11y : nb.ui.vippsContinueA11y;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={[styles.btn, style]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.white} />
      ) : (
        <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <VippsIcon size={ICON_SIZE} onOrange testID="vipps-icon" />
          <Text style={styles.text} numberOfLines={1}>
            {a11y}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignSelf: 'stretch',
    height: HEIGHT,
    borderRadius: radius.button,
    backgroundColor: colors.vipps,
    paddingHorizontal: SIDE_PADDING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  text: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20, color: colors.white },
});

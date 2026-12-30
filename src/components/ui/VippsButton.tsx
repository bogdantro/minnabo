import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, radius } from '@/theme/theme';
import { VippsWordmark } from '../VippsLogo';
import nb from '@/i18n/nb';

/** Vipps' rules: 44 pt high, full width, at least 24 pt either side of the text (assets/official/README.md). */
const HEIGHT = 44;
const SIDE_PADDING = 24;
/** The white wordmark sits on the text's baseline at about the cap height of a 16 px label. */
const WORDMARK_HEIGHT = 17;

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
 * The Vipps login button (final 2027 «Offisiell Vipps-knapp» slot): Vipps orange, white «Fortsett med» and the
 * real white Vipps wordmark from the repo (`VippsWordmark variant="neg"`), 44 pt high, radius 12, full width.
 * Never drawn differently: no hover, stroke, shadow, transparency or press effect. Only for starting a Vipps login –
 * «Åpne Vipps igjen» is a normal `Button`.
 */
export function VippsButton({ onPress, verb = 'continue', loading = false, disabled = false, testID, style }: VippsButtonProps) {
  const lead = verb === 'login' ? nb.ui.vippsLogin : nb.ui.vippsContinue;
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
          <Text style={styles.text} numberOfLines={1}>
            {lead}
          </Text>
          <VippsWordmark height={WORDMARK_HEIGHT} variant="neg" />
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  text: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20, color: colors.white },
});

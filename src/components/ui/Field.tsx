import { createContext, forwardRef, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { BottomSheetTextInput, useBottomSheetInternal } from '@gorhom/bottom-sheet';
import { colors, fonts, radius, sizes, text } from '@/theme/theme';
import { Icon, type IconName } from './Icon';

/** `.errtxt` – red alert text that shakes when it appears (or when `shakeKey` changes). */
export function ErrorText({ children, shakeKey }: { children: string; shakeKey?: number }) {
  const x = useSharedValue(0);
  useEffect(() => {
    x.value = withSequence(
      withTiming(-5, { duration: 88 }),
      withTiming(5, { duration: 175 }),
      withTiming(0, { duration: 87 }),
    );
  }, [children, shakeKey, x]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View style={[styles.err, anim]} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Icon name="alert" size={14} color={colors.danger} />
      <Text style={text.error}>{children}</Text>
    </Animated.View>
  );
}

export type FieldProps = {
  label?: string;
  /** Small grey text right of the label ("12/500", "Valgfritt"). */
  hint?: string;
  /** Custom element right of the label (e.g. a "Fra Vipps" lock chip); replaces `hint`. */
  labelRight?: ReactNode;
  /** Help line under the input. */
  help?: string;
  error?: string | null;
  /** Bump to re-shake the same error (e.g. on repeated submit). */
  shakeKey?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

// The visible label of the Field around a control: an Input or SelectBox without its own accessibilityLabel
// uses it, so a screen reader names every field exactly as it reads on screen (change log «All fields»).
const FieldLabel = createContext<string | undefined>(undefined);

/** `.field` – label row + control + help / error, gap 8. */
export function Field({ label, hint, labelRight, help, error, shakeKey, children, style }: FieldProps) {
  return (
    <FieldLabel.Provider value={label || undefined}>
      <View style={[styles.field, style]}>
        {label ? (
          <View style={styles.labelRow}>
            <Text style={text.label}>{label}</Text>
            {labelRight ?? (hint ? <Text style={text.hint}>{hint}</Text> : null)}
          </View>
        ) : null}
        {children}
        {error ? <ErrorText shakeKey={shakeKey}>{error}</ErrorText> : help ? <Text style={text.help}>{help}</Text> : null}
      </View>
    </FieldLabel.Provider>
  );
}

export type InputProps = TextInputProps & {
  error?: boolean;
  /** Leading icon inside the field. */
  icon?: IconName;
  /** Trailing text, e.g. "kr". */
  suffix?: string;
  /** Leading text, e.g. "+47". */
  prefix?: string;
  containerStyle?: StyleProp<ViewStyle>;
};

/** `.inp` – 56 px field, 1px line border; 1.5px ink when focused, 1.5px danger on error. Multiline = 120 min height. */
export const Input = forwardRef<TextInput, InputProps>(function Input(
  { error = false, icon, suffix, prefix, multiline, containerStyle, style, onFocus, onBlur, ...rest },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const fieldLabel = useContext(FieldLabel);
  // Inside a bottom sheet the input must register with the sheet, or the keyboard covers it.
  // Not on web: there is no on-screen keyboard to dodge, and BottomSheetTextInput's focus
  // handler calls TextInput.State.currentlyFocusedInput(), which react-native-web lacks –
  // the first tap into a field in a sheet crashed the web app.
  const inSheet = useBottomSheetInternal(true) != null && Platform.OS !== 'web';
  const NativeInput = (inSheet ? BottomSheetTextInput : TextInput) as typeof TextInput;
  // Android wraps a long hint in a one-line field onto a second line that is cut off (large text, 2026-11-18):
  // there we draw the hint ourselves, on one line with «…». Multiline fields keep the native hint.
  const ownHint = Platform.OS === 'android' && !multiline && !!rest.placeholder && !rest.value;
  const left = prefix ? 58 : icon ? 46 : 16;
  return (
    // the ring sits on this box, not on the TextInput: on Android a boxShadow on the field swapped its background
    // and dropped its padding, so the text jumped against the border (2026-11-18)
    <View style={[styles.inwrap, focused ? styles.ringFocus : null, error ? styles.ringError : null, containerStyle]}>
      {prefix ? (
        <View style={styles.pre} pointerEvents="none">
          <Text style={styles.prefix}>{prefix}</Text>
        </View>
      ) : null}
      {icon ? (
        <View style={styles.pre} pointerEvents="none">
          <Icon name={icon} size={18} color={colors.mute} />
        </View>
      ) : null}
      {ownHint ? (
        <Text
          style={[styles.ownHint, { left: left + 1.5, right: suffix ? 60 : 16 }]}
          numberOfLines={1}
          pointerEvents="none"
          importantForAccessibility="no"
        >
          {rest.placeholder}
        </Text>
      ) : null}
      <NativeInput
        ref={ref}
        multiline={multiline}
        placeholderTextColor={colors.placeholder}
        selectionColor={colors.ink}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          multiline ? styles.multiline : null,
          icon || prefix ? { paddingLeft: prefix ? 58 : 46 } : null,
          suffix ? { paddingRight: 60 } : null,
          focused ? styles.focus : null,
          error ? styles.error : null,
          style,
        ]}
        {...rest}
        accessibilityLabel={rest.accessibilityLabel ?? fieldLabel}
        placeholder={ownHint ? undefined : rest.placeholder}
      />
      {suffix ? (
        <View style={styles.suffixWrap} pointerEvents="none">
          <Text style={styles.suffix}>{suffix}</Text>
        </View>
      ) : null}
    </View>
  );
});

/** Norwegian thousands grouping: "1250" → "1 250". */
export function formatAmount(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export type AmountInputProps = Omit<InputProps, 'value' | 'onChangeText' | 'keyboardType'> & {
  /** Digits only, e.g. "1250". */
  value: string;
  onChangeText: (digits: string) => void;
  maxDigits?: number;
};

/** `.amount` – 76 px display-font amount with "kr" suffix and 1 250 grouping. */
export function AmountInput({ value, onChangeText, maxDigits = 6, style, placeholder = '0', containerStyle, ...rest }: AmountInputProps) {
  // The native placeholder is drawn off-centre (or clipped) at the 34 px amount size on
  // some devices, so the field draws its own, centred inside the input.
  return (
    <View style={[styles.inwrap, containerStyle]}>
      <Input
        {...rest}
        value={formatAmount(value)}
        onChangeText={(t) => onChangeText(t.replace(/\D/g, '').replace(/^0+/, '').slice(0, maxDigits))}
        keyboardType="number-pad"
        inputMode="numeric"
        suffix="kr"
        placeholder=""
        style={[styles.amount, style]}
      />
      {!value ? (
        <View style={styles.amountPh} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={[styles.amountPhText]} numberOfLines={1}>
            {placeholder}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export type SelectBoxProps = {
  value: string;
  placeholder?: string;
  icon?: IconName;
  onPress: () => void;
  error?: boolean;
  accessibilityLabel?: string;
};

/** `.selectbox` – looks like an input; value + chevron; opens a picker sheet. */
export function SelectBox({ value, placeholder, icon, onPress, error, accessibilityLabel }: SelectBoxProps) {
  const fieldLabel = useContext(FieldLabel);
  return (
    <Pressable
      accessibilityRole="button"
      // named by its label, with the chosen value read as the value (like DateField)
      accessibilityLabel={accessibilityLabel ?? fieldLabel ?? (value || placeholder)}
      accessibilityValue={fieldLabel && !accessibilityLabel ? { text: value || placeholder } : undefined}
      onPress={onPress}
      style={[styles.input, styles.select, error ? [styles.error, styles.ringError] : null]}
    >
      {icon ? <Icon name={icon} size={18} color={colors.mute} /> : null}
      <Text style={[text.input, styles.selectV, !value && { color: colors.placeholder }]} numberOfLines={1}>
        {value || placeholder}
      </Text>
      <Icon name="down" size={18} color={colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  // wraps: with large text a long hint ran off the screen (2026-11-18)
  labelRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: 8, rowGap: 2 },
  err: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  inwrap: { position: 'relative', justifyContent: 'center' },
  // `.xin`: 52 high, radius 12, 1 px #C3C6CF ring, padding 16, Figtree 16
  input: {
    minHeight: sizes.input,
    borderRadius: radius.input,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.ringInput,
    paddingHorizontal: 16,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  multiline: {
    height: undefined,
    minHeight: sizes.multilineMin,
    paddingTop: 14,
    paddingBottom: 14,
    lineHeight: 23.2,
    textAlignVertical: 'top',
  },
  // `.xin:focus` 2 px ink, `.xin.bad` 1.5 px danger; trimming the padding by the extra width keeps the text still
  focus: { borderColor: colors.ink, borderWidth: 2, paddingHorizontal: 15 },
  error: { borderColor: colors.danger, borderWidth: 1.5, paddingHorizontal: 15.5 },
  // the 2027 ring is the border itself (see focus/error); the wrapper keeps no shadow
  ringFocus: {},
  // above the field (it has a white background), like the icon; taps go through to the field
  ownHint: { position: 'absolute', zIndex: 1, fontFamily: fonts.body, fontSize: 16, color: colors.placeholder },
  ringError: {},
  pre: { position: 'absolute', left: 16, zIndex: 1 },
  prefix: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.mute },
  suffixWrap: { position: 'absolute', top: 0, bottom: 0, right: sizes.amountSuffixRight, justifyContent: 'center' },
  // `.inwrap .suf`
  suffix: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.mute,
  },
  amount: {
    minHeight: sizes.amountInput,
    // Android adds font padding above/below big text, which clipped and pushed the 34 px number down.
    paddingVertical: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: text.amount.fontFamily,
    fontSize: text.amount.fontSize,
    letterSpacing: text.amount.letterSpacing,
  },
  select: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  amountPh: { position: 'absolute', top: 0, bottom: 0, left: 18, right: 60, justifyContent: 'center' },
  amountPhText: {
    fontFamily: text.amount.fontFamily,
    fontSize: text.amount.fontSize,
    letterSpacing: text.amount.letterSpacing,
    color: colors.placeholder,
    includeFontPadding: false,
  },
  selectV: { flex: 1 },
});

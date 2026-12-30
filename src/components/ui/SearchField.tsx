import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import nb from '@/i18n/nb';
import { colors, fonts, radius, shadow, sizes } from '@/theme/theme';
import { Icon } from './Icon';

export type SearchFieldProps = {
  placeholder: string;
  value?: string;
  onChangeText?: (text: string) => void;
  onSubmit?: () => void;
  /** With `editable={false}`: the whole field is a button that opens Søk. */
  onPress?: () => void;
  editable?: boolean;
  autoFocus?: boolean;
  /** @deprecated every search field is the grey filled one now (final 2027); kept so old call sites compile. */
  fill?: boolean;
  /** Trailing filter button. */
  onFilter?: () => void;
  filterLabel?: string;
  /** Read out instead of the placeholder (e.g. «Søk i oppslagstavla»). */
  accessibilityLabel?: string;
  /**
   * Called by the «Tøm søket» ✕. Optional: without it the ✕ empties the field through `onChangeText('')`.
   */
  onClear?: () => void;
  clearLabel?: string;
  /** Called when the field gets / loses focus (e.g. to open a search overlay). */
  onFocus?: () => void;
  onBlur?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Search field – one pattern everywhere (final 2027, change log › Search fields): grey (line2) fill, full radius,
 * 48 high, 18 px mute search icon; a 1.5 pt ink ring while focused; one thin ✕ «Tøm søket» (14 px icon, 32 pt hit)
 * while there is text; no system clear button; the keyboard shows «Søk».
 */
export function SearchField({
  placeholder,
  value = '',
  onChangeText,
  onSubmit,
  onPress,
  editable = true,
  autoFocus = false,
  onFilter,
  filterLabel,
  accessibilityLabel,
  onClear,
  clearLabel,
  onFocus,
  onBlur,
  style,
  testID,
}: SearchFieldProps) {
  const [focused, setFocused] = useState(false);
  const wrap = [styles.wrap, focused && shadow.focus, style];
  const filter = onFilter ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={filterLabel ?? nb.a11y.filter}
      onPress={onFilter}
      hitSlop={6}
      style={styles.filter}
    >
      <Icon name="sliders" size={18} color={colors.ink} />
    </Pressable>
  ) : null;

  if (!editable && onPress) {
    return (
      <View style={wrap} testID={testID}>
        <Pressable accessibilityRole="search" accessibilityLabel={accessibilityLabel ?? placeholder} onPress={onPress} style={styles.press}>
          <Icon name="search" size={18} color={colors.mute} />
          <Text style={[styles.text, value ? styles.value : null]} numberOfLines={1}>
            {value || placeholder}
          </Text>
        </Pressable>
        {filter}
      </View>
    );
  }

  const clear = onClear ?? (onChangeText ? () => onChangeText('') : undefined);
  return (
    <View style={wrap} testID={testID}>
      <Icon name="search" size={18} color={colors.mute} />
      <TextInput
        style={styles.input}
        placeholder={placeholder}
        placeholderTextColor={colors.mute}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        onFocus={() => {
          setFocused(true);
          onFocus?.();
        }}
        onBlur={() => {
          setFocused(false);
          onBlur?.();
        }}
        editable={editable}
        autoFocus={autoFocus}
        returnKeyType="search"
        // our own ✕ is the only clear button (iOS would add a second one)
        clearButtonMode="never"
        spellCheck={false}
        autoCorrect={false}
        accessibilityLabel={accessibilityLabel ?? placeholder}
      />
      {clear && value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={clearLabel ?? nb.a11y.clear}
          onPress={clear}
          style={styles.clear}
          testID={testID ? `${testID}-clear` : undefined}
        >
          <Icon name="x" size={14} color={colors.ink} />
        </Pressable>
      ) : null}
      {filter}
    </View>
  );
}

const styles = StyleSheet.create({
  // `.hp-s` / `.ms-q` / `.fs-in`: 48 high, padding 0 6 0 14, radius full, line2
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: sizes.search,
    borderRadius: radius.full,
    backgroundColor: colors.line2,
    paddingLeft: 14,
    paddingRight: 6,
  },
  press: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch' },
  text: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 16, color: colors.mute },
  value: { color: colors.ink },
  input: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 16, color: colors.ink, padding: 0, minHeight: sizes.search - 8 },
  // `.xclr`: 32 × 32 round hit, 14 px ✕
  clear: { width: sizes.clearHit, height: sizes.clearHit, borderRadius: sizes.clearHit / 2, alignItems: 'center', justifyContent: 'center' },
  filter: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});

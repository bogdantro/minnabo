import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import nb from '@/i18n/nb';
import { colors, fonts, shadow, sizes } from '@/theme/theme';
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
  /** `.search.fill` – neutral fill, no shadow (search fields inside sheets). */
  fill?: boolean;
  /** Trailing filter button (`.search` filter icon). */
  onFilter?: () => void;
  filterLabel?: string;
  /** Read out instead of the placeholder (e.g. «Søk i oppslagstavla»). */
  accessibilityLabel?: string;
  /** With text in the field: a round × that empties it (`.search .ib` with i-x). */
  onClear?: () => void;
  clearLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** `.search` (design 2027) – 52 high, radius 26, white with sh-2, ink search icon, optional filter button. */
export function SearchField({
  placeholder,
  value = '',
  onChangeText,
  onSubmit,
  onPress,
  editable = true,
  autoFocus = false,
  fill = false,
  onFilter,
  filterLabel,
  accessibilityLabel,
  onClear,
  clearLabel,
  style,
  testID,
}: SearchFieldProps) {
  const wrap = [styles.wrap, fill ? styles.fill : shadow.sh2, style];
  const filter = onFilter ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={filterLabel ?? nb.a11y.filter}
      onPress={onFilter}
      hitSlop={6}
      style={styles.filter}
    >
      <Icon name="filter" size={20} color={colors.ink} />
    </Pressable>
  ) : null;

  if (!editable && onPress) {
    return (
      <View style={wrap} testID={testID}>
        <Pressable accessibilityRole="search" accessibilityLabel={placeholder} onPress={onPress} style={styles.press}>
          <Icon name="search" size={20} color={colors.ink} />
          <Text style={[styles.text, value ? styles.value : null]} numberOfLines={1}>
            {value || placeholder}
          </Text>
        </Pressable>
        {filter}
      </View>
    );
  }

  return (
    <View style={wrap} testID={testID}>
      <Icon name="search" size={20} color={colors.ink} />
      <TextInput
        style={styles.input}
        placeholder={placeholder}
        placeholderTextColor={colors.mute}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        editable={editable}
        autoFocus={autoFocus}
        returnKeyType="search"
        spellCheck={false}
        autoCorrect={false}
        accessibilityLabel={accessibilityLabel ?? placeholder}
      />
      {onClear && value ? (
        <Pressable accessibilityRole="button" accessibilityLabel={clearLabel ?? nb.a11y.clear} onPress={onClear} hitSlop={4} style={styles.clear}>
          <Icon name="x" size={18} color={colors.ink} />
        </Pressable>
      ) : null}
      {filter}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: sizes.search,
    borderRadius: sizes.search / 2,
    backgroundColor: colors.card,
    paddingHorizontal: 18,
  },
  fill: { backgroundColor: colors.fill },
  press: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch' },
  text: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 15.5, color: colors.mute },
  value: { color: colors.ink },
  input: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 16, color: colors.ink, padding: 0 },
  clear: { width: 40, height: 40, marginRight: -8, alignItems: 'center', justifyContent: 'center' },
  filter: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
});

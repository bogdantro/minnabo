import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { text } from '@/theme/theme';

// RN has no typed `aria-level`; react-native-web turns it into aria-level on the DOM node and the native
// screen readers read the header role. Level 2 = a section right under the screen title (change log: a11y).
const LEVEL_2 = { 'aria-level': 2 } as object;

/**
 * `.xsec2` – a form section heading (16/700) with an optional muted part («Kommentar · valgfritt») and a help
 * line under it. `heading` marks it as a level-2 heading (Vurdering «Hva var bra?», Uteblitt «Hva skjedde?»);
 * the screen title stays the only level-1 header.
 */
export function Sec2({
  title,
  light,
  help,
  heading = false,
  style,
}: {
  title: string;
  light?: string;
  help?: string;
  heading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.wrap, help ? styles.withHelp : styles.noHelp, style]}>
      <Text style={text.sec2} accessibilityRole={heading ? 'header' : undefined} {...(heading ? LEVEL_2 : null)}>
        {title}
        {light ? <Text style={text.sec2Light}>{light}</Text> : null}
      </Text>
      {help ? <Text style={[text.sec2Help, styles.help]}>{help}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 20 },
  withHelp: { marginBottom: 12 },
  noHelp: { marginBottom: 4 },
  help: { marginTop: 4 },
});

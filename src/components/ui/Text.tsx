import { Text as RNText, StyleSheet, type TextProps, type TextStyle } from 'react-native';
import { tokens, type ColorToken, type TextVariant, type FontWeight } from '@/theme';

export type AppTextProps = TextProps & {
  variant?: TextVariant;
  color?: ColorToken;
  weight?: FontWeight;
  align?: TextStyle['textAlign'];
};

export function AppText({
  variant = 'body',
  color = 'navy',
  weight,
  align,
  style,
  ...rest
}: AppTextProps) {
  const base = tokens.text[variant];
  const fontFamily = weight ? tokens.font[weight] : base.fontFamily;

  return (
    <RNText
      {...rest}
      style={[
        {
          fontSize: base.fontSize,
          lineHeight: base.lineHeight,
          fontFamily,
          color: tokens.color[color],
          textAlign: align,
        },
        style,
      ]}
    />
  );
}

/**
 * The screen's level-1 header for a board with no visible title (Søk, Kart, Hjem): read by screen readers, never seen.
 *
 *     <ScreenReaderTitle>Søk</ScreenReaderTitle>
 */
export function ScreenReaderTitle({ children }: { children: string }) {
  return (
    <RNText accessibilityRole="header" style={styles.hidden}>
      {children}
    </RNText>
  );
}

const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});

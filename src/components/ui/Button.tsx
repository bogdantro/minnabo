import { useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, sizes, text } from '@/theme/theme';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Spinner } from './Spinner';

export type ButtonVariant =
  /** `.b-ink` – the main action (2027 default) */
  | 'ink'
  /** `.b-white` – white with a 1 px line border */
  | 'white'
  /** `.b-fill` – neutral secondary */
  | 'fill'
  /** `.b-ghost` – transparent */
  | 'ghost'
  /** `.b-ghost` with white text, on a navy page (Året ditt «Se igjen») */
  | 'ghostDark'
  | 'lime'
  | 'blue'
  | 'danger'
  /** `.b-dline` – white with danger text and border */
  | 'dline'
  | 'vipps'
  /** `.tlink` – underlined text button */
  | 'text'
  /** @deprecated use `blue` */
  | 'cyan'
  /** @deprecated use `fill` */
  | 'soft'
  /** @deprecated use `dline` */
  | 'dangerGhost'
  /** @deprecated use `ink` */
  | 'primary'
  /** @deprecated use `white` */
  | 'secondary';

export type ButtonSize = 'sm' | 'md' | 'lg';

export type ButtonProps = {
  label: string;
  onPress: () => void | Promise<void>;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Full width (`.btn-block`). Defaults to true: most buttons sit in footers and forms. */
  block?: boolean;
  /** Inline buttons only: `center` for centred cards (empty states). Default `start`. */
  align?: 'start' | 'center';
  /** Leading icon. */
  icon?: IconName;
  /** Custom leading element (e.g. the Vipps mark) instead of an icon. */
  leading?: ReactNode;
  iconRight?: IconName;
  /** @deprecated use `icon` */
  iconLeft?: IconName;
  disabled?: boolean;
  /**
   * Looks disabled (fill2 + mute, design 2027) but is still tappable, so the press can show the
   * validation message instead of the button silently doing nothing.
   */
  inactive?: boolean;
  loading?: boolean;
  /** Label while loading, e.g. "Sender tilbudet …". */
  loadingLabel?: string;
  accessibilityLabel?: string;
  testID?: string;
  /** @deprecated 2027 buttons are always flat; kept so old call sites compile. */
  flat?: boolean;
  style?: StyleProp<ViewStyle>;
};

type Look = { bg: string; fg: string; border?: string };

const INK: Look = { bg: colors.ink, fg: colors.white };
const WHITE: Look = { bg: colors.white, fg: colors.ink, border: colors.line };
const FILL: Look = { bg: colors.fill, fg: colors.ink };
const BLUE: Look = { bg: colors.blue, fg: colors.white };
const DLINE: Look = { bg: colors.white, fg: colors.danger, border: colors.dangerBorder };

// design/2027/screens/mn27.css `.b-*` – flat pills, no shadows
const LOOKS: Record<Exclude<ButtonVariant, 'primary' | 'secondary'>, Look> = {
  ink: INK,
  white: WHITE,
  fill: FILL,
  ghost: { bg: 'transparent', fg: colors.ink },
  ghostDark: { bg: 'transparent', fg: colors.white },
  lime: { bg: colors.lime, fg: colors.ink },
  blue: BLUE,
  danger: { bg: colors.danger, fg: colors.white },
  dline: DLINE,
  vipps: { bg: colors.vipps, fg: colors.white },
  text: { bg: 'transparent', fg: colors.ink },
  cyan: BLUE,
  soft: FILL,
  dangerGhost: DLINE,
};

/** Disabled main button in 2027: fill2 background, mute text (`inactive`). */
const INACTIVE: Look = { bg: colors.fill2, fg: colors.mute };

const SIZE = {
  sm: { height: sizes.buttonSm, padding: 18, font: text.buttonSm, icon: 18 },
  md: { height: sizes.button, padding: 24, font: text.button, icon: 20 },
  lg: { height: sizes.buttonLg, padding: 24, font: text.buttonLg, icon: 20 },
} as const;

/** `.b` – pill button (design 2027), press scales to 97 %. See docs/COMPONENTS.md › Buttons. */
export function Button({
  label,
  onPress,
  variant = 'ink',
  size = 'md',
  block = true,
  align = 'start',
  icon,
  leading,
  iconRight,
  iconLeft,
  disabled = false,
  inactive = false,
  loading = false,
  loadingLabel,
  accessibilityLabel,
  testID,
  style,
}: ButtonProps) {
  // Guard against re-entrancy while an async onPress is still running, so a
  // slow network call cannot be fired twice. Separate synchronous taps
  // (wizard "Neste", filters) are never swallowed.
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const blocked = disabled || loading || busy;

  const handlePress = useCallback(() => {
    if (disabled || loading || inFlight.current) return;
    const result = onPress();
    if (result && typeof result.then === 'function') {
      inFlight.current = true;
      setBusy(true);
      result.finally(() => {
        inFlight.current = false;
        setBusy(false);
      });
    }
  }, [disabled, loading, onPress]);

  const v = variant === 'primary' ? 'ink' : variant === 'secondary' ? 'white' : variant;
  const look = inactive ? INACTIVE : LOOKS[v];
  const isText = v === 'text';
  const s = SIZE[size];
  const lead = icon ?? iconLeft;
  const onDark = look.fg === colors.white;

  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={blocked}
      onPress={handlePress}
      scaleTo={0.97}
      style={[
        styles.base,
        {
          height: isText ? sizes.buttonText : s.height,
          paddingHorizontal: isText ? 6 : s.padding,
          backgroundColor: look.bg,
        },
        look.border ? { borderWidth: 1, borderColor: look.border } : null,
        block ? styles.block : align === 'center' ? styles.inlineCenter : styles.inline,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      {loading ? (
        <Spinner
          size={18}
          color={look.fg}
          trackColor={onDark ? colors.spinnerTrackLight : colors.spinnerTrackDark}
        />
      ) : leading ? (
        leading
      ) : lead ? (
        <Icon name={lead} size={s.icon} color={look.fg} />
      ) : null}
      {/* large system text on a small phone: shrink a little rather than cut the label (2026-11-18) */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        maxFontSizeMultiplier={1.4}
        style={[
          s.font,
          { color: look.fg },
          isText ? styles.textVariant : null,
        ]}
      >
        {loading && loadingLabel ? loadingLabel : label}
      </Text>
      {iconRight && !loading ? <Icon name={iconRight} size={s.icon} color={look.fg} /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  block: { alignSelf: 'stretch' },
  inline: { alignSelf: 'flex-start' },
  inlineCenter: { alignSelf: 'center' },
  disabled: { opacity: 0.35 },
  textVariant: {
    textDecorationLine: 'underline',
    fontFamily: text.bodySemi.fontFamily,
  },
});

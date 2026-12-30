import { useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { colors, hitSlopFor, MIN_TOUCH, radius, shadow, sizes, text } from '@/theme/theme';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Spinner } from './Spinner';

export type ButtonVariant =
  /** `.xbtn` – the main action: ink, white text (default) */
  | 'ink'
  /** `.xbtn.ghost` («Kontur») – white with a 1 px ink ring. Same look as `white`. */
  | 'outline'
  /** `.xbtn.ghost` («Kontur») – white with a 1 px ink ring */
  | 'white'
  /** `.xbtn.soft` («Myk») – line2 fill, ink text */
  | 'fill'
  /** transparent, ink text, no ring (quiet «Avbryt» under another button). NB: the design's `.ghost` is `outline`. */
  | 'ghost'
  /** `.b-ghost` with white text, on a navy page (Året ditt «Se igjen») */
  | 'ghostDark'
  | 'lime'
  | 'blue'
  | 'danger'
  /** `.b-dline` – white with danger text and border */
  | 'dline'
  // no «vipps» variant on purpose: a Vipps button is only ever the official one, `VippsButton`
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

type Look = { bg: string; fg: string; ring?: ViewStyle };

const INK: Look = { bg: colors.ink, fg: colors.white };
// `.xbtn.ghost`: an inset ring, so the button keeps its size (a border would make it 2 px wider)
const OUTLINE: Look = { bg: colors.white, fg: colors.ink, ring: shadow.ringInk };
const FILL: Look = { bg: colors.fill, fg: colors.ink };
const BLUE: Look = { bg: colors.blue, fg: colors.white };
const DLINE: Look = { bg: colors.white, fg: colors.danger, ring: { boxShadow: `inset 0 0 0 1px ${colors.danger}` } };

// design/final-2027/source/mnx.css `.xbtn` – radius 12, flat, no shadows
const LOOKS: Record<Exclude<ButtonVariant, 'primary' | 'secondary'>, Look> = {
  ink: INK,
  outline: OUTLINE,
  white: OUTLINE,
  fill: FILL,
  ghost: { bg: 'transparent', fg: colors.ink },
  ghostDark: { bg: 'transparent', fg: colors.white },
  lime: { bg: colors.lime, fg: colors.ink },
  blue: BLUE,
  danger: { bg: colors.danger, fg: colors.white },
  dline: DLINE,
  text: { bg: 'transparent', fg: colors.ink },
  cyan: BLUE,
  soft: FILL,
  dangerGhost: DLINE,
};

/** `.xbtn:disabled` – the button's own look at 40 % (also used for `inactive`, which stays tappable). */
const DISABLED_OPACITY = 0.4;

// `.xbtn` 50 / radius 12 / padding 22 / 16 px; `.xbtn.sm` 40 / radius 10 / padding 16 / 14.5 px; icon 18
const SIZE = {
  sm: { height: sizes.buttonSm, padding: 16, font: text.buttonSm, icon: 18, radius: radius.buttonSm },
  md: { height: sizes.button, padding: 22, font: text.button, icon: 18, radius: radius.button },
  lg: { height: sizes.buttonLg, padding: 22, font: text.buttonLg, icon: 18, radius: radius.button },
} as const;

/** The 40 pt small button still takes a 44 pt tap (invisible 2 pt above and below). */
const SM_HIT = hitSlopFor(MIN_TOUCH, sizes.buttonSm);

/**
 * `.xbtn` (final 2027) – radius 12, ink by default; never wraps (one line, shrinks a little at huge text sizes).
 * Press scales to 97 %. See docs/COMPONENTS-2027-FINAL.md › Buttons.
 */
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
  const look = LOOKS[v];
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
      hitSlop={size === 'sm' || isText ? SM_HIT : undefined}
      style={[
        styles.base,
        {
          // min-height, not height: a label at a large text size grows the button instead of spilling out
          minHeight: isText ? sizes.buttonText : s.height,
          paddingHorizontal: isText ? 6 : s.padding,
          borderRadius: s.radius,
          backgroundColor: look.bg,
        },
        look.ring,
        block ? styles.block : align === 'center' ? styles.inlineCenter : styles.inline,
        disabled || inactive ? styles.disabled : null,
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
      {/* never wraps (change log round 11); large text on a small phone shrinks a little rather than cut the label.
          Buttons follow the system text size (no cap, change log round 12). */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={[
          styles.label,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  block: { alignSelf: 'stretch' },
  inline: { alignSelf: 'flex-start' },
  inlineCenter: { alignSelf: 'center' },
  disabled: { opacity: DISABLED_OPACITY },
  label: { flexShrink: 1 },
  textVariant: {
    textDecorationLine: 'underline',
    fontFamily: text.bodySemi.fontFamily,
  },
});

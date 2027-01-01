import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Keyboard, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  BottomSheetFooter,
  type BottomSheetFooterProps,
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetView,
  useBottomSheetTimingConfigs,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { Easing } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, motion, radius, shadow, sizes, text } from '@/theme/theme';
import { sheetState } from '@/lib/sheetState';
import { IconButton } from './IconButton';
import nb from '@/i18n/nb';
import { HEADING_2 } from '@/lib/a11yLevel';

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** @deprecated every 2027 sheet uses the same 22 px Bricolage title (`.sheet-h h2`). */
  titleSize?: 'h2' | 'h3';
  /** Small text under the title. */
  subtitle?: string;
  /** Use a scroll container (long lists). */
  scroll?: boolean;
  /** Extra element left of the close button (e.g. "Nullstill"). */
  headerAction?: ReactNode;
  /**
   * What the sheet is, which decides how it closes (change log › Sheets: how they close):
   * `info` (default) – information / content sheets: ✕ in the header plus tap outside / drag down;
   * `menu` – menus (⋯), pickers (Sorter, Kalender) and confirm sheets: no ✕; tap outside, drag down, «Avbryt» or
   * picking an option closes them.
   */
  kind?: 'info' | 'menu';
  /** Hide the close button (e.g. a flow that must be finished). Same as `kind="menu"` for the ✕. */
  hideClose?: boolean;
  /** Tap on scrim / swipe down / the Android back button / Escape closes (default true). */
  dismissible?: boolean;
  /** Fixed height as a fraction of the screen (e.g. 0.89 for Meny). Default: size to content. */
  heightRatio?: number;
  /** Sheet background: white (default) or the page grey (`.msheet`). */
  tone?: 'white' | 'page';
  /** Horizontal padding override (Meny uses 16). */
  padding?: number;
  /** Pinned to the bottom of the sheet above the keyboard (a reply field, «Publiser»); the content scrolls under it. */
  footer?: ReactNode;
  children: ReactNode;
  testID?: string;
};

// Sheets that are open, newest last. The Android back button and Escape (web) act on the top one only, so a
// confirm sheet opened from a menu closes first, and the screen under them never goes back while a sheet shows.
const openSheets: { close: () => void; dismissible: boolean }[] = [];

function closeTopSheet(): boolean {
  const top = openSheets[openSheets.length - 1];
  if (!top) return false;
  // a sheet that must be answered keeps the press, so the screen under it doesn't leave either
  if (top.dismissible) top.close();
  return true;
}

let escapeListening = false;
function listenForEscape() {
  if (escapeListening || Platform.OS !== 'web' || typeof document === 'undefined') return;
  escapeListening = true;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && closeTopSheet()) e.preventDefault();
  });
}

/**
 * `.xsheet` (final 2027) – bottom sheet flush with the screen edges, radius 26 on the top corners, padding 10 20 34,
 * grabber 38×5, title row (Bricolage 20) with a flat ✕ for information sheets, max 88 % of the screen,
 * slides up in 320 ms on the design ease. Requires `<BottomSheetModalProvider>` at the app root.
 */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  scroll = false,
  headerAction,
  kind = 'info',
  hideClose = false,
  dismissible = true,
  heightRatio,
  tone = 'white',
  padding,
  footer,
  children,
  testID,
}: SheetProps) {
  const ref = useRef<BottomSheetModal>(null);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const animationConfigs = useBottomSheetTimingConfigs({
    duration: motion.durations.sheet,
    easing: Easing.bezier(...motion.ease),
  });

  // Only dismiss a sheet we actually presented: dismissing a never-shown
  // modal leaves the library in a "dismissing" state that blocks later presents.
  const presented = useRef(false);
  // `visible` turned false and the slide-down is still running. The library ignores `present()` until it ends,
  // so a reopen in that time (Meny opened again, or back from a page opened in Meny) waits for `onDismiss`.
  const closingByProp = useRef(false);
  const wanted = useRef(visible);
  const graceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // bumped to replace a modal stuck half-closed (see below)
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    wanted.current = visible;
    if (visible) {
      // a sheet opened while typing would sit under the keyboard; its own fields mount after present(), so an
      // autoFocus field inside still gets the keyboard back
      Keyboard.dismiss();
      if (closingByProp.current) return;
      presented.current = true;
      ref.current?.present();
    } else if (presented.current) {
      presented.current = false;
      closingByProp.current = true;
      ref.current?.dismiss();
      // if the library never reports the close (it was never really shown), don't wait for ever.
      // Kept in a ref: reopening during the close must not cancel it.
      if (graceTimer.current) clearTimeout(graceTimer.current);
      graceTimer.current = setTimeout(() => {
        graceTimer.current = undefined;
        if (!closingByProp.current) return;
        // a modal stuck half-closed ignores present(): start over with a fresh one
        closingByProp.current = false;
        setEpoch((n) => n + 1);
      }, motion.durations.sheet + CLOSE_GRACE_MS);
    }
  }, [visible]);
  useEffect(() => () => clearTimeout(graceTimer.current), []);
  // tell the toast a sheet is open (it moves to the top while one is)
  useEffect(() => {
    if (!visible) return;
    sheetState.opened();
    return () => sheetState.closed();
  }, [visible]);
  // back / Escape close the top sheet the same way a swipe does (slide down, then onClose)
  useEffect(() => {
    if (!visible) return;
    const entry = { close: () => ref.current?.dismiss(), dismissible };
    openSheets.push(entry);
    listenForEscape();
    // React Native asks the newest handler first: only the top sheet answers, the rest pass the press on
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (openSheets[openSheets.length - 1] === entry ? closeTopSheet() : false));
    return () => {
      sub.remove();
      const i = openSheets.indexOf(entry);
      if (i >= 0) openSheets.splice(i, 1);
    };
  }, [visible, dismissible]);
  // the fresh modal opens if the sheet is wanted
  useEffect(() => {
    if (epoch && wanted.current) {
      presented.current = true;
      ref.current?.present();
    }
  }, [epoch]);

  const handleDismiss = useCallback(() => {
    presented.current = false;
    if (closingByProp.current) {
      // our own close finished; open again if the sheet was asked for in the meantime
      closingByProp.current = false;
      if (wanted.current) {
        presented.current = true;
        ref.current?.present();
      }
      return;
    }
    // the person closed it (swipe, scrim, close button): tell the parent
    onClose();
  }, [onClose]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={1}
        pressBehavior={dismissible ? 'close' : 'none'}
        style={[props.style, styles.scrim]}
      />
    ),
    [dismissible],
  );

  const Body = scroll ? BottomSheetScrollView : BottomSheetView;
  const renderFooter = useCallback(
    (props: BottomSheetFooterProps) => (
      <BottomSheetFooter {...props}>
        <View style={[styles.footer, { paddingBottom: 18 + insets.bottom }]}>{footer}</View>
      </BottomSheetFooter>
    ),
    [footer, insets.bottom],
  );

  return (
    <BottomSheetModal
      key={epoch}
      ref={ref}
      onDismiss={handleDismiss}
      // a date field inside a sheet opens a sheet of its own: the one below must stay open, not be replaced
      stackBehavior="push"
      enableDynamicSizing={!heightRatio}
      // never taller than the space below the status bar, and never pushed under it by the keyboard
      topInset={insets.top}
      snapPoints={heightRatio ? [Math.min(height * heightRatio, height - insets.top - 8)] : undefined}
      maxDynamicContentSize={Math.min(height * 0.88, height - insets.top - 8)}
      enablePanDownToClose={dismissible}
      backdropComponent={renderBackdrop}
      footerComponent={footer ? renderFooter : undefined}
      animationConfigs={animationConfigs}
      handleComponent={Grabber}
      backgroundStyle={[styles.bg, tone === 'page' && styles.bgPage]}
      style={shadow.sheet}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      accessible={false}
    >
      <Body
        testID={testID}
        style={[styles.body, padding != null && { paddingHorizontal: padding }]}
        // with a pinned footer the last lines must scroll clear of it
        // the sheet already floats above the home indicator, so no safe-area padding here
        contentContainerStyle={scroll ? { paddingBottom: (footer ? FOOTER_SPACE : SHEET_BOTTOM) + insets.bottom } : undefined}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {title ? (
          <View style={styles.head}>
            <View style={styles.titles}>
              <Text style={text.sheetTitle} {...HEADING_2} textBreakStrategy="balanced">
                {title}
              </Text>
              {subtitle ? <Text style={[text.meta, styles.sub]}>{subtitle}</Text> : null}
            </View>
            {headerAction}
            {kind === 'info' && !hideClose ? (
              <IconButton icon="x" variant="flat" accessibilityLabel={nb.common.close} onPress={() => ref.current?.dismiss()} testID="sheet-close" />
            ) : null}
          </View>
        ) : null}
        {children}
        {!scroll ? <View style={{ height: (footer ? FOOTER_SPACE : SHEET_BOTTOM) + insets.bottom }} /> : null}
      </Body>
    </BottomSheetModal>
  );
}

function Grabber() {
  return (
    <View style={styles.grabWrap}>
      <View style={styles.grab} />
    </View>
  );
}

/** Extra time after the slide-down before a close the library never reported is treated as done. */
const CLOSE_GRACE_MS = 400;

/** `.xsheet` bottom padding (34) above the home indicator area. */
const SHEET_BOTTOM = 34;

/** Room left under the content for a pinned footer (a 52 px field or button plus its padding). */
const FOOTER_SPACE = 96;

const styles = StyleSheet.create({
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  scrim: { backgroundColor: colors.scrim },
  bgPage: { backgroundColor: colors.bg },
  bg: { backgroundColor: colors.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  body: { paddingHorizontal: 20 },
  // `.xsheet` padding-top 10 + `.gr` margin-bottom 14
  grabWrap: { paddingTop: 10, paddingBottom: 14, alignItems: 'center' },
  grab: {
    width: sizes.grabberW,
    height: sizes.grabberH,
    borderRadius: 3,
    backgroundColor: colors.grabber,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 6,
    minHeight: sizes.iconButton,
  },
  titles: { flex: 1 },
  sub: { marginTop: 4 },
});

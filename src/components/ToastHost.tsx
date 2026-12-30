import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { toast, toastOffset, type ToastItem } from '@/lib/toast';
import { sheetState } from '@/lib/sheetState';
import { colors, motion, radius, shadow, sizes, text } from '@/theme/theme';
import { Icon, type IconName } from './ui/Icon';

const ICON: Record<ToastItem['kind'], IconName> = { success: 'check', error: 'alert', info: 'info' };

/** Routes that show the tab bar – the toast sits above it there. */
const TAB_ROUTES = new Set(['/', '/fellesskap', '/innboks', '/meg']);

/** `.xtoast` bottom 124 with an 86 pt tab bar → 38 pt above the bar. */
const ABOVE_TAB_BAR = 38;
/** Screens without a tab bar or fixed action bar. */
const DEFAULT_BOTTOM = 30;
/** While a sheet is open: 6 pt under the status bar (`.xp:has(.xsheet) .xtoast{top:6px}`). */
const TOP_GAP = 6;

/**
 * `.xtoast` (final 2027) – ink card, radius 14, 18 px lime icon, optional lime action («Angre», «Se lagrede»).
 * Never covers a control: above the tab bar on tab screens, above a screen's fixed action bar when the screen
 * registers one (`useToastOffset`), and at the top of the screen while a bottom sheet is open. Auto-hides after 2.5 s.
 * Mounted once at the app root.
 */
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [item, setItem] = useState<ToastItem | null>(null);
  const [sheetOpen, setSheetOpen] = useState(sheetState.count() > 0);
  // an external store, not state + effect: a screen opened by a deep link registers its offset before this root
  // component's effects run, and a subscribe-in-effect missed it (the toast then sat on «Hopp over», 2026-12-30)
  const screenOffset = useSyncExternalStore(toastOffset.subscribe, toastOffset.current, toastOffset.current);
  const p = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => sheetState.subscribe((n) => setSheetOpen(n > 0)), []);

  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    p.set(
      withTiming(0, { duration: 180 }, (done) => {
        if (done) runOnJS(setItem)(null);
      }),
    );
  }, [p]);

  useEffect(() => {
    const unsub = toast.subscribe((next) => {
      if (timer.current) clearTimeout(timer.current);
      setItem(next);
      p.set(0);
      // `xUp .25s var(--ease)`: 10 px up while fading in
      p.set(withTiming(1, { duration: motion.durations.toast, easing: Easing.bezier(...motion.ease) }));
      timer.current = setTimeout(dismiss, motion.durations.toastVisible);
    });
    return () => {
      unsub();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [dismiss, p]);

  const anim = useAnimatedStyle(() => ({
    opacity: Math.min(p.value, 1),
    transform: [{ translateY: (1 - p.value) * (sheetOpen ? -10 : 10) }],
  }));

  if (!item) return null;

  const fromBottom =
    item.bottom ?? screenOffset ?? (TAB_ROUTES.has(pathname) ? sizes.navHeight + ABOVE_TAB_BAR : DEFAULT_BOTTOM);
  const place = sheetOpen ? { top: insets.top + TOP_GAP } : { bottom: fromBottom + insets.bottom };
  const error = item.kind === 'error';

  return (
    <Animated.View pointerEvents="box-none" style={[styles.wrap, place, shadow.shLg, anim]} testID="toast">
      <View style={[styles.toast, sheetOpen && styles.toastTop]} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Icon name={item.icon ?? ICON[item.kind]} size={18} color={error ? colors.urgentOnInk : colors.lime} />
        <Text style={[text.toast, styles.msg]}>{item.text}</Text>
        {item.action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.action.label}
            hitSlop={8}
            onPress={() => {
              item.action?.onPress();
              dismiss();
            }}
            style={styles.ta}
          >
            <Text style={text.toastAction} numberOfLines={1}>
              {item.action.label}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, borderRadius: radius.toast, zIndex: 60 },
  // `.xtoast`: padding 13 14 13 16, gap 10
  toast: {
    backgroundColor: colors.ink,
    borderRadius: radius.toast,
    paddingVertical: 13,
    paddingLeft: 16,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toastTop: { paddingVertical: 11 },
  msg: { flex: 1 },
  ta: { marginLeft: 'auto', minHeight: 32, paddingVertical: 6, paddingHorizontal: 4, justifyContent: 'center' },
});

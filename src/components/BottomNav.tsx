import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { useNewOfferCount, useUnreadConversationCount } from '@/api/queries';
import { colors, motion, radius, shadow, sizes, text } from '@/theme/theme';
import { CountBadge } from './ui/Badges';
import { Icon, type IconKey } from './ui/Icon';
import { MenySheet } from './MenySheet';
import { LeggUtChooser } from './LeggUtChooser';
import { router, usePathname } from 'expo-router';
import { menuReturn } from '@/lib/menuReturn';
import { useOnceTip } from '@/lib/onceTips';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { CoachTip } from './ui/CoachTip';

export type NavTarget = 'oppdrag' | 'fellesskap' | 'innboks';

type Slot = { target: NavTarget; label: string; icon: IconKey };

const LEFT: Slot[] = [
  { target: 'oppdrag', label: nb.tabs.oppdrag, icon: 'clip' },
  { target: 'fellesskap', label: nb.tabs.fellesskap, icon: 'users' },
];
const RIGHT: Slot[] = [{ target: 'innboks', label: nb.tabs.innboks, icon: 'msg' }];

/** Total height the floating bar covers, for screens that pad their scroll content. */
export const NAV_OCCUPIED = sizes.navHeight + sizes.navBottom;

/** One tab in the floating bar: icon in a 40 px circle (lime when active) + label. */
export function NavItem({
  label,
  icon,
  active,
  badge = 0,
  offers = 0,
  onPress,
}: {
  label: string;
  icon: IconKey;
  active: boolean;
  badge?: number;
  /** new tilbud (0109): only read out. The lime dot next to the red count looked like a glitch (2026-11-17);
   *  Innboks itself shows «Trenger deg nå · N tilbud å svare på». */
  offers?: number;
  onPress: () => void;
}) {
  const fg = active ? colors.limeDeep : colors.mute;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${badge > 0 ? `${label}, ${badge} ${badge === 1 ? 'ulest' : 'uleste'}` : label}${offers > 0 ? `, ${nb.innboks.tray.offers(offers)}` : ''}`}
      style={styles.item}
      onPress={onPress}
    >
      <View style={styles.ni}>
        {/* its own view, mounted when the tab turns active: Android dropped the round corners when the
            background was added to the existing view, and the circle became a square (2026-11-18) */}
        {active ? <View style={styles.niOn} testID="nav-active-bubble" /> : null}
        {/* its own box after the circle: on the web and in Safari an absolute view paints above a bare icon (2026-11-19) */}
        <View testID="nav-icon">
          <Icon name={icon} size={sizes.navIcon} color={fg} />
        </View>
        {badge > 0 ? <CountBadge count={badge} style={styles.count} /> : null}
      </View>
      <Text style={[text.tabLabel, { color: fg }]} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * `.fab` – raised 62 px button. Press: scale .9 + rotate 90°. Lime «Legg ut» for adults; the youth
 * bar has a blue «Tilby hjelp», since offering help is what a youth account can post.
 */
export function PostButton({
  onPress,
  label = nb.tabs.leggUt,
  icon = 'plus',
  blue = false,
}: {
  onPress: () => void;
  label?: string;
  icon?: IconKey;
  blue?: boolean;
}) {
  const p = useSharedValue(0);
  const spin = !blue;
  const anim = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - 0.1 * p.value }, { rotate: spin ? `${90 * p.value}deg` : '0deg' }],
  }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.fabw}
      onPressIn={() => p.set(withTiming(1, { duration: 200 }))}
      onPressOut={() => p.set(withSpring(0, motion.spring))}
      onPress={onPress}
    >
      <View style={[styles.fabShadow, blue ? shadow.fabBlue : shadow.fab]}>
        {/* rotation lives on an inner view (COMPONENTS.md: never on the animated host) */}
        <Animated.View style={[styles.fab, blue && styles.fabBlue, anim]}>
          <Icon name={icon} size={sizes.fabIcon} color={blue ? colors.white : colors.ink} strokeWidth={2.4} />
        </Animated.View>
      </View>
      <Text style={[text.tabLabel, styles.fabLabel]} maxFontSizeMultiplier={1.2} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The floating, blurred `.nav` frame. Children are the tab items. */
export function NavFrame({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={nb.a11y.mainMenu}
      style={[styles.nav, shadow.nav, { bottom: sizes.navBottom + insets.bottom }]}
    >
      <View style={styles.bg} pointerEvents="none">
        <BlurView intensity={40} tint="light" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, styles.bgTint]} />
      </View>
      {children}
    </View>
  );
}

/**
 * `.nav` – floating tab bar: Oppdrag · Fellesskap · (Legg ut) · Innboks · Meny.
 * Rendered by the router-driven `TabBar` and by `StaticBottomNav`.
 */
export function BottomNav({
  active,
  onNavigate,
  onLeggUt,
}: {
  active: NavTarget | 'leggUt' | null;
  onNavigate: (target: NavTarget) => void;
  onLeggUt: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  // the first time on Oppdrag: show where to post (once per phone)
  const leggUtTip = useOnceTip('leggUt', active === 'oppdrag' && !!me.onboardedAt);
  // back from a page opened in Meny: Meny opens again on the screen it was opened on
  const path = usePathname();
  const [seenPath, setSeenPath] = useState(path);
  if (path !== seenPath) {
    setSeenPath(path);
    if (menuReturn.take(path)) setMenuOpen(true);
  }
  // «Hva vil du legge ut?» – an oppdrag, or what you can help with (0076)
  const [chooseOpen, setChooseOpen] = useState(false);
  const unreadInbox = useUnreadConversationCount();
  const newOffers = useNewOfferCount();

  const slot = (s: Slot) => (
    <NavItem
      key={s.target}
      label={s.label}
      icon={s.icon}
      active={active === s.target}
      badge={s.target === 'innboks' ? unreadInbox : 0}
      offers={s.target === 'innboks' ? newOffers : 0}
      onPress={() => onNavigate(s.target)}
    />
  );

  return (
    <>
      {leggUtTip.show ? (
        <View style={[styles.tipWrap, { bottom: sizes.navBottom + insets.bottom + sizes.navHeight + 22 }]} pointerEvents="box-none">
          <CoachTip
            icon="plus"
            title={nb.tips.leggUtTitle}
            body={nb.tips.leggUtBody}
            okLabel={nb.tips.ok}
            onDone={leggUtTip.done}
            testID="tip-legg-ut"
          />
        </View>
      ) : null}
      <NavFrame>
        {LEFT.map(slot)}
        <PostButton
          onPress={() => {
            leggUtTip.done();
            setChooseOpen(true);
          }}
        />
        {RIGHT.map(slot)}
        <NavItem label={nb.tabs.meny} icon="menu" active={menuOpen} onPress={() => setMenuOpen(true)} />
      </NavFrame>

      <MenySheet visible={menuOpen} onClose={() => setMenuOpen(false)} from={path} />
      <LeggUtChooser
        visible={chooseOpen}
        onClose={() => setChooseOpen(false)}
        onPick={(k) => {
          setChooseOpen(false);
          if (k === 'need') onLeggUt();
          else router.push('/legg-ut/tilbyr');
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  tipWrap: { position: 'absolute', left: 16, right: 16, zIndex: 40 },
  nav: {
    position: 'absolute',
    left: sizes.navSide,
    right: sizes.navSide,
    height: sizes.navHeight,
    borderRadius: radius.nav,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
    zIndex: 30,
  },
  bg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius.nav, overflow: 'hidden' },
  bgTint: { backgroundColor: colors.navBg },
  item: { flex: 1, height: 66, alignItems: 'center', justifyContent: 'center', gap: 2 },
  // A perfect circle on both platforms: equal sides, half radius, and never squeezed by the
  // flex row (a shrunk side turned the bubble into a rounded square on Android).
  ni: {
    width: sizes.navItemCircle,
    height: sizes.navItemCircle,
    borderRadius: sizes.navItemCircle / 2,
    borderCurve: 'circular',
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  niOn: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: sizes.navItemCircle,
    height: sizes.navItemCircle,
    borderRadius: sizes.navItemCircle / 2,
    flexShrink: 0,
    backgroundColor: colors.limeTint,
  },
  count: { position: 'absolute', top: -4, right: -6 },
  // «Legg ut» under the button (asked 2026-11-03); label (11) + gap (5) take the place of the old 16 px bottom padding,
  // so the button stays as raised as before.
  fabw: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: -30, gap: 5 },
  fabLabel: { color: colors.mute },
  fabShadow: { width: sizes.fab, height: sizes.fab, borderRadius: sizes.fab / 2 },
  fabBlue: { backgroundColor: colors.cyan2 },
  fab: {
    width: sizes.fab,
    height: sizes.fab,
    borderRadius: sizes.fab / 2,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

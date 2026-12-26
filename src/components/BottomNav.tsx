import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { useNewOfferCount, useUnreadConversationCount } from '@/api/queries';
import { colors, fonts, motion, radius, shadow, sizes, text } from '@/theme/theme';
import { CountBadge } from './ui/Badges';
import { Icon, type IconName } from './ui/Icon';
import { Avatar } from './ui/Avatar';
import { LeggUtChooser } from './LeggUtChooser';
import { router } from 'expo-router';
import { useOnceTip } from '@/lib/onceTips';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { CoachTip } from './ui/CoachTip';

export type NavTarget = 'oppdrag' | 'fellesskap' | 'innboks' | 'meg';

type Slot = { target: NavTarget; label: string; icon: IconName };

const LEFT: Slot[] = [
  { target: 'oppdrag', label: nb.tabs.oppdrag, icon: 'home' },
  { target: 'fellesskap', label: nb.tabs.fellesskap, icon: 'users' },
];

/** Total height the floating bar covers, for screens that pad their scroll content. */
export const NAV_OCCUPIED = sizes.navHeight + sizes.navBottom;

/**
 * One tab in the `.tabbar`: 23 px icon (ink when active, grey otherwise) over an 11 px label.
 * `avatar` draws the «Meg» initials circle instead of an icon, ringed in ink when active.
 */
export function NavItem({
  label,
  icon,
  avatar,
  active,
  badge = 0,
  offers = 0,
  onPress,
}: {
  label: string;
  icon?: IconName;
  avatar?: { initials: string; uri?: string | null };
  active: boolean;
  badge?: number;
  /** new tilbud (0109): only read out. The lime dot next to the red count looked like a glitch (2026-11-17);
   *  Meldinger itself shows «Trenger deg nå · N tilbud å svare på». */
  offers?: number;
  onPress: () => void;
}) {
  const fg = active ? colors.ink : colors.tabIcon;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${badge > 0 ? `${label}, ${badge} ${badge === 1 ? 'ulest' : 'uleste'}` : label}${offers > 0 ? `, ${nb.innboks.tray.offers(offers)}` : ''}`}
      style={styles.item}
      onPress={onPress}
    >
      <View style={styles.ti} testID="nav-icon">
        {avatar ? (
          <View style={[styles.me, active && styles.meOn]} testID={active ? 'nav-me-active' : undefined}>
            <Avatar initials={avatar.initials} uri={avatar.uri} me size={26} />
          </View>
        ) : icon ? (
          <Icon name={icon} size={sizes.navIcon} color={fg} />
        ) : null}
        {badge > 0 ? <CountBadge count={badge} style={styles.count} /> : null}
      </View>
      <Text style={[text.tabLabel, active ? styles.labelOn : styles.label]} maxFontSizeMultiplier={1.2} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * `.tabbar a .plus` – 48 px ink circle with a lime plus, no label (read out as «Legg ut», or «Tilby hjelp»
 * in the youth bar). Press: scale .9 + rotate 90°.
 */
export function PostButton({
  onPress,
  label = nb.tabs.leggUt,
  icon = 'plus',
}: {
  onPress: () => void;
  label?: string;
  icon?: IconName;
  /** @deprecated the 2027 youth bar uses the same ink button as adults. */
  blue?: boolean;
}) {
  const p = useSharedValue(0);
  const reduced = useReducedMotion();
  const anim = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - 0.1 * p.value }, { rotate: reduced ? '0deg' : `${90 * p.value}deg` }],
  }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.item}
      onPressIn={() => p.set(withTiming(1, { duration: 200 }))}
      onPressOut={() => p.set(withSpring(0, motion.spring))}
      onPress={onPress}
    >
      {/* rotation lives on an inner view (COMPONENTS.md: never on the animated host) */}
      <Animated.View style={[styles.plus, anim]} testID="nav-plus">
        <Icon name={icon} size={sizes.fabIcon} color={colors.lime} strokeWidth={2} />
      </Animated.View>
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
 * `.tabbar` – floating capsule: Hjem · Fellesskap · (+) · Meldinger · Meg. The + asks «Hva vil du legge ut?».
 * Rendered by the router-driven `TabBar`.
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
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  // the first time on Hjem: show where to post (once per phone)
  const leggUtTip = useOnceTip('leggUt', active === 'oppdrag' && !!me.onboardedAt);
  // «Hva vil du legge ut?» – an oppdrag, or what you can help with (0076)
  const [chooseOpen, setChooseOpen] = useState(false);
  const unreadInbox = useUnreadConversationCount();
  const newOffers = useNewOfferCount();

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
        {LEFT.map((s) => (
          <NavItem key={s.target} label={s.label} icon={s.icon} active={active === s.target} onPress={() => onNavigate(s.target)} />
        ))}
        <PostButton
          onPress={() => {
            leggUtTip.done();
            setChooseOpen(true);
          }}
        />
        <NavItem
          label={nb.tabs.innboks}
          icon="msg"
          active={active === 'innboks'}
          badge={unreadInbox}
          offers={newOffers}
          onPress={() => onNavigate('innboks')}
        />
        <NavItem
          label={nb.tabs.meg}
          avatar={{ initials: me.initials, uri: me.avatarUrl }}
          active={active === 'meg'}
          onPress={() => onNavigate('meg')}
        />
      </NavFrame>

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
    paddingHorizontal: 6,
    zIndex: 30,
  },
  bg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius.nav, overflow: 'hidden' },
  bgTint: { backgroundColor: colors.navBg },
  // five equal columns (`grid-template-columns: repeat(5, 1fr)`)
  item: { flex: 1, minWidth: 0, height: sizes.navHeight, alignItems: 'center', justifyContent: 'center', gap: 4 },
  ti: { width: 28, height: 26, alignItems: 'center', justifyContent: 'center' },
  label: { color: colors.tabLabel },
  labelOn: { color: colors.ink, fontFamily: fonts.bodySemi },
  // `.bd` – top -5, left 17, white 2px ring
  count: { position: 'absolute', top: -5, left: 17, borderWidth: 2, borderColor: colors.white },
  me: { width: 26, height: 26, borderRadius: 13 },
  // `.tabbar a.on .me` – 2px white gap, then a 1.5px ink ring
  meOn: { boxShadow: `0 0 0 2px ${colors.white}, 0 0 0 3.5px ${colors.ink}` },
  plus: {
    width: sizes.tabPlus,
    height: sizes.tabPlus,
    borderRadius: sizes.tabPlus / 2,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

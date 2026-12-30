import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { useNewOfferCount, useUnreadConversationCount } from '@/api/queries';
import { colors, fonts, motion, shadow, sizes, text } from '@/theme/theme';
import { Icon, type IconName } from './ui/Icon';
import { Image } from './ui/Image';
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

/** Height of the bar above the home indicator, for screens that pad their scroll content (add the bottom inset). */
export const NAV_OCCUPIED = sizes.navHeight + sizes.navBottom;

/** Tab labels are fixed chrome: capped at 1.2× text size (change log round 12). */
const LABEL_CAP = 1.2;
/** `.xtab .me` – the «Meg» avatar circle. */
const ME_SIZE = 26;

/**
 * One tab in the `.xtab` bar: 24 px icon in a 56 × 30 box over an 11 px label (#5F6476; ink 700 when active).
 * The active icon is the solid version (home-f, users-f, msg-f). `avatar` draws the «Meg» circle instead:
 * outlined grey, ink with white initials when active.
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
      accessibilityLabel={`${badge > 0 ? `${label}, ${nb.ui.unread(badge)}` : label}${offers > 0 ? `, ${nb.innboks.tray.offers(offers)}` : ''}`}
      style={styles.item}
      onPress={onPress}
    >
      <View style={styles.ti} testID="nav-icon">
        {avatar ? (
          <View style={[styles.me, active ? styles.meOn : styles.meOff]} testID={active ? 'nav-me-active' : undefined}>
            {avatar.uri ? (
              <Image source={{ uri: avatar.uri }} style={styles.meImg} />
            ) : (
              <Text style={[styles.meText, { color: active ? colors.white : colors.tabLabel }]} maxFontSizeMultiplier={1}>
                {avatar.initials.slice(0, 2).toUpperCase()}
              </Text>
            )}
          </View>
        ) : icon ? (
          <Icon name={icon} size={sizes.navIcon} color={fg} filled={active} />
        ) : null}
        {badge > 0 ? (
          <View style={styles.bd} testID="nav-badge">
            <Text style={text.count} maxFontSizeMultiplier={LABEL_CAP}>
              {badge > 99 ? '99+' : badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={[text.tabBarLabel, active ? styles.labelOn : styles.label]} maxFontSizeMultiplier={LABEL_CAP} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * `.xtab .plus` – 56 px ink circle with a lime plus, raised 29 pt into the bar's notch, no label (read out as
 * «Legg ut»). Press: scale .9 + rotate 90°.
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
      <View style={styles.plusLift}>
        {/* rotation lives on an inner view (COMPONENTS.md: never on the animated host) */}
        <Animated.View style={[styles.plus, shadow.tabPlus, anim]} testID="nav-plus">
          <Icon name={icon} size={sizes.fabIcon} color={colors.lime} strokeWidth={2} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

/** `.xtab::before` – the white bar with a round notch behind the raised + (and a hairline along the top edge). */
function NotchBackground({ width, height }: { width: number; height: number }) {
  const c = width / 2;
  // the design's 390-wide path, re-centred on the real width so the notch never stretches
  const edge = `M0 0.5H${c - 46}C${c - 39.5} 0.5 ${c - 35.5} 2.5 ${c - 35.5} 6A35.5 35.5 0 0 0 ${c + 35.5} 6C${c + 35.5} 2.5 ${c + 39.5} 0.5 ${c + 46} 0.5H${width}`;
  const fill = `M0 0H${c - 46}C${c - 39} 0 ${c - 35} 2 ${c - 35} 6A35 35 0 0 0 ${c + 35} 6C${c + 35} 2 ${c + 39} 0 ${c + 46} 0H${width}V${height}H0Z`;
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path d={fill} fill={colors.navBg} />
      <Path d={edge} fill="none" stroke={colors.tabLine} strokeWidth={1} />
    </Svg>
  );
}

/**
 * The `.xtab` frame: full width at the bottom, white, the bottom safe area included. `notch` (default) draws the
 * curve round the raised + button; `notch={false}` is the four-tab youth bar (`.xtab.u4`: straight top line).
 */
export function NavFrame({ children, notch = true }: { children: ReactNode; notch?: boolean }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const height = sizes.navHeight + insets.bottom;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={nb.a11y.mainMenu}
      style={[styles.nav, { height, paddingBottom: insets.bottom }, !notch && styles.navPlain]}
    >
      {notch ? <NotchBackground width={width} height={height} /> : null}
      {children}
    </View>
  );
}

/**
 * `.xtab` – Hjem · Fellesskap · (+) · Meldinger · Meg. The + asks «Hva vil du legge ut?». The Meldinger badge is
 * the number of unread conversations (one source: `useUnreadConversationCount`). Rendered by the router-driven `TabBar`.
 */
export function BottomNav({
  active,
  onNavigate,
  onLeggUt,
  tips = true,
}: {
  active: NavTarget | 'leggUt' | null;
  onNavigate: (target: NavTarget) => void;
  onLeggUt: () => void;
  /** false on screens opened from Hjem (Alle oppdrag, Kart …): the «Legg ut» tip belongs to Hjem itself */
  tips?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  // the first time on Hjem: show where to post (once per phone)
  const leggUtTip = useOnceTip('leggUt', tips && active === 'oppdrag' && !!me.onboardedAt);
  // «Hva vil du legge ut?» – an oppdrag, or what you can help with (0076)
  const [chooseOpen, setChooseOpen] = useState(false);
  const unreadInbox = useUnreadConversationCount();
  const newOffers = useNewOfferCount();

  return (
    <>
      {leggUtTip.show ? (
        <View style={[styles.tipWrap, { bottom: insets.bottom + sizes.navHeight + sizes.fabLift + 12 }]} pointerEvents="box-none">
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
  // `.xtab`: five equal columns, padding 7 4 (the home indicator area comes from the safe area)
  nav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingTop: 7,
    paddingHorizontal: 4,
    zIndex: 30,
  },
  navPlain: { backgroundColor: colors.navBg, boxShadow: `0 -1px 0 ${colors.tabLine}` },
  item: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'flex-end', gap: 4, paddingBottom: 6 },
  ti: { width: 56, height: 30, alignItems: 'center', justifyContent: 'center' },
  label: { color: colors.tabLabel },
  labelOn: { color: colors.ink, fontFamily: fonts.bodyBold },
  // `.xtab .bd` – top -3, left 31, 2 px white ring
  bd: {
    position: 'absolute',
    top: -3,
    left: 31,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: `0 0 0 2px ${colors.white}`,
  },
  me: { width: ME_SIZE, height: ME_SIZE, borderRadius: ME_SIZE / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  meOff: { backgroundColor: colors.white, boxShadow: `inset 0 0 0 1.5px ${colors.tabLabel}` },
  meOn: { backgroundColor: colors.ink },
  meImg: { width: ME_SIZE, height: ME_SIZE },
  meText: { fontFamily: fonts.display, fontSize: 10.5, lineHeight: 12 },
  plusLift: { flex: 1, alignSelf: 'stretch', alignItems: 'center' },
  // `.pc`: 56 round, translateY(-29)
  plus: {
    width: sizes.tabPlus,
    height: sizes.tabPlus,
    borderRadius: sizes.tabPlus / 2,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -(sizes.fabLift + 2),
  },
});

/**
 * Onboarding · Start (design/final-2027/source/Ny-Main.html): three intro pages that change by themselves every
 * 4.5 s (pause button top right, tap the panel or a dot to change page), then «Fortsett med Vipps», «Under 18?
 * Ungdomskonto» and the legal line, always on screen. The cards on the panels are an illustration of the app,
 * not real people.
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import nb from '@/i18n/nb';
import { rememberInviter } from '@/lib/invite';
import { colors, fonts, radius, shadow, text } from '@/theme/theme';
import { Image } from '@/components/ui/Image';
import { Icon, Pill, VippsButton } from '@/components/ui';

const logo = require('../../../assets/logo-icon.png');

const t = nb.xStart.welcome;
const PAGES = 3;
/** The design's interval: a page stays this long before the next one comes in. */
const PAGE_MS = 4500;
/** `.mn-sl` fades and slides in over .35 s from 24 pt to the right. */
const SLIDE_MS = 350;
const SLIDE_FROM = 24;
/** `.mn-dots button.on` grows from 8 to 22 over .25 s. */
const DOT_MS = 250;
const DOT_HIT = { top: 18, bottom: 18, left: 3, right: 3 };

// ------------------------------------------------------------------
// The three panels (`.mn-art`)
// ------------------------------------------------------------------

/** `.mn-c` – a neighbour on a white card: initials, name, a meta line and (optionally) a price. */
function PersonCard({ ini, name, meta, price, verified }: { ini: string; name: string; meta: string; price?: string; verified?: boolean }) {
  return (
    <View style={[styles.card, shadow.startCard]}>
      <View style={styles.av}>
        <Text style={styles.avText} maxFontSizeMultiplier={1.2}>
          {ini}
        </Text>
      </View>
      <View style={styles.cardText}>
        <View style={styles.nameRow}>
          <Text style={styles.cardName} numberOfLines={1}>
            {name}
          </Text>
          {verified ? <Icon name="verified" size={14} color={colors.blue} /> : null}
        </View>
        <Text style={styles.cardMeta} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      {price ? <Text style={styles.cardPrice}>{price}</Text> : null}
    </View>
  );
}

function PanelHelp() {
  return (
    <>
      <View style={styles.job}>
        <Text style={styles.jobMeta}>{t.jobMeta}</Text>
        <Text style={styles.jobTitle}>{t.job}</Text>
        <Text style={styles.jobSub}>{t.jobSub}</Text>
      </View>
      {t.offers.map((o) => (
        <PersonCard key={o.ini} ini={o.ini} name={o.name} meta={o.meta} price={o.price} />
      ))}
    </>
  );
}

function PanelEarn() {
  return (
    <>
      <View style={[styles.bubble, styles.bubbleIn, shadow.startBubble]}>
        <Text style={styles.bubbleText}>{t.ask}</Text>
      </View>
      <View style={[styles.bubble, styles.bubbleOut]}>
        <Text style={[styles.bubbleText, styles.white]}>{t.reply}</Text>
      </View>
      <View style={[styles.sum, shadow.startCard]}>
        <View>
          <Text style={styles.sumLabel}>{t.sumLabel}</Text>
          <Text style={styles.sumValue}>{t.sum}</Text>
        </View>
        <Pill label={t.dealPill} tone="green" />
      </View>
    </>
  );
}

function PanelSafe() {
  return (
    <>
      <PersonCard ini={t.neighbourIni} name={t.neighbour} meta={t.neighbourMeta} verified />
      {[
        { icon: 'mappin' as const, label: t.area },
        { icon: 'lock' as const, label: t.address },
      ].map((r) => (
        <View key={r.label} style={[styles.trust, shadow.startBubble]}>
          <Icon name={r.icon} size={18} color={colors.ok} />
          <Text style={styles.trustText}>{r.label}</Text>
        </View>
      ))}
    </>
  );
}

const PANELS = [PanelHelp, PanelEarn, PanelSafe];

/** `.mn-sl` – one page: the panel, its title and line. Only the shown page can be touched or read out. */
function Slide({ index, active }: { index: number; active: boolean }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    p.set(reduced ? (active ? 1 : 0) : withTiming(active ? 1 : 0, { duration: SLIDE_MS, easing: Easing.out(Easing.ease) }));
  }, [active, reduced, p]);
  const anim = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ translateX: (1 - p.get()) * SLIDE_FROM }] }));
  const Panel = PANELS[index];
  return (
    <Animated.View
      style={[styles.slide, anim]}
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
    >
      <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Panel />
      </View>
      <Text style={styles.h1}>{t.pages[index].title}</Text>
      <Text style={styles.lead}>{t.pages[index].body}</Text>
    </Animated.View>
  );
}

/** `.mn-dots button` – 8 pt dot, the shown page's dot is 22 pt wide and ink. */
function Dot({ index, on, onPress }: { index: number; on: boolean; onPress: () => void }) {
  const w = useSharedValue(on ? 22 : 8);
  useEffect(() => {
    w.set(withTiming(on ? 22 : 8, { duration: DOT_MS }));
  }, [on, w]);
  const anim = useAnimatedStyle(() => ({ width: w.get() }));
  return (
    <Pressable
      onPress={onPress}
      hitSlop={DOT_HIT}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={t.goTo(index + 1)}
    >
      <Animated.View style={[styles.dot, on && styles.dotOn, anim]} />
    </Pressable>
  );
}

// ------------------------------------------------------------------
// Screen
// ------------------------------------------------------------------

export function WelcomeScreen() {
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  useEffect(() => {
    void rememberInviter(typeof ref === 'string' ? ref : undefined);
  }, [ref]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [page, setPage] = useState(0);
  // with reduced motion the pages don't change by themselves; the play button still starts them
  const [play, setPlay] = useState(!reduced);

  // a new page always gets its full 4.5 s, also after a tap
  useEffect(() => {
    if (!play) return;
    const id = setTimeout(() => setPage((p) => (p + 1) % PAGES), PAGE_MS);
    return () => clearTimeout(id);
  }, [play, page]);

  const next = () => setPage((p) => (p + 1) % PAGES);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.top}>
        <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel={t.brand}>
          <Image source={logo} style={styles.logo} resizeMode="contain" />
          <Text style={text.brand}>{t.brand}</Text>
        </View>
        <Pressable
          onPress={() => setPlay((v) => !v)}
          style={styles.play}
          accessibilityRole="button"
          accessibilityLabel={play ? t.pause : t.play}
          testID="welcome-play"
        >
          <Icon name={play ? 'pause' : 'play'} size={16} color={colors.ink} />
        </Pressable>
      </View>

      {/* tapping the panel shows the next page; the dots below do the same for a screen reader */}
      <Pressable style={styles.stage} onPress={next} accessible={false}>
        {Array.from({ length: PAGES }, (_, i) => (
          <Slide key={i} index={i} active={page === i} />
        ))}
      </Pressable>

      <View style={styles.dots} accessibilityRole="tablist" accessibilityLabel={t.dots}>
        {Array.from({ length: PAGES }, (_, i) => (
          <Dot key={i} index={i} on={page === i} onPress={() => setPage(i)} />
        ))}
      </View>

      <View style={[styles.foot, { paddingBottom: Math.max(34, insets.bottom + 10) }]}>
        <VippsButton onPress={() => router.push('/logg-inn')} testID="welcome-vipps" />
        {/* the age comes from Vipps, so the youth account starts with the same login */}
        <Pressable onPress={() => router.push('/logg-inn')} style={styles.youth} hitSlop={{ top: 6, bottom: 6 }} accessibilityRole="link">
          <Text style={styles.youthText}>{t.youth}</Text>
        </Pressable>
        <Text style={styles.legal}>
          {t.legalPre}
          <Text style={styles.legalLink} accessibilityRole="link" onPress={() => router.push('/vilkar')}>
            {t.legalTerms}
          </Text>
          {t.legalMid}
          <Text style={styles.legalLink} accessibilityRole="link" onPress={() => router.push('/personvern')}>
            {t.legalPrivacy}
          </Text>
          {t.legalPost}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  white: { color: colors.white },
  // `.mn-top`
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6, paddingHorizontal: 20 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 30, height: 30 },
  play: { minWidth: 44, minHeight: 44, marginRight: -14, alignItems: 'center', justifyContent: 'center' },
  // `.mn-st` / `.mn-sl`
  stage: { flex: 1, minHeight: 0 },
  slide: { ...StyleSheet.absoluteFill, paddingTop: 10, paddingHorizontal: 20 },
  art: { flex: 1, minHeight: 0, borderRadius: radius.card, backgroundColor: colors.warm, overflow: 'hidden', justifyContent: 'center', gap: 10, padding: 22 },
  h1: { ...text.pageTitle, marginTop: 22, marginBottom: 6 },
  lead: { ...text.bodyLg, color: colors.ink2, maxWidth: 330 },
  // page 1
  job: { padding: 16, borderRadius: radius.card, backgroundColor: colors.ink },
  jobMeta: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 14, color: colors.lime },
  jobTitle: { ...text.cardHead, marginTop: 6, color: colors.white },
  jobSub: { marginTop: 4, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 16.2, color: colors.onInk75 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.card, backgroundColor: colors.white },
  av: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  avText: { fontFamily: fonts.display, fontSize: 13, color: colors.ink2 },
  cardText: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardName: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink },
  cardMeta: { marginTop: 2, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  cardPrice: { fontFamily: fonts.display, fontSize: 15, lineHeight: 18, color: colors.ink },
  // page 2
  bubble: { maxWidth: '78%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18 },
  bubbleIn: { alignSelf: 'flex-start', backgroundColor: colors.white, borderBottomLeftRadius: 6 },
  bubbleOut: { alignSelf: 'flex-end', backgroundColor: colors.ink, borderBottomRightRadius: 6 },
  bubbleText: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 19.6, color: colors.ink },
  sum: { marginTop: 6, padding: 16, borderRadius: radius.card, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sumLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 16, color: colors.mute },
  sumValue: { marginTop: 4, fontFamily: fonts.display, fontSize: 26, lineHeight: 28, color: colors.ink },
  // page 3
  trust: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.startTrust, backgroundColor: colors.white },
  trustText: { flex: 1, minWidth: 0, fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16.8, color: colors.ink },
  // `.mn-dots`
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: 16 },
  dot: { height: 8, borderRadius: 4, backgroundColor: colors.line },
  dotOn: { backgroundColor: colors.ink },
  // `.mn-f`
  foot: { paddingTop: 16, paddingHorizontal: 20 },
  youth: { alignSelf: 'center', marginTop: 12, padding: 8 },
  youthText: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 16, color: colors.ink, textDecorationLine: 'underline' },
  legal: { marginTop: 8, fontFamily: fonts.body, fontSize: 12, lineHeight: 16.8, color: colors.mute, textAlign: 'center' },
  legalLink: { textDecorationLine: 'underline' },
});

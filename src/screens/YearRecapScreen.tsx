import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeInRight, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import nb from '@/i18n/nb';
import { useYearRecap } from '@/api/queries';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import type { YearRecap } from '@/domain/types';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { leaveFlow } from '@/lib/nav';
import { captureViewAsFile, shareImageFile } from '@/lib/share';
import { toast } from '@/lib/toast';
import { colors, fonts, motion, radius, text } from '@/theme/theme';
import { BrandMark } from '@/components/BrandMark';
import { Button, Icon, IconButton, Skeleton } from '@/components/ui';

const t = nb.etter.ar;

type Tone = 'navy' | 'lime' | 'white';
/** [background, text, big number] per tone: the design's NAVY / LIME / WHITE pages. */
const TONES: Record<Tone, { bg: string; fg: string; num: string }> = {
  navy: { bg: colors.ink, fg: colors.white, num: colors.lime },
  lime: { bg: colors.lime, fg: colors.ink, num: colors.ink },
  white: { bg: colors.white, fg: colors.ink, num: colors.ink },
};
// pages take turns in this order; the share card is always navy
const TONE_ORDER: Tone[] = ['navy', 'lime', 'white'];

type Page = { num: string; line: string };

/** The number pages, from my own recap. A page with nothing to say (no top category, no takkekort) is left out. */
function buildPages(r: YearRecap, year: number, first: string): Page[] {
  const pages: Page[] = [
    { num: String(year), line: t.intro(first) },
    { num: String(r.helped), line: t.helped(r.helped) },
    { num: String(r.gotHelp), line: t.gotHelp(r.gotHelp) },
    { num: String(r.neighbours), line: t.neighbours(r.neighbours) },
  ];
  if (r.topCategory) pages.push({ num: categoryLabel(categoryArtId(r.topCategory)), line: t.topCategory });
  if (r.thanks) pages.push({ num: String(r.thanks), line: t.thanks(r.thanks) });
  return pages;
}

/**
 * «Året ditt» (design/2027/screens/AretDitt.dc.html): my year as a story of full-screen number pages, then a
 * card I can share. Only I see it until I share it. Pages turn every 6 s unless paused or reduced motion is on.
 */
export function YearRecapScreen({ year }: { year: number }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const { data, isLoading, isError, isFetching, refetch } = useYearRecap(year);
  const first = me.displayName.split(' ')[0] ?? '';
  // the design's offsets (bars at 54, title row at 66) already include a 54 pt status bar: only a taller
  // notch pushes them down
  const shift = Math.max(0, insets.top - 54);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/meg'));

  const empty = !!data && data.helped + data.gotHelp === 0;
  const story = !!data && !empty;

  const top = (extra?: ReactNode, fg: string = colors.white) => (
    <View style={[styles.top, { top: 66 + shift }]}>
      <Text style={[styles.topTitle, { color: fg }]}>{t.title(year)}</Text>
      {extra}
      <IconButton icon="x" variant="ghost" iconColor={fg} accessibilityLabel={t.close} onPress={close} />
    </View>
  );

  if (story) return <Story recap={data} year={year} first={first} top={top} insetTop={shift} insetBottom={insets.bottom} />;

  return (
    <View style={[styles.stage, { backgroundColor: colors.ink }]}>
      {top()}
      <View style={[styles.body, { top: shift + 130, bottom: insets.bottom + 56 }]}>
        {isLoading ? (
          <View style={styles.gap16} accessibilityLabel={t.loading} accessibilityState={{ busy: true }}>
            <Skeleton width="55%" height={140} radius={22} style={styles.skDark} />
            <Skeleton width="85%" height={26} radius={10} style={styles.skDark} />
          </View>
        ) : isError ? (
          <View style={styles.start}>
            <View style={styles.stateIcon}>
              <Icon name="wifioff" size={26} color={colors.lime} />
            </View>
            <Text style={[text.h1, styles.onInk, styles.mt22]}>{t.errorTitle}</Text>
            <Text style={[text.body, styles.dimText, styles.mt8]}>{t.errorBody}</Text>
            <Button
              label={isFetching ? t.retrying : t.retry}
              icon={isFetching ? 'hourglass' : 'refresh'}
              variant="white"
              block={false}
              style={styles.mt24}
              onPress={() => (isFetching ? undefined : void refetch())}
            />
          </View>
        ) : empty ? (
          <View style={styles.start}>
            <View style={styles.stateIcon}>
              <Icon name="sparkle" size={26} color={colors.lime} />
            </View>
            <Text style={[text.h1, styles.onInk, styles.mt22]}>{t.emptyTitle}</Text>
            <Text style={[text.body, styles.dimText, styles.mt8]}>{t.emptyBody}</Text>
            <Button label={t.findJob} variant="lime" block={false} style={styles.mt24} onPress={() => leaveFlow('/')} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------
// The story: number pages + the share card
// ------------------------------------------------------------------

function Story({
  recap,
  year,
  first,
  top,
  insetTop,
  insetBottom,
}: {
  recap: YearRecap;
  year: number;
  first: string;
  top: (extra: ReactNode, fg: string) => ReactNode;
  insetTop: number;
  insetBottom: number;
}) {
  const pages = buildPages(recap, year, first);
  const count = pages.length + 1; // + the share card
  const last = count - 1;
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  // bumped on every manual step, so the 6 s timer and the bar start over
  const [run, setRun] = useState(0);
  const card = useRef<View>(null);
  const [sharing, setSharing] = useState(false);

  const auto = !reduced;
  const tone = TONES[i === last ? 'navy' : TONE_ORDER[i % TONE_ORDER.length]];

  useEffect(() => {
    if (!auto || paused || i >= last) return;
    const id = setTimeout(() => {
      setI((n) => Math.min(last, n + 1));
      setRun((r) => r + 1);
    }, motion.durations.recapSlide);
    return () => clearTimeout(id);
  }, [auto, paused, i, last, run]);

  const go = (d: number) => {
    const n = Math.max(0, Math.min(last, i + d));
    if (n === i) return;
    setI(n);
    setRun(run + 1);
  };

  const share = async () => {
    if (sharing || !card.current) return;
    setSharing(true);
    try {
      const file = await captureViewAsFile(card.current);
      await shareImageFile(file, { title: t.shareTitle(year), message: t.shareText(year, recap.helped) });
      toast.success(t.shared, { icon: 'check', bottom: 36 });
    } catch {
      toast.error(t.shareFailed);
    } finally {
      setSharing(false);
    }
  };

  const pauseButton =
    auto && i < last ? (
      <IconButton
        icon={paused ? 'play' : 'pause'}
        variant="ghost"
        iconColor={tone.fg}
        accessibilityLabel={paused ? t.play : t.pause}
        onPress={() => {
          setPaused(!paused);
          setRun(run + 1);
        }}
      />
    ) : null;

  const page = i < last ? pages[i] : null;
  const long = !!page && page.num.length > 3;

  return (
    <View style={[styles.stage, { backgroundColor: tone.bg }]}>
      <View style={[styles.prog, { top: insetTop + 54 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: count }, (_, k) => (
          <Segment key={k} state={k < i ? 'done' : k > i ? 'todo' : auto && i < last ? 'cur' : 'done'} color={tone.fg} paused={paused} run={run} />
        ))}
      </View>
      {top(pauseButton, tone.fg)}

      {/* tap zones: left 30 % back, the rest forward. Siblings of the content, never around a button. */}
      {i < last ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={t.prev} onPress={() => go(-1)} style={[styles.zone, styles.zoneL, { top: insetTop + 120 }]} />
          <Pressable accessibilityRole="button" accessibilityLabel={t.next} onPress={() => go(1)} style={[styles.zone, styles.zoneR, { top: insetTop + 120 }]} />
        </>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={t.prev} onPress={() => go(-1)} style={[styles.zone, styles.zoneBack, { top: insetTop + 120 }]} />
      )}
      <Text style={styles.sr} accessibilityLiveRegion="polite">
        {t.page(i + 1, count)}
      </Text>

      {page ? (
        <Animated.View
          key={`p${i}`}
          entering={reduced ? undefined : FadeInRight.duration(450)}
          pointerEvents="none"
          style={[styles.body, styles.end, { top: insetTop + 130, bottom: insetBottom + 250 }]}
        >
          <Text style={[styles.big, long && styles.bigLong, { color: tone.num }]} numberOfLines={1} adjustsFontSizeToFit>
            {page.num}
          </Text>
          <Text style={[styles.line, { color: tone.fg }]}>{page.line}</Text>
        </Animated.View>
      ) : (
        <Animated.View
          key="share"
          entering={reduced ? undefined : FadeInRight.duration(450)}
          style={[styles.body, { top: insetTop + 116, bottom: insetBottom + 28 }]}
        >
          <View ref={card} collapsable={false} style={styles.card}>
            <View style={styles.cardHead}>
              <BrandMark size={24} showWordmark={false} />
              <Text style={styles.cardBrand}>MinNabo</Text>
              <Text style={[text.tSmall, styles.cardYear]}>{year}</Text>
            </View>
            <Text style={styles.cardTitle}>{t.cardTitle(first)}</Text>
            <View style={styles.grid}>
              <CardStat value={recap.helped} label={t.cardHelped} />
              <CardStat value={recap.gotHelp} label={t.cardGotHelp} />
              <CardStat value={recap.neighbours} label={t.cardNeighbours} />
              <CardStat value={recap.thanks} label={t.cardThanks} />
            </View>
            <Text style={[text.cap, styles.mt24]}>{t.site}</Text>
          </View>
          {/* sharing makes an image of the card: not available in the web preview */}
          {Platform.OS !== 'web' ? (
            <Button
              label={sharing ? t.sharing : t.share}
              icon={sharing ? 'hourglass' : 'share'}
              variant="lime"
              style={styles.mt18}
              onPress={() => void share()}
            />
          ) : null}
          <Button
            label={t.again}
            icon="refresh"
            variant="ghostDark"
            style={styles.mt6}
            onPress={() => {
              setI(0);
              setPaused(false);
              setRun(run + 1);
            }}
          />
          <Text style={[text.cap, styles.privacy]}>{t.privacy}</Text>
        </Animated.View>
      )}

      {i === 0 ? (
        <View style={[styles.hint, { bottom: insetBottom + 44 }]} pointerEvents="none">
          <Text style={styles.hintText}>{t.tapHint}</Text>
          <Icon name="arrow" size={18} color={colors.lime} />
        </View>
      ) : null}
    </View>
  );
}

/** One progress segment: full when seen, empty when ahead, filling over 6 s on the current page. */
function Segment({ state, color, paused, run }: { state: 'done' | 'todo' | 'cur'; color: string; paused: boolean; run: number }) {
  const p = useSharedValue(state === 'done' ? 1 : 0);
  useEffect(() => {
    cancelAnimation(p);
    if (state !== 'cur') {
      p.set(state === 'done' ? 1 : 0);
      return;
    }
    // like the design, a pause holds the bar and play starts the page over
    p.set(0);
    if (!paused) p.set(withTiming(1, { duration: motion.durations.recapSlide, easing: Easing.linear }));
  }, [state, paused, run, p]);
  const fill = useAnimatedStyle(() => ({ width: `${p.value * 100}%` }));
  return (
    <View style={styles.seg}>
      <View style={[StyleSheet.absoluteFill, styles.segTrack, { backgroundColor: color }]} />
      <Animated.View style={[styles.segFill, { backgroundColor: color }, fill]} />
    </View>
  );
}

function CardStat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, overflow: 'hidden' },
  prog: { position: 'absolute', left: 16, right: 16, zIndex: 6, flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 3, borderRadius: 2, overflow: 'hidden' },
  segTrack: { opacity: 0.25 },
  segFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 2 },
  top: { position: 'absolute', left: 16, right: 8, zIndex: 6, flexDirection: 'row', alignItems: 'center', gap: 4 },
  topTitle: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16 },
  zone: { position: 'absolute', bottom: 0, zIndex: 2 },
  zoneL: { left: 0, width: '30%' },
  zoneR: { right: 0, width: '70%' },
  // on the share card only «back» is a tap zone: a narrow strip, so it never covers the buttons
  zoneBack: { left: 0, width: 28 },
  sr: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  body: { position: 'absolute', left: 28, right: 28, zIndex: 3, justifyContent: 'center' },
  end: { justifyContent: 'flex-end' },
  start: { alignItems: 'flex-start' },
  big: { fontFamily: fonts.display, fontSize: 168, lineHeight: 168 * 0.86 + 8, letterSpacing: -10 },
  bigLong: { fontSize: 120, lineHeight: 120 * 0.86 + 8, letterSpacing: -7.2 },
  line: { fontFamily: fonts.bodySemi, fontSize: 24, lineHeight: 30, letterSpacing: -0.48, marginTop: 22, maxWidth: 300 },
  hint: { position: 'absolute', left: 28, zIndex: 3, flexDirection: 'row', alignItems: 'center', gap: 8 },
  hintText: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 16, color: colors.lime },
  card: { borderRadius: radius.recapCard, backgroundColor: colors.white, padding: 22 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardBrand: { fontFamily: fonts.display, fontSize: 16, lineHeight: 18, letterSpacing: -0.32, color: colors.ink },
  cardYear: { marginLeft: 'auto' },
  cardTitle: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32.4, letterSpacing: -0.9, color: colors.ink, marginTop: 28 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18, columnGap: 12, marginTop: 22 },
  stat: { width: '47%', gap: 4 },
  statValue: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: -1.36, color: colors.ink },
  statLabel: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  privacy: { textAlign: 'center', marginTop: 6, color: colors.onInk72 },
  stateIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.onInk08, alignItems: 'center', justifyContent: 'center' },
  onInk: { color: colors.white },
  dimText: { color: colors.onInk72 },
  skDark: { backgroundColor: colors.onInk10 },
  gap16: { gap: 16 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt18: { marginTop: 18 },
  mt22: { marginTop: 22 },
  mt24: { marginTop: 24 },
});

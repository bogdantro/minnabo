import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import nb from '@/i18n/nb';
import { useYearRecap } from '@/api/queries';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import type { YearRecap } from '@/domain/types';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { leaveFlow } from '@/lib/nav';
import { captureViewAsFile, shareImageFile } from '@/lib/share';
import { toast } from '@/lib/toast';
import { colors, motion, radius, text } from '@/theme/theme';
import { Image } from '@/components/ui/Image';
import { Button, Icon, IconButton, Skeleton } from '@/components/ui';

const t = nb.xEtter.ar;
const logoIcon = require('../../assets/logo-icon.png');

type Tone = 'navy' | 'lime' | 'white';
/** [background, text, big number] per tone: the design's N / L / W pages (the number takes the text colour). */
const TONES: Record<Tone, { bg: string; fg: string; num: string }> = {
  navy: { bg: colors.ink, fg: colors.white, num: colors.white },
  lime: { bg: colors.lime, fg: colors.ink, num: colors.ink },
  white: { bg: colors.white, fg: colors.ink, num: colors.ink },
};
// pages take turns in this order (N, L, W, N, L, W); the last page is always navy
const TONE_ORDER: Tone[] = ['navy', 'lime', 'white'];
// the big numbers grow with the text size only a little, or «2026» no longer fits (change log: caps)
const BIG_MAX_SCALE = 1.2;
// `.ad-body` side padding and the width of one Bricolage digit at the big size, as a share of the font size
const BODY_PAD = 28;
// measured in the web preview: «2026» is about 298 pt wide at 128 pt, so a digit is about 0.62 em
const DIGIT_EM = 0.63;

/**
 * How much the big number must shrink to fit the screen: «2026» needs about 300 pt at 128 pt (with the design's
 * tight letter spacing), which fits on a 390 or 360 pt phone but not on a narrow one. `adjustsFontSizeToFit` only works on iOS and Android, so this also
 * keeps the web preview from cutting it to «2…». 390 pt, «2026» -> 1; 300 pt, «2026» -> 0.8.
 */
export function bigNumberScale(num: string, screenWidth: number): number {
  const { fontSize, letterSpacing } = text.adBig;
  const needed = num.length * DIGIT_EM * fontSize + (num.length - 1) * letterSpacing;
  return Math.min(1, (screenWidth - 2 * BODY_PAD) / needed);
}

type Page = { num: string; line: string };

/** The number pages, from my own recap. A page with nothing to say (no top category, no takkekort) is left out. */
function buildPages(r: YearRecap, year: number, first: string): Page[] {
  const pages: Page[] = [
    { num: String(year), line: t.intro(first) },
    { num: String(r.helped), line: t.helped(r.helped) },
    { num: String(r.gotHelp), line: t.gotHelp(r.gotHelp) },
    { num: String(r.neighbours), line: t.neighbours(r.neighbours) },
  ];
  if (r.topCategory) {
    const category = categoryLabel(categoryArtId(r.topCategory));
    // «6 av jobbene var snømåking» (0155); an older server only knows the category
    pages.push(r.topCategoryJobs ? { num: String(r.topCategoryJobs), line: t.topCategory(category) } : { num: category, line: t.topCategoryOnly });
  }
  if (r.thanks) pages.push({ num: String(r.thanks), line: t.thanks(r.thanks) });
  return pages;
}

/**
 * «Året ditt» (design/final-2027/source/Ny-AretDitt.html): my year as full-screen number pages, then a thank-you
 * page with the numbers I can share. Only I see it until I share it. Pages turn every 5 s unless paused or
 * reduced motion is on.
 */
export function YearRecapScreen({ year }: { year: number }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const { data, isLoading, isError, isFetching, refetch } = useYearRecap(year);
  const first = me.displayName.split(' ')[0] ?? '';
  const close = () => (router.canGoBack() ? router.back() : router.replace('/meg'));

  const empty = !!data && data.helped + data.gotHelp === 0;
  if (data && !empty) return <Story recap={data} year={year} first={first} onClose={close} insetTop={insets.top} insetBottom={insets.bottom} />;

  const tone = TONES.navy;
  return (
    <View style={[styles.stage, { backgroundColor: tone.bg, paddingTop: insets.top }]}>
      <Progress count={1} at={-1} color={tone.fg} />
      <Top fg={tone.fg} onClose={close} />
      <View style={[styles.body, styles.stateBody]}>
        {isLoading ? (
          <View style={styles.gap16} accessibilityLabel={t.loading} accessibilityState={{ busy: true }}>
            <Skeleton width="55%" height={120} radius={22} style={styles.skDark} />
            <Skeleton width="85%" height={26} radius={10} style={styles.skDark} />
          </View>
        ) : isError ? (
          <View style={styles.start}>
            <View style={styles.stateIcon}>
              <Icon name="wifioff" size={26} color={colors.lime} />
            </View>
            <Text style={[text.adLine, styles.white, styles.mt22]}>{t.errorTitle}</Text>
            <Text style={[text.body, styles.dim, styles.mt8]}>{t.errorBody}</Text>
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
            <Text style={[text.adLine, styles.white, styles.mt22]}>{t.emptyTitle}</Text>
            <Text style={[text.body, styles.dim, styles.mt8]}>{t.emptyBody}</Text>
            <Button label={t.findJob} variant="lime" block={false} style={styles.mt24} onPress={() => leaveFlow('/')} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** `.ad-prog` – one 3 pt bar per page, filled up to the one I'm on. */
const bigSize = (k: number) =>
  k === 1 ? null : { fontSize: text.adBig.fontSize * k, lineHeight: text.adBig.lineHeight * k, letterSpacing: text.adBig.letterSpacing * k };

function Progress({ count, at, color }: { count: number; at: number; color: string }) {
  return (
    <View style={styles.prog} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, k) => (
        <View key={k} style={[styles.seg, { backgroundColor: k <= at ? color : colors.adTrack }]} />
      ))}
    </View>
  );
}

/** `.ad-top` – the logo and «Året ditt» (the screen's header), then pause and ✕. */
function Top({ fg, onClose, extra }: { fg: string; onClose: () => void; extra?: ReactNode }) {
  return (
    <View style={styles.top}>
      <View style={styles.brand}>
        <Image source={logoIcon} style={styles.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
        <Text style={[text.adBrand, { color: fg }]} accessibilityRole="header">
          {t.title}
        </Text>
      </View>
      <View style={styles.row}>
        {extra}
        <IconButton icon="x" variant="flat" iconColor={fg} accessibilityLabel={t.close} onPress={onClose} />
      </View>
    </View>
  );
}

// ------------------------------------------------------------------
// The story: number pages + the thank-you page
// ------------------------------------------------------------------

function Story({
  recap,
  year,
  first,
  onClose,
  insetTop,
  insetBottom,
}: {
  recap: YearRecap;
  year: number;
  first: string;
  onClose: () => void;
  insetTop: number;
  insetBottom: number;
}) {
  const pages = buildPages(recap, year, first);
  const { width } = useWindowDimensions();
  const count = pages.length + 1; // + the thank-you page
  const last = count - 1;
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  // bumped on every manual step, so the 5 s timer starts over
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
    if (sharing) return;
    setSharing(true);
    try {
      // an image of the numbers card on the phone; the web preview can only share the text
      if (Platform.OS !== 'web' && card.current) {
        const file = await captureViewAsFile(card.current);
        await shareImageFile(file, { title: t.shareTitle(year), message: t.shareText(year, recap.helped) });
      } else {
        await Share.share({ title: t.shareTitle(year), message: t.shareText(year, recap.helped) });
      }
      toast.success(t.shared, { icon: 'check', bottom: 40 });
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
        variant="flat"
        iconColor={tone.fg}
        accessibilityLabel={paused ? t.play : t.pause}
        onPress={() => {
          setPaused(!paused);
          setRun(run + 1);
        }}
      />
    ) : null;

  const page = i < last ? pages[i] : null;

  return (
    <View style={[styles.stage, { backgroundColor: tone.bg, paddingTop: insetTop }]}>
      <Progress count={count} at={i} color={tone.fg} />
      <Top fg={tone.fg} onClose={onClose} extra={pauseButton} />
      <Text style={styles.sr} accessibilityLiveRegion="polite">
        {t.page(i + 1, count)}
      </Text>

      {page ? (
        <>
          <Animated.View key={`p${i}`} entering={reduced ? undefined : FadeIn.duration(400)} pointerEvents="none" style={styles.body}>
            <Text style={[text.adBig, bigSize(bigNumberScale(page.num, width)), { color: tone.num }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={BIG_MAX_SCALE}>
              {page.num}
            </Text>
            <Text style={[text.adLine, styles.line, { color: tone.fg }]}>{page.line}</Text>
          </Animated.View>
          <View style={[styles.foot, { paddingBottom: 40 + insetBottom }]} pointerEvents="none">
            <Text style={[text.adHint, styles.hint, { color: tone.fg }]}>{t.tapHint}</Text>
          </View>
          {/* `.ad-tap`: 40 % each side between the top bar and the hint. Siblings of the content, never around a button. */}
          <Pressable accessibilityRole="button" accessibilityLabel={t.prev} onPress={() => go(-1)} style={[styles.zone, styles.zoneL, { top: insetTop + 120 }]} />
          <Pressable accessibilityRole="button" accessibilityLabel={t.next} onPress={() => go(1)} style={[styles.zone, styles.zoneR, { top: insetTop + 120 }]} />
        </>
      ) : (
        <>
          <Animated.View key="end" entering={reduced ? undefined : FadeIn.duration(400)} style={[styles.body, styles.endBody]}>
            <Text style={[text.adThanks, styles.mb16]}>{t.endTitle(year, first)}</Text>
            <View ref={card} collapsable={false} style={styles.card}>
              <EndRow label={t.rowHelped} value={recap.helped} />
              <EndRow label={t.rowGotHelp} value={recap.gotHelp} />
              <EndRow label={t.rowNeighbours} value={recap.neighbours} />
              <EndRow label={t.rowThanks} value={recap.thanks} last />
            </View>
          </Animated.View>
          <View style={[styles.foot, { paddingBottom: 40 + insetBottom }]}>
            <Button label={t.share} icon="share" variant="lime" loading={sharing} loadingLabel={t.sharing} onPress={() => void share()} />
            <Button
              label={t.again}
              icon="refresh"
              variant="ghostDark"
              style={styles.ghostRing}
              onPress={() => {
                setI(0);
                setPaused(false);
                setRun(run + 1);
              }}
            />
          </View>
        </>
      )}
    </View>
  );
}

/** `.ad-card .row` – «Jobber for naboer · 14». */
function EndRow({ label, value, last = false }: { label: string; value: number; last?: boolean }) {
  return (
    <View style={[styles.endRow, last && styles.endRowLast]}>
      <Text style={[text.adRow, styles.flex]}>{label}</Text>
      <Text style={text.adRowNum} maxFontSizeMultiplier={BIG_MAX_SCALE}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, overflow: 'hidden' },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  white: { color: colors.white },
  dim: { color: colors.onInk72 },
  // `.ad-prog`
  prog: { flexDirection: 'row', gap: 4, paddingTop: 6, paddingHorizontal: 14 },
  seg: { flex: 1, height: 3, borderRadius: 2 },
  // `.ad-top`
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, paddingLeft: 16, paddingRight: 10, zIndex: 3 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  logo: { width: 26, height: 26, borderRadius: 6 },
  // `.ad-body`
  body: { flex: 1, justifyContent: 'center', paddingHorizontal: 28 },
  endBody: { justifyContent: 'flex-start', paddingTop: 30 },
  stateBody: { justifyContent: 'center' },
  line: { marginTop: 18, maxWidth: 300 },
  foot: { paddingHorizontal: 20, gap: 10 },
  hint: { textAlign: 'center', opacity: 0.7 },
  zone: { position: 'absolute', bottom: 160, width: '40%', zIndex: 2 },
  zoneL: { left: 0 },
  zoneR: { right: 0 },
  sr: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  // `.ad-card`
  card: { padding: 22, borderRadius: radius.hero, backgroundColor: colors.adCard, borderWidth: 1, borderColor: colors.onInk18 },
  endRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.adCardLine },
  endRowLast: { borderBottomWidth: 0 },
  ghostRing: { borderWidth: 1.5, borderColor: colors.adGhostRing },
  start: { alignItems: 'flex-start' },
  stateIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.onInk08, alignItems: 'center', justifyContent: 'center' },
  skDark: { backgroundColor: colors.onInk10 },
  gap16: { gap: 16 },
  mb16: { marginBottom: 16 },
  mt8: { marginTop: 8 },
  mt22: { marginTop: 22 },
  mt24: { marginTop: 24 },
});

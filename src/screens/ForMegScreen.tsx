import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import nb from '@/i18n/nb';
import { andList } from '@/i18n/nbXUtforsk';
import type { Listing } from '@/domain/types';
import { categoryArtId, categoryLabel, getCategoryCatalog } from '@/domain/categories';
import { isUrgent } from '@/domain/urgent';
import { useListings, useProfile, useSavedListingIds, useToggleSavedListing, useUpdateProfile } from '@/api/queries';
import { useSession } from '@/auth/session';
import { useCategoryCatalog } from '@/hooks/useCategories';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { kommuneGroup } from '@/data/kommuner';
import { useLocationScope, type Reach } from '@/lib/locationScope';
import { useDismissedLeads } from '@/lib/dismissedLeads';
import { safePush } from '@/lib/nav';
import { useOnceTip } from '@/lib/onceTips';
import { haptics } from '@/lib/haptics';
import { reachLabel } from '@/lib/reachLabels';
import { toast, useToastOffset } from '@/lib/toast';
import { CoachTip } from '@/components/ui/CoachTip';
import { colors, fonts, motion, screenPadding, text, type CategoryId } from '@/theme/theme';
import { listingPrice, listingSchedule } from '@/components/OppdragCard';
import { HomeTabBar } from '@/components/HomeTabBar';
import {
  Avatar,
  Button,
  CategoryArt,
  Chip,
  ErrorState,
  ErrorText,
  FadeUp,
  Icon,
  IconButton,
  OptionRow,
  PaymentNote,
  Pill,
  Screen,
  Sheet,
  Skeleton,
  StateView,
  SubHeader,
} from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

const t = nb.xUtforsk.forMeg;
const tips = nb.tips;

type Suggestion = { listing: Listing; cat: CategoryId; match: boolean };
/** left = «Hopp over», right = «Lagre» (swipe only) */
type Dir = 'left' | 'right';

/** The board shows eight suggestions at most (the progress bars). */
const MAX_SUGGESTIONS = 8;
const LEAVE_MS = 430;
const SWIPE_DISTANCE = 90;
const SWIPE_VELOCITY = 900;
/** `.fm-card .ph` */
const PHOTO_H = 300;
const REACHES: Reach[] = [0, 1, 2];
/**
 * The toast sits above «Hopp over» / «Se og gi tilbud» (change log › toast position): the board's 208 pt,
 * or higher when a taller card pushes the buttons up into that space (measured), never under the tab bar's.
 */
const TOAST_BOTTOM = 208;
const TOAST_GAP = 8;

/** «Nordre Ål · lør 26. des, kl. 07:00» – the area only, never an address. */
function metaLine(l: Listing): string {
  const place = l.location.place || l.location.municipality;
  const when = listingSchedule(l);
  return when ? `${place} · ${when}` : place;
}

/** The price: «ca. 300 kr», «Fra 300 kr», «Ønsker tilbud». */
function priceLine(l: Listing): string {
  const p = listingPrice(l);
  return l.priceMode === 'FROM' && p.label ? `${p.label} ${p.value}` : p.value;
}

/** Open oppdrag in reach that aren't mine, best match first: skill, then distance, then newest. */
function rank(list: Listing[] | undefined, meId: string | undefined, skills: CategoryId[]): Suggestion[] {
  return (list ?? [])
    .filter((l) => l.owner.id !== meId)
    .map((l) => {
      const cat = categoryArtId(l.category.slug);
      return { listing: l, cat, match: skills.includes(cat) };
    })
    .sort((a, b) => {
      if (a.match !== b.match) return a.match ? -1 : 1;
      const da = a.listing.location.distanceKm ?? 999;
      const db = b.listing.location.distanceKm ?? 999;
      if (da !== db) return da - db;
      return Date.parse(b.listing.createdAt) - Date.parse(a.listing.createdAt);
    });
}

/**
 * Forslag til deg (design/final-2027/source/Ny-ForMeg.html): up to eight open oppdrag ranked by what the person can
 * do (profile categories) and distance, one card at a time. «Hopp over» hides the suggestion (kept on the phone,
 * «Angre» in the toast brings it back); swiping right saves it. «Endre forslagene» changes the skills (saved on the
 * profile, they also drive match notifications) and how far away to look.
 */
export function ForMegScreen() {
  useCategoryCatalog(); // labels follow the website's settings
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [toastBottom, setToastBottom] = useState(TOAST_BOTTOM);
  useToastOffset(toastBottom);
  const acts = useRef<View>(null);
  const measureActs = () =>
    acts.current?.measureInWindow((_x, y) => {
      if (!y) return;
      setToastBottom(Math.max(TOAST_BOTTOM, Math.round(win.height - y - insets.bottom + TOAST_GAP)));
    });
  const router = useRouter();
  const me = useCurrentUser();
  const { userId } = useSession();
  const profile = useProfile(userId ?? '');
  const updateProfile = useUpdateProfile();
  const scope = useLocationScope();
  const jobs = useListings({ type: 'TASK_REQUEST', municipalities: scope.municipalities }, 'NEWEST');
  const { dismissed, dismiss, restore } = useDismissedLeads();
  const savedIds = useSavedListingIds().data;
  const toggleSaved = useToggleSavedListing();

  // Passed in this visit, in order – drives the progress, «Angre» and «Se igjen».
  const [gone, setGone] = useState<string[]>([]);
  const [savedHere, setSavedHere] = useState<string[]>([]);
  // «Se igjen» leaves out what was saved
  const [excluded, setExcluded] = useState<string[]>([]);
  const [leaving, setLeaving] = useState<Dir | null>(null);
  const [anim, setAnim] = useState<{ mode: 'rise' | 'backL' | 'backR'; n: number }>({ mode: 'rise', n: 0 });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // the first time: how the card works (once per phone)
  const swipeTip = useOnceTip('forMegSwipe');
  // «Angre» in a toast outlives this render: it must read the newest state, not a stale copy
  const goneRef = useRef<string[]>([]);
  const savedHereRef = useRef<string[]>([]);
  useEffect(() => {
    goneRef.current = gone;
    savedHereRef.current = savedHere;
  }, [gone, savedHere]);
  // a swipe and a button at the same moment must not count one card twice
  const decided = useRef(new Set<string>());

  const skillSlugs = useMemo(() => profile.data?.categorySlugs ?? [], [profile.data?.categorySlugs]);
  const skills = useMemo(() => {
    const seen: CategoryId[] = [];
    for (const s of skillSlugs) {
      const c = categoryArtId(s);
      if (!seen.includes(c)) seen.push(c);
    }
    return seen;
  }, [skillSlugs]);

  // The order is fixed for the visit: a refresh in the background never swaps the card you're looking at.
  // Oppdrag that arrive later join at the back.
  const sorted = useMemo(() => rank(jobs.data, me.id, skills), [jobs.data, me.id, skills]);
  // only fix the order once the person's skills are known too, or «Passer …» would be sorted without them
  const settled = !!profile.data && !jobs.isLoading;
  const [order, setOrder] = useState<string[]>([]);
  const missing = settled ? sorted.filter((x) => !order.includes(x.listing.id)).map((x) => x.listing.id) : [];
  if (missing.length) setOrder([...order, ...missing]);
  const ranked = useMemo(
    () => (settled ? [...sorted].sort((a, b) => order.indexOf(a.listing.id) - order.indexOf(b.listing.id)) : sorted),
    [sorted, settled, order],
  );

  // The deck for this visit: the first eight not hidden or saved earlier (what leaves the deck now stays counted)
  const deck = useMemo(
    () =>
      ranked
        .filter(
          (s) =>
            !excluded.includes(s.listing.id) &&
            (gone.includes(s.listing.id) || (!dismissed.has(s.listing.id) && !(savedIds ?? []).includes(s.listing.id))),
        )
        .slice(0, MAX_SUGGESTIONS),
    [ranked, dismissed, gone, savedIds, excluded],
  );
  const rem = useMemo(() => deck.filter((s) => !gone.includes(s.listing.id)), [deck, gone]);

  const loading = jobs.isLoading || !scope.ready || savedIds === undefined;
  const done = !loading && !jobs.isError && rem.length === 0;
  const idx = deck.length - rem.length;
  const top = rem[0];

  // ------------------------------------------------------------
  // Passing cards
  // ------------------------------------------------------------

  function undo() {
    const last = goneRef.current[goneRef.current.length - 1];
    if (!last) return;
    const wasSaved = savedHereRef.current.includes(last);
    if (wasSaved) {
      toggleSaved.mutate(last);
      setSavedHere((s) => s.filter((x) => x !== last));
    } else {
      restore([last]);
    }
    decided.current.delete(last);
    goneRef.current = goneRef.current.slice(0, -1);
    setGone((g) => g.filter((x) => x !== last));
    // it comes back from the side it left on
    setAnim((a) => ({ mode: wasSaved ? 'backR' : 'backL', n: a.n + 1 }));
  }

  /** The card has left: store the choice and bring up the next one. */
  const commit = (s: Suggestion, dir: Dir) => {
    const id = s.listing.id;
    if (decided.current.has(id)) return;
    decided.current.add(id);
    clearTimeout(timer.current);
    if (dir === 'right') {
      toggleSaved.mutate(id);
      setSavedHere((x) => [...x, id]);
      toast.success(t.saved, { icon: 'heartf', action: { label: t.seeSaved, onPress: () => safePush('/lagrede') } });
    } else {
      dismiss(id);
      toast.success(t.skipped(s.listing.title), { action: { label: t.undo, onPress: undo } });
    }
    setGone((g) => [...g, id]);
    setLeaving(null);
    setAnim((a) => ({ mode: 'rise', n: a.n + 1 }));
  };

  /** «Hopp over» was pressed: fly the card out, then commit. */
  const skip = (s: Suggestion) => {
    if (leaving) return;
    haptics.light();
    setLeaving('left');
    timer.current = setTimeout(() => commit(s, 'left'), LEAVE_MS);
  };

  const restart = () => {
    // the hidden ones come back; what was saved stays in Lagrede and out of the deck
    restore(gone.filter((id) => !savedHere.includes(id)));
    setExcluded((x) => [...x, ...savedHere]);
    decided.current.clear();
    setGone([]);
    setSavedHere([]);
    setAnim((a) => ({ mode: 'backL', n: a.n + 1 }));
  };

  const startOver = () => {
    decided.current.clear();
    setGone([]);
    setSavedHere([]);
    setExcluded([]);
    setOrder([]);
    setAnim((a) => ({ mode: 'rise', n: a.n + 1 }));
  };

  const open = (l: Listing) => safePush(`/oppdrag/${l.id}`);

  // ------------------------------------------------------------
  // «Endre forslagene» – a draft, applied with «Vis forslag»
  // ------------------------------------------------------------
  const [editOpen, setEditOpen] = useState(false);
  const [draft, setDraft] = useState<{ skills: string[]; reach: Reach }>({ skills: [], reach: 0 });
  // «Velg minst én» shows only after «Vis forslag» was tried with nothing picked, as on the board
  const [tried, setTried] = useState(false);

  const openEdit = () => {
    setDraft({ skills: skillSlugs, reach: scope.reach });
    setTried(false);
    setEditOpen(true);
  };
  const applyEdit = () => {
    if (!draft.skills.length) {
      setTried(true);
      return;
    }
    const sameSkills = draft.skills.length === skillSlugs.length && draft.skills.every((s) => skillSlugs.includes(s));
    // the same list drives match notifications, so it is saved on the profile, not only here
    if (!sameSkills) updateProfile.mutate({ categorySlugs: draft.skills });
    if (draft.reach !== scope.reach) scope.setReach(draft.reach);
    setEditOpen(false);
    startOver();
    toast.success(t.updated);
  };
  const catalog = getCategoryCatalog().filter((c) => c.active || draft.skills.includes(c.slug));
  const kommune = scope.municipality ?? '';
  const reachSub = (r: Reach) => {
    if (r === 0) {
      const group = kommuneGroup(kommune);
      return group.length > 1 ? andList(group) : kommune;
    }
    return reachLabel(kommune || undefined, r).sub;
  };

  const basis = skills.length ? t.basis(skills.map((c) => categoryLabel(c).toLowerCase())) : t.basisNone;
  const n = deck.length;

  return (
    <Screen
      scroll
      spacer="nav"
      header={
        <SubHeader
          title={t.title}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          right={<IconButton icon="sliders" variant="flat" accessibilityLabel={t.edit} onPress={openEdit} />}
        />
      }
      footer={<HomeTabBar />}
    >
      <View style={styles.sub}>
        <Text style={styles.subText}>{`${basis} · `}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t.edit} onPress={openEdit} hitSlop={14}>
          <Text style={styles.subLink}>{t.change}</Text>
        </Pressable>
      </View>

      {loading ? (
        <View testID="formeg-loading">
          <View style={styles.prog}>
            <Skeleton height={4} />
          </View>
          <View style={[styles.card, styles.skelCard]}>
            <Skeleton height={PHOTO_H} radius={0} />
            <View style={styles.bd}>
              <Skeleton height={22} width="70%" />
              <Skeleton height={14} width="50%" style={styles.skelGap} />
            </View>
          </View>
        </View>
      ) : jobs.isError ? (
        <View style={styles.errorBox}>
          <ErrorState onRetry={() => void jobs.refetch()} retrying={jobs.isFetching} />
        </View>
      ) : done ? (
        <StateView
          icon="checks"
          tone="neutral"
          title={n === 0 ? t.emptyTitle : t.doneTitle}
          body={t.doneBody}
          style={styles.done}
        >
          <View style={styles.doneActions}>
            {n > 0 ? (
              <Button label={t.again} variant="fill" size="sm" block={false} onPress={restart} />
            ) : (
              <Button label={t.change} variant="fill" size="sm" block={false} onPress={openEdit} />
            )}
            <Button label={t.allJobs} size="sm" block={false} onPress={() => safePush('/oppdrag-liste')} />
          </View>
        </StateView>
      ) : top ? (
        <View>
          <View style={styles.prog} accessible accessibilityLabel={t.progA11y(idx + 1, n)}>
            {deck.map((s, i) => (
              <View key={s.listing.id} style={[styles.bar, i <= idx && styles.barOn]} />
            ))}
          </View>
          {swipeTip.show ? (
            <CoachTip
              icon="swipe"
              motion="swipe"
              title={tips.forMegTitle}
              body={tips.forMegBody}
              okLabel={tips.ok}
              hints={{ left: tips.swipeSkip, right: tips.swipeSave }}
              onDone={() => {
                swipeTip.done();
                // the buttons move up when the tip goes; on the web onLayout doesn't report a move
                setTimeout(measureActs, 50);
              }}
              style={styles.tip}
              testID="tip-for-meg"
            />
          ) : null}
          <FrontCard
            key={`${top.listing.id}-${anim.n}`}
            s={top}
            mode={anim.mode}
            leaving={leaving}
            onSwipe={(dir) => commit(top, dir)}
            onPress={() => open(top.listing)}
            onLayout={measureActs}
          />
          <View ref={acts} onLayout={measureActs} style={styles.acts}>
            <Button label={t.skip} variant="outline" icon="x" onPress={() => skip(top)} style={styles.act} />
            <Button label={t.seeAndOffer} onPress={() => open(top.listing)} style={styles.act} />
          </View>
          <Text style={[text.meta, styles.progText]}>{t.progress(idx + 1, n)}</Text>
          <FadeUp>
            <PaymentNote short style={styles.note} />
          </FadeUp>
        </View>
      ) : null}

      <Sheet
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        title={t.edit}
        scroll
        testID="formeg-edit"
        footer={<Button label={t.apply} onPress={applyEdit} />}
      >
        <Text style={[text.label, styles.lab, styles.labFirst]}>{t.skillsLabel}</Text>
        <View style={styles.chips}>
          {catalog.map((c) => {
            const on = draft.skills.includes(c.slug);
            return (
              <Chip
                key={c.slug}
                label={c.label}
                category={categoryArtId(c.slug)}
                selected={on}
                onPress={() => setDraft((d) => ({ ...d, skills: on ? d.skills.filter((x) => x !== c.slug) : [...d.skills, c.slug] }))}
              />
            );
          })}
        </View>
        {tried && !draft.skills.length ? (
          <View style={styles.err}>
            <ErrorText>{t.pickOne}</ErrorText>
          </View>
        ) : null}
        <Text style={[text.label, styles.lab]}>{t.whereLabel}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t.whereLabel}>
          {REACHES.map((r) => (
            <OptionRow
              key={r}
              title={t.reach[r].name}
              sub={reachSub(r)}
              selected={draft.reach === r}
              onPress={() => setDraft((d) => ({ ...d, reach: r }))}
              last={r === 2}
            />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}

// ------------------------------------------------------------
// The card – drag it sideways (left skips, right saves), or let «Hopp over» fly it out
// ------------------------------------------------------------

function FrontCard({
  s,
  mode,
  leaving,
  onSwipe,
  onPress,
  onLayout,
}: {
  s: Suggestion;
  mode: 'rise' | 'backL' | 'backR';
  leaving: Dir | null;
  onSwipe: (dir: Dir) => void;
  onPress: () => void;
  /** each new card can have another height, which moves the buttons (and so the toast) */
  onLayout: () => void;
}) {
  const reduced = useReducedMotion();
  const l = s.listing;
  const photo = l.images[0]?.url;
  const why = s.match ? t.fits(categoryLabel(s.cat).toLowerCase()) : t.near;
  const price = priceLine(l);

  const back = mode !== 'rise';
  const side = mode === 'backR' ? 1 : -1;
  const x = useSharedValue(reduced ? 0 : back ? side * 420 : 0);
  const y = useSharedValue(reduced || back ? 0 : 12);
  const rot = useSharedValue(reduced ? 0 : back ? side * 14 : 0);
  const sc = useSharedValue(reduced || back ? 1 : 0.97);
  const op = useSharedValue(1);
  // which stamp shows: 1 = Lagret, -1 = Hopp over, 0 = none
  const [stamp, setStamp] = useState<-1 | 0 | 1>(0);

  useEffect(() => {
    if (reduced) return;
    x.set(withSpring(0, motion.spring));
    y.set(withSpring(0, motion.spring));
    rot.set(withSpring(0, motion.spring));
    sc.set(withSpring(1, motion.spring));
  }, [reduced, x, y, rot, sc]);

  useEffect(() => {
    if (!leaving) return;
    const cfg = { duration: 450, easing: Easing.in(Easing.ease) };
    if (reduced) {
      op.set(withTiming(0, { duration: 200 }));
      return;
    }
    const d = leaving === 'right' ? 1 : -1;
    x.set(withTiming(d * 480, cfg));
    rot.set(withTiming(d * 18, cfg));
    op.set(withTiming(0, cfg));
  }, [leaving, reduced, x, rot, op]);

  const style = useAnimatedStyle(() => ({
    opacity: op.value,
    transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${rot.value}deg` }, { scale: sc.value }],
  }));
  const saveStamp = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [10, 40], [0, 1], 'clamp') }));
  const skipStamp = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-40, -10], [1, 0], 'clamp') }));
  const shownStamp = leaving === 'left' ? -1 : stamp;

  const pan = Gesture.Pan()
    .withTestId('formeg-card')
    .enabled(!leaving)
    .activeOffsetX([-14, 14])
    .failOffsetY([-14, 14])
    .onUpdate((e) => {
      x.set(e.translationX);
      rot.set(e.translationX / 18);
      const next = e.translationX > 40 ? 1 : e.translationX < -40 ? -1 : 0;
      runOnJS(setStamp)(next);
    })
    .onEnd((e) => {
      const far = Math.abs(e.translationX) > SWIPE_DISTANCE || Math.abs(e.velocityX) > SWIPE_VELOCITY;
      if (!far) {
        x.set(withSpring(0, motion.spring));
        rot.set(withSpring(0, motion.spring));
        runOnJS(setStamp)(0);
        return;
      }
      const d = e.translationX > 0 ? 1 : -1;
      rot.set(withTiming(d * 18, { duration: 220 }));
      op.set(withTiming(0, { duration: 220 }));
      x.set(
        withTiming(d * 480, { duration: 220 }, (finished) => {
          if (finished) runOnJS(onSwipe)(d > 0 ? 'right' : 'left');
        }),
      );
    });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, style]} onLayout={onLayout}>
        <Pressable accessibilityRole="link" accessibilityLabel={`${l.title}, ${metaLine(l)}, ${price}`} onPress={onPress}>
          <View style={styles.ph}>
            <CategoryArt category={s.cat} uri={photo} width="100%" height={PHOTO_H} iconSize={48} />
            <View style={styles.tags}>
              <Pill label={why} tone="lime" icon="sparkle" onPhoto />
              {isUrgent(l) ? (
                <Pill label={t.urgent} tone="white" onPhoto leading={<Icon name="clock" size={13} color={colors.danger} />} />
              ) : null}
            </View>
            {shownStamp === 1 ? (
              <Animated.View style={[styles.stamp, styles.stampSave, saveStamp]} pointerEvents="none">
                <Icon name="heart" size={16} color={colors.white} />
                <Text style={[styles.stampText, styles.stampSaveText]}>{t.saved}</Text>
              </Animated.View>
            ) : null}
            {shownStamp === -1 ? (
              <Animated.View style={[styles.stamp, styles.stampSkip, leaving ? null : skipStamp]} pointerEvents="none">
                <Icon name="x" size={16} color={colors.ink} />
                <Text style={styles.stampText}>{t.skip}</Text>
              </Animated.View>
            ) : null}
          </View>
          <View style={styles.bd}>
            <Text style={styles.title} {...HEADING_2}>{l.title}</Text>
            <Text style={styles.meta}>{metaLine(l)}</Text>
            <View style={styles.row}>
              <View style={styles.host}>
                <Avatar initials={l.owner.initials} uri={l.owner.avatarUrl} seed={l.owner.id} size={36} />
                <Text style={styles.who} numberOfLines={1}>
                  {l.owner.displayName}
                </Text>
              </View>
              <Text style={styles.price} numberOfLines={1}>
                {price}
              </Text>
            </View>
          </View>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  // `.fm-sub`
  sub: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'baseline', paddingHorizontal: screenPadding, marginTop: 12 },
  subText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.mute, textAlign: 'center' },
  subLink: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 19.6, color: colors.ink, textDecorationLine: 'underline' },
  // `.fm-prog`
  prog: { flexDirection: 'row', gap: 4, paddingTop: 26, paddingHorizontal: screenPadding },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.line },
  barOn: { backgroundColor: colors.ink },
  tip: { marginHorizontal: screenPadding, marginTop: 14 },
  errorBox: { minHeight: 380 },
  // `.fm-card`
  card: {
    marginTop: 16,
    marginHorizontal: screenPadding,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.ringCard,
  },
  skelCard: { borderWidth: 0 },
  skelGap: { marginTop: 10 },
  ph: { height: PHOTO_H, backgroundColor: colors.warm },
  tags: { position: 'absolute', left: 12, top: 12, flexDirection: 'row', gap: 6 },
  bd: { paddingTop: 16, paddingHorizontal: 18, paddingBottom: 18 },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26.4, letterSpacing: -0.44, color: colors.ink },
  meta: { marginTop: 6, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 19.6, color: colors.mute },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  host: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  who: { flexShrink: 1, minWidth: 0, fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16.8, color: colors.ink },
  price: { fontFamily: fonts.bodyBold, fontSize: 18, lineHeight: 22, color: colors.ink },
  stamp: {
    position: 'absolute',
    top: 12,
    right: 12,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stampSave: { backgroundColor: colors.ink },
  stampSkip: { backgroundColor: colors.white },
  stampText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  stampSaveText: { color: colors.white },
  // `.fm-acts`
  acts: { flexDirection: 'row', gap: 10, paddingTop: 16, paddingHorizontal: screenPadding },
  act: { flex: 1 },
  progText: { textAlign: 'center', marginTop: 14, marginHorizontal: screenPadding },
  done: { flex: 0, paddingTop: 60 },
  doneActions: { flexDirection: 'row', gap: 8, marginTop: 8, justifyContent: 'center' },
  note: { paddingHorizontal: screenPadding, marginTop: 18 },
  lab: { marginBottom: 10, marginTop: 18 },
  labFirst: { marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  err: { marginTop: 10 },
});

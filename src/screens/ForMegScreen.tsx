import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
import type { Listing } from '@/domain/types';
import { categoryArtId, categoryLabel, getCategoryCatalog } from '@/domain/categories';
import { useListings, useProfile, useSavedListingIds, useToggleSavedListing, useUpdateProfile } from '@/api/queries';
import { useSession } from '@/auth/session';
import { useCategoryCatalog } from '@/hooks/useCategories';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { expandKommuner, kommuneGroup } from '@/data/kommuner';
import { useLocationScope, type Reach } from '@/lib/locationScope';
import { useDismissedLeads } from '@/lib/dismissedLeads';
import { safePush } from '@/lib/nav';
import { useOnceTip } from '@/lib/onceTips';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { CoachTip } from '@/components/ui/CoachTip';
import { colors, fonts, motion, radius, screenPadding, shadow, sizes, text, type CategoryId } from '@/theme/theme';
import { listingPrice, listingSchedule } from '@/components/OppdragCard';
import {
  Avatar,
  Button,
  Chip,
  ErrorState,
  ErrorText,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  OptionCard,
  PaymentNote,
  PhotoSlot,
  PressableScale,
  Radio,
  Screen,
  Segmented,
  Sheet,
  Skeleton,
  StateView,
  SubHeader,
  TextLink,
  Tile,
} from '@/components/ui';

const t = nb.hjem27.forMeg;

type Mode = 'stack' | 'list';
type Suggestion = { listing: Listing; cat: CategoryId; match: boolean };
/** left = «Hopp over», right = «Lagre» */
type Dir = 'left' | 'right';

const LEAVE_MS = 430;
const SWIPE_DISTANCE = 90;
const SWIPE_VELOCITY = 900;
/** «Like i nærheten» under this distance, «I nærheten» above (the design's 2 km) */
const VERY_NEAR_KM = 2;
const CARD_H = 368;
const STACK_H = 392;
const REACHES: Reach[] = [0, 1, 2];
const decimal = (d: number) => d.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** The line under the price: a skill match first, otherwise how near it is. */
function whyLine(s: Suggestion): string {
  if (s.match) return t.fits(categoryLabel(s.cat).toLowerCase());
  const d = s.listing.location.distanceKm;
  return typeof d === 'number' && d < VERY_NEAR_KM ? t.veryNear : t.near;
}

/** «Nordre Ål · lør 26. des, kl. 7–8» – the area only, never an address. */
function metaLine(l: Listing): string {
  const place = l.location.place || l.location.municipality;
  const when = listingSchedule(l);
  return when ? `${place} · ${when}` : place;
}

/** The big price: «ca. 300 kr», «Fra 300 kr», «Ønsker tilbud». */
function priceLine(l: Listing): string {
  const p = listingPrice(l);
  return l.priceMode === 'FROM' && p.label ? `${p.label} ${p.value}` : p.value;
}

/** Open oppdrag in reach that aren't mine, hidden or saved, best match first: skill, then distance, then newest. */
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
 * Oppdrag for meg (design/2027/screens/ForMeg.dc.html): open oppdrag ranked by what the person can do
 * (profile categories) and distance, one card at a time or as a list. Swipe or tap: «Hopp over» hides the
 * suggestion (kept on the phone), «Lagre» puts it in Lagrede; «Angre» brings the last one back.
 * «Endre forslagene» changes the view, the skills (saved on the profile) and how far away to look.
 */
export function ForMegScreen() {
  useCategoryCatalog(); // labels follow the website's settings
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

  const [mode, setMode] = useState<Mode>('stack');
  // Passed in this visit, in order – drives the counter, «Angre» and «Start på nytt».
  const [gone, setGone] = useState<string[]>([]);
  const [savedHere, setSavedHere] = useState<string[]>([]);
  // «Start på nytt» leaves out what was saved, as in the design
  const [excluded, setExcluded] = useState<string[]>([]);
  const [leaving, setLeaving] = useState<Dir | null>(null);
  const [anim, setAnim] = useState<{ mode: 'rise' | 'backL' | 'backR'; n: number }>({ mode: 'rise', n: 0 });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // the first time: how the stack works (once per phone)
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

  // The deck for this visit: everything not hidden or saved earlier (what leaves the stack now stays counted)
  const deck = useMemo(
    () =>
      ranked.filter(
        (s) =>
          !excluded.includes(s.listing.id) &&
          (gone.includes(s.listing.id) || (!dismissed.has(s.listing.id) && !(savedIds ?? []).includes(s.listing.id))),
      ),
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

  /** The card has left the stack: store the choice and bring up the next one. */
  const commit = (id: string, dir: Dir) => {
    if (decided.current.has(id)) return;
    decided.current.add(id);
    clearTimeout(timer.current);
    if (dir === 'right') {
      toggleSaved.mutate(id);
      setSavedHere((s) => [...s, id]);
      toast.success(t.saved, { icon: 'heartf', action: { label: t.seeSaved, onPress: () => safePush('/lagrede') }, bottom: 28 });
    } else {
      dismiss(id);
    }
    setGone((g) => [...g, id]);
    setLeaving(null);
    setAnim((a) => ({ mode: 'rise', n: a.n + 1 }));
  };

  /** A button was pressed: fly the card out, then commit. */
  const pass = (id: string, dir: Dir) => {
    if (leaving) return;
    setLeaving(dir);
    timer.current = setTimeout(() => commit(id, dir), LEAVE_MS);
  };

  const hideFromList = (id: string) => {
    if (decided.current.has(id)) return;
    decided.current.add(id);
    dismiss(id);
    setGone((g) => [...g, id]);
    toast.info(t.hidden, { icon: 'x', action: { label: t.undo, onPress: undo }, bottom: 28 });
  };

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

  const restart = () => {
    // the hidden ones come back; what was saved stays in Lagrede and out of the deck
    restore(gone.filter((id) => !savedHere.includes(id)));
    setExcluded((x) => [...x, ...savedHere]);
    decided.current.clear();
    setGone([]);
    setSavedHere([]);
    setMode('stack');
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
  // «Endre forslagene» – a draft, applied with «Vis N forslag»
  // ------------------------------------------------------------
  const [editOpen, setEditOpen] = useState(false);
  const [draft, setDraft] = useState<{ mode: Mode; skills: string[]; reach: Reach }>({ mode: 'stack', skills: [], reach: 0 });
  const draftJobs = useListings(
    { type: 'TASK_REQUEST', municipalities: expandKommuner(scope.municipality, draft.reach) },
    'NEWEST',
  );
  const draftCount = rank(draftJobs.data, me.id, []).filter(
    (s) => !dismissed.has(s.listing.id) && !(savedIds ?? []).includes(s.listing.id),
  ).length;

  const openEdit = () => {
    setDraft({ mode, skills: skillSlugs, reach: scope.reach });
    setEditOpen(true);
  };
  const applyEdit = () => {
    if (!draft.skills.length) return;
    const sameSkills = draft.skills.length === skillSlugs.length && draft.skills.every((s) => skillSlugs.includes(s));
    // the same list drives match notifications, so it is saved on the profile, not only here
    if (!sameSkills) updateProfile.mutate({ categorySlugs: draft.skills });
    if (draft.reach !== scope.reach) scope.setReach(draft.reach);
    setMode(draft.mode);
    setEditOpen(false);
    startOver();
  };
  const catalog = getCategoryCatalog().filter((c) => c.active || draft.skills.includes(c.slug));
  const group = kommuneGroup(scope.municipality ?? '');

  const basis = skills.length ? t.basis(skills.map((c) => categoryLabel(c).toLowerCase())) : null;

  return (
    <Screen
      scroll
      header={
        <SubHeader
          title={t.title}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          right={<IconButton icon="sliders" variant="ghost" accessibilityLabel={t.edit} onPress={openEdit} />}
        />
      }
    >
      {basis ? <Text style={styles.basis}>{basis}</Text> : null}

      {loading ? (
        <View style={styles.stack}>
          <View style={[styles.card, styles.skelCard, shadow.card]}>
            <Skeleton width={56} height={56} radius={radius.tile56} />
            <Skeleton height={24} style={styles.skelGap} />
            <Skeleton width="60%" height={15} />
            <Skeleton width="40%" height={30} style={styles.skelGap} />
          </View>
        </View>
      ) : jobs.isError ? (
        <View style={styles.errorBox}>
          <ErrorState onRetry={() => void jobs.refetch()} retrying={jobs.isFetching} />
        </View>
      ) : done ? (
        <StateView
          icon={deck.length === 0 ? 'search' : 'check'}
          tone="neutral"
          title={deck.length === 0 ? t.emptyTitle : t.doneTitle}
          body={t.doneBody}
          style={styles.done}
        >
          <View style={styles.doneActions}>
            {deck.length > 0 ? <Button label={t.restart} onPress={restart} /> : null}
            <Button label={t.widen} variant="white" onPress={openEdit} />
            <TextLink label={t.seeSaved} icon={null} onPress={() => safePush('/lagrede')} style={styles.selfCenter} />
          </View>
        </StateView>
      ) : mode === 'stack' && top ? (
        <View>
          {swipeTip.show ? (
            <CoachTip
              icon="swipe"
              motion="swipe"
              title={nb.tips.forMegTitle}
              body={nb.tips.forMegBody}
              okLabel={nb.tips.ok}
              hints={{ left: nb.tips.swipeSkip, right: nb.tips.swipeSave }}
              onDone={swipeTip.done}
              style={styles.tip}
              testID="tip-for-meg"
            />
          ) : null}
          <View style={styles.stack}>
            {rem[2] ? <View style={[styles.card, styles.b2, shadow.card]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" /> : null}
            {rem[1] ? <View style={[styles.card, styles.b1, shadow.card]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" /> : null}
            <FrontCard
              key={`${top.listing.id}-${anim.n}`}
              s={top}
              counter={t.counter(Math.min(idx + 1, deck.length), deck.length)}
              mode={anim.mode}
              leaving={leaving}
              onSwipe={(dir) => commit(top.listing.id, dir)}
              onPress={() => open(top.listing)}
            />
          </View>

          <View style={styles.btns}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={t.skip}
              onPress={() => {
                haptics.light();
                pass(top.listing.id, 'left');
              }}
              scaleTo={0.92}
              style={styles.round}
            >
              <Icon name="x" size={20} color={colors.ink} />
            </PressableScale>
            <Button label={t.seeAndOffer} size="lg" onPress={() => open(top.listing)} style={styles.go} />
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={t.save}
              onPress={() => {
                haptics.success();
                pass(top.listing.id, 'right');
              }}
              scaleTo={0.92}
              style={styles.round}
            >
              <Icon name="heart" size={20} color={colors.ink} />
            </PressableScale>
          </View>
          <View style={styles.undoRow}>
            {gone.length > 0 ? (
              <Pressable accessibilityRole="button" onPress={undo} style={styles.undo}>
                <Icon name="undo" size={16} color={colors.mute} />
                <Text style={styles.undoText}>{t.undo}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : (
        <FadeUp style={styles.listWrap}>
          <ListGroup>
            {rem.map((s) => (
              <ListItem key={s.listing.id} s={s} onPress={() => open(s.listing)} onHide={() => hideFromList(s.listing.id)} />
            ))}
          </ListGroup>
        </FadeUp>
      )}

      <PaymentNote style={styles.note} />
      <View style={styles.bottom} />

      <Sheet
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        title={t.edit}
        scroll
        testID="formeg-edit"
        footer={
          <Button
            label={draft.skills.length ? t.apply(draftCount) : t.pickOne}
            disabled={!draft.skills.length}
            onPress={applyEdit}
          />
        }
      >
        <Text style={[styles.lab, styles.labFirst]}>{t.viewLabel}</Text>
        <Segmented
          options={[
            { value: 'stack', label: t.oneByOne },
            { value: 'list', label: t.list },
          ]}
          value={draft.mode}
          onChange={(m) => setDraft((d) => ({ ...d, mode: m }))}
          accessibilityLabel={t.viewLabel}
        />
        <Text style={styles.lab}>{t.skillsLabel}</Text>
        <View style={styles.chips}>
          {catalog.map((c) => {
            const on = draft.skills.includes(c.slug);
            return (
              <Chip
                key={c.slug}
                label={c.label}
                selected={on}
                onPress={() => setDraft((d) => ({ ...d, skills: on ? d.skills.filter((x) => x !== c.slug) : [...d.skills, c.slug] }))}
              />
            );
          })}
        </View>
        {draft.skills.length ? null : (
          <View style={styles.err}>
            <ErrorText>{t.pickOne}</ErrorText>
          </View>
        )}
        <Text style={styles.lab}>{t.reachLabel}</Text>
        <View style={styles.reach} accessibilityRole="radiogroup" accessibilityLabel={t.reachLabel}>
          {REACHES.map((r) => {
            const o = t.reach[r];
            const desc = r === 0 ? o.desc(t.names(group)) : o.desc(scope.municipality ?? '');
            return (
              <OptionCard key={r} selected={draft.reach === r} onPress={() => setDraft((d) => ({ ...d, reach: r }))} accessibilityLabel={`${o.name}, ${desc}`}>
                <View style={styles.ob}>
                  <Text style={styles.obTitle}>{o.name}</Text>
                  {desc ? <Text style={styles.obDesc}>{desc}</Text> : null}
                </View>
                <Radio selected={draft.reach === r} />
              </OptionCard>
            );
          })}
        </View>
        <Pressable
          accessibilityRole="link"
          onPress={() => {
            setEditOpen(false);
            safePush('/profil/rediger');
          }}
          style={styles.sheetRow}
        >
          <Icon name="user" size={21} color={colors.ink} />
          <Text style={styles.sheetLabel}>{t.editProfile}</Text>
          <Icon name="right" size={18} color={colors.soft} />
        </Pressable>
      </Sheet>
    </Screen>
  );
}

// ------------------------------------------------------------
// The front card – drag it sideways, or let the buttons fly it out
// ------------------------------------------------------------

function FrontCard({
  s,
  counter,
  mode,
  leaving,
  onSwipe,
  onPress,
}: {
  s: Suggestion;
  counter: string;
  mode: 'rise' | 'backL' | 'backR';
  leaving: Dir | null;
  onSwipe: (dir: Dir) => void;
  onPress: () => void;
}) {
  const reduced = useReducedMotion();
  const l = s.listing;
  const photo = l.images[0]?.url;
  const rating = l.owner.rating?.count ? decimal(l.owner.rating.average) : null;

  // .fm-card.rise / .backL / .backR from the design
  const back = mode !== 'rise';
  const side = mode === 'backR' ? 1 : -1;
  const x = useSharedValue(reduced ? 0 : back ? side * 420 : 0);
  const y = useSharedValue(reduced || back ? 0 : 12);
  const rot = useSharedValue(reduced ? 0 : back ? side * 14 : 0);
  const sc = useSharedValue(reduced || back ? 1 : 0.95);
  const op = useSharedValue(1);
  // which stamp shows: 1 = Lagre, -1 = Hopp over, 0 = none (the counter shows)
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
  const shownStamp = leaving === 'right' ? 1 : leaving === 'left' ? -1 : stamp;

  // Drag the card sideways; let go past the threshold (or with a flick) to decide.
  const pan = Gesture.Pan()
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
      <Animated.View style={[styles.card, styles.front, shadow.medium, style]}>
        {shownStamp === 1 ? (
          <Animated.View style={[styles.stamp, styles.stampSave, leaving ? null : saveStamp]} pointerEvents="none">
            <Icon name="heart" size={16} color={colors.white} />
            <Text style={[styles.stampText, styles.stampSaveText]}>{t.save}</Text>
          </Animated.View>
        ) : null}
        {shownStamp === -1 ? (
          <Animated.View style={[styles.stamp, styles.stampSkip, leaving ? null : skipStamp]} pointerEvents="none">
            <Icon name="x" size={16} color={colors.ink} />
            <Text style={styles.stampText}>{t.skip}</Text>
          </Animated.View>
        ) : null}
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${l.title}, ${l.location.place || l.location.municipality}, ${priceLine(l)}`}
          onPress={onPress}
          style={styles.cardInner}
        >
          <View style={styles.cardTop}>
            {photo ? <PhotoSlot uri={photo} icon={s.cat} width={56} height={56} rounded={radius.tile56} /> : <Tile icon={s.cat} size={56} />}
            {shownStamp === 0 ? <Text style={styles.counter}>{counter}</Text> : null}
          </View>
          <Text style={styles.title} numberOfLines={2}>
            {l.title}
          </Text>
          <Text style={styles.meta}>{metaLine(l)}</Text>
          <Text style={styles.price} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {priceLine(l)}
          </Text>
          <View style={styles.why}>
            <Icon name="check" size={15} color={colors.limeDeep} />
            <Text style={styles.whyText}>{whyLine(s)}</Text>
          </View>
          <View style={styles.foot}>
            <Avatar initials={l.owner.initials} uri={l.owner.avatarUrl} seed={l.owner.id} size={32} />
            <Text style={styles.who} numberOfLines={1}>
              {l.owner.displayName}
            </Text>
            {rating ? (
              <View style={styles.stars}>
                <Icon name="star" size={14} color={colors.ink} filled />
                <Text style={styles.starsText}>{rating}</Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

/** `.li.fm-li` – list view row; the X is a sibling of the row's link, never inside it. */
function ListItem({ s, onPress, onHide }: { s: Suggestion; onPress: () => void; onHide: () => void }) {
  const l = s.listing;
  const photo = l.images[0]?.url;
  return (
    <View style={styles.liWrap}>
      <Pressable accessibilityRole="link" accessibilityLabel={l.title} onPress={onPress} style={({ pressed }) => [styles.li, pressed && styles.pressed]}>
        {photo ? <PhotoSlot uri={photo} icon={s.cat} width={48} height={48} rounded={radius.tile} /> : <Tile icon={s.cat} />}
        <View style={styles.lb}>
          <Text style={text.cardTitle}>{l.title}</Text>
          <Text style={styles.lm} numberOfLines={1}>
            {metaLine(l)}
          </Text>
          <Text style={styles.lp}>{priceLine(l)}</Text>
        </View>
      </Pressable>
      <IconButton icon="x" variant="ghost" iconSize={18} iconColor={colors.mute} accessibilityLabel={t.skipItem(l.title)} onPress={onHide} style={styles.liX} />
    </View>
  );
}

const styles = StyleSheet.create({
  selfCenter: { alignSelf: 'center' },
  basis: { ...text.meta, fontSize: 14, lineHeight: 19.6, textAlign: 'center', marginTop: 2, paddingHorizontal: 32 },
  errorBox: { height: 380 },
  tip: { marginHorizontal: screenPadding, marginTop: 14 },

  stack: { height: STACK_H, marginTop: 20, marginHorizontal: screenPadding },
  card: { position: 'absolute', left: 0, right: 0, top: 0, height: CARD_H, borderRadius: radius.xl, backgroundColor: colors.white },
  // transform-origin 50% 100% → shift down by half the shrink
  b1: { zIndex: 2, transform: [{ translateY: 12 + (CARD_H * 0.05) / 2 }, { scale: 0.95 }] },
  b2: { zIndex: 1, opacity: 0.6, transform: [{ translateY: 24 + (CARD_H * 0.1) / 2 }, { scale: 0.9 }] },
  front: { zIndex: 3 },
  skelCard: { padding: 24, gap: 10 },
  skelGap: { marginTop: 16 },
  cardInner: { flex: 1, padding: 24 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counter: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 17, color: colors.mute },
  title: { fontFamily: fonts.bodySemi, fontSize: 24, lineHeight: 28.8, letterSpacing: -0.48, color: colors.ink, marginTop: 22 },
  meta: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute, marginTop: 8 },
  price: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, letterSpacing: -1.05, color: colors.ink, marginTop: 20 },
  why: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  whyText: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 17.5, color: colors.ink2 },
  foot: {
    marginTop: 'auto',
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.line2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  who: { flex: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  starsText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.mute },
  stamp: {
    position: 'absolute',
    top: 22,
    right: 20,
    zIndex: 5,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stampSave: { backgroundColor: colors.ink },
  stampSkip: { backgroundColor: colors.fill2 },
  stampText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  stampSaveText: { color: colors.white },

  btns: { flexDirection: 'row', gap: 10, paddingHorizontal: screenPadding, marginTop: 18 },
  round: {
    width: sizes.buttonLg,
    height: sizes.buttonLg,
    borderRadius: sizes.buttonLg / 2,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  go: { flex: 1 },
  undoRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 8, minHeight: sizes.minTouch },
  undo: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: 2 },
  undoText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.mute },

  listWrap: { paddingHorizontal: screenPadding, marginTop: 22 },
  liWrap: { flexDirection: 'row', alignItems: 'flex-start', paddingRight: 16 },
  li: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 16, paddingLeft: 16 },
  pressed: { backgroundColor: colors.fill },
  lb: { flex: 1, minWidth: 0, gap: 4 },
  lm: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.mute },
  lp: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 19.6, color: colors.ink, marginTop: 2 },
  liX: { marginTop: 6, marginRight: -10 },

  done: { flex: 0, paddingTop: 96 },
  doneActions: { alignSelf: 'stretch', gap: 8, marginTop: 14 },

  note: { paddingHorizontal: screenPadding, marginTop: 20 },
  bottom: { height: 48 },

  lab: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink, marginTop: 22, marginBottom: 10 },
  labFirst: { marginTop: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  err: { marginTop: 10 },
  reach: { gap: 8 },
  ob: { flex: 1, minWidth: 0 },
  obTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20, color: colors.ink },
  obDesc: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: colors.mute, marginTop: 2 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: sizes.rowMin, paddingVertical: 12, marginTop: 8 },
  sheetLabel: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15.5, lineHeight: 20, color: colors.ink },
});

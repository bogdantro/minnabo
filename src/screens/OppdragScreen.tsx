import { useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNetworkState } from 'expo-network';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useListings,
  useMyAgreements,
  useMyNabolag,
  useNeighbourhoodHighlights,
  useProfile,
  useSavedListingIds,
  useSavedSearches,
  useToggleSavedListing,
  useUnreadNotificationCount,
} from '@/api/queries';
import { useLocalSet } from '@/lib/localSet';
import { useDayWeather, OUTDOOR_SLUGS } from '@/lib/dayWeather';
import { shareInvite, shareListing } from '@/lib/share';
import { isUrgent } from '@/domain/urgent';
import { FeedContext, HIDDEN_CATS_KEY, HIDDEN_KEY, useFeedFacts } from '@/components/oppdrag/feed';
import { CardMenuSheet, CombineCard, InviteCard, MiniStrip, MonthHeroes, RehireCard, combineSuggestion, rehireCandidate } from '@/components/oppdrag/OppdragExtras';
import { ForMeCard, HomeOfferRow, HomeTaskRow, NextAgreementCard, UrgentCard } from '@/components/oppdrag/HomeParts';
import { ListingsMap } from '@/components/ListingsMap';
import type { Listing } from '@/domain/types';
import { useActiveCategories } from '@/hooks/useCategories';
import { pullRefreshControl, usePullRefresh } from '@/components/ui/PullRefresh';
import { nearFirst, townOf } from '@/lib/places';
import nb from '@/i18n/nb';
import { isEnabled } from '@/config/featureFlags';
import { useLocationScope, type Reach } from '@/lib/locationScope';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useDismissedLeads } from '@/lib/dismissedLeads';
import { safePush } from '@/lib/nav';
import { useTabReselect } from '@/lib/tabReselect';
import { toast } from '@/lib/toast';
import { slugForArtId, categoryArtId, categoryLabel } from '@/domain/categories';
import { colors, fonts, screenPadding, shadow, text, type CategoryId } from '@/theme/theme';
import { LocationSheet } from '@/components/LocationSheet';
import { DraftCard } from '@/components/DraftCard';
import { PhotoNudgeCard } from '@/components/PhotoNudgeCard';
import { useNewOppdragWidget } from '@/lib/widgetSync';
import { SeasonalRow } from '@/components/SeasonalRow';
import { kommuneGroupNames } from '@/data/kommuner';
import {
  Button,
  Chip,
  ChipRow,
  EmptyState,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListingListSkeleton,
  PaymentNote,
  Pill,
  SectionHeader,
  Segmented,
  Screen,
} from '@/components/ui';

/** Rows in «Nye i nærheten» before «Vis flere» (at least 14, asked 2026-11-12). */
const SHOWN = 14;
/** Cards in the «Haster nå» rail; the rest are one tap away under «Se alle». */
const URGENT_SHOWN = 6;
/** Rows in the extra sections further down (plan: at most four, then «Se alle»). */
const EXTRA_SHOWN = 4;

/** 15. nov 2026 -> '2026-11-15', in the phone's own time zone. */
const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Hjem – the home and default route (design/2027/screens/Hjem.dc.html). */
export function OppdragScreen() {
  const CATS = useActiveCategories();
  const me = useCurrentUser();
  const insets = useSafeAreaInsets();
  const { municipality, municipalities, reach, setReach, setKommune, ready, town } = useLocationScope();
  const { dismissed } = useDismissedLeads();
  const [cat, setCat] = useState<CategoryId | null>(null);
  const [locOpen, setLocOpen] = useState(false);
  // Captured once per visit so the greeting and the day sections don't shift while scrolling.
  const [openedAt] = useState(() => Date.now());

  // «Trenger hjelp» (oppdrag) or «Tilbyr hjelp» (naboer who offer, 0076)
  const [kind, setKind] = useState<'need' | 'offer'>('need');
  const tasks = useListings({ type: 'TASK_REQUEST', municipalities }, 'NEWEST');
  // the home screen widget shows the newest of these
  useNewOppdragWidget(tasks.data, municipality ?? undefined, me.id);
  const offers = useListings({ type: 'SERVICE_OFFER', municipalities }, 'NEWEST', kind === 'offer');
  const jobs = kind === 'offer' ? offers : tasks;
  const others = useMemo(() => (jobs.data ?? []).filter((l) => l.owner.id !== me.id), [jobs.data, me.id]);

  // «Oppdrag for meg»: open oppdrag in the categories I picked (all of them if I picked none), not dismissed
  const skills = useProfile(me.id ?? '').data?.categorySlugs;
  const forMeCount = useMemo(() => {
    const mine = new Set((skills ?? []).map(categoryArtId));
    return (tasks.data ?? []).filter(
      (l) => l.owner.id !== me.id && !dismissed.has(l.id) && (!mine.size || mine.has(categoryArtId(l.category.slug))),
    ).length;
  }, [tasks.data, me.id, dismissed, skills]);

  // ---- 0110: the lists kept on the phone and the extra sections
  const [limit, setLimit] = useState(SHOWN);
  const [hidden, toggleHidden, setHidden] = useLocalSet(HIDDEN_KEY);
  const [hiddenCats, toggleHiddenCat, setHiddenCats] = useLocalSet(HIDDEN_CATS_KEY);
  const [menuFor, setMenuFor] = useState<Listing | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const savedIds = useSavedListingIds().data ?? [];
  const toggleSaved = useToggleSavedListing();
  const weather = useDayWeather(municipality ?? undefined).data;
  const agenda = useMyAgreements().data ?? [];
  const myNabolag = useMyNabolag(!!me.id).data ?? [];
  const heroes = useNeighbourhoodHighlights(municipality).data ?? [];
  const savedSearches = useSavedSearches().data ?? [];
  const unread = useUnreadNotificationCount();
  const net = useNetworkState();
  const todayKey = localDay(new Date(openedAt));
  const tomorrowKey = localDay(new Date(openedAt + 86_400_000));
  // a new category or kind starts the list from the top again
  const listKey = `${kind}|${cat ?? ''}`;
  const [seenListKey, setSeenListKey] = useState(listKey);
  if (seenListKey !== listKey) {
    setSeenListKey(listKey);
    setLimit(SHOWN);
  }
  const visible = useMemo(
    () => others.filter((l) => !hidden.includes(l.id) && !hiddenCats.includes(l.category.slug)),
    [others, hidden, hiddenCats],
  );
  const inCat = useMemo(() => (cat ? visible.filter((l) => categoryArtId(l.category.slug) === cat) : visible), [visible, cat]);
  // Hasteoppdrag get their own rail, so the list below is everything else, nearest first
  // (on a sunny day outdoor jobs first).
  // not .filter(isUrgent): filter's index would land in isUrgent's `now` and make every old deadline count
  const urgentList = kind === 'need' ? inCat.filter((l) => isUrgent(l)) : [];
  const sorted = useMemo(() => {
    const pool = kind === 'need' ? inCat.filter((l) => !isUrgent(l)) : inCat;
    const near = nearFirst(pool, town);
    return weather?.today === 'sun' && kind === 'need'
      ? [...near].sort((a, b) => Number(OUTDOOR_SLUGS.includes(b.category.slug)) - Number(OUTDOOR_SLUGS.includes(a.category.slug)))
      : near;
  }, [inCat, town, weather, kind]);
  const feedList = sorted.slice(0, limit);
  const facts = useFeedFacts([...urgentList.slice(0, URGENT_SHOWN), ...feedList]);

  const needs = kind === 'need' ? visible : [];
  const soonList = needs.filter((l) => (l.task?.scheduledDays ?? []).some((d) => d === todayKey || d === tomorrowKey));
  const lastChance = needs.filter((l) => {
    const days = l.task?.scheduledDays ?? [];
    return days.length > 0 && days[days.length - 1] >= todayKey && days[days.length - 1] <= tomorrowKey;
  });
  const weekendOutdoor = weather?.weekendSun ? needs.filter((l) => OUTDOOR_SLUGS.includes(l.category.slug)) : [];
  const helpedIds = new Set(agenda.filter((a) => a.role === 'HELPER').map((a) => a.counterpartId));
  const helpedBefore = needs.filter((l) => helpedIds.has(l.owner.id));
  const combine = kind === 'need' ? combineSuggestion(needs, todayKey) : null;
  const rehire = rehireCandidate(agenda, new Date(openedAt));
  const hour = new Date(openedAt).getHours();
  const g = nb.hjem.greeting;
  const hello = hour < 10 ? g.morning : hour >= 18 ? g.evening : g.day;
  const feedInfo = {
    offerCounts: facts.offerCounts,
    fast: facts.fast,
    nabolagPlaces: new Set(myNabolag.map((n) => n.place)),
    kommune: municipality ?? undefined,
    compact: false,
    onMenu: setMenuFor,
  };

  const loading = jobs.isLoading || !ready;
  // the spinner only while pulling: a background refetch drew it over the screen on Android (2026-11-18)
  const pull = usePullRefresh();
  const first = me.displayName.split(' ')[0] ?? '';
  // «Lillehammer», or the town when the person picked one («Moelv»)
  const areaName = municipality ? (town ? townOf(town, municipality) ?? municipality : municipality) : nb.oppdrag.pickKommune;
  const areaLong = municipality ? `${municipality} kommune` : nb.oppdrag.pickKommune;
  const catLower = cat ? categoryLabel(cat).toLowerCase() : '';

  // tap «Hjem» again: back to the top, with the newest oppdrag
  const scrollRef = useRef<ScrollView>(null);
  useTabReselect('oppdrag', () => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    void jobs.refetch();
  });

  const applyLocation = (k: string, r: Reach, place?: string) => {
    setLocOpen(false);
    setKommune(k, place);
    setReach(r);
    toast.success(nb.oppdrag.showing(nb.oppdrag.reach[r].name, k), { icon: 'pin' });
  };
  const seeAllHref = () => {
    const q = [kind === 'offer' ? 'type=tilbud' : '', cat ? `category=${slugForArtId(cat)}` : ''].filter(Boolean).join('&');
    return q ? `/oppdrag-liste?${q}` : '/oppdrag-liste';
  };
  const resetCat = () => setCat(null);

  const list = loading ? (
    <View style={styles.bleed}>
      <ListingListSkeleton count={3} />
    </View>
  ) : jobs.isError ? (
    <View style={styles.errorBox}>
      <ErrorState onRetry={() => void jobs.refetch()} retrying={jobs.isFetching} />
    </View>
  ) : feedList.length === 0 && cat ? (
    kind === 'offer' ? (
      <View testID="empty-category">
        <EmptyState icon="hand" title={nb.hjem.emptyOfferCat(catLower)} body={nb.hjem.emptyOfferSub} actionLabel={nb.hjem.offerCta} onAction={() => safePush('/legg-ut/tilbyr')} />
      </View>
    ) : (
      <View testID="empty-category">
        <EmptyState icon="search" title={nb.hjem.emptyCat(catLower)} body={nb.hjem.emptyCatSub} actionLabel={nb.hjem.showAll} onAction={resetCat} />
      </View>
    )
  ) : feedList.length === 0 && kind === 'offer' ? (
    <EmptyState icon="hand" title={nb.offer.emptyOffers(municipality ?? '')} body={nb.hjem.emptyOfferSub} actionLabel={nb.hjem.offerCta} onAction={() => safePush('/legg-ut/tilbyr')} />
  ) : feedList.length === 0 && !urgentList.length ? (
    !municipality ? (
      <EmptyState icon="pin" title={nb.oppdrag.noKommuneTitle} body={nb.oppdrag.noKommuneBody} actionLabel={nb.oppdrag.pickKommune} onAction={() => setLocOpen(true)} />
    ) : (
      <EmptyState
        icon="clip"
        title={nb.oppdrag.empty(reach === 0 ? kommuneGroupNames(municipality) : municipality)}
        body={reach < 2 ? nb.oppdrag.emptyHint : nb.oppdrag.emptyHintWide}
        actionLabel={reach < 2 ? nb.oppdrag.widen : nb.oppdrag.emptyPost}
       
        onAction={reach < 2 ? () => setLocOpen(true) : () => safePush('/legg-ut')}
        linkLabel={reach < 2 ? nb.oppdrag.emptyPost : undefined}
        onLink={reach < 2 ? () => safePush('/legg-ut') : undefined}
      />
    )
  ) : feedList.length ? (
    <ListGroup>
      {feedList.map((l, i) =>
        kind === 'offer' ? (
          <HomeOfferRow key={l.id} listing={l} divider={i > 0} onMenu={setMenuFor} />
        ) : (
          <HomeTaskRow key={l.id} listing={l} divider={i > 0} onMenu={setMenuFor} />
        ),
      )}
    </ListGroup>
  ) : null;

  return (
    <Screen scroll spacer="nav" scrollRef={scrollRef} scrollProps={{ refreshControl: pullRefreshControl(pull) }}>
      <View style={[styles.top, { paddingTop: insets.top + 14 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={nb.hjem.areaA11y(areaLong, nb.oppdrag.reach[reach].name)}
          onPress={() => setLocOpen(true)}
          hitSlop={6}
          style={styles.area}
        >
          <Icon name="pin" size={18} color={colors.ink} />
          <Text style={styles.areaText} numberOfLines={1}>
            {areaName}
          </Text>
          <Icon name="down" size={18} color={colors.ink} />
        </Pressable>
        <View style={styles.topBtns}>
          <IconButton icon="map" variant="card" accessibilityLabel={nb.hjem.map} onPress={() => setMapOpen(true)} />
          <IconButton icon="bell" variant="card" dot={unread > 0} dotTestID="noti-dot" accessibilityLabel={nb.hjem.bell(unread)} onPress={() => safePush('/varsler')} />
        </View>
      </View>

      <FadeUp>
        <Text style={styles.h1} accessibilityRole="header">
          {nb.hjem.hello(hello, first)}
        </Text>
        {/* the day's weather, when we have it – it also puts outdoor jobs first on a sunny day */}
        {weather?.today && municipality ? <Text style={styles.weather}>{nb.op.greeting.weather[weather.today](municipality)}</Text> : null}
      </FadeUp>

      <FadeUp delay={60} style={[styles.px, styles.mt18]}>
        <Pressable
          accessibilityRole="search"
          accessibilityLabel={kind === 'need' ? nb.hjem.searchNeed : nb.hjem.searchOffer}
          onPress={() => safePush(kind === 'offer' ? '/sok?kind=tilbud' : '/sok')}
          style={[styles.search, shadow.sh2]}
        >
          <Icon name="search" size={20} color={colors.ink} />
          <Text style={styles.searchPh} numberOfLines={1}>
            {kind === 'need' ? nb.hjem.searchNeed : nb.hjem.searchOffer}
          </Text>
          <Icon name="sliders" size={20} color={colors.mute} />
        </Pressable>
      </FadeUp>

      {savedSearches.length ? (
        <View style={styles.mt12}>
          <ChipRow>
            {savedSearches.slice(0, 6).map((sv) => {
              const since = sv.lastRunAt ? Date.parse(sv.lastRunAt) : 0;
              const fresh = (tasks.data ?? []).filter(
                (l) =>
                  Date.parse(l.createdAt) > since &&
                  (!sv.filter.query || `${l.title} ${l.task?.description ?? ''}`.toLowerCase().includes(sv.filter.query.toLowerCase())) &&
                  (!sv.filter.categorySlugs?.length || sv.filter.categorySlugs.includes(l.category.slug)),
              ).length;
              const q = [sv.filter.query ? `q=${encodeURIComponent(sv.filter.query)}` : '', sv.filter.categorySlugs?.length ? `cats=${sv.filter.categorySlugs.join(',')}` : ''].filter(Boolean).join('&');
              return (
                <Chip
                  key={sv.id}
                  label={sv.name}
                  icon="bookmark"
                  size="sm"
                  onPress={() => safePush(q ? `/sok?${q}` : '/sok')}
                  trailing={fresh ? <Pill label={String(fresh)} tone="accent" /> : undefined}
                />
              );
            })}
          </ChipRow>
        </View>
      ) : null}

      {/* each card brings its own top margin, so none of them leaves a gap when it isn't there */}
      <View style={styles.px}>
        <NextAgreementCard style={styles.mt16} />
        {/* a half-written oppdrag is never forgotten */}
        <DraftCard style={styles.mt16} />
        {/* no profile picture yet: naboer answer someone they can see */}
        <PhotoNudgeCard style={styles.mt16} />
      </View>

      <View style={[styles.px, styles.mt26]}>
        <Segmented
          accessibilityLabel={nb.hjem.kindLabel}
          value={kind}
          onChange={(k) => {
            setKind(k);
            setCat(null);
          }}
          options={[
            { value: 'need', label: nb.offer.segNeed },
            { value: 'offer', label: nb.offer.segOffer },
          ]}
        />
      </View>
      <View style={styles.mt14}>
        <ChipRow>
          <Chip label={nb.oppdrag.all} selected={cat === null} onPress={resetCat} />
          {CATS.map((c) => (
            <Chip key={c} label={categoryLabel(c)} selected={cat === c} onPress={() => setCat(cat === c ? null : c)} />
          ))}
        </ChipRow>
      </View>

      {(hiddenCats.length || hidden.length || (net.isConnected === false && (jobs.data ?? []).length)) ? (
        <View style={[styles.px, styles.mt12, styles.notes]}>
          {hiddenCats.length || hidden.length ? (
            <Pressable accessibilityRole="button" onPress={() => { setHiddenCats([]); setHidden([]); }} style={styles.noteLine}>
              <Icon name="eyeoff" size={14} color={colors.mute} />
              <Text style={[text.hint, styles.flex1]}>{hiddenCats.length ? nb.op.hiddenCats(hiddenCats.length) : nb.op.hiddenItems(hidden.length)}</Text>
              <Text style={styles.showHidden}>{nb.op.showHidden}</Text>
            </Pressable>
          ) : null}
          {net.isConnected === false && (jobs.data ?? []).length ? (
            <View style={styles.noteLine}>
              <Icon name="wifioff" size={14} color={colors.warn} />
              <Text style={[text.hint, styles.flex1]}>{nb.op.offline}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <FeedContext.Provider value={feedInfo}>
        {kind === 'need' && !loading && urgentList.length ? (
          // SectionHeader brings its own 28 px top margin (design: 30)
          <View testID="rail-urgent">
            <SectionHeader title={nb.hjem.urgent} actionLabel={nb.hjem.seeAll} onAction={() => safePush('/sok?urgent=1')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
              {urgentList.slice(0, URGENT_SHOWN).map((l, i) => (
                <UrgentCard key={l.id} listing={l} dark={i === 0} offers={facts.offerCounts[l.id]} />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {kind === 'need' && isEnabled('forMeOnHome') ? (
          <View style={[styles.px, styles.mt26]}>
            <ForMeCard count={forMeCount} />
          </View>
        ) : null}

        <View>
          {kind === 'need' ? (
            <SectionHeader title={nb.hjem.near} actionLabel={nb.hjem.nearCount(inCat.length)} onAction={() => safePush(seeAllHref())} />
          ) : (
            <SectionHeader title={nb.hjem.offersTitle} actionLabel={nb.hjem.helpers(new Set(inCat.map((l) => l.owner.id)).size)} onAction={() => safePush(seeAllHref())} />
          )}
          <View style={styles.px}>{list}</View>
          {sorted.length > limit ? (
            <View style={[styles.px, styles.mt12]}>
              <Button label={nb.op.more} variant="soft" icon="down" onPress={() => setLimit((n) => n + SHOWN)} testID="feed-more" />
            </View>
          ) : null}
        </View>

        {/* the extra sections (0110), under the main list so the top of Hjem stays as designed */}
        {kind === 'need' && !cat && !loading ? (
          <View style={styles.extras}>
            {rehire ? <RehireCard item={rehire} /> : null}
            <MiniStrip icon="cal" tone="lime" title={nb.op.sections.soon} sub={nb.op.sections.soonSub} listings={soonList.slice(0, EXTRA_SHOWN)} testID="strip-soon" />
            {weekendOutdoor.length ? <MiniStrip icon="sun" tone="cyan" title={nb.op.sections.weekend(weekendOutdoor.length)} sub={nb.op.sections.weekendSub} listings={weekendOutdoor.slice(0, EXTRA_SHOWN)} /> : null}
            <MiniStrip icon="hourglass" tone="ink" title={nb.op.sections.lastChance} sub={nb.op.sections.lastChanceSub} listings={lastChance.slice(0, EXTRA_SHOWN)} testID="strip-last" />
            <MiniStrip icon="heart" tone="lime" title={nb.op.sections.helpedBefore} listings={helpedBefore.slice(0, EXTRA_SHOWN)} />
            {combine ? <CombineCard s={combine} /> : null}
            {municipality ? <MonthHeroes heroes={heroes} kommune={municipality} /> : null}
            {/* what neighbours usually need this time of year – one tap starts Legg ut with it chosen */}
            <SeasonalRow style={styles.mt18} />
          </View>
        ) : null}
      </FeedContext.Provider>

      {/* few oppdrag here yet: help the place grow */}
      {municipality && !loading && kind === 'need' && visible.length < 3 && me.id ? (
        <InviteCard kommune={municipality} onShare={() => void shareInvite(me.id)} />
      ) : null}

      <View style={[styles.px, styles.mt22]}>
        <PaymentNote />
      </View>

      <CardMenuSheet
        listing={menuFor}
        saved={!!menuFor && savedIds.includes(menuFor.id)}
        onClose={() => setMenuFor(null)}
        onSave={() => {
          if (menuFor) toggleSaved.mutate(menuFor.id);
          setMenuFor(null);
        }}
        onShare={() => {
          if (menuFor) void shareListing(menuFor.id, menuFor.title);
          setMenuFor(null);
        }}
        onHide={() => {
          if (!menuFor) return;
          const id = menuFor.id;
          toggleHidden(id);
          setMenuFor(null);
          toast.success(nb.op.menu.hidden, { icon: 'eyeoff', action: { label: nb.op.menu.undo, onPress: () => toggleHidden(id) } });
        }}
        onHideCat={() => {
          if (!menuFor) return;
          const slug = menuFor.category.slug;
          toggleHiddenCat(slug);
          setMenuFor(null);
          toast.success(nb.op.menu.hiddenCat(categoryLabel(categoryArtId(slug))), { icon: 'eyeoff', action: { label: nb.op.menu.undo, onPress: () => toggleHiddenCat(slug) } });
        }}
        onReport={() => {
          if (menuFor) safePush(`/rapporter?listing=${menuFor.id}`);
          setMenuFor(null);
        }}
      />
      {/* In its own full-screen layer: inside the tab the tab bar lay over the map, so its circles,
          «Liste» and the cards were hidden and there was no way back (2026-11-18). */}
      <Modal visible={mapOpen} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setMapOpen(false)}>
        {mapOpen ? <ListingsMap listings={visible} onClose={() => setMapOpen(false)} /> : null}
      </Modal>
      <LocationSheet visible={locOpen} onClose={() => setLocOpen(false)} kommune={municipality} reach={reach} onApply={applyLocation} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding },
  flex1: { flex: 1 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mt22: { marginTop: 22 },
  mt26: { marginTop: 26 },
  top: { paddingHorizontal: screenPadding, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  area: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  areaText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, flexShrink: 1 },
  topBtns: { flexDirection: 'row', gap: 8 },
  h1: { ...text.h1, marginTop: 14, paddingHorizontal: screenPadding },
  weather: { ...text.meta, marginTop: 6, paddingHorizontal: screenPadding },
  search: { height: 52, borderRadius: 26, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18 },
  searchPh: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 15.5, color: colors.mute },
  notes: { gap: 6 },
  noteLine: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  showHidden: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink, textDecorationLine: 'underline' },
  rail: { gap: 12, paddingHorizontal: screenPadding, paddingBottom: 4 },
  bleed: { marginHorizontal: -screenPadding },
  errorBox: { height: 360 },
  extras: { marginTop: 18 },
});

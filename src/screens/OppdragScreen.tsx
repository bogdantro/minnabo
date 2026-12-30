import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNetworkState } from 'expo-network';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useListings,
  useMyAgreements,
  useNeighbourhoodHighlights,
  useProfile,
  useSavedListingIds,
  useToggleSavedListing,
  useUnreadNotificationCount,
} from '@/api/queries';
import { useLocalSet } from '@/lib/localSet';
import { useDayWeather, OUTDOOR_SLUGS } from '@/lib/dayWeather';
import { shareListing } from '@/lib/share';
import { isUrgent } from '@/domain/urgent';
import { HIDDEN_CATS_KEY, HIDDEN_KEY, useFeedFacts } from '@/components/oppdrag/feed';
import { CategoryTabs, ForYouTiles, HelperCard, HelperRow, HomeSearchBar, InviteBox, MiniCard, NearCard, NextAvtaleBanner, NoneNote, OfferBox, UrgentPhotoCard } from '@/components/oppdrag/Home27';
import {
  DEFAULT_FILTERS,
  HomeFilterSheet,
  HomeMenuSheet,
  HomeReportSheet,
  InviteSheet,
  activeFilterCount,
  fitsHomeFilters,
  sortHome,
  type HomeFilters,
} from '@/components/oppdrag/HomeSheets';
import type { Listing } from '@/domain/types';
import { useActiveCategories } from '@/hooks/useCategories';
import { pullRefreshControl, usePullRefresh } from '@/components/ui/PullRefresh';
import { nearFirst } from '@/lib/places';
import nb from '@/i18n/nb';
import { isEnabled } from '@/config/featureFlags';
import { useLocationScope, type Reach } from '@/lib/locationScope';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useDismissedLeads } from '@/lib/dismissedLeads';
import { safePush } from '@/lib/nav';
import { useTabReselect } from '@/lib/tabReselect';
import { toast } from '@/lib/toast';
import { slugForArtId, categoryArtId, categoryLabel } from '@/domain/categories';
import { categoryLabels, colors, fonts, radius, screenPadding, type CategoryId } from '@/theme/theme';
import { LocationSheet } from '@/components/LocationSheet';
import { DraftCard } from '@/components/DraftCard';
import { useNewOppdragWidget } from '@/lib/widgetSync';
import { Button, EmptyState, ErrorState, Icon, IconButton, ListingListSkeleton, PaymentNote, SectionHeader, Segmented, Screen } from '@/components/ui';

const t = nb.main.hjem;

/** «Nye i nærheten» cards before «Vis flere» (design: three photo cards). */
const NEAR_FIRST = 3;
/** After «Vis flere»: at least 14 oppdrag on Hjem (asked 2026-11-12), then «Se alle N oppdrag» opens the list. */
const NEAR_MORE = 14;
/** Cards in the «Haster nå» rail; the rest are one tap away under «Se alle». */
const URGENT_SHOWN = 6;
/** Helper cards in the «Naboer som kan hjelpe» rail; three of them can be «Månedens hjelper». */
const HELPERS_SHOWN = 4;
const TOP_HELPERS = 3;
/** «Fint vær i helgen» mini cards. */
const WEATHER_SHOWN = 4;

/** The design's order for the category tabs; any other active category follows. */
const CAT_ORDER: CategoryId[] = ['snomaking', 'flytting', 'hage', 'montering', 'dyrepass', 'handling', 'data', 'rengjoring'];

/** 15. nov 2026 -> '2026-11-15', in the phone's own time zone. */
const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Hjem – the home and default route (design/final-2027/source/Ny-Hjem.html). */
export function OppdragScreen({ category }: { category?: string } = {}) {
  const active = useActiveCategories();
  const cats = useMemo(() => [...CAT_ORDER.filter((c) => active.includes(c)), ...active.filter((c) => !CAT_ORDER.includes(c))], [active]);
  const me = useCurrentUser();
  const insets = useSafeAreaInsets();
  const { municipality, municipalities, reach, setReach, setKommune, ready, town } = useLocationScope();
  const { dismissed } = useDismissedLeads();
  const [cat, setCat] = useState<CategoryId | null>(null);
  // a category from Søk (`?kategori=`) – taken once per new value, then the tabs are free again
  const [seenCategory, setSeenCategory] = useState<string | undefined>(undefined);
  if (category !== seenCategory) {
    setSeenCategory(category);
    if (category && category in categoryLabels) setCat(category as CategoryId);
  }
  const [kind, setKind] = useState<'need' | 'offer'>('need');
  const [sheet, setSheet] = useState<'filter' | 'location' | 'invite' | null>(null);
  const [menuFor, setMenuFor] = useState<Listing | null>(null);
  const [reportFor, setReportFor] = useState<Listing | null>(null);
  const [more, setMore] = useState(false);
  const [filters, setFilters] = useState<Omit<HomeFilters, 'reach'>>({ when: DEFAULT_FILTERS.when, price: DEFAULT_FILTERS.price, sort: DEFAULT_FILTERS.sort });
  const allFilters: HomeFilters = { ...filters, reach };
  // captured once per visit so the day sections don't shift while scrolling
  const [openedAt] = useState(() => Date.now());
  const now = useMemo(() => new Date(openedAt), [openedAt]);

  const tasks = useListings({ type: 'TASK_REQUEST', municipalities }, 'NEWEST');
  // the home screen widget shows the newest of these
  useNewOppdragWidget(tasks.data, municipality ?? undefined, me.id);
  // «Tilbyr hjelp»: also the helper rail under the oppdrag
  const offers = useListings({ type: 'SERVICE_OFFER', municipalities }, 'NEWEST');
  const jobs = kind === 'offer' ? offers : tasks;

  const [hidden, toggleHidden, setHidden] = useLocalSet(HIDDEN_KEY);
  const [hiddenCats, toggleHiddenCat, setHiddenCats] = useLocalSet(HIDDEN_CATS_KEY);
  const savedIds = useSavedListingIds().data ?? [];
  const toggleSaved = useToggleSavedListing();
  const weather = useDayWeather(municipality ?? undefined).data;
  const agenda = useMyAgreements().data ?? [];
  const heroes = useNeighbourhoodHighlights(municipality).data ?? [];
  const unread = useUnreadNotificationCount();
  const net = useNetworkState();
  const skills = useProfile(me.id ?? '').data?.categorySlugs;

  const notMine = (l: Listing) => l.owner.id !== me.id;
  const shown = (l: Listing) => !hidden.includes(l.id) && !hiddenCats.includes(l.category.slug);
  const inCategory = (l: Listing) => !cat || categoryArtId(l.category.slug) === cat;
  // plain computations: the React Compiler memoises them
  const needs = (tasks.data ?? []).filter((l) => notMine(l) && shown(l));
  const helpersAll = (offers.data ?? []).filter((l) => notMine(l) && shown(l));

  // «Oppdrag for meg»: open oppdrag in the categories I picked (all of them if I picked none), not dismissed
  const mineCats = new Set((skills ?? []).map(categoryArtId));
  const forMeCount = (tasks.data ?? []).filter((l) => notMine(l) && !dismissed.has(l.id) && (!mineCats.size || mineCats.has(categoryArtId(l.category.slug)))).length;

  // Hasteoppdrag get their own rail; the list below is everything else, nearest first (on a sunny day outdoor jobs first)
  const catNeeds = needs.filter(inCategory);
  // not .filter(isUrgent): filter's index would land in isUrgent's `now` and make every old deadline count
  const urgentAll = catNeeds.filter((l) => isUrgent(l));
  const restAll = catNeeds.filter((l) => !isUrgent(l));
  const urgentList = urgentAll.filter((l) => fitsHomeFilters(l, filters, now));
  const factsFor = useFeedFacts([...urgentList.slice(0, URGENT_SHOWN), ...restAll.slice(0, 60)]);
  const nearPool = nearFirst(restAll.filter((l) => fitsHomeFilters(l, filters, now)), town);
  const sunny = weather?.today === 'sun' ? [...nearPool].sort((a, b) => Number(OUTDOOR_SLUGS.includes(b.category.slug)) - Number(OUTDOOR_SLUGS.includes(a.category.slug))) : nearPool;
  const nearList = sortHome(sunny, filters.sort, factsFor.offerCounts);
  const helpers = helpersAll.filter(inCategory);
  // «Vis N oppdrag» in Filtre: what the draft would show (the area is part of the query, so it isn't counted here)
  const countFor = (f: HomeFilters) =>
    kind === 'offer' ? helpers.filter((l) => fitsHomeFilters(l, { when: 'any', price: f.price }, now)).length : catNeeds.filter((l) => fitsHomeFilters(l, f, now)).length;

  const todayKey = localDay(now);
  const tagFor = (l: Listing) => (localDay(new Date(l.createdAt)) === todayKey ? t.tagToday : mineCats.has(categoryArtId(l.category.slug)) ? t.tagFits : undefined);
  const helpedIds = new Set(agenda.filter((a) => a.role === 'HELPER').map((a) => a.counterpartId));
  const rehire = needs.find((l) => helpedIds.has(l.owner.id)) ?? null;
  const weekendOutdoor = weather?.weekendSunDay ? needs.filter((l) => OUTDOOR_SLUGS.includes(l.category.slug)) : [];
  const heroIds = new Set(heroes.map((h) => h.profileId));
  const kommune = municipality ?? '';

  const loading = jobs.isLoading || !ready;
  // the spinner only while pulling: a background refetch drew it over the screen on Android (2026-11-18)
  const pull = usePullRefresh();

  // tap «Hjem» again: back to the top, with the newest oppdrag
  const scrollRef = useRef<ScrollView>(null);
  useTabReselect('oppdrag', () => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    void jobs.refetch();
  });

  const pickKind = (k: 'need' | 'offer') => {
    setKind(k);
    setMore(false);
    if (k === 'offer') scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const pickCat = (c: CategoryId | null) => {
    setCat(c);
    setMore(false);
  };
  const seeAllHref = (extra?: string) => {
    const q = [kind === 'offer' ? 'type=tilbud' : '', cat ? `category=${slugForArtId(cat)}` : '', extra ?? ''].filter(Boolean).join('&');
    return q ? `/oppdrag-liste?${q}` : '/oppdrag-liste';
  };
  const applyLocation = (k: string, r: Reach, place?: string) => {
    setSheet(null);
    setKommune(k, place);
    setReach(r);
    toast.success(nb.oppdrag.showing(nb.oppdrag.reach[r].name, k), { icon: 'pin' });
  };
  const catShortOf = (l: Listing) => {
    const c = categoryArtId(l.category.slug);
    return t.catShort[c] ?? categoryLabel(c);
  };
  const reachName = t.reach[reach];
  const nF = activeFilterCount(allFilters);

  // ---- «Trenger hjelp»
  const nearShown = nearList.slice(0, more ? NEAR_MORE : NEAR_FIRST);
  const nearSub = nearList.length
    ? cat
      ? t.nearCatSub(nearList.length, t.catShort[cat] ?? categoryLabel(cat))
      : t.nearSub(needs.length, kommune)
    : urgentList.length
      ? t.nearNoneOthers
      : t.nearNone;

  const nearBody = loading ? (
    <ListingListSkeleton count={3} />
  ) : jobs.isError && !(jobs.data ?? []).length ? (
    <View style={styles.errorBox}>
      <ErrorState onRetry={() => void jobs.refetch()} retrying={jobs.isFetching} />
    </View>
  ) : nearList.length ? (
    <>
      {nearShown.map((l) => (
        <NearCard key={l.id} listing={l} offers={factsFor.offerCounts[l.id]} tag={tagFor(l)} onMenu={setMenuFor} />
      ))}
      {nearList.length > NEAR_FIRST ? (
        <View style={styles.px}>
          <Button
            label={more ? t.seeAllN(nearList.length) : t.more}
            variant="outline"
            onPress={() => (more ? safePush(seeAllHref()) : setMore(true))}
            testID="feed-more"
          />
        </View>
      ) : null}
    </>
  ) : urgentList.length ? (
    <NoneNote onAll={() => pickCat(null)} />
  ) : !municipality ? (
    <EmptyState icon="pin" title={t.noKommuneTitle} body={t.noKommuneBody} actionLabel={t.pickKommune} onAction={() => setSheet('location')} />
  ) : cat ? (
    <View testID="empty-category">
      <EmptyState
        icon={cat}
        title={t.emptyCat(t.catShort[cat] ?? categoryLabel(cat))}
        body={t.emptyBody}
        secondaryLabel={t.allCats}
        onSecondary={() => pickCat(null)}
        secondaryVariant="fill"
        actionLabel={t.post}
        onAction={() => safePush('/legg-ut')}
      />
    </View>
  ) : (
    <EmptyState
      icon="clip"
      title={t.emptyArea(kommune)}
      body={t.emptyAreaBody}
      secondaryLabel={reach < 2 ? t.widen : undefined}
      onSecondary={reach < 2 ? () => setSheet('filter') : undefined}
      secondaryVariant="fill"
      actionLabel={t.post}
      onAction={() => safePush('/legg-ut')}
    />
  );

  const needView = (
    <>
      {!cat ? (
        <>
          <NextAvtaleBanner style={styles.mt20} />
          {/* a half-written oppdrag is never forgotten */}
          <View style={styles.px}>
            <DraftCard style={styles.mt16} />
          </View>
        </>
      ) : null}
      {!loading && urgentList.length ? (
        <View testID="rail-urgent">
          <SectionHeader title={t.urgent} subtitle={t.urgentSub} actionLabel={t.seeAll} onAction={() => safePush(seeAllHref('urgent=1'))} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
            {urgentList.slice(0, URGENT_SHOWN).map((l) => (
              <UrgentPhotoCard key={l.id} listing={l} offers={factsFor.offerCounts[l.id]} />
            ))}
          </ScrollView>
        </View>
      ) : null}
      {!cat && (isEnabled('forMeOnHome') || rehire) ? (
        <View testID="for-you">
          <SectionHeader title={t.forYou} />
          {isEnabled('forMeOnHome') ? <ForYouTiles count={forMeCount} rehire={rehire} /> : null}
        </View>
      ) : null}
      <View testID="near">
        <SectionHeader title={t.near} subtitle={loading ? undefined : nearSub} actionLabel={t.seeAll} onAction={() => safePush(seeAllHref())} />
        {nearBody}
      </View>
      {!cat && !loading ? (
        <>
          {weekendOutdoor.length && weather?.weekendSunDay ? (
            <View testID="rail-weather">
              <SectionHeader title={t.weather} subtitle={t.weatherSub(weather.weekendSunDay === 'sat' ? 'lørdag' : 'søndag')} actionLabel={t.seeAll} onAction={() => safePush(seeAllHref())} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
                {weekendOutdoor.slice(0, WEATHER_SHOWN).map((l) => (
                  <MiniCard key={l.id} listing={l} />
                ))}
              </ScrollView>
            </View>
          ) : null}
          {helpersAll.length ? (
            <View testID="rail-helpers">
              <SectionHeader
                title={t.helpersTitle}
                subtitle={heroIds.size ? t.helpersTopSub(kommune) : t.helpersSub(helpersAll.length, kommune)}
                actionLabel={t.seeAll}
                onAction={() => pickKind('offer')}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
                {helpersAll.slice(0, HELPERS_SHOWN).map((l, i) => (
                  <HelperCard key={l.id} listing={l} top={i < TOP_HELPERS && heroIds.has(l.owner.id)} />
                ))}
              </ScrollView>
            </View>
          ) : null}
          {me.id ? <InviteBox onInvite={() => setSheet('invite')} /> : null}
        </>
      ) : null}
    </>
  );

  // ---- «Tilbyr hjelp»
  const offerView = (
    <>
      <SectionHeader title={t.helpersTitle} subtitle={loading ? undefined : t.helpersSub(helpers.length, kommune)} />
      {loading ? (
        <ListingListSkeleton count={3} />
      ) : offers.isError && !(offers.data ?? []).length ? (
        <View style={styles.errorBox}>
          <ErrorState onRetry={() => void offers.refetch()} retrying={offers.isFetching} />
        </View>
      ) : helpers.length ? (
        <View testID="helper-list">
          {helpers.map((l) => (
            <HelperRow key={l.id} listing={l} />
          ))}
        </View>
      ) : (
        <View testID="empty-category">
          <EmptyState icon={cat ?? 'hand'} title={cat ? t.emptyOffer(t.catShort[cat] ?? categoryLabel(cat)) : t.emptyOfferAll(kommune)} body={t.emptyOfferBody} />
        </View>
      )}
      <OfferBox />
    </>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <Screen scroll spacer="nav" scrollRef={scrollRef} scrollProps={{ refreshControl: pullRefreshControl(pull), stickyHeaderIndices: [1] }}>
        <View style={styles.r1}>
          {/* no visible title on Hjem: screen readers still get one (change log › a11y headers) */}
          <Text style={styles.vh} accessibilityRole="header">
            {t.header}
          </Text>
          <Segmented
            accessibilityLabel={t.kindLabel}
            value={kind}
            onChange={pickKind}
            options={[
              { value: 'need', label: t.need },
              { value: 'offer', label: t.offer },
            ]}
            style={styles.seg}
          />
          <IconButton icon="map" accessibilityLabel={t.map} onPress={() => safePush('/kart')} />
          <IconButton icon="bell" dot={unread > 0} dotTestID="noti-dot" accessibilityLabel={t.bell(unread)} onPress={() => safePush('/varsler')} />
        </View>

        <View style={styles.hd}>
          <HomeSearchBar
            title={kind === 'need' ? t.searchNeed : t.searchOffer}
            sub={municipality ? t.areaLine(municipality, reachName) : t.pickKommune}
            onPress={() => safePush(kind === 'offer' ? '/sok?kind=tilbud' : '/sok')}
            onFilter={() => setSheet('filter')}
            filterCount={nF}
            filterLabel={municipality ? t.areaA11y(municipality, reachName) : t.filtersA11y(nF)}
          />
          <CategoryTabs cats={cats.filter((c) => !hiddenCats.some((s) => categoryArtId(s) === c))} value={cat} onChange={pickCat} />
        </View>

        <View>
          {hiddenCats.length || hidden.length ? (
            <View style={styles.hidden}>
              <Text style={styles.hiddenText}>{t.hidden(hidden.length, hiddenCats.length)}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setHiddenCats([]);
                  setHidden([]);
                  toast.success(t.unhidden, { icon: 'check' });
                }}
                hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              >
                <Text style={styles.hiddenLink} numberOfLines={1}>
                  {t.unhideAll}
                </Text>
              </Pressable>
            </View>
          ) : null}
          {net.isConnected === false && (jobs.data ?? []).length ? (
            <View style={styles.offline}>
              <Icon name="wifioff" size={14} color={colors.warn} />
              <Text style={styles.offlineText}>{t.offline}</Text>
            </View>
          ) : null}

          {kind === 'need' ? needView : offerView}

          <View style={styles.px}>
            <PaymentNote divider />
          </View>
        </View>
      </Screen>

      <HomeFilterSheet
        visible={sheet === 'filter'}
        onClose={() => setSheet(null)}
        kommune={municipality ?? undefined}
        initial={allFilters}
        offerMode={kind === 'offer'}
        countFor={countFor}
        onApply={(f) => {
          setSheet(null);
          if (f.reach !== reach) setReach(f.reach);
          setFilters({ when: f.when, price: f.price, sort: f.sort });
          setMore(false);
          toast.success(t.applied, { icon: 'check' });
        }}
        onPickKommune={() => setSheet('location')}
      />
      <HomeMenuSheet
        listing={menuFor}
        saved={!!menuFor && savedIds.includes(menuFor.id)}
        catName={menuFor ? catShortOf(menuFor) : ''}
        onClose={() => setMenuFor(null)}
        onSave={() => {
          if (!menuFor) return;
          const was = savedIds.includes(menuFor.id);
          toggleSaved.mutate(menuFor.id);
          setMenuFor(null);
          if (was) toast.success(t.unsavedToast, { icon: 'x' });
          else toast.success(t.saved, { icon: 'check', action: { label: t.seeSaved, onPress: () => safePush('/lagrede') } });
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
          toast.success(t.hiddenToast, { icon: 'eyeoff', action: { label: t.undo, onPress: () => toggleHidden(id) } });
        }}
        onHideCat={() => {
          if (!menuFor) return;
          const slug = menuFor.category.slug;
          const name = catShortOf(menuFor);
          toggleHiddenCat(slug);
          if (cat === categoryArtId(slug)) setCat(null);
          setMenuFor(null);
          toast.success(t.hiddenCatToast(name), { icon: 'eyeoff', action: { label: t.undo, onPress: () => toggleHiddenCat(slug) } });
        }}
        onReport={() => {
          const l = menuFor;
          setMenuFor(null);
          setReportFor(l);
        }}
      />
      <HomeReportSheet
        listing={reportFor}
        onClose={() => setReportFor(null)}
        // reported: hidden for me while MinNabo looks at it
        onReported={(id) => {
          if (!hidden.includes(id)) toggleHidden(id);
        }}
      />
      {me.id ? <InviteSheet visible={sheet === 'invite'} onClose={() => setSheet(null)} userId={me.id} kommune={kommune} /> : null}
      <LocationSheet visible={sheet === 'location'} onClose={() => setSheet(null)} kommune={municipality} reach={reach} onApply={applyLocation} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.white },
  px: { paddingHorizontal: screenPadding },
  mt16: { marginTop: 16 },
  mt20: { marginTop: 20 },
  vh: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  r1: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4, paddingHorizontal: screenPadding, backgroundColor: colors.white },
  seg: { flex: 1, minWidth: 0 },
  hd: { paddingTop: 14, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  rail: { gap: 14, paddingHorizontal: screenPadding, paddingBottom: 4 },
  errorBox: { minHeight: 360 },
  hidden: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 16,
    marginHorizontal: screenPadding,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.s,
    backgroundColor: colors.line2,
  },
  hiddenText: { flex: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 17.5, color: colors.ink2 },
  hiddenLink: { fontFamily: fonts.bodyBold, fontSize: 13.5, color: colors.ink, textDecorationLine: 'underline' },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, marginHorizontal: screenPadding },
  offlineText: { flex: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.mute },
});

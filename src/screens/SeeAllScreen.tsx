import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import { useSavedListingIds, useToggleSavedListing } from '@/api/queries';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { EMPTY_SEARCH, searchPlace, specToQuery, type SearchSort, type SearchSpec } from '@/domain/search';
import { isUrgent } from '@/domain/urgent';
import type { Listing } from '@/domain/types';
import { useCategoryCatalog } from '@/hooks/useCategories';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useSaveSearch } from '@/hooks/useSaveSearch';
import { useSearchResults } from '@/hooks/useSearchResults';
import { useLocalSet } from '@/lib/localSet';
import { useLocationScope, type Reach } from '@/lib/locationScope';
import { safePush } from '@/lib/nav';
import { exactLabel, reachLabel } from '@/lib/reachLabels';
import { shareListing } from '@/lib/share';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, screenPadding, shadow } from '@/theme/theme';
import { HIDDEN_CATS_KEY, HIDDEN_KEY, useFeedFacts } from '@/components/oppdrag/feed';
import { homeMeta, homePrice } from '@/components/oppdrag/HomeParts';
import { CardMenuSheet } from '@/components/oppdrag/OppdragExtras';
import { HomeTabBar } from '@/components/HomeTabBar';
import { Image } from '@/components/ui/Image';
import { whereSummary } from '@/screens/SearchScreen';
import {
  Button,
  Chip,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  JobListSkeleton,
  JobRow,
  OptionRow,
  PaymentNote,
  Pill,
  Screen,
  Sheet,
  StateView,
  SubHeader,
  TextLink,
  type IconName,
} from '@/components/ui';

const t = nb.xUtforsk.seAlle;

/** Rows shown at first, and how many more «Vis flere» adds (the board: 8). */
const PAGE = 8;
const REACHES: Reach[] = [0, 1, 2];
const REACH_ICONS: IconName[] = ['home', 'map', 'globe'];
/** «Sorter»: the board's four. «Færrest tilbud først» uses the tilbud counts, so it is sorted here, not in the search. */
type Sort = 'new' | 'urgent' | 'low' | 'few';
const SORTS: Sort[] = ['new', 'urgent', 'low', 'few'];
/** `.sa-help .xav` – the helper's 64 px photo, radius 18. */
const HELPER_PHOTO = 64;

const decimal = (d: number) => d.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Alle oppdrag (design/final-2027/source/Ny-SeAlle.html): the hits of a search. The area field picks how far
 * around the kommune to look, the chips switch between oppdrag and naboer who offer help and narrow by time,
 * «Sorter» orders the list and «Lagre søk» keeps the search with a bell for new hits. Holding a row opens
 * the «…» choices (save, share, hide, report). A search made in Søk keeps its word, categories and price as
 * chips to remove; «Flere filtre» in the area sheet opens it in Søk again.
 */
export function SeeAllScreen({ start = EMPTY_SEARCH }: { start?: SearchSpec }) {
  useCategoryCatalog(); // labels follow the website's settings
  const router = useRouter();
  const me = useCurrentUser();
  const youth = me.isYouth;
  const scope = useLocationScope();
  // the board's lists open on «Nyeste først»; «Nærmest» (Hjem's order) is not one of its sorts
  const [sort, setSort] = useState<Sort>(() => (start.sort === 'near' ? 'new' : (start.sort as Sort)));
  const [spec, setSpec] = useState<SearchSpec>(() => ({ ...start, kind: youth ? 'need' : start.kind, sort: start.sort === 'near' ? 'new' : start.sort }));
  const [limit, setLimit] = useState(PAGE);
  const [sheet, setSheet] = useState<'area' | 'sort' | null>(null);
  const [reachPick, setReachPick] = useState<Reach>(0);
  const [menuFor, setMenuFor] = useState<Listing | null>(null);
  // the same «Ikke vis meg dette» lists as Hjem, kept on the phone
  const [hidden, toggleHidden, setHidden] = useLocalSet(HIDDEN_KEY);
  const [hiddenCats, toggleHiddenCat, setHiddenCats] = useLocalSet(HIDDEN_CATS_KEY);
  const savedIds = useSavedListingIds().data ?? [];
  const toggleSaved = useToggleSavedListing();

  const hits = useSearchResults(spec, { hiddenIds: hidden, hiddenCats });
  const offer = hits.kind === 'offer';
  const facts = useFeedFacts(offer ? [] : hits.results);
  const results = useMemo(() => {
    if (sort !== 'few') return hits.results;
    const n = (l: Listing) => facts.offerCounts[l.id] ?? 0;
    return [...hits.results].sort((a, b) => n(a) - n(b));
  }, [hits.results, sort, facts.offerCounts]);
  const n = results.length;
  const shown = results.slice(0, limit);

  const place = searchPlace(spec, scope);
  const where = whereSummary(place.kommune, place.reach, spec.kommuner);
  const save = useSaveSearch(spec, hits.kommuner, where, { saved: t.savedToast, unsaved: t.unsavedToast });
  const area = spec.kommuner?.length ? exactLabel(spec.kommuner) : reachLabel(place.kommune, place.reach);
  // the number on the area field: the area differs from the one I use on Hjem
  const nF = spec.kommuner?.length || place.reach !== scope.reach ? 1 : 0;
  const hiddenN = hidden.length + hiddenCats.length;

  const set = (patch: Partial<SearchSpec>) => {
    setSpec((s) => ({ ...s, ...patch }));
    setLimit(PAGE);
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  // the map shows this same search; its «Liste» comes back here
  const openMap = () => {
    const q = specToQuery(spec);
    safePush(`/kart${q ? `?${q}` : ''}`);
  };
  const editSearch = () => {
    setSheet(null);
    const q = specToQuery(spec);
    router.push(`/sok?edit=1${q ? `&${q}` : ''}`);
  };
  const pickSort = (s: Sort) => {
    setSort(s);
    // «Færrest tilbud» is sorted on the screen; a saved search keeps «Nyeste» for it
    set({ sort: (s === 'few' ? 'new' : s) as SearchSort });
    setSheet(null);
  };
  const reset = () => {
    set({ q: '', cats: [], minKr: 0, urgent: false, when: null, afterWork: false, km: undefined, reach: undefined, kommune: undefined, kommuner: undefined });
  };

  const quick: { label: string; on: boolean; pick: () => void }[] = [
    { label: nb.treff.quick.urgent, on: spec.urgent, pick: () => set({ urgent: !spec.urgent }) },
    { label: nb.treff.quick.today, on: spec.when === 'TODAY', pick: () => set({ when: spec.when === 'TODAY' ? null : 'TODAY' }) },
    { label: nb.treff.quick.weekend, on: spec.when === 'WEEKEND', pick: () => set({ when: spec.when === 'WEEKEND' ? null : 'WEEKEND' }) },
    { label: nb.treff.quick.afterWork, on: spec.afterWork, pick: () => set({ afterWork: !spec.afterWork }) },
  ];
  // what a search from Søk brought along: tap to remove
  const extra: { key: string; label: string; remove: () => void }[] = [
    ...(spec.q.trim() ? [{ key: 'q', label: t.word(spec.q.trim()), remove: () => set({ q: '' }) }] : []),
    ...spec.cats.map((c) => ({ key: `c-${c}`, label: categoryLabel(c), remove: () => set({ cats: spec.cats.filter((x) => x !== c) }) })),
    ...(spec.minKr ? [{ key: 'kr', label: nb.treff.priceFrom(spec.minKr), remove: () => set({ minKr: 0 }) }] : []),
  ];

  const toggleRowSave = (l: Listing) => {
    const was = savedIds.includes(l.id);
    toggleSaved.mutate(l.id);
    if (was) toast.success(t.unsaved, { icon: 'x' });
    else toast.success(t.saved, { icon: 'check', action: { label: t.seeSaved, onPress: () => safePush('/lagrede') } });
  };

  const header = (
    <View style={styles.hd}>
      <SubHeader
        title={offer ? t.titleOffer : t.titleNeed}
        onBack={back}
        right={<IconButton icon="map" variant="flat" accessibilityLabel={t.map} onPress={openMap} />}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.areaA11y(area.title)}
        onPress={() => {
          setReachPick(place.reach);
          setSheet('area');
        }}
        style={({ pressed }) => [styles.area, pressed && styles.pressed]}
        testID="seeall-area"
      >
        <Icon name="mappin" size={18} color={colors.ink} />
        <View style={styles.areaText}>
          <Text style={styles.areaT}>{area.title}</Text>
          <Text style={styles.areaS} numberOfLines={1}>
            {area.sub}
          </Text>
        </View>
        <View style={styles.areaF}>
          <Icon name="sliders" size={18} color={colors.ink} />
          {nF ? (
            <View style={styles.areaN} accessibilityLabel={t.filterBadgeA11y(nF)}>
              <Text style={styles.areaNText}>{nF}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipsRow}>
        <Chip label={t.modes.need} selected={!offer} onPress={() => set({ kind: 'need' })} />
        {/* a youth account helps people who need it; it never shops for other helpers (rule 5) */}
        {youth ? null : <Chip label={t.modes.offer} selected={offer} onPress={() => set({ kind: 'offer' })} />}
        {offer ? null : (
          <>
            <View style={styles.chipLine} />
            {quick.map((c) => (
              <Chip key={c.label} label={c.label} selected={c.on} onPress={c.pick} />
            ))}
          </>
        )}
        {extra.map((x) => (
          <Chip
            key={x.key}
            label={x.label}
            selected
            onPress={x.remove}
            accessibilityLabel={t.removeA11y(x.label)}
            trailing={<Icon name="x" size={14} color={colors.white} />}
          />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.flex}>
      <Screen scroll spacer="nav" header={header}>
        {hits.loading ? (
          <View testID="seeall-loading" style={styles.mt14}>
            <JobListSkeleton count={4} />
          </View>
        ) : hits.isError ? (
          <View style={styles.errorBox}>
            <ErrorState body={t.errorBody} onRetry={hits.refetch} retrying={hits.isFetching} />
          </View>
        ) : (
          <FadeUp>
            <View style={styles.bar}>
              <Text style={styles.barT}>{offer ? t.countOffer(n) : t.countNeed(n)}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t.sortA11y(t.sorts[sort])} onPress={() => setSheet('sort')} style={styles.sort} hitSlop={6}>
                <Icon name="sliders" size={15} color={colors.ink} />
                <Text style={styles.sortT} numberOfLines={1}>
                  {t.sorts[sort]}
                </Text>
              </Pressable>
            </View>
            {hits.usedFuzzy ? <Text style={styles.fuzzy}>{nb.op.search.fuzzy(hits.term)}</Text> : null}
            {hiddenN ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setHidden([]);
                  setHiddenCats([]);
                }}
                style={styles.hiddenLink}
              >
                <Text style={styles.hiddenText}>{nb.treff.hidden(hiddenN)}</Text>
              </Pressable>
            ) : null}

            {!offer && n > 0 ? (
              <View style={styles.save}>
                <Icon name="bell" size={20} color={colors.ink} />
                <Text style={styles.saveT}>{save.isSaved ? t.saveOn : t.saveOff}</Text>
                <Button label={save.isSaved ? t.saveOffBtn : t.saveBtn} variant="fill" size="sm" block={false} onPress={save.toggle} loading={save.busy} />
              </View>
            ) : null}

            {n ? (
              <View style={styles.list}>
                {shown.map((l) =>
                  offer ? (
                    <HelperRow key={l.id} listing={l} onLongPress={() => setMenuFor(l)} />
                  ) : (
                    <JobRow
                      key={l.id}
                      title={l.title}
                      meta={homeMeta(l)}
                      price={homePrice(l)}
                      icon={categoryArtId(l.category.slug) as IconName}
                      photoUri={l.images[0]?.url}
                      tags={<RowTags listing={l} offers={facts.offerCounts[l.id]} />}
                      saved={savedIds.includes(l.id)}
                      onToggleSave={() => toggleRowSave(l)}
                      saveLabel={savedIds.includes(l.id) ? t.unsaveA11y(l.title) : t.saveA11y(l.title)}
                      onPress={() => safePush(`/oppdrag/${l.id}`)}
                      onLongPress={() => setMenuFor(l)}
                      accessibilityLabel={[l.title, isUrgent(l) ? t.urgent : '', homeMeta(l), homePrice(l)].filter(Boolean).join(', ')}
                    />
                  ),
                )}
              </View>
            ) : (
              <StateView icon="search" tone="neutral" title={t.emptyTitle} body={t.emptyBody} style={styles.empty}>
                <Button label={t.reset} variant="fill" size="sm" block={false} onPress={reset} style={styles.mt8} />
              </StateView>
            )}

            {n > limit ? (
              <View style={styles.more}>
                <Button label={t.more} variant="outline" onPress={() => setLimit((x) => x + PAGE)} />
              </View>
            ) : null}
            <PaymentNote divider style={styles.note} />
          </FadeUp>
        )}
      </Screen>
      <HomeTabBar />

      <CardMenuSheet
        listing={menuFor}
        saved={!!menuFor && savedIds.includes(menuFor.id)}
        onClose={() => setMenuFor(null)}
        onSave={() => {
          if (!menuFor) return;
          const l = menuFor;
          setMenuFor(null);
          toggleRowSave(l);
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
          toast.success(nb.treff.hiddenOne, { icon: 'eyeoff', action: { label: nb.op.menu.undo, onPress: () => toggleHidden(id) } });
        }}
        onHideCat={() => {
          if (!menuFor) return;
          const slug = menuFor.category.slug;
          toggleHiddenCat(slug);
          setMenuFor(null);
          toast.success(nb.treff.hiddenCat(categoryLabel(categoryArtId(slug))), { icon: 'ban', action: { label: nb.op.menu.undo, onPress: () => toggleHiddenCat(slug) } });
        }}
        onReport={() => {
          if (menuFor) safePush(`/rapporter?listing=${menuFor.id}`);
          setMenuFor(null);
        }}
      />

      <Sheet visible={sheet === 'area'} onClose={() => setSheet(null)} title={t.areaTitle} testID="seeall-area-sheet">
        <Text style={styles.areaNote}>{t.areaNote}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t.areaTitle}>
          {REACHES.map((r, i) => {
            const x = reachLabel(place.kommune, r);
            return (
              <OptionRow
                key={r}
                icon={REACH_ICONS[i]}
                title={x.title}
                sub={x.sub}
                selected={!spec.kommuner?.length && reachPick === r}
                onPress={() => setReachPick(r)}
                last={i === REACHES.length - 1}
              />
            );
          })}
        </View>
        <Button
          label={t.apply}
          onPress={() => {
            set({ reach: reachPick, kommune: place.kommune, kommuner: undefined });
            setSheet(null);
          }}
          style={styles.mt14}
        />
        <TextLink label={t.moreFilters} onPress={editSearch} style={styles.moreFilters} />
      </Sheet>

      <Sheet visible={sheet === 'sort'} onClose={() => setSheet(null)} title={t.sortTitle} kind="menu" testID="seeall-sort-sheet">
        <View accessibilityRole="radiogroup" accessibilityLabel={t.sortTitle}>
          {SORTS.map((s, i) => (
            <OptionRow key={s} title={t.sorts[s]} selected={sort === s} onPress={() => pickSort(s)} last={i === SORTS.length - 1} />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

/** `.xjob .tg` – «Haster» (red) and the tilbud count (sand; «{n} er med» on a dugnad). */
function RowTags({ listing: l, offers }: { listing: Listing; offers: number | undefined }) {
  const urgent = isUrgent(l);
  if (!urgent && offers === undefined) return null;
  return (
    <>
      {urgent ? <Pill label={t.urgent} tone="red" icon="clock" /> : null}
      {offers === undefined ? null : <Pill label={l.task?.isDugnad ? t.dugnad(offers) : t.offers(offers)} tone="sand" />}
    </>
  );
}

/** `.sa-help` – a nabo who offers help: 64 px photo, what they offer, «name · area», rating and jobs, price. */
function HelperRow({ listing: l, onLongPress }: { listing: Listing; onLongPress: () => void }) {
  const o = l.owner;
  const area = o.location.place || o.location.municipality || l.location.place || l.location.municipality;
  const rating = o.rating?.count ? decimal(o.rating.average) : null;
  const jobs = o.completedTasks ?? 0;
  const price = homePrice(l);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[l.title, `${o.displayName} · ${area}`, rating ? t.jobs(rating, jobs) : '', price].filter(Boolean).join(', ')}
      onPress={() => safePush(`/oppdrag/${l.id}`)}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.help, pressed && styles.pressed]}
    >
      <View style={styles.helpPh}>
        {o.avatarUrl ? <Image source={{ uri: o.avatarUrl }} style={StyleSheet.absoluteFill} /> : <Text style={styles.helpIni}>{o.initials}</Text>}
      </View>
      <View style={styles.helpTx}>
        <Text style={styles.helpT} numberOfLines={2}>
          {l.title}
        </Text>
        <Text style={styles.helpS} numberOfLines={1}>
          {`${o.displayName} · ${area}`}
        </Text>
        <View style={styles.star}>
          {rating ? <Icon name="star" size={13} color={colors.ink} filled /> : null}
          <Text style={styles.starT}>{rating ? t.jobs(rating, jobs) : t.newHelper}</Text>
        </View>
      </View>
      <Text style={styles.helpP} numberOfLines={1}>
        {price}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  mt8: { marginTop: 8 },
  mt14: { marginTop: 14 },
  // `.sa-hd` – sticky with a hairline under it
  hd: { backgroundColor: colors.white, zIndex: 6, ...shadow.lineBelow },
  // `.sa-area`
  area: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
    marginHorizontal: screenPadding,
    minHeight: 52,
    paddingVertical: 4,
    paddingRight: 6,
    paddingLeft: 16,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.ringIb,
    backgroundColor: colors.white,
  },
  areaText: { flex: 1, minWidth: 0 },
  areaT: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink },
  areaS: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  areaF: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.ringIb, alignItems: 'center', justifyContent: 'center' },
  areaN: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    minHeight: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.whiteRing2,
  },
  areaNText: { fontFamily: fonts.bodyBold, fontSize: 10.5, lineHeight: 18, color: colors.white },
  // `.sa-chips`
  chipsRow: { flexGrow: 0 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: screenPadding },
  chipLine: { width: 1, alignSelf: 'stretch', marginVertical: 4, marginHorizontal: 2, backgroundColor: colors.line },
  // `.sa-bar`
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 14, paddingBottom: 4, paddingHorizontal: screenPadding },
  barT: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingVertical: 6 },
  sortT: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16.8, color: colors.ink },
  fuzzy: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute, paddingHorizontal: screenPadding, marginTop: 2 },
  hiddenLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: screenPadding },
  hiddenText: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 16.8, color: colors.mute },
  // `.sa-save`
  save: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
    marginBottom: 4,
    marginHorizontal: screenPadding,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.m,
    backgroundColor: colors.warm,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  saveT: { flex: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 18.2, color: colors.ink },
  list: { paddingTop: 4 },
  empty: { flex: 0, paddingVertical: 36, paddingHorizontal: 30 },
  more: { paddingTop: 8, paddingHorizontal: screenPadding },
  note: { marginHorizontal: screenPadding },
  errorBox: { height: 420 },
  // `.sa-help`
  help: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: screenPadding },
  helpPh: { width: HELPER_PHOTO, height: HELPER_PHOTO, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  helpIni: { fontFamily: fonts.display, fontSize: 20, color: colors.ink },
  helpTx: { flex: 1, minWidth: 0 },
  helpT: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, color: colors.ink },
  helpS: { marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.6, color: colors.mute },
  star: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 5 },
  starT: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 16, color: colors.ink },
  helpP: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16.8, color: colors.ink },
  // the area sheet
  areaNote: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute, marginBottom: 8 },
  moreFilters: { alignSelf: 'center', marginTop: 12 },
});

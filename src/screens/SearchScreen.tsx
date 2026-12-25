import { useEffect, useMemo, useState } from 'react';
import { useActiveCategories } from '@/hooks/useCategories';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import type { Listing, ListingSort } from '@/domain/types';
import { categoryArtId, slugForArtId, categoryLabel } from '@/domain/categories';
import { useAddSavedSearch, useListings, useNoticeboard, useRemoveSavedSearch } from '@/api/queries';
import { fitsAfterWork, matchesFilters, WHEN_FILTERS, type KindFilter, type WhenFilter } from '@/domain/listingFilters';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { fuzzyMatch } from '@/lib/fuzzy';
import { VoiceSearchButton } from '@/components/VoiceSearchButton';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { ListingsMap } from '@/components/ListingsMap';
import { useLocationScope } from '@/lib/locationScope';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useRecentSearches } from '@/lib/recentSearches';
import { toast } from '@/lib/toast';
import { colors, radius, safeTopExtra, screenPadding, shadow, text, type CategoryId } from '@/theme/theme';
import { OppdragCard } from '@/components/OppdragCard';
import {
  Button,
  Card,
  Chip,
  ChipRow,
  ErrorState,
  FadeUp,
  Field,
  Icon,
  IconButton,
  ListGroup,
  ListingListSkeleton,
  OptionCard,
  PaymentNote,
  Radio,
  RangeSlider,
  ScaleIn,
  Segmented,
  ListScreen,
  Sheet,
  Toggle,
  TextLink,
} from '@/components/ui';

const SORTS: ListingSort[] = ['RELEVANCE', 'DISTANCE', 'NEWEST', 'PRICE'];
const MAX_KM = 50;

const BUDGETS = [300, 500, 1000, 2000];

type Filters = {
  cats: CategoryId[];
  km: number;
  sort: ListingSort;
  /** «Alle», «Trenger hjelp» or «Tilbyr hjelp»: sits on the screen, not in the sheet */
  kind: KindFilter;
  when: WhenFilter | null;
  minKr: number;
  urgent: boolean;
  /** «Etter jobb» (0110): says it can be done in the evening */
  afterWork: boolean;
};
const NO_FILTERS: Filters = { cats: [], km: MAX_KM, sort: 'RELEVANCE', kind: 'ALL', when: null, minKr: 0, urgent: false, afterWork: false };

const priceValue = (l: Listing) => (l.price ? l.price.amountMinor : Number.MAX_SAFE_INTEGER);

/**
 * Search query + kommune scope on the server; categories (multi), distance
 * and sort applied here so the filter sheet can show a live "Vis N treff" count.
 */
function applyFilters(list: Listing[], f: Filters): Listing[] {
  let out = list;
  if (f.cats.length) out = out.filter((l) => f.cats.includes(categoryArtId(l.category.slug)));
  if (f.km < MAX_KM) out = out.filter((l) => (l.location.distanceKm ?? 0) <= f.km);
  const now = new Date();
  out = out.filter((l) => matchesFilters(l, { kind: f.kind, when: f.when, minBudgetKr: f.minKr, urgentOnly: f.urgent }, now));
  if (f.afterWork) out = out.filter(fitsAfterWork);
  const s = [...out];
  if (f.sort === 'DISTANCE') s.sort((a, b) => (a.location.distanceKm ?? 999) - (b.location.distanceKm ?? 999));
  if (f.sort === 'NEWEST') s.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  if (f.sort === 'PRICE') s.sort((a, b) => priceValue(a) - priceValue(b));
  return s;
}

/** Søk (design/screens/Sok.dc.html). Finds both kinds of post: oppdrag and «Tilbyr hjelp». */
/** Filters a link can start Søk with ("Kjør søk" on a saved search passes all of them). */
export type SearchStart = {
  categories?: string[];
  km?: number;
  sort?: ListingSort;
  /** search these kommuner instead of the current location scope */
  kommuner?: string[];
  kind?: KindFilter;
  when?: WhenFilter;
  minKr?: number;
  urgent?: boolean;
};

export function SearchScreen({
  initialQuery = '',
  initialCategory,
  start,
}: {
  initialQuery?: string;
  initialCategory?: string;
  start?: SearchStart;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const CATS = useActiveCategories();
  const me = useCurrentUser();
  // a youth account helps people who need it; it doesn't shop for other helpers
  const youth = me.isYouth;
  const [q, setQ] = useState(initialQuery);
  const [focused, setFocused] = useState(false);
  const [f, setF] = useState<Filters>(() => {
    const slugs = start?.categories?.length
      ? start.categories
      : initialCategory && initialCategory !== 'alle'
        ? [initialCategory]
        : [];
    return {
      cats: [...new Set(slugs.map((s) => categoryArtId(s)))],
      km: start?.km && start.km > 0 && start.km < MAX_KM ? start.km : MAX_KM,
      sort: start?.sort ?? 'RELEVANCE',
      kind: youth ? 'TASK_REQUEST' : (start?.kind ?? 'ALL'),
      when: start?.when ?? null,
      minKr: start?.minKr ?? 0,
      urgent: !!start?.urgent,
      afterWork: false,
    };
  });
  // a saved search ("Kjør søk") runs in the kommuner it was saved with
  const [kommuner] = useState<string[] | undefined>(start?.kommuner?.length ? start.kommuner : undefined);
  const [draft, setDraft] = useState<Filters>(f);
  const [sheet, setSheet] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [map, setMap] = useState(false);
  // the map can also show «Gis bort» and «Mistet og funnet» in the same kommuner (0101)
  const noticeData = useNoticeboard().data;

  const debounced = useDebouncedValue(q, 300);
  const recent = useRecentSearches();
  const { municipality, municipalities: scope, reach, ready } = useLocationScope();
  const municipalities = kommuner ?? scope;
  // no type: Søk shows oppdrag and «Tilbyr hjelp» together; the kind switch filters on the phone
  const jobs = useListings({ query: debounced.trim() || undefined, municipalities }, 'RELEVANCE');
  const addSearch = useAddSavedSearch();
  const removeSearch = useRemoveSavedSearch();

  // your own «Tilbyr hjelp» and oppdrag are in Mine, not something to find
  const base = useMemo(() => (jobs.data ?? []).filter((l) => l.owner.id !== me.id && (!youth || l.type === 'TASK_REQUEST')), [jobs.data, me.id, youth]);
  // nothing on the server for a typo: match the kommune's posts loosely instead («snømåkign» -> «snømåking»)
  const termNow = debounced.trim();
  const needFuzzy = termNow.length >= 3 && !jobs.isLoading && !jobs.isError && (jobs.data ?? []).length === 0;
  const everything = useListings({ municipalities }, 'NEWEST', needFuzzy);
  const fuzzy = useMemo(
    () => (needFuzzy ? fuzzyMatch((everything.data ?? []).filter((l) => l.owner.id !== me.id && (!youth || l.type === 'TASK_REQUEST')), termNow) : []),
    [needFuzzy, everything.data, termNow, me.id, youth],
  );
  const fuzzyShown = needFuzzy && fuzzy.length > 0;
  const exact = useMemo(() => applyFilters(base, f), [base, f]);
  const fuzzyResults = useMemo(() => applyFilters(fuzzy, f), [fuzzy, f]);
  const results = fuzzyShown ? fuzzyResults : exact;
  // what neighbours in this kommune search for most (3+ searches, from 0110); the fixed list until there are some
  const popularQ = useQuery({
    queryKey: ['popular-search-terms', municipalities[0] ?? ''],
    queryFn: () => apiClient.popularSearchTerms(municipalities[0]!),
    enabled: !!municipalities[0],
    staleTime: 60 * 60_000,
  });
  const popular = popularQ.data?.length ? popularQ.data.slice(0, 8) : nb.sok.popularTerms;
  const draftCount = useMemo(() => applyFilters(base, draft).length, [base, draft]);

  // Remember a settled, non-trivial query that returned something.
  const term = debounced.trim();
  useEffect(() => {
    if (term.length >= 2 && !jobs.isLoading && base.length > 0) {
      recent.add(term);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, jobs.isLoading, base.length]);

  const set = (patch: Partial<Filters>) => {
    setF((x) => ({ ...x, ...patch }));
    setSavedId(null);
  };
  // the kind switch is a view of the list: «Nullstill» leaves it where it is
  const clearFilters = () => set({ ...NO_FILTERS, kind: f.kind });
  const active: { label: string; remove: () => void }[] = [
    ...f.cats.map((c) => ({ label: categoryLabel(c), remove: () => set({ cats: f.cats.filter((x) => x !== c) }) })),
    ...(f.when ? [{ label: nb.sok.whens[f.when], remove: () => set({ when: null }) }] : []),
    ...(f.minKr ? [{ label: nb.sok.minBudget(f.minKr), remove: () => set({ minKr: 0 }) }] : []),
    ...(f.urgent ? [{ label: nb.sok.urgentOnly, remove: () => set({ urgent: false }) }] : []),
    ...(f.afterWork ? [{ label: nb.op.search.afterWork, remove: () => set({ afterWork: false }) }] : []),
    ...(f.km < MAX_KM ? [{ label: nb.sok.distanceUpTo(f.km), remove: () => set({ km: MAX_KM }) }] : []),
    ...(f.sort !== 'RELEVANCE' ? [{ label: nb.sok.sortedBy(nb.sok.sorts[f.sort].label), remove: () => set({ sort: 'RELEVANCE' }) }] : []),
  ];
  // «Populære søk» counts finished searches only (search key, a chip, the microphone) – never «fl» on the way
  // to «flytting». Per kommune with no name attached; the server keeps plain words only (0110).
  const logSearch = (t: string) => {
    const word = t.trim();
    if (word.length >= 2 && municipalities[0]) void apiClient.logSearchTerm(municipalities[0], word).catch(() => undefined);
  };
  const runQuery = (t: string) => {
    setQ(t);
    setSavedId(null);
    recent.add(t);
    logSearch(t);
  };

  const where = kommuner
    ? kommuner.length === 1
      ? nb.sok.whereKommune(kommuner[0])
      : nb.sok.whereNeighbours(kommuner[0])
    : !municipality
    ? nb.sok.whereAll
    : reach === 0
      ? nb.sok.whereKommune(municipality)
      : reach === 1
        ? nb.sok.whereNeighbours(municipality)
        : nb.sok.whereAll;
  const typing = q.trim() !== term;
  const loading = jobs.isLoading || typing || !ready;
  const showSuggest = !q.trim();

  const toggleSaved = () => {
    if (savedId) {
      removeSearch.mutate(savedId, { onSuccess: () => toast.success(nb.sok.unsavedToast, { icon: 'x' }) });
      setSavedId(null);
      return;
    }
    addSearch.mutate(
      {
        name: term || f.cats.map((c) => categoryLabel(c)).join(', ') || nb.sok.saveSearch,
        filter: {
          type: f.kind === 'ALL' ? undefined : f.kind,
          when: f.when ?? undefined,
          minBudgetKr: f.minKr || undefined,
          urgentOnly: f.urgent || undefined,
          query: term || undefined,
          categorySlug: f.cats.length === 1 ? slugForArtId(f.cats[0]) : undefined,
          categorySlugs: f.cats.length > 1 ? f.cats.map(slugForArtId) : undefined,
          maxDistanceKm: f.km < MAX_KM ? f.km : undefined,
          municipalities: municipalities.length ? municipalities : undefined,
        },
        sort: f.sort,
      },
      {
        onSuccess: (s) => {
          setSavedId(s.id);
          toast.success(nb.sok.savedToast, { icon: 'bookmark' });
        },
        onError: () => toast.error(nb.toast.genericError),
      },
    );
  };

  return (
    <View style={styles.flex}>
      <ListScreen
        data={loading || jobs.isError ? [] : results}
        keyExtractor={(l) => l.id}
        resetKey={`${q}|${JSON.stringify(f)}`}
        keyboardDismissMode="on-drag"
        header={
          <View style={[styles.sbar, { paddingTop: insets.top + safeTopExtra }]}>
            <IconButton icon="back" accessibilityLabel={nb.sok.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            <View style={[styles.search, shadow.card, focused && [styles.searchFocus, shadow.focus]]}>
              <Icon name="search" size={18} color={colors.mute} />
              {/* our own one-line hint: Android ignores numberOfLines for a TextInput's placeholder, and with large
                  text it wrapped onto a cut second line (2026-11-18) */}
              <View style={styles.inputBox}>
              {q ? null : (
                <Text style={[text.input, styles.phHint]} numberOfLines={1} pointerEvents="none">
                  {nb.sok.ph}
                </Text>
              )}
              <TextInput
                value={q}
                onChangeText={(v) => {
                  setQ(v);
                  setSavedId(null);
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                accessibilityLabel={nb.sok.a11y}
                returnKeyType="search"
                // the event's own text: a quick search key can come before the last letter is in `q`
                onSubmitEditing={(e) => logSearch(e.nativeEvent.text ?? q)}
                autoFocus={!initialQuery && !initialCategory}
                style={[text.input, styles.input]}
              />
              </View>
              {q ? null : <VoiceSearchButton onText={(t, final) => { setQ(t); setSavedId(null); if (final) logSearch(t); }} />}
              {q ? (
                <ScaleIn>
                  <Pressable accessibilityRole="button" accessibilityLabel={nb.sok.clear} onPress={() => setQ('')} style={styles.clr}>
                    <Icon name="x" size={16} color={colors.ink2} />
                  </Pressable>
                </ScaleIn>
              ) : null}
            </View>
          </View>
        }
        listHeader={
          <View>
            {youth ? null : (
              <View style={[styles.px, styles.mt12]}>
                <Segmented
                  accessibilityLabel={nb.sok.kindA11y}
                  value={f.kind}
                  onChange={(kind) => set({ kind })}
                  options={[
                    { value: 'ALL', label: nb.sok.kinds.ALL },
                    { value: 'TASK_REQUEST', label: nb.sok.kinds.TASK_REQUEST },
                    { value: 'SERVICE_OFFER', label: nb.sok.kinds.SERVICE_OFFER },
                  ]}
                />
              </View>
            )}
            <View style={[styles.px, styles.quick]}>
              <Chip label={nb.op.search.afterWork} icon="moon" size="sm" selected={f.afterWork} onPress={() => set({ afterWork: !f.afterWork })} />
              <Chip label={nb.op.search.weekend} icon="cal" size="sm" selected={f.when === 'WEEKEND'} onPress={() => set({ when: f.when === 'WEEKEND' ? null : 'WEEKEND' })} />
            </View>
            <FadeUp delay={100} style={styles.mt12}>
              <ChipRow style={styles.filterRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={nb.sok.openFilters}
                  onPress={() => {
                    setDraft(f);
                    setSheet(true);
                  }}
                  style={[styles.fbtn, active.length > 0 && styles.fbtnOn]}
                >
                  <Icon name="sliders" size={18} color={active.length ? colors.white : colors.ink} />
                  <Text style={[text.segment, { color: active.length ? colors.white : colors.ink }]}>{nb.sok.filters}</Text>
                  {active.length ? (
                    <View style={styles.fc}>
                      <Text style={[text.count, { color: colors.ink, fontSize: 11.5, lineHeight: 20 }]}>{active.length}</Text>
                    </View>
                  ) : null}
                </Pressable>
                {active.map((a) => (
                  <ScaleIn key={a.label}>
                    <Pressable accessibilityRole="button" accessibilityLabel={nb.sok.removeFilter(a.label)} onPress={a.remove} style={styles.achip}>
                      <Text style={[text.chipSm, { fontSize: 13.5 }]}>{a.label}</Text>
                      <View style={styles.xx}>
                        <Icon name="x" size={14} />
                      </View>
                    </Pressable>
                  </ScaleIn>
                ))}
                {active.length > 1 ? <TextLink label={nb.sok.reset} icon={null} onPress={clearFilters} style={styles.resetLink} /> : null}
                {active.length === 0 ? <Text style={[text.meta, styles.hint]}>{nb.sok.filterHint}</Text> : null}
              </ChipRow>
            </FadeUp>
            {showSuggest ? (
              <View>
                {recent.items.length ? (
                  <>
                    <View style={styles.recentHead}>
                      <Text style={[text.sectionTitle, { fontSize: 18 }]}>{nb.sok.recent}</Text>
                      <TextLink label={nb.sok.clearRecent} icon={null} onPress={recent.clear} />
                    </View>
                    <FadeUp delay={150} style={styles.px}>
                      <ListGroup>
                        {recent.items.map((r) => (
                          <View key={r} style={styles.rrow}>
                            <Pressable accessibilityRole="button" onPress={() => runQuery(r)} style={styles.rq}>
                              <Icon name="clock" size={18} color={colors.faint} />
                              <Text style={[text.bodySemi, styles.flex]}>{r}</Text>
                            </Pressable>
                            <IconButton icon="x" iconSize={16} variant="ghost" accessibilityLabel={nb.sok.removeRecent(r)} onPress={() => recent.remove(r)} />
                          </View>
                        ))}
                      </ListGroup>
                    </FadeUp>
                  </>
                ) : null}
                <View style={styles.popHead}>
                  <View style={styles.popIcon}>
                    <Icon name="zap" size={16} color={colors.limeDeep} />
                  </View>
                  <Text style={[text.sectionTitle, { fontSize: 18 }]} accessibilityRole="header">
                    {popularQ.data?.length ? nb.op.search.popular : nb.sok.popular(municipality ?? '')}
                  </Text>
                </View>
                <FadeUp delay={200} style={[styles.px, styles.wrap]}>
                  {popular.map((p) => (
                    <Pressable key={p} accessibilityRole="button" onPress={() => runQuery(p)} style={styles.pop}>
                      <Icon name="arrowur" size={14} color={colors.limeDeep} />
                      {/* the log keeps words in lowercase; show «Snømåking», like the rest of the app */}
                      <Text style={text.chip}>{p.charAt(0).toLocaleUpperCase('nb-NO') + p.slice(1)}</Text>
                    </Pressable>
                  ))}
                </FadeUp>
              </View>
            ) : null}
            {!loading && !jobs.isError && results.length ? (
              <View style={styles.resHead}>
                          <View style={[styles.flex, { gap: 3 }]}>
                            <Text style={[text.h3, { fontSize: 19 }]}>{nb.sok.count(results.length, where)}</Text>
                            <Text style={text.meta}>{fuzzyShown ? nb.op.search.fuzzy(term) : nb.sok.sortLine(term, nb.sok.sorts[f.sort].label)}</Text>
                            <TextLink label={nb.sok.viewMap} icon="map" onPress={() => setMap(true)} style={styles.viewLink} />
                          </View>
                          <Button
                            label={savedId ? nb.sok.saved : nb.sok.saveSearch}
                            icon={savedId ? 'check' : 'bookmark'}
                            variant="white"
                            size="sm"
                            block={false}
                            accessibilityLabel={savedId ? nb.sok.savedA11y : nb.sok.saveSearch}
                            onPress={toggleSaved}
                          />
                        </View>
            ) : null}
          </View>
        }
        empty={
          loading ? (
            <View style={styles.mt26}>
              <ListingListSkeleton count={3} />
            </View>
          ) : jobs.isError ? (
            <View style={styles.errorBox}>
              <ErrorState onRetry={() => void jobs.refetch()} retrying={jobs.isFetching} />
            </View>
          ) : (
            <ScaleIn style={[styles.px, styles.mt26]}>
              <Card pad style={styles.empty}>
                <View style={styles.emptyIll}>
                  <View style={styles.emptyOuter} />
                  <View style={[styles.emptyInner, shadow.medium]}>
                    <Icon name="search" size={32} color={colors.cyanDeep} />
                  </View>
                  <View style={styles.emptyX}>
                    <Icon name="x" size={14} color={colors.ink} />
                  </View>
                </View>
                <Text style={[text.h3, styles.center]}>{term ? nb.sok.emptyQ(term) : nb.sok.emptyFilters}</Text>
                <Text style={[text.meta, styles.center, { maxWidth: 280 }]}>{nb.sok.emptyBody}</Text>
                {active.length ? (
                  <Button label={nb.sok.removeAll} icon="refresh" variant="ink" size="sm" block={false} align="center" onPress={clearFilters} />
                ) : null}
                <Text style={[text.eyebrow, styles.mt12]}>{nb.sok.tryInstead}</Text>
                <View style={[styles.wrap, { justifyContent: 'center' }]}>
                  {nb.sok.trySuggestions.map((p) => (
                    <Pressable
                      key={p}
                      accessibilityRole="button"
                      onPress={() => {
                        setQ(p);
                        clearFilters();
                      }}
                      style={styles.pop}
                    >
                      <Icon name="search" size={14} color={colors.limeDeep} />
                      <Text style={text.chip}>{p}</Text>
                    </Pressable>
                  ))}
                </View>
                {youth ? null : (
                  <>
                    <View style={styles.divider} />
                    <Text style={text.meta}>{nb.sok.notFound}</Text>
                    <Button
                      label={term ? nb.op.search.postThis(term) : nb.sok.post}
                      icon="plus"
                      onPress={() => router.push(term ? `/legg-ut?tittel=${encodeURIComponent(term)}` : '/legg-ut')}
                    />
                  </>
                )}
              </Card>
            </ScaleIn>
          )
        }
        renderItem={({ item: l, index: i }) => (
          <FadeUp delay={i < 10 ? i * 50 : 0} style={styles.px}>
            <OppdragCard listing={l} showVerified />
          </FadeUp>
        )}
        listFooter={
          <View>
            {results.length && !loading && !jobs.isError ? (
              <View style={[styles.px, styles.mt18]}>
                <PaymentNote style={styles.noteCenter} />
              </View>
            ) : null}
            <View style={styles.bottomSpace} />
          </View>
        }
      />

      <Sheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title={nb.sok.sheetTitle}
        titleSize="h2"
        scroll
        headerAction={<TextLink label={nb.sok.reset} icon={null} onPress={() => setDraft({ ...NO_FILTERS, kind: draft.kind })} />}
      >
        <Field label={nb.sok.when}>
          <View style={styles.catwrap}>
            {WHEN_FILTERS.map((w) => (
              <Chip
                key={w}
                label={nb.sok.whens[w]}
                selected={draft.when === w}
                onPress={() => setDraft((d) => ({ ...d, when: d.when === w ? null : w }))}
                style={styles.catChip}
              />
            ))}
          </View>
        </Field>
        <View style={styles.sheetDivider} />
        <Field label={nb.sok.budget} hint={nb.sok.budgetHint}>
          <View style={styles.catwrap}>
            {BUDGETS.map((kr) => (
              <Chip
                key={kr}
                label={nb.sok.budgetChip(kr)}
                selected={draft.minKr === kr}
                onPress={() => setDraft((d) => ({ ...d, minKr: d.minKr === kr ? 0 : kr }))}
                style={styles.catChip}
              />
            ))}
          </View>
        </Field>
        <View style={styles.sheetDivider} />
        <View style={styles.verRow}>
          <View style={[styles.verIcon, styles.urgentIcon]}>
            <Icon name="zap" size={22} color={colors.warn} />
          </View>
          <View style={styles.flex}>
            <Text style={[text.rowTitle, { fontFamily: text.label.fontFamily }]}>{nb.sok.urgentOnly}</Text>
            <Text style={text.meta}>{nb.sok.urgentSub}</Text>
          </View>
          <Toggle value={draft.urgent} onValueChange={(v) => setDraft((d) => ({ ...d, urgent: v }))} accessibilityLabel={nb.sok.urgentOnly} />
        </View>
        <View style={styles.sheetDivider} />
        <Field label={nb.sok.category} hint={nb.sok.categoryHint}>
          <View style={styles.catwrap}>
            {CATS.map((c) => {
              const on = draft.cats.includes(c);
              return (
                <Chip
                  key={c}
                  label={categoryLabel(c)}
                  category={c}
                  selected={on}
                  onPress={() => setDraft((d) => ({ ...d, cats: on ? d.cats.filter((x) => x !== c) : [...d.cats, c] }))}
                  style={styles.catChip}
                />
              );
            })}
          </View>
        </Field>
        <View style={styles.sheetDivider} />
        <View style={styles.distHead}>
          <Text style={text.label}>{nb.sok.distance}</Text>
          <Text style={[text.num, { fontSize: 17 }]}>{draft.km >= MAX_KM ? nb.sok.distanceAll : nb.sok.distanceUpTo(draft.km)}</Text>
        </View>
        <RangeSlider
          value={draft.km}
          min={1}
          max={MAX_KM}
          onChange={(v) => setDraft((d) => ({ ...d, km: v }))}
          accessibilityLabel={nb.sok.distanceA11y}
          formatValue={(v) => `${v} km`}
        />
        <View style={styles.ticks}>
          {['1 km', '25 km', '50 km'].map((t) => (
            <Text key={t} style={[text.small, { color: colors.faint }]}>
              {t}
            </Text>
          ))}
        </View>
        <View style={styles.sheetDivider} />
        <Text style={[text.label, styles.mb12]}>{nb.sok.sortBy}</Text>
        <View style={styles.gap8}>
          {SORTS.map((s) => (
            <OptionCard
              key={s}
              selected={draft.sort === s}
              onPress={() => setDraft((d) => ({ ...d, sort: s }))}
              accessibilityLabel={nb.sok.sorts[s].label}
              style={styles.sortOpt}
            >
              <Radio selected={draft.sort === s} />
              <Text style={[text.optionName, styles.flex, { fontSize: 15 }]}>{nb.sok.sorts[s].label}</Text>
              <Text style={text.meta}>{nb.sok.sorts[s].desc}</Text>
            </OptionCard>
          ))}
        </View>
        <Button
          label={nb.sok.apply(draftCount)}
          variant="ink"
          size="lg"
          disabled={draftCount === 0}
          onPress={() => {
            setF(draft);
            setSavedId(null);
            setSheet(false);
            toast.success(nb.sok.applied(draftCount), { icon: 'sliders' });
          }}
          style={styles.apply}
        />
      </Sheet>

      {map ? (
        <ListingsMap
          listings={results}
          notices={(noticeData ?? []).filter((n) => !municipalities.length || municipalities.includes(n.municipality))}
          onClose={() => setMap(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  quick: { flexDirection: 'row', gap: 8, marginTop: 12 },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  px: { paddingHorizontal: screenPadding },
  mt12: { marginTop: 12 },
  mt18: { marginTop: 18 },
  mt26: { marginTop: 26 },
  mb12: { marginBottom: 12 },
  gap8: { gap: 8 },
  gap12: { gap: 12 },
  bottomSpace: { height: 60 },
  sbar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 8, zIndex: 5 },
  search: {
    flex: 1,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
    paddingRight: 4,
  },
  searchFocus: { borderColor: colors.cyan2 },
  input: { flex: 1, minWidth: 0, height: '100%', fontSize: 15.5 },
  inputBox: { flex: 1, height: '100%', justifyContent: 'center' },
  // under the input, where the typed text starts
  phHint: { position: 'absolute', left: 0, right: 0, fontSize: 15.5, color: colors.mute },
  clr: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
  filterRow: { alignItems: 'center' },
  fbtn: {
    height: 42,
    paddingLeft: 12,
    paddingRight: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fbtnOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  fc: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.lime, paddingHorizontal: 5, alignItems: 'center' },
  achip: {
    height: 42,
    paddingLeft: 14,
    paddingRight: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  xx: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
  resetLink: { paddingHorizontal: 6, alignSelf: 'center' },
  hint: { paddingLeft: 4, alignSelf: 'center' },
  recentHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: screenPadding,
    marginTop: 20,
    marginBottom: 10,
  },
  rrow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 14, paddingRight: 6, minHeight: 52 },
  rq: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  popHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: screenPadding, marginTop: 24, marginBottom: 10 },
  popIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.limeTint, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pop: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  resHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: screenPadding,
    marginTop: 26,
    marginBottom: 12,
  },
  viewLink: { alignSelf: 'flex-start', marginTop: 3 },
  urgentIcon: { backgroundColor: colors.warnTint },
  noteCenter: { justifyContent: 'center' },
  errorBox: { height: 400 },
  empty: { alignItems: 'center', gap: 10, paddingTop: 28, paddingHorizontal: 22, paddingBottom: 22 },
  emptyIll: { width: 96, height: 96, marginBottom: 6 },
  emptyOuter: { ...StyleSheet.absoluteFill, borderRadius: 48, backgroundColor: colors.cyanTint },
  emptyInner: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    bottom: 14,
    borderRadius: 34,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyX: {
    position: 'absolute',
    right: 2,
    top: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: { alignSelf: 'stretch', height: 1, backgroundColor: colors.line, marginTop: 12, marginBottom: 4 },
  catwrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: { height: 40 },
  sheetDivider: { height: 1, backgroundColor: colors.line, marginVertical: 20 },
  verRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  verIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.okTint, alignItems: 'center', justifyContent: 'center' },
  distHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 },
  ticks: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  sortOpt: { paddingVertical: 12, paddingHorizontal: 14 },
  apply: { marginTop: 16 },
});

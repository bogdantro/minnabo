import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { useSavedListingIds, useToggleSavedListing } from '@/api/queries';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { EMPTY_SEARCH, SEARCH_SORTS, searchPlace, specToQuery, type SearchSpec } from '@/domain/search';
import type { Listing } from '@/domain/types';
import { useCategoryCatalog } from '@/hooks/useCategories';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useSaveSearch } from '@/hooks/useSaveSearch';
import { useSearchResults } from '@/hooks/useSearchResults';
import { useLocalSet } from '@/lib/localSet';
import { useLocationScope, type Reach } from '@/lib/locationScope';
import { safePush } from '@/lib/nav';
import { shareListing } from '@/lib/share';
import { toast } from '@/lib/toast';
import { kommuneGroupNames } from '@/data/kommuner';
import { colors, radius, safeTopExtra, screenPadding, shadow, text, type CategoryId } from '@/theme/theme';
import { ListingsMap } from '@/components/ListingsMap';
import { HIDDEN_CATS_KEY, HIDDEN_KEY } from '@/components/oppdrag/feed';
import { HomeOfferRow, HomeTaskRow } from '@/components/oppdrag/HomeParts';
import { CardMenuSheet } from '@/components/oppdrag/OppdragExtras';
import { whereSummary, whenSummary } from '@/screens/SearchScreen';
import {
  Button,
  Chip,
  ChipRow,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListingListSkeleton,
  OptionCard,
  PaymentNote,
  Radio,
  Screen,
  Segmented,
  Sheet,
  Skeleton,
  Toggle,
} from '@/components/ui';

/** Rows shown at first, and how many more «Vis flere» adds. */
const PAGE = 8;
/** «Fra X kr» in Filtre. */
const PRICES = [300, 500, 1000];
const REACHES: Reach[] = [0, 1, 2];

/**
 * Se alle (design/2027/screens/SeAlle.dc.html): the hits of a search. The pill at the top opens the search
 * in Søk; «Filtre» and the quick chips narrow it here. Each row has a «…» menu (save, share, hide, report),
 * and «Lagre søk» keeps the whole search with a bell for new hits.
 */
export function SeeAllScreen({ start = EMPTY_SEARCH }: { start?: SearchSpec }) {
  useCategoryCatalog(); // labels follow the website's settings
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const youth = me.isYouth;
  const scope = useLocationScope();
  const [spec, setSpec] = useState<SearchSpec>(() => ({ ...start, kind: youth ? 'need' : start.kind }));
  const [limit, setLimit] = useState(PAGE);
  const [draft, setDraft] = useState<SearchSpec | null>(null);
  const [menuFor, setMenuFor] = useState<Listing | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  // the same «Ikke vis meg dette» lists as Hjem, kept on the phone
  const [hidden, toggleHidden, setHidden] = useLocalSet(HIDDEN_KEY);
  const [hiddenCats, toggleHiddenCat, setHiddenCats] = useLocalSet(HIDDEN_CATS_KEY);
  const savedIds = useSavedListingIds().data ?? [];
  const toggleSaved = useToggleSavedListing();

  const hits = useSearchResults(spec, { hiddenIds: hidden, hiddenCats });
  // Filtre counts its own draft live: «Vis 12 oppdrag»
  const draftHits = useSearchResults(draft ?? spec, { hiddenIds: hidden, hiddenCats });
  const offer = hits.kind === 'offer';
  const place = searchPlace(spec, scope);
  const where = whereSummary(place.kommune, place.reach, spec.kommuner);
  const save = useSaveSearch(spec, hits.kommuner, where);
  const n = hits.results.length;
  const shown = hits.results.slice(0, limit);

  const set = (patch: Partial<SearchSpec>) => {
    setSpec((s) => ({ ...s, ...patch }));
    setLimit(PAGE);
  };
  // the number on «Filtre»: what the sheet changes from a fresh search (time sits on the quick chips)
  const activeN =
    spec.cats.length + (spec.minKr ? 1 : 0) + (spec.urgent ? 1 : 0) + (spec.sort !== 'near' ? 1 : 0) + (place.reach !== scope.reach ? 1 : 0) + (offer ? 1 : 0) + (spec.km ? 1 : 0);
  const pillTitle = spec.cats.length === 1 ? categoryLabel(spec.cats[0]) : offer ? nb.treff.allOffer : nb.treff.allNeed;
  const pillSub = where + (spec.when ? ` · ${whenSummary(spec.when, false)}` : '');
  const hiddenN = hidden.length + hiddenCats.length;

  const editSearch = () => {
    const q = specToQuery(spec);
    // back to the Søk this came from (with the search as it is now), or a new one
    router.dismissTo(`/sok?edit=1${q ? `&${q}` : ''}`);
  };
  const quick: { label: string; on: boolean; pick: () => void }[] = [
    { label: nb.treff.quick.urgent, on: spec.urgent, pick: () => set({ urgent: !spec.urgent }) },
    { label: nb.treff.quick.today, on: spec.when === 'TODAY', pick: () => set({ when: spec.when === 'TODAY' ? null : 'TODAY' }) },
    { label: nb.treff.quick.weekend, on: spec.when === 'WEEKEND', pick: () => set({ when: spec.when === 'WEEKEND' ? null : 'WEEKEND' }) },
    { label: nb.treff.quick.afterWork, on: spec.afterWork, pick: () => set({ afterWork: !spec.afterWork }) },
  ];
  // oppdrag only: a youth account never sees «Haster» on offers, and offers are never urgent anyway
  const quickShown = offer ? quick.filter((c) => c.label !== nb.treff.quick.urgent) : quick;

  // categories that have something for the kind chosen in the draft
  const D = draft ?? spec;
  const presentCats = useMemo(() => {
    const seen: CategoryId[] = [];
    for (const l of draftHits.anyCat) {
      const c = categoryArtId(l.category.slug);
      if (!seen.includes(c)) seen.push(c);
    }
    for (const c of D.cats) if (!seen.includes(c)) seen.push(c);
    return seen;
  }, [draftHits.anyCat, D.cats]);
  const setD = (patch: Partial<SearchSpec>) => setDraft((d) => ({ ...(d ?? spec), ...patch }));
  const dn = draftHits.results.length;
  const dPlace = searchPlace(D, scope);

  const top = (
    <View style={[styles.top, { paddingTop: insets.top + safeTopExtra + 8 }]}>
      <IconButton icon="back" variant="ghost" accessibilityLabel={nb.treff.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <Pressable accessibilityRole="button" accessibilityLabel={nb.treff.pillA11y(pillTitle, pillSub)} onPress={editSearch} style={[styles.pill, shadow.sh1]}>
        <Icon name="search" size={20} color={colors.ink} />
        <View style={styles.pillText}>
          <Text style={styles.pillTitle} numberOfLines={1}>
            {pillTitle}
          </Text>
          <Text style={styles.pillSub} numberOfLines={1}>
            {pillSub}
          </Text>
        </View>
      </Pressable>
      <IconButton icon="map" variant="ghost" accessibilityLabel={nb.treff.map} onPress={() => setMapOpen(true)} />
    </View>
  );

  return (
    <View style={styles.flex}>
      <Screen scroll spacer="nav" header={top}>
        <ChipRow style={styles.mt14}>
          <Chip
            label={nb.treff.filters}
            icon="sliders"
            selected={activeN > 0}
            accessibilityLabel={nb.treff.filtersA11y(activeN)}
            onPress={() => setDraft(spec)}
            trailing={
              activeN ? (
                <View style={styles.fn}>
                  <Text style={styles.fnText}>{activeN}</Text>
                </View>
              ) : undefined
            }
          />
          {quickShown.map((c) => (
            <Chip key={c.label} label={c.label} selected={c.on} onPress={c.pick} />
          ))}
        </ChipRow>

        {hits.loading ? (
          <View style={[styles.px, styles.mt28]} testID="seeall-loading">
            <Skeleton width={150} height={30} />
            <View style={[styles.bleed, styles.mt22]}>
              <ListingListSkeleton count={4} />
            </View>
          </View>
        ) : hits.isError ? (
          <View style={styles.errorBox}>
            <ErrorState body={nb.treff.errorBody} onRetry={hits.refetch} retrying={hits.isFetching} />
          </View>
        ) : (
          <FadeUp>
            <View style={[styles.px, styles.countRow]}>
              <View style={styles.flex}>
                <Text style={text.h1} accessibilityRole="header">
                  {n === 0 ? nb.treff.none : nb.sokeside.unit(n, offer)}
                </Text>
                {n ? (
                  // a typo found nothing, so these are loose matches – say so (0110)
                  <Text style={[text.meta, styles.mt6]}>{hits.usedFuzzy ? nb.op.search.fuzzy(hits.term) : nb.treff.sortLine[spec.sort]}</Text>
                ) : null}
              </View>
              {n ? (
                <Button
                  label={save.isSaved ? nb.treff.savedSearch : nb.treff.saveSearch}
                  icon="bookmark"
                  variant={save.isSaved ? 'ink' : 'white'}
                  size="sm"
                  block={false}
                  onPress={save.toggle}
                />
              ) : null}
            </View>
            {hiddenN ? (
              <View style={[styles.px, styles.mt4]}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setHidden([]);
                    setHiddenCats([]);
                  }}
                  style={styles.more}
                >
                  <Text style={text.more}>{nb.treff.hidden(hiddenN)}</Text>
                </Pressable>
              </View>
            ) : null}

            {n ? (
              <View style={[styles.px, styles.mt18]}>
                <ListGroup>
                  {shown.map((l, i) =>
                    l.type === 'SERVICE_OFFER' ? (
                      <HomeOfferRow key={l.id} listing={l} divider={i > 0} onMore={setMenuFor} />
                    ) : (
                      <HomeTaskRow key={l.id} listing={l} divider={i > 0} onMore={setMenuFor} />
                    ),
                  )}
                </ListGroup>
              </View>
            ) : (
              <View style={styles.empty} testID="seeall-empty">
                <View style={[styles.ei, shadow.sh1]}>
                  <Icon name="search" size={26} color={colors.ink} />
                </View>
                <Text style={[text.meta, styles.center]}>{nb.treff.emptyBody}</Text>
                <View style={styles.emptyBtns}>
                  <Button
                    label={nb.treff.clearFilters}
                    variant="ink"
                    size="sm"
                    block={false}
                    onPress={() => set({ cats: [], minKr: 0, urgent: false, when: null, afterWork: false, sort: 'near', km: undefined })}
                  />
                  {place.reach < 2 && !spec.kommuner ? (
                    <Button label={nb.treff.widen} variant="white" size="sm" block={false} onPress={() => set({ reach: 2, kommune: place.kommune })} />
                  ) : null}
                </View>
                {youth ? null : (
                  <Pressable accessibilityRole="link" onPress={() => safePush(offer ? '/legg-ut/tilbyr' : '/legg-ut')} style={styles.tlink}>
                    <Text style={text.link}>{nb.treff.postSelf}</Text>
                  </Pressable>
                )}
              </View>
            )}

            {n > limit ? (
              <View style={[styles.px, styles.mt16]}>
                <Button label={nb.treff.more} variant="white" onPress={() => setLimit((x) => x + PAGE)} />
              </View>
            ) : null}
            <View style={[styles.px, styles.mt22]}>
              <PaymentNote />
            </View>
          </FadeUp>
        )}
      </Screen>

      <CardMenuSheet
        listing={menuFor}
        saved={!!menuFor && savedIds.includes(menuFor.id)}
        onClose={() => setMenuFor(null)}
        onSave={() => {
          if (!menuFor) return;
          const id = menuFor.id;
          const was = savedIds.includes(id);
          toggleSaved.mutate(id);
          setMenuFor(null);
          if (was) toast.success(nb.treff.unsaved, { icon: 'x' });
          else toast.success(nb.treff.saved, { icon: 'heart', action: { label: nb.op.menu.undo, onPress: () => toggleSaved.mutate(id) } });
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

      <Sheet
        visible={!!draft}
        onClose={() => setDraft(null)}
        title={nb.treff.filters}
        titleSize="h2"
        scroll
        heightRatio={0.9}
        footer={
          <View style={styles.sheetFoot}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setDraft({ ...spec, kind: 'need', sort: 'near', cats: [], reach: undefined, kommune: undefined, kommuner: spec.kommuner, minKr: 0, urgent: false, when: null, afterWork: false, km: undefined })}
              style={styles.tlink}
            >
              <Text style={text.link}>{nb.sokeside.reset}</Text>
            </Pressable>
            <Button
              label={nb.sokeside.show(dn, D.kind === 'offer' && !youth)}
              variant="ink"
              size="lg"
              disabled={dn === 0 || draftHits.loading}
              onPress={() => {
                if (!draft) return;
                setSpec(draft);
                setLimit(PAGE);
                setDraft(null);
              }}
              style={styles.flex}
            />
          </View>
        }
      >
        {youth ? null : (
          <>
            <Text style={[styles.lab, styles.labFirst]}>{nb.treff.show}</Text>
            <Segmented
              accessibilityLabel={nb.treff.show}
              value={D.kind}
              onChange={(kind) => setD({ kind, cats: [] })}
              options={[
                { value: 'need', label: nb.sokeside.need },
                { value: 'offer', label: nb.sokeside.offer },
              ]}
            />
          </>
        )}
        <Text style={[styles.lab, youth && styles.labFirst]}>{nb.treff.sort}</Text>
        <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={nb.treff.sort}>
          {SEARCH_SORTS.map((s) => (
            <Chip key={s} label={nb.treff.sorts[s]} selected={D.sort === s} onPress={() => setD({ sort: s })} />
          ))}
        </View>
        {presentCats.length ? (
          <>
            <Text style={styles.lab}>{nb.treff.category}</Text>
            <View style={styles.wrap}>
              {presentCats.map((c) => {
                const on = D.cats.includes(c);
                return <Chip key={c} label={categoryLabel(c)} selected={on} onPress={() => setD({ cats: on ? D.cats.filter((x) => x !== c) : [...D.cats, c] })} />;
              })}
            </View>
          </>
        ) : null}
        <Text style={styles.lab}>{nb.treff.reach}</Text>
        <View style={styles.gap8} accessibilityRole="radiogroup" accessibilityLabel={nb.treff.reach}>
          {REACHES.map((r) => {
            const on = !D.kommuner && dPlace.reach === r;
            const who = dPlace.kommune ?? '';
            const x = nb.oppdrag.reach[r];
            return (
              <OptionCard key={r} selected={on} onPress={() => setD({ reach: r, kommune: dPlace.kommune, kommuner: undefined })} accessibilityLabel={x.name}>
                <View style={styles.flex}>
                  <Text style={text.optionName}>{x.name}</Text>
                  <Text style={text.meta}>{x.desc(r === 0 && who ? kommuneGroupNames(who) : who || nb.oppdrag.yourKommune)}</Text>
                </View>
                <Radio selected={on} />
              </OptionCard>
            );
          })}
        </View>
        <Text style={styles.lab}>{nb.treff.price}</Text>
        <View style={styles.wrap}>
          {PRICES.map((kr) => (
            <Chip key={kr} label={nb.treff.priceFrom(kr)} selected={D.minKr === kr} onPress={() => setD({ minKr: D.minKr === kr ? 0 : kr })} />
          ))}
        </View>
        {D.kind === 'need' || youth ? (
          <View style={styles.toggleRow}>
            <Text style={[text.rowTitle, styles.flex]}>{nb.treff.urgentOnly}</Text>
            <Toggle value={D.urgent} onValueChange={(urgent) => setD({ urgent })} accessibilityLabel={nb.treff.urgentOnly} />
          </View>
        ) : null}
      </Sheet>

      {/* In its own full-screen layer, like Hjem: the tab bar must not lie over the map */}
      <Modal visible={mapOpen} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setMapOpen(false)}>
        {mapOpen ? <ListingsMap listings={hits.results} onClose={() => setMapOpen(false)} /> : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  px: { paddingHorizontal: screenPadding },
  bleed: { marginHorizontal: -screenPadding },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mt22: { marginTop: 22 },
  mt28: { marginTop: 28 },
  gap8: { gap: 8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12 },
  pill: {
    flex: 1,
    minWidth: 0,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
  },
  pillText: { flex: 1, minWidth: 0, gap: 3 },
  pillTitle: { ...text.label, fontSize: 15, lineHeight: 17.25 },
  pillSub: { ...text.meta, fontSize: 12.5, lineHeight: 15 },
  fn: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  fnText: { ...text.label, fontSize: 11.5, lineHeight: 20, color: colors.ink },
  countRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginTop: 26 },
  more: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  errorBox: { height: 420 },
  empty: { alignItems: 'center', gap: 10, paddingTop: 36, paddingHorizontal: 32 },
  ei: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 8 },
  tlink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  sheetFoot: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  lab: { ...text.label, marginTop: 24, marginBottom: 10 },
  labFirst: { marginTop: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 12, marginTop: 12 },
});

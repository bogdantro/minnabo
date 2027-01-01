import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
// the shared Image: cached, and a video in the photo list shows its first frame
import { Image } from '@/components/ui/Image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import nb from '@/i18n/nb';
import { apiClient } from '@/api/client';
import type { Listing } from '@/domain/types';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { EMPTY_SEARCH, specToQuery, type SearchSpec } from '@/domain/search';
import { useActiveCategories } from '@/hooks/useCategories';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useSearchResults } from '@/hooks/useSearchResults';
import { useLocationScope } from '@/lib/locationScope';
import { useRecentSearches } from '@/lib/recentSearches';
import { safePush } from '@/lib/nav';
import { stopVoiceSearch, VoiceSearchButton } from '@/components/VoiceSearchButton';
import { homeMeta, homePrice } from '@/components/oppdrag/HomeParts';
import { cardPrice, shortName } from '@/components/oppdrag/Home27';
import { colors, fonts, hitSlopFor, radius, screenPadding, shadow, sizes, type CategoryId } from '@/theme/theme';
import { Button, Chip, EmptyState, Icon, IconButton, JobListSkeleton, ScreenReaderTitle } from '@/components/ui';

const t = nb.main.hjem;

/** Hits listed under the field; the rest are one tap away in Se alle. */
const RESULTS_SHOWN = 20;
/** The design's order for the category grid; any other active category follows. */
const CAT_ORDER: CategoryId[] = ['snomaking', 'flytting', 'hage', 'montering', 'dyrepass', 'handling', 'data', 'rengjoring'];

/** «Bære sofa» with «sofa» searched -> ['Bære ', 'sofa', '']. */
export function splitHit(text: string, q: string): [string, string, string] {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  return i < 0 ? [text, '', ''] : [text.slice(0, i), text.slice(i, i + q.length), text.slice(i + q.length)];
}

/**
 * Søk from Hjem (design/final-2027/source/Ny-Hjem.html, state `search`; board Ny-Hjem-Sok): recent searches,
 * popular searches and the categories while the field is empty; live hits with the word marked while typing.
 * A category opens Hjem on that category. The keyboard's «Søk» remembers the word.
 */
export function HomeSearchScreen({ start }: { start?: Partial<SearchSpec> }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const youth = me.isYouth;
  const scope = useLocationScope();
  const recent = useRecentSearches();
  const active = useActiveCategories();
  const cats = useMemo(() => [...CAT_ORDER.filter((c) => active.includes(c)), ...active.filter((c) => !CAT_ORDER.includes(c))], [active]);
  // four tiles a row (.hj-cg: repeat(4, 1fr), gap 8), the last row left-aligned
  const tileW = Math.floor((useWindowDimensions().width - screenPadding * 2 - 8 * 3) / 4);
  const kind = youth ? 'need' : (start?.kind ?? 'need');
  const offer = kind === 'offer';
  const [q, setQ] = useState(start?.q ?? '');
  const [listening, setListening] = useState(false);
  const spec = useMemo<SearchSpec>(() => ({ ...EMPTY_SEARCH, kind, q }), [kind, q]);
  const hits = useSearchResults(spec);
  const term = q.trim();
  const kommune = scope.municipality ?? '';

  // what neighbours here search for most (0110); the design's words until there are enough searches
  const popularQ = useQuery({
    queryKey: ['popular-search-terms', hits.kommuner[0] ?? ''],
    queryFn: () => apiClient.popularSearchTerms(hits.kommuner[0]!),
    enabled: !!hits.kommuner[0] && !offer,
    staleTime: 60 * 60_000,
  });
  const popular = offer ? t.popularOffer : popularQ.data?.length ? popularQ.data.slice(0, 8).map((p) => p.charAt(0).toLocaleUpperCase('nb-NO') + p.slice(1)) : t.popularNeed;

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  // «Populære søk» counts finished searches only – never «fl» on the way to «flytting» (0110)
  const remember = (word: string) => {
    const w = word.trim();
    if (w.length < 2) return;
    recent.add(w.toLocaleLowerCase('nb-NO'));
    if (hits.kommuner[0]) void apiClient.logSearchTerm(hits.kommuner[0], w).catch(() => undefined);
  };
  const pickCat = (c: CategoryId) => {
    // Hjem opens on the category (design: catGrid → cat, search closed)
    router.dismissTo(`/?kategori=${c}`);
  };
  const openHit = (l: Listing) => {
    remember(term);
    safePush(`/oppdrag/${l.id}`);
  };
  const seeAll = () => {
    remember(term);
    const qs = specToQuery(spec);
    safePush(qs ? `/oppdrag-liste?${qs}` : '/oppdrag-liste');
  };

  const results = hits.results;
  const busy = !!term && hits.loading;
  const noHits = !!term && !busy && !hits.isError && results.length === 0;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]} accessibilityViewIsModal>
      <View style={styles.bar}>
        {/* the board has no visible title (the search field is the top); screen readers still get one */}
        <ScreenReaderTitle>{t.searchA11y}</ScreenReaderTitle>
        <IconButton icon="left" variant="flat" accessibilityLabel={t.closeSearch} onPress={close} testID="search-close" />
        <View style={[styles.field, shadow.focus]}>
          <Icon name="search" size={18} color={colors.ink} />
          <SearchInput
            value={q}
            onChangeText={setQ}
            placeholder={offer ? t.searchOffer : t.searchNeed}
            onSubmit={() => remember(q)}
          />
          {q ? (
            <Pressable accessibilityRole="button" accessibilityLabel={nb.a11y.clear} onPress={() => setQ('')} style={styles.clear} testID="search-clear">
              <Icon name="x" size={14} color={colors.ink} />
            </Pressable>
          ) : (
            // kept from the old Søk: say the words instead of typing them
            <VoiceSearchButton
              onListening={setListening}
              onText={(text, final) => {
                setQ(text);
                if (final) remember(text);
              }}
            />
          )}
        </View>
      </View>

      {listening ? (
        <View style={styles.voice} accessibilityLiveRegion="polite">
          <View style={styles.mic}>
            <Icon name="mic" size={32} color={colors.lime} />
          </View>
          <Text style={styles.voiceTitle}>{nb.sokeside.listening}</Text>
          <Text style={[styles.small, styles.center]}>{nb.sokeside.listeningHint}</Text>
          <Button
            label={nb.sokeside.cancel}
            variant="outline"
            size="sm"
            block={false}
            onPress={() => {
              stopVoiceSearch();
              setListening(false);
            }}
          />
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.bd, { paddingBottom: 40 + insets.bottom }]}>
          {!term ? (
            <>
              {recent.items.length ? (
                <View testID="search-recent">
                  <Text style={styles.h3}>{t.recent.toUpperCase()}</Text>
                  {recent.items.map((r) => (
                    <View key={r} style={styles.rec}>
                      <Icon name="clock" size={18} color={colors.mute} />
                      <Pressable accessibilityRole="button" onPress={() => setQ(r)} style={styles.recBtn}>
                        <Text style={styles.recText} numberOfLines={1}>
                          {r}
                        </Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel={t.recentRemove(r)} onPress={() => recent.remove(r)} hitSlop={hitSlopFor(36)} style={styles.recX}>
                        <Icon name="x" size={15} color={colors.mute} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}
              <Text style={styles.h3}>{t.popular(kommune || nb.main.hjem.pickKommune).toUpperCase()}</Text>
              <View style={styles.pop}>
                {popular.map((p) => (
                  <Chip key={p} label={p} onPress={() => setQ(p)} />
                ))}
              </View>
              <Text style={styles.h3}>{t.categories.toUpperCase()}</Text>
              <View style={styles.grid}>
                {cats.map((c) => (
                  <Pressable key={c} accessibilityRole="button" accessibilityLabel={categoryLabel(c)} onPress={() => pickCat(c)} style={({ pressed }) => [styles.cg, { width: tileW }, pressed && styles.pressed]} testID={`search-cat-${c}`}>
                    <Icon name={c} size={24} color={colors.ink} />
                    <Text style={styles.cgText} numberOfLines={1}>
                      {t.catShort[c] ?? categoryLabel(c)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : busy ? (
            <View style={styles.mt16}>
              <JobListSkeleton count={3} />
            </View>
          ) : noHits ? (
            <View testID="search-no-hits">
              <EmptyState
                icon="search"
                title={t.noHits(term)}
                body={youth ? t.noHitsBodyYouth : t.noHitsBody}
                actionLabel={youth ? undefined : t.post}
                onAction={youth ? undefined : () => safePush(`/legg-ut?tittel=${encodeURIComponent(term)}`)}
              />
            </View>
          ) : (
            <View testID="search-results">
              <Text style={styles.h3}>{(offer ? t.resultsOffer(results.length) : t.resultsNeed(results.length)).toUpperCase()}</Text>
              {results.slice(0, RESULTS_SHOWN).map((l) => (
                <ResultRow key={l.id} listing={l} q={term} onPress={() => openHit(l)} />
              ))}
              {results.length > RESULTS_SHOWN ? (
                <View style={styles.more}>
                  <Button label={t.seeAllHits} variant="outline" onPress={seeAll} />
                </View>
              ) : null}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

/** The field itself; the keyboard shows «Søk», and the only clear button is ours. */
function SearchInput({ value, onChangeText, placeholder, onSubmit }: { value: string; onChangeText: (s: string) => void; placeholder: string; onSubmit: () => void }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.mute}
      accessibilityLabel={placeholder}
      returnKeyType="search"
      clearButtonMode="never"
      autoCorrect={false}
      spellCheck={false}
      autoFocus
      onSubmitEditing={onSubmit}
      style={styles.input}
      testID="search-input"
    />
  );
}

function ResultRow({ listing, q, onPress }: { listing: Listing; q: string; onPress: () => void }) {
  const offer = listing.type === 'SERVICE_OFFER';
  const cat = categoryArtId(listing.category.slug);
  const photo = offer ? (listing.images[0]?.url ?? listing.owner.avatarUrl) : listing.images[0]?.url;
  const [pre, hit, post] = splitHit(listing.title, q);
  const sub = offer ? `${shortName(listing.owner.displayName)} · ${homePrice(listing)}` : `${homeMeta(listing)} · ${cardPrice(listing)}`;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${listing.title}, ${sub}`} onPress={onPress} style={({ pressed }) => [styles.res, pressed && styles.pressed]} testID={`search-hit-${listing.id}`}>
      <View style={styles.th}>{photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : <Icon name={cat} size={26} color={colors.photoIcon} />}</View>
      <View style={styles.tx}>
        <Text style={styles.resTitle} numberOfLines={1}>
          {pre}
          {hit ? <Text style={styles.hit}>{hit}</Text> : null}
          {post}
        </Text>
        <Text style={styles.resSub} numberOfLines={2}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.white },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 6, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
  field: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: sizes.search, paddingLeft: 14, paddingRight: 6, borderRadius: radius.full, backgroundColor: colors.line2 },
  input: { flex: 1, minWidth: 0, padding: 0, fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.ink, minHeight: sizes.search - 8 },
  clear: { width: sizes.clearHit, height: sizes.clearHit, borderRadius: sizes.clearHit / 2, alignItems: 'center', justifyContent: 'center' },
  bd: { paddingTop: 0 },
  h3: { marginTop: 22, marginBottom: 8, marginHorizontal: screenPadding, fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 15, letterSpacing: 0.52, color: colors.mute },
  rec: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50, paddingLeft: screenPadding, paddingRight: 12 },
  recBtn: { flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center' },
  recText: { fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  recX: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pop: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: screenPadding },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: screenPadding },
  cg: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderRadius: radius.m,
    backgroundColor: colors.warm,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  cgText: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 14.4, color: colors.ink },
  pressed: { opacity: 0.85 },
  res: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, paddingHorizontal: screenPadding },
  th: { width: sizes.homeResThumb, height: sizes.homeResThumb, borderRadius: radius.homeMini, overflow: 'hidden', backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  tx: { flex: 1, minWidth: 0 },
  resTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19.5, color: colors.ink },
  hit: { backgroundColor: colors.limeT },
  resSub: { marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.5, color: colors.mute },
  more: { marginTop: 12, paddingHorizontal: screenPadding },
  mt16: { marginTop: 16 },
  voice: { alignItems: 'center', gap: 8, paddingTop: 72, paddingHorizontal: 32 },
  mic: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  voiceTitle: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: colors.mute },
  center: { textAlign: 'center' },
});

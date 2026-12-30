import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import nb from '@/i18n/nb';
import { apiClient } from '@/api/client';
import { useListings } from '@/api/queries';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { WHEN_FILTERS, type WhenFilter } from '@/domain/listingFilters';
import { EMPTY_SEARCH, savedFreshCount, savedToSpec, searchPlace, specToQuery, type SearchSpec } from '@/domain/search';
import { useActiveCategories } from '@/hooks/useCategories';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useSaveSearch } from '@/hooks/useSaveSearch';
import { useSearchResults } from '@/hooks/useSearchResults';
import { useLocationScope, type Reach } from '@/lib/locationScope';
import { useRecentSearches } from '@/lib/recentSearches';
import { safePush } from '@/lib/nav';
import { LocationSheet } from '@/components/LocationSheet';
import { stopVoiceSearch, VoiceSearchButton } from '@/components/VoiceSearchButton';
import { colors, fonts, radius, safeTopExtra, screenPadding, shadow, text, type CategoryId } from '@/theme/theme';
import { ActionBar, Button, Chip, FadeUp, Icon, IconButton, ListGroup, ListRow, ScaleIn, ScreenReaderTitle, Segmented, Sheet, TextLink, Toggle } from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

/** Categories shown before «Alle N kategorier». */
const CATS_SHOWN = 9;
/** Saved searches listed in the sheet before «Se alle lagrede». */
const SAVED_SHOWN = 3;

/** The place line: «Bare Lillehammer», «Lillehammer + nabokommuner», «Hele Innlandet». */
export function whereSummary(kommune: string | undefined, reach: Reach, exact?: string[]): string {
  if (exact?.length) return exact.length === 1 ? nb.sokeside.whereOnly(exact[0]) : nb.sokeside.whereNear(exact[0]);
  if (!kommune || reach === 2) return nb.sokeside.whereAll;
  return reach === 0 ? nb.sokeside.whereOnly(kommune) : nb.sokeside.whereNear(kommune);
}

/** «Når som helst», «Helg, etter jobb». */
export function whenSummary(when: WhenFilter | null, afterWork: boolean): string {
  return (when ? nb.sokeside.whens[when] : nb.sokeside.whenAny) + (afterWork ? nb.sokeside.afterWorkSuffix : '');
}

/**
 * Søk (design/2027/screens/Sok.dc.html): builds a search – words, kind, place, time, categories – and
 * «Vis N oppdrag» opens the hits in Se alle. Recent and popular searches, voice, and saved searches live here.
 */
export function SearchScreen({ start }: { start?: SearchSpec }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const youth = me.isYouth;
  const allCats = useActiveCategories();
  const scope = useLocationScope();
  const recent = useRecentSearches();
  const [spec, setSpec] = useState<SearchSpec>(() => ({ ...EMPTY_SEARCH, ...start, kind: youth ? 'need' : (start?.kind ?? 'need') }));
  const [sheet, setSheet] = useState<'hvor' | 'nar' | 'saved' | null>(null);
  const [listening, setListening] = useState(false);
  const [showAllCats, setShowAllCats] = useState(false);
  // what «Vis N oppdrag» in the place sheet counts while the person is still choosing
  const [draftPlace, setDraftPlace] = useState<{ kommune: string; reach: Reach } | null>(null);

  const offer = spec.kind === 'offer';
  const hits = useSearchResults(spec);
  const draftSpec = useMemo(() => (draftPlace ? { ...spec, ...draftPlace, kommuner: undefined } : spec), [spec, draftPlace]);
  const draftHits = useSearchResults(draftSpec);
  const n = hits.results.length;
  const term = spec.q.trim();
  const place = searchPlace(spec, scope);

  // what neighbours here search for most (0110); the design's list until there are enough searches
  const popularQ = useQuery({
    queryKey: ['popular-search-terms', hits.kommuner[0] ?? ''],
    queryFn: () => apiClient.popularSearchTerms(hits.kommuner[0]!),
    enabled: !!hits.kommuner[0],
    staleTime: 60 * 60_000,
  });
  const popular = popularQ.data?.length ? popularQ.data.slice(0, 8) : nb.sokeside.popularTerms;

  // saved searches: is this one of them, and what's new in the others since they last ran
  const save = useSaveSearch(spec, hits.kommuner, whereSummary(place.kommune, place.reach, spec.kommuner));
  const saved = save.saved;
  const recentPosts = useListings({ municipalities: scope.municipalities }, 'NEWEST', sheet === 'saved').data ?? [];

  const set = (patch: Partial<SearchSpec>) => setSpec((s) => ({ ...s, ...patch }));
  // «Populære søk» counts finished searches only – never «fl» on the way to «flytting» (0110)
  const logSearch = (t: string) => {
    const word = t.trim();
    if (word.length >= 2 && hits.kommuner[0]) void apiClient.logSearchTerm(hits.kommuner[0], word).catch(() => undefined);
  };
  const run = (t: string) => {
    set({ q: t });
    recent.add(t.toLocaleLowerCase('nb-NO'));
    logSearch(t);
  };
  const go = () => {
    if (!n) return;
    if (term) {
      recent.add(term.toLocaleLowerCase('nb-NO'));
      logSearch(term);
    }
    const q = specToQuery(spec);
    router.push(q ? `/oppdrag-liste?${q}` : '/oppdrag-liste');
  };
  const dirty = !!term || spec.cats.length > 0 || !!spec.when || spec.afterWork || spec.reach !== undefined || spec.kommune !== undefined || !!spec.kommuner;
  const reset = () => setSpec({ ...EMPTY_SEARCH, kind: spec.kind });
  const toggleCat = (c: CategoryId) => set({ cats: spec.cats.includes(c) ? spec.cats.filter((x) => x !== c) : [...spec.cats, c] });

  // typing: «snømåking» -> N, and the three categories with most hits for the words
  const sugCats = useMemo(() => {
    const count = new Map<CategoryId, number>();
    for (const l of hits.anyCat) {
      const c = categoryArtId(l.category.slug);
      count.set(c, (count.get(c) ?? 0) + 1);
    }
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  }, [hits.anyCat]);
  const showSug = !!term && !hits.loading && n > 0;
  const noHits = !!term && !hits.loading && !hits.isError && n === 0;
  const catsShown = showAllCats ? allCats : allCats.slice(0, CATS_SHOWN);

  return (
    <View style={styles.flex}>
      <View style={[styles.top, { paddingTop: insets.top + safeTopExtra + 8 }]}>
        {/* the board has no visible title (the search field is the top); screen readers still get one */}
        <ScreenReaderTitle>{nb.sokeside.title}</ScreenReaderTitle>
        <IconButton icon="x" variant="ghost" accessibilityLabel={nb.sokeside.close} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <View style={[styles.field, shadow.sh1]}>
          <Icon name="search" size={20} color={colors.ink} />
          <View style={styles.inputBox}>
            {/* our own one-line hint: Android ignores numberOfLines on a placeholder (2026-11-18) */}
            {spec.q ? null : (
              <Text style={[text.input, styles.ph]} numberOfLines={1} pointerEvents="none">
                {offer ? nb.sokeside.phOffer : nb.sokeside.phNeed}
              </Text>
            )}
            <TextInput
              value={spec.q}
              onChangeText={(q) => set({ q })}
              accessibilityLabel={nb.sokeside.a11y}
              returnKeyType="search"
              // the event's own text: a quick search key can come before the last letter is in state
              onSubmitEditing={(e) => {
                const t = e.nativeEvent.text ?? spec.q;
                if (t.trim()) run(t);
              }}
              autoFocus={!start?.q && !start?.cats?.length}
              style={[text.input, styles.input]}
            />
          </View>
          {spec.q ? (
            <ScaleIn>
              <IconButton icon="x" iconSize={18} variant="ghost" accessibilityLabel={nb.sokeside.clear} onPress={() => set({ q: '' })} />
            </ScaleIn>
          ) : (
            <VoiceSearchButton
              onListening={setListening}
              onText={(t, final) => {
                set({ q: t });
                if (final) run(t);
              }}
            />
          )}
        </View>
        <IconButton
          icon="bookmark"
          variant="ghost"
          accessibilityLabel={save.isSaved ? nb.sokeside.savedOn : nb.sokeside.saved}
          onPress={() => setSheet('saved')}
          dot={save.isSaved}
        />
      </View>

      {listening ? (
        <View style={styles.voice} accessibilityRole="summary" accessibilityLiveRegion="polite">
          <View style={styles.mic}>
            <Icon name="mic" size={32} color={colors.lime} />
          </View>
          <Text style={text.h3}>{nb.sokeside.listening}</Text>
          <Text style={[text.meta, styles.center]}>{nb.sokeside.listeningHint}</Text>
          <Button
            label={nb.sokeside.cancel}
            variant="white"
            size="sm"
            block={false}
            align="center"
            onPress={() => {
              stopVoiceSearch();
              setListening(false);
            }}
            style={styles.mt10}
          />
        </View>
      ) : (
        <FadeUp style={styles.flex}>
          <ScrollBody>
            {youth ? null : (
              <View style={[styles.px, styles.mt16]}>
                <Segmented
                  accessibilityLabel={nb.sokeside.kindA11y}
                  value={spec.kind}
                  onChange={(kind) => set({ kind })}
                  options={[
                    { value: 'need', label: nb.sokeside.need },
                    { value: 'offer', label: nb.sokeside.offer },
                  ]}
                />
              </View>
            )}

            <View style={[styles.px, styles.mt16]}>
              <ListGroup>
                <SummaryRow icon="pin" label={nb.sokeside.where} value={whereSummary(place.kommune, place.reach, spec.kommuner)} onPress={() => setSheet('hvor')} />
                <SummaryRow icon="cal" label={nb.sokeside.when} value={whenSummary(spec.when, spec.afterWork)} onPress={() => setSheet('nar')} divider />
              </ListGroup>
            </View>

            {showSug ? (
              <View style={[styles.px, styles.mt28]} testID="search-suggestions">
                <ListGroup>
                  <ListRow
                    tile
                    icon="search"
                    title={`«${term}»`}
                    subtitle={nb.sokeside.unit(n, offer)}
                    right={<Icon name="arrowur" size={18} color={colors.mute} />}
                    chevron={false}
                    onPress={() => run(term)}
                  />
                  {sugCats.map(([c, k]) => (
                    <ListRow
                      key={c}
                      tile
                      icon={c}
                      title={categoryLabel(c)}
                      subtitle={nb.sokeside.unit(k, offer)}
                      right={<Icon name="arrowur" size={18} color={colors.mute} />}
                      chevron={false}
                      onPress={() => set({ cats: [c], q: '' })}
                    />
                  ))}
                </ListGroup>
              </View>
            ) : null}

            {noHits ? (
              <View style={styles.empty} testID="search-no-hits">
                <View style={[styles.ei, shadow.sh1]}>
                  <Icon name="search" size={26} color={colors.ink} />
                </View>
                <Text style={[text.h3, styles.center]}>{nb.sokeside.noHits(term)}</Text>
                <Text style={[text.meta, styles.center]}>{nb.sokeside.tryOther}</Text>
                <View style={[styles.wrap, styles.center6]}>
                  {nb.sokeside.tryInstead.map((t) => (
                    <Chip key={t} label={t} onPress={() => run(t)} />
                  ))}
                </View>
                {youth ? null : (
                  <Button
                    label={nb.sokeside.post}
                    variant="ink"
                    size="sm"
                    block={false}
                    align="center"
                    onPress={() => safePush(`/legg-ut?tittel=${encodeURIComponent(term)}`)}
                    style={styles.mt12}
                  />
                )}
              </View>
            ) : null}

            {term ? null : (
              <View>
                {recent.items.length ? (
                  <View style={styles.mt30}>
                    <SecHead title={nb.sokeside.recent} action={nb.sokeside.clearRecent} onAction={recent.clear} />
                    <View style={styles.px}>
                      {recent.items.map((r, i) => (
                        <View key={r} style={[styles.rec, i > 0 && styles.recLine]}>
                          <Pressable accessibilityRole="button" onPress={() => run(r)} style={styles.recBtn}>
                            <Icon name="clock" size={19} color={colors.mute} />
                            <Text style={[text.rowTitle, styles.flex]} numberOfLines={1}>
                              {r}
                            </Text>
                          </Pressable>
                          <IconButton icon="x" iconSize={18} variant="ghost" accessibilityLabel={nb.sokeside.removeRecent(r)} onPress={() => recent.remove(r)} />
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                <View style={styles.mt26}>
                  <SecHead title={nb.sokeside.popular} />
                  <View style={[styles.px, styles.wrap]}>
                    {popular.map((p) => (
                      // the log keeps words in lowercase; show «Snømåking», like the rest of the app
                      <Chip key={p} label={p.charAt(0).toLocaleUpperCase('nb-NO') + p.slice(1)} onPress={() => run(p)} />
                    ))}
                  </View>
                </View>

                <View style={styles.mt30}>
                  <SecHead title={nb.sokeside.cats} action={spec.cats.length ? nb.sokeside.clearCats : undefined} onAction={() => set({ cats: [] })} />
                  <View style={styles.grid}>
                    {catsShown.map((c) => {
                      const on = spec.cats.includes(c);
                      return (
                        <Pressable
                          key={c}
                          accessibilityRole="button"
                          accessibilityLabel={categoryLabel(c)}
                          accessibilityState={{ selected: on }}
                          onPress={() => toggleCat(c)}
                          style={({ pressed }) => [styles.cat, !on && shadow.sh1, on && styles.catOn, pressed && styles.pressed]}
                        >
                          {on ? <Icon name="check" size={14} color={colors.lime} /> : null}
                          <Text style={[styles.catText, on && styles.catTextOn]} numberOfLines={2}>
                            {/* «Flytting/bæring» may break after the slash, never inside a word */}
                            {categoryLabel(c).replace(/\//g, '/\u200B')}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {allCats.length > CATS_SHOWN ? (
                    <View style={[styles.px, styles.mt6]}>
                      <Pressable accessibilityRole="button" onPress={() => setShowAllCats((v) => !v)} style={styles.more}>
                        <Text style={text.more}>{showAllCats ? nb.sokeside.fewer : nb.sokeside.allCats(allCats.length)}</Text>
                        <Icon name={showAllCats ? 'up' : 'down'} size={16} color={colors.mute} />
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              </View>
            )}
          </ScrollBody>
        </FadeUp>
      )}

      <ActionBar>
        <View style={styles.bar}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !dirty }}
            disabled={!dirty}
            onPress={reset}
            style={[styles.tlink, !dirty && styles.off]}
          >
            <Text style={text.link}>{nb.sokeside.reset}</Text>
          </Pressable>
          <Button
            label={nb.sokeside.show(n, offer)}
            variant="ink"
            size="lg"
            disabled={n === 0 || hits.loading}
            onPress={go}
            style={styles.flex}
            testID="search-go"
          />
        </View>
      </ActionBar>

      <LocationSheet
        visible={sheet === 'hvor'}
        onClose={() => {
          setSheet(null);
          setDraftPlace(null);
        }}
        kommune={place.kommune}
        reach={place.reach}
        title={nb.sokeside.whereTitle}
        subtitle={null}
        onDraft={(kommune, reach) => setDraftPlace({ kommune, reach })}
        applyLabel={() => nb.sokeside.show(draftHits.results.length, offer)}
        onApply={(kommune, reach) => {
          // only this search moves; Hjem keeps its own place
          set({ kommune, reach, kommuner: undefined });
          setDraftPlace(null);
          setSheet(null);
        }}
      />

      <Sheet visible={sheet === 'nar'} onClose={() => setSheet(null)} title={nb.sokeside.whenTitle} titleSize="h2">
        <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={nb.sokeside.when}>
          <Chip label={nb.sokeside.whenAny} selected={!spec.when} onPress={() => set({ when: null })} />
          {WHEN_FILTERS.map((w) => (
            <Chip key={w} label={nb.sokeside.whens[w]} selected={spec.when === w} onPress={() => set({ when: w })} />
          ))}
        </View>
        <View style={styles.toggleRow}>
          <Icon name="moon" size={21} color={colors.ink} />
          <View style={styles.flex}>
            <Text style={text.rowTitle}>{nb.sokeside.afterWork}</Text>
            <Text style={text.rowSub}>{offer ? nb.sokeside.afterWorkOffer : nb.sokeside.afterWorkNeed}</Text>
          </View>
          <Toggle value={spec.afterWork} onValueChange={(afterWork) => set({ afterWork })} accessibilityLabel={nb.sokeside.afterWork} />
        </View>
        <Button label={nb.sokeside.show(n, offer)} variant="ink" size="lg" onPress={() => setSheet(null)} style={styles.mt16} />
      </Sheet>

      <Sheet visible={sheet === 'saved'} onClose={() => setSheet(null)} title={nb.sokeside.saved} titleSize="h2">
        <View style={styles.toggleRow}>
          <Icon name="bell" size={21} color={colors.ink} />
          <View style={styles.flex}>
            <Text style={text.rowTitle}>{nb.sokeside.saveThis}</Text>
            <Text style={text.rowSub}>{nb.sokeside.saveSub}</Text>
          </View>
          <Toggle value={save.isSaved} onValueChange={save.toggle} accessibilityLabel={nb.sokeside.saveThis} />
        </View>
        <View style={styles.hr} />
        {saved.length ? (
          saved.slice(0, SAVED_SHOWN).map((s) => (
            <ListRow
              key={s.id}
              icon="bookmark"
              title={s.name}
              subtitle={nb.sokeside.fresh(savedFreshCount(s, recentPosts))}
              onPress={() => {
                setSpec({ ...savedToSpec(s), kind: youth ? 'need' : savedToSpec(s).kind });
                setSheet(null);
              }}
            />
          ))
        ) : (
          <Text style={[text.meta, styles.mt6]}>{nb.sokeside.noSaved}</Text>
        )}
        <Button
          label={nb.sokeside.seeAllSaved}
          variant="white"
          onPress={() => {
            setSheet(null);
            safePush('/lagrede');
          }}
          style={styles.mt14}
        />
      </Sheet>
    </View>
  );
}

/** The scrolling part, with room under it for the action bar. */
function ScrollBody({ children }: { children: ReactNode }) {
  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

/** «Hvor / Lillehammer + nabokommuner ›» – the label above, the choice in bold. */
function SummaryRow({ icon, label, value, onPress, divider }: { icon: 'pin' | 'cal'; label: string; value: string; onPress: () => void; divider?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={onPress}
      style={({ pressed }) => [styles.sum, divider && styles.sumLine, pressed && styles.pressed]}
    >
      <Icon name={icon} size={21} color={colors.ink} />
      <View style={styles.flex}>
        <Text style={text.rowSub}>{label}</Text>
        <Text style={text.rowTitle} numberOfLines={1}>
          {value}
        </Text>
      </View>
      <Icon name="right" size={18} color={colors.mute} />
    </Pressable>
  );
}

/** `.sec` – section title with an optional link on the right. */
function SecHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sec}>
      <Text style={text.sectionTitle} {...HEADING_2}>
        {title}
      </Text>
      {action && onAction ? <TextLink label={action} icon={null} onPress={onAction} style={styles.secLink} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  px: { paddingHorizontal: screenPadding },
  mt6: { marginTop: 6 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt26: { marginTop: 26 },
  mt28: { marginTop: 28 },
  mt30: { marginTop: 30 },
  body: { paddingBottom: 140 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  field: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 18,
    paddingRight: 4,
  },
  inputBox: { flex: 1, minWidth: 0, height: '100%', justifyContent: 'center' },
  input: { flex: 1, minWidth: 0, height: '100%', fontSize: 17 },
  ph: { position: 'absolute', left: 0, right: 0, fontSize: 17, color: colors.mute },
  voice: { alignItems: 'center', gap: 8, paddingTop: 72, paddingHorizontal: 32 },
  mic: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  sum: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingHorizontal: 18, paddingVertical: 10 },
  sumLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
  pressed: { opacity: 0.85 },
  sec: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingHorizontal: screenPadding, marginBottom: 12 },
  secLink: { marginVertical: -14 },
  rec: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  recLine: { borderTopWidth: 1, borderTopColor: colors.line },
  recBtn: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  center6: { justifyContent: 'center', marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: screenPadding },
  // three to a row: (100% - 2 gaps) / 3
  cat: {
    width: '31.6%',
    flexGrow: 1,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  catOn: { backgroundColor: colors.ink },
  catText: { fontFamily: fonts.bodyMedium, fontSize: 14.5, lineHeight: 17.4, color: colors.ink, textAlign: 'center', flexShrink: 1 },
  catTextOn: { color: colors.white },
  more: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  empty: { alignItems: 'center', gap: 10, paddingTop: 40, paddingHorizontal: 32 },
  ei: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  bar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 },
  off: { opacity: 0.4 },
  tlink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, marginTop: 12 },
  hr: { height: 1, backgroundColor: colors.line, marginVertical: 6 },
});

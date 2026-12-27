/**
 * Lagrede (design/2027/screens/Lagrede.dc.html): three tabs – saved posts (with a «Vis» type filter),
 * saved searches (a «…» sheet with the alert switch, «Slett søket» and «Kjør søket») and the helpers I follow.
 * Every removal shows a toast with «Angre». «Kjør søket» opens the search through `savedToHref`.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueries } from '@tanstack/react-query';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';
import type { Listing } from '@/domain/types';
import type { SavedSearchRecord } from '@/api/ApiClient';
import { savedToHref } from '@/domain/search';
import { apiClient } from '@/api/client';
import {
  listingKeys,
  useAddSavedSearch,
  useFollowedProfileIds,
  useMarkSavedSearchRun,
  useProfile,
  useRemoveSavedSearch,
  useSavedListingIds,
  useSavedSearches,
  useSetSavedSearchAlert,
  useToggleFollow,
  useToggleSavedListing,
} from '@/api/queries';
import { categoryArtId, categoryBySlug } from '@/domain/categories';
import { isOpenListing, isTakenListing } from '@/domain/editing';
import { isOffer } from '@/domain/offer';
import nb from '@/i18n/nb';
import { dayMonth } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { homeMeta, homePrice } from '@/components/oppdrag/HomeParts';
import { colors, fonts, radius, screenPadding, text } from '@/theme/theme';
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListingRow,
  ListRow,
  OptionCard,
  PaymentNote,
  Radio,
  RowGroupSkeleton,
  Screen,
  Sheet,
  StatusTag,
  SubHeader,
  Tabs,
  Toggle,
} from '@/components/ui';

const t = nb.meg27.saved;

type Tab = 'list' | 'search' | 'helpers';
type Kind = 'alle' | 'need' | 'offer';
const KINDS: Kind[] = ['alle', 'need', 'offer'];
/** No sticky footer here: toasts sit low (design `bottom: 30px`). */
const TOAST_BOTTOM = 30;

export function SavedScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('list');
  const [kind, setKind] = useState<Kind>('alle');
  const [kindOpen, setKindOpen] = useState(false);
  const [searchId, setSearchId] = useState<string | null>(null);

  const idsQ = useSavedListingIds();
  const searchesQ = useSavedSearches();
  const followedQ = useFollowedProfileIds();
  const savedIds = idsQ.data ?? [];
  const searches = searchesQ.data ?? [];
  const followedIds = followedQ.data ?? [];
  const toggleSaved = useToggleSavedListing();

  const listingQueries = useQueries({
    queries: savedIds.map((id) => ({ queryKey: listingKeys.detail(id), queryFn: () => apiClient.getListing(id), retry: false })),
  });
  const listings = listingQueries.map((q) => q.data).filter((l): l is Listing => !!l);
  const listLoading = idsQ.isLoading || (listingQueries.some((q) => q.isLoading) && !listings.length);
  const shown = listings.filter((l) => kind === 'alle' || (kind === 'offer') === isOffer(l));

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const unsave = (l: Listing) => {
    haptics.light();
    toggleSaved.mutate(l.id);
    toast.success(t.removed, { icon: 'heart', bottom: TOAST_BOTTOM, action: { label: t.undo, onPress: () => toggleSaved.mutate(l.id) } });
  };

  const sel = searches.find((s) => s.id === searchId);

  return (
    <Screen
      scroll
      spacer="none"
      header={
        <SubHeader
          title={t.title}
          onBack={back}
          right={<IconButton icon="search" variant="ghost" accessibilityLabel={t.searchLabel} onPress={() => safePush('/sok')} />}
        />
      }
    >
      <Tabs
        style={styles.mt4}
        value={tab}
        onChange={setTab}
        tabs={(['list', 'search', 'helpers'] as const).map((v) => ({ value: v, label: t.tabs[v] }))}
      />

      {tab === 'list' ? (
        idsQ.isError ? (
          <View style={styles.state}>
            <ErrorState onRetry={() => void idsQ.refetch()} />
          </View>
        ) : listLoading ? (
          <View style={[styles.px, styles.mt18]}>
            <RowGroupSkeleton count={4} />
          </View>
        ) : (
          <>
            {listings.length ? (
              <View style={[styles.px, styles.countRow]}>
                <Text style={text.tSmall}>{t.count(shown.length)}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={t.kindAria(t.kinds[kind])} onPress={() => setKindOpen(true)} style={styles.more}>
                  <Text style={styles.moreText}>{t.kinds[kind]}</Text>
                  <Icon name="down" size={16} color={colors.ink} />
                </Pressable>
              </View>
            ) : null}
            {shown.length ? (
              <>
                <FadeUp style={[styles.px, styles.mt4]}>
                  <ListGroup>
                    {shown.map((l) => (
                      <Animated.View key={l.id} exiting={FadeOut.duration(300)} layout={LinearTransition.duration(300)}>
                        <SavedRow listing={l} onRemove={() => unsave(l)} />
                      </Animated.View>
                    ))}
                  </ListGroup>
                </FadeUp>
                <PaymentNote style={[styles.px, styles.mt22]} />
              </>
            ) : (
              <View style={styles.state}>
                <EmptyState icon="heart" title={t.emptyList[kind]} body={t.emptyListText} actionLabel={t.explore} onAction={() => safePush('/')} />
              </View>
            )}
          </>
        )
      ) : tab === 'search' ? (
        searchesQ.isError ? (
          <View style={styles.state}>
            <ErrorState onRetry={() => void searchesQ.refetch()} />
          </View>
        ) : searchesQ.isLoading ? (
          <View style={[styles.px, styles.mt18]}>
            <RowGroupSkeleton count={3} />
          </View>
        ) : searches.length ? (
          <>
            <Text style={[text.tSmall, styles.px, styles.intro]}>{t.searchIntro}</Text>
            <FadeUp style={styles.px}>
              <ListGroup>
                {searches.map((s) => (
                  <Animated.View key={s.id} exiting={FadeOut.duration(300)} layout={LinearTransition.duration(300)}>
                    <SearchRow search={s} onMore={() => setSearchId(s.id)} />
                  </Animated.View>
                ))}
              </ListGroup>
            </FadeUp>
          </>
        ) : (
          <View style={styles.state}>
            <EmptyState icon="bookmark" title={t.emptySearchTitle} body={t.emptySearchText} actionLabel={t.goSearch} onAction={() => safePush('/sok')} />
          </View>
        )
      ) : followedQ.isError ? (
        <View style={styles.state}>
          <ErrorState onRetry={() => void followedQ.refetch()} />
        </View>
      ) : followedQ.isLoading ? (
        <View style={[styles.px, styles.mt18]}>
          <RowGroupSkeleton count={2} />
        </View>
      ) : followedIds.length ? (
        <>
          <Text style={[text.tSmall, styles.px, styles.intro]}>{t.helpersIntro}</Text>
          <FadeUp style={styles.px}>
            <ListGroup>
              {followedIds.map((id) => (
                <FollowedRow key={id} profileId={id} />
              ))}
            </ListGroup>
          </FadeUp>
        </>
      ) : (
        <View style={styles.state}>
          <EmptyState icon="users" title={t.noHelpersTitle} body={t.noHelpersText} />
        </View>
      )}

      <View style={styles.bottom} />

      <Sheet visible={kindOpen} onClose={() => setKindOpen(false)} title={t.kindSheet}>
        <View style={styles.opts} accessibilityRole="radiogroup" accessibilityLabel={t.kindGroup}>
          {KINDS.map((k) => (
            <OptionCard
              key={k}
              selected={kind === k}
              accessibilityLabel={t.kinds[k]}
              onPress={() => {
                setKind(k);
                setKindOpen(false);
              }}
            >
              <Radio selected={kind === k} />
              <Text style={[text.optionName, styles.flex]}>{t.kinds[k]}</Text>
            </OptionCard>
          ))}
        </View>
      </Sheet>

      <Sheet visible={!!sel} onClose={() => setSearchId(null)} title={sel ? `«${queryOf(sel)}»` : ''}>
        {sel ? <SearchSheetBody search={sel} close={() => setSearchId(null)} /> : null}
      </Sheet>
    </Screen>
  );
}

/** `.li` – tile or photo, title, area · when, then the price and the type tag on one line, red heart right. */
function SavedRow({ listing: l, onRemove }: { listing: Listing; onRemove: () => void }) {
  const open = isOpenListing(l.status);
  const tag = open ? (isOffer(l) ? t.kinds.offer : t.kinds.need) : isTakenListing(l.status) ? t.taken : t.unavailable;
  const price = homePrice(l);
  return (
    <ListingRow
      title={l.title}
      meta={homeMeta(l)}
      icon={categoryArtId(l.category.slug)}
      photoUri={l.images[0]?.url}
      saved
      onToggleSave={onRemove}
      saveLabel={t.removeA11y(l.title)}
      accessibilityLabel={t.rowA11y(l.title, tag.toLowerCase(), price)}
      onPress={() => safePush(`/oppdrag/${l.id}`)}
      tag={
        <View style={styles.pl}>
          <Text style={styles.plPrice}>{price}</Text>
          <StatusTag label={tag} tone={open ? (isOffer(l) ? 'offer' : 'need') : 'plain'} />
        </View>
      }
    />
  );
}

const queryOf = (s: SavedSearchRecord) => s.filter.query?.trim() || s.name;

/** «Trenger hjelp · Lillehammer + nabokommuner · Nyeste først» – what the saved search filters on. */
function filtersOf(s: SavedSearchRecord): string {
  const f = s.filter;
  const out: string[] = [];
  if (f.type) out.push(f.type === 'SERVICE_OFFER' ? t.kinds.offer : t.kinds.need);
  const slugs = f.categorySlugs?.length ? f.categorySlugs : f.categorySlug && f.categorySlug !== 'alle' ? [f.categorySlug] : [];
  for (const slug of slugs) out.push(categoryBySlug(slug).label);
  const m = f.municipalities ?? [];
  if (m.length === 1) out.push(m[0]);
  else if (m.length > 1) out.push(t.neighbours(m[0]));
  if (typeof f.maxDistanceKm === 'number') out.push(t.distance(f.maxDistanceKm));
  if (f.verifiedOnly) out.push(t.verifiedOnly);
  if (s.sort === 'NEWEST') out.push(t.newest);
  if (s.sort === 'PRICE') out.push(t.cheapest);
  if (s.sort === 'DISTANCE') out.push(t.nearest);
  return out.join(' · ');
}

/** New matches since the search was last run (or saved). */
function useFreshHits(s: SavedSearchRecord) {
  const [{ data }] = useQueries({
    queries: [{ queryKey: listingKeys.list(s.filter, s.sort), queryFn: () => apiClient.listListings({ filter: s.filter, sort: s.sort }) }],
  });
  const since = s.lastRunAt ?? s.createdAt;
  return (data ?? []).filter((l) => l.createdAt > since).length;
}

function useRunSearch() {
  const markRun = useMarkSavedSearchRun();
  return (s: SavedSearchRecord) => {
    markRun.mutate(s.id);
    safePush(savedToHref(s));
  };
}

/** `.li` – search tile, «query», the filters, «N nye treff» (bold when there are any) and a «…» button. */
function SearchRow({ search: s, onMore }: { search: SavedSearchRecord; onMore: () => void }) {
  const fresh = useFreshHits(s);
  const run = useRunSearch();
  const q = queryOf(s);
  const filters = filtersOf(s);
  return (
    <ListingRow
      title={`«${q}»`}
      meta={filters || undefined}
      icon="search"
      accessibilityLabel={t.runA11y(q)}
      onPress={() => run(s)}
      onMore={onMore}
      moreLabel={t.searchMore(q)}
      tag={<Text style={[styles.hits, !fresh && styles.hitsNone]}>{t.hits(fresh, !!s.alert)}</Text>}
    />
  );
}

/** The «…» sheet of a saved search: the alert switch, «Slett søket» and «Kjør søket». */
function SearchSheetBody({ search: s, close }: { search: SavedSearchRecord; close: () => void }) {
  const remove = useRemoveSavedSearch();
  const add = useAddSavedSearch();
  const setAlert = useSetSavedSearchAlert();
  const run = useRunSearch();
  // optimistic switch, falls back to the stored value if saving fails
  const [local, setLocal] = useState<boolean | null>(null);
  const on = local ?? !!s.alert;
  const meta = [filtersOf(s), t.savedOn(dayMonth(s.createdAt))].filter(Boolean).join(' · ');

  const toggle = (next: boolean) => {
    haptics.light();
    setLocal(next);
    setAlert.mutate(
      { id: s.id, alert: next },
      {
        onSuccess: () => toast.success(next ? t.alertOn : t.alertOff, { icon: next ? 'bell' : 'x', bottom: TOAST_BOTTOM }),
        onError: () => {
          setLocal(null);
          toast.error(nb.toast.genericError, { bottom: TOAST_BOTTOM });
        },
      },
    );
  };
  const del = () => {
    close();
    haptics.light();
    remove.mutate(s.id);
    toast.success(t.deleted, {
      icon: 'trash',
      bottom: TOAST_BOTTOM,
      action: { label: t.undo, onPress: () => add.mutate({ name: s.name, filter: s.filter, sort: s.sort, alert: s.alert }) },
    });
  };

  return (
    <View>
      <Text style={[text.tSmall, styles.sqMeta]}>{meta}</Text>
      <View style={styles.sqGroup}>
        <ListRow icon="bell" title={t.alertRow} chevron={false} right={<Toggle value={on} onValueChange={toggle} accessibilityLabel={t.alertRow} />} />
        <View style={styles.hair} />
        <ListRow icon="trash" title={t.deleteSearch} danger chevron={false} onPress={del} />
      </View>
      <Button
        label={t.run}
        variant="ink"
        style={styles.mt18}
        onPress={() => {
          close();
          run(s);
        }}
      />
    </View>
  );
}

/** A helper I follow: avatar with the Vipps tick, name, rating and jobs, and «Følger» to stop following. */
function FollowedRow({ profileId }: { profileId: string }) {
  const { data: p } = useProfile(profileId);
  const toggleFollow = useToggleFollow();
  const name = p?.displayName ?? '…';
  const rating = p?.rating?.count ? p.rating.average.toFixed(1).replace('.', ',') : null;
  const unfollow = () => {
    haptics.light();
    toggleFollow.mutate(profileId);
    toast.success(t.unfollowed(name.split(' ')[0]), {
      icon: 'users',
      bottom: TOAST_BOTTOM,
      action: { label: t.undo, onPress: () => toggleFollow.mutate(profileId) },
    });
  };
  return (
    <View style={styles.fRow}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={name}
        onPress={() => safePush(`/profil/${profileId}`)}
        style={({ pressed }) => [styles.fMain, pressed && styles.pressed]}
      >
        <Avatar uri={p?.avatarUrl} initials={p?.initials ?? '?'} seed={profileId} size={48} verified />
        <View style={styles.flex}>
          <Text style={styles.fName} numberOfLines={1}>
            {name}
          </Text>
          <View style={styles.fMeta}>
            {rating ? <Icon name="star" size={14} color={colors.ink} filled /> : null}
            <Text style={text.meta} numberOfLines={1}>
              {t.helperMeta(rating, p?.completedTasks ?? 0)}
            </Text>
          </View>
        </View>
      </Pressable>
      <Button label={t.following} variant="fill" size="sm" block={false} accessibilityLabel={t.unfollowA11y(name)} onPress={unfollow} style={styles.fBtn} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  mt4: { marginTop: 4 },
  mt18: { marginTop: 18 },
  mt22: { marginTop: 22 },
  bottom: { height: 80 },
  state: { paddingTop: 8 },
  intro: { marginTop: 18, marginBottom: 12 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, minHeight: 44 },
  more: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  moreText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  opts: { gap: 8 },
  pl: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 2 },
  plPrice: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18.2, color: colors.ink },
  hits: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18.2, color: colors.ink, marginTop: 2 },
  hitsNone: { fontFamily: fonts.body, fontSize: 13.5, color: colors.mute },
  sqMeta: { marginTop: -8, marginBottom: 14 },
  // `.group` with an inset 1 px line instead of the shadow (inside a white sheet)
  sqGroup: { borderRadius: radius.l, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  hair: { height: 1, backgroundColor: colors.line2 },
  fRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, paddingRight: 16 },
  fMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  fName: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20.8, letterSpacing: -0.16, color: colors.ink },
  fMeta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  fBtn: { flexShrink: 0 },
  pressed: { backgroundColor: colors.fill },
});

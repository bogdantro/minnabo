/**
 * Lagrede (design/final-2027/source/Ny-Lagrede.html): four tabs – Oppføringer · Innlegg · Søk · Hjelpere – each
 * as wide as its label, scrolling sideways when they don't fit. The counts use the very same sources as Meg's
 * «Lagrede» tile (saved listing ids, saved notice ids, saved searches, followed helpers), so the numbers match.
 * Every removal acts at once with «Angre» in the toast. The one-line intro hides when a list is empty (the empty
 * state explains it), and the payment note shows only on «Oppføringer».
 */
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueries } from '@tanstack/react-query';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';
import type { Listing, NoticeboardPost } from '@/domain/types';
import type { SavedSearchRecord } from '@/api/ApiClient';
import { savedToHref } from '@/domain/search';
import { apiClient } from '@/api/client';
import {
  listingKeys,
  useAddSavedSearch,
  useFollowedProfileIds,
  useMarkSavedSearchRun,
  useNoticeboard,
  useProfile,
  useRemoveSavedSearch,
  useSavedListingIds,
  useSavedNoticeIds,
  useSavedSearches,
  useSetSavedSearchAlert,
  useToggleFollow,
  useToggleSavedListing,
  useToggleSavedNotice,
} from '@/api/queries';
import { categoryArtId, categoryBySlug } from '@/domain/categories';
import { isOpenListing, isTakenListing } from '@/domain/editing';
import { isOffer } from '@/domain/offer';
import nb from '@/i18n/nb';
import { shortDate } from '@/lib/datetime';
import { midLine } from '@/lib/midLine';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { homePrice } from '@/components/oppdrag/HomeParts';
import { ratingText, shortName } from '@/components/oppdrag/Home27';
import { eventTypeOf, noticeLook } from '@/components/community/noticeKinds';
import { postKindLabel } from '@/components/noticeboard/PostCard';
import { LrRow } from '@/components/meg/MegRows';
import { colors, meaningIcons, radius, screenPadding, sizes, text } from '@/theme/theme';
import {
  Avatar,
  Button,
  Chip,
  EmptyState,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  OptionRow,
  PaymentNote,
  RowGroupSkeleton,
  Screen,
  Sheet,
  SubHeader,
  Tabs,
  Toggle,
  type IconName,
} from '@/components/ui';

const t = nb.xMeg.saved;

type Tab = 'jobs' | 'posts' | 'search' | 'helpers';
type Kind = 'alle' | 'need' | 'offer';
const TABS: Tab[] = ['jobs', 'posts', 'search', 'helpers'];
const KINDS: Kind[] = ['alle', 'need', 'offer'];
/** No sticky footer here: toasts sit low (design `bottom: 30px`). */
const TOAST_BOTTOM = 30;

export function SavedScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('jobs');
  const [kind, setKind] = useState<Kind>('alle');
  const [searchId, setSearchId] = useState<string | null>(null);

  // the four sources Meg's «Lagrede» tile adds up (change log §3)
  const idsQ = useSavedListingIds();
  const noticeIdsQ = useSavedNoticeIds();
  const searchesQ = useSavedSearches();
  const followedQ = useFollowedProfileIds();
  const savedIds = idsQ.data ?? [];
  const noticeIds = noticeIdsQ.data ?? [];
  const searches = searchesQ.data ?? [];
  const followedIds = followedQ.data ?? [];

  const listingQueries = useQueries({
    queries: savedIds.map((id) => ({ queryKey: listingKeys.detail(id), queryFn: () => apiClient.getListing(id), retry: false })),
  });
  const listings = listingQueries.map((q) => q.data).filter((l): l is Listing => !!l);
  const listLoading = idsQ.isLoading || (listingQueries.some((q) => q.isLoading) && !listings.length);
  const shownJobs = listings.filter((l) => kind === 'alle' || (kind === 'offer') === isOffer(l));

  // saved posts: the oppslag I can see, in the order I saved them
  const boardQ = useNoticeboard();
  const byId = new Map((boardQ.data ?? []).map((p) => [p.id, p]));
  const posts = noticeIds.map((id) => byId.get(id)).filter((p): p is NoticeboardPost => !!p);
  const postsLoading = noticeIdsQ.isLoading || (noticeIds.length > 0 && boardQ.isLoading);

  const counts: Record<Tab, number> = { jobs: savedIds.length, posts: noticeIds.length, search: searches.length, helpers: followedIds.length };
  const back = () => (router.canGoBack() ? router.back() : router.replace('/meg'));
  const sel = searches.find((s) => s.id === searchId);

  return (
    <Screen scroll header={<SubHeader title={t.title} onBack={back} />}>
      <Tabs
        scrollable
        small
        value={tab}
        onChange={setTab}
        tabs={TABS.map((v) => ({ value: v, label: t.tabs[v], count: counts[v] || undefined }))}
      />

      {tab === 'jobs' ? (
        <>
          {/* `.xfl` – the type filter */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow} contentContainerStyle={styles.filters} accessibilityLabel={t.kindGroup}>
            {KINDS.map((k) => (
              <Chip key={k} label={t.kinds[k]} size="sm" selected={kind === k} onPress={() => setKind(k)} testID={`saved-kind-${k}`} />
            ))}
          </ScrollView>
          {idsQ.isError ? (
            <ErrorState onRetry={() => void idsQ.refetch()} />
          ) : listLoading ? (
            <Loading />
          ) : shownJobs.length ? (
            <FadeUp>
              {shownJobs.map((l) => (
                <Animated.View key={l.id} exiting={FadeOut.duration(300)} layout={LinearTransition.duration(300)}>
                  <SavedJobRow listing={l} />
                </Animated.View>
              ))}
            </FadeUp>
          ) : (
            <EmptyState
              icon={meaningIcons.savedListing}
              title={kind === 'alle' ? t.empty.jobsAll : t.empty.jobsKind}
              body={t.empty.jobs}
              actionLabel={t.explore}
              onAction={() => safePush('/oppdrag-liste')}
            />
          )}
          <PaymentNote style={styles.note} />
        </>
      ) : tab === 'posts' ? (
        noticeIdsQ.isError || boardQ.isError ? (
          <ErrorState
            onRetry={() => {
              void noticeIdsQ.refetch();
              void boardQ.refetch();
            }}
          />
        ) : postsLoading ? (
          <Loading />
        ) : posts.length ? (
          <>
            <Text style={[text.meta, styles.intro]}>{t.intro.posts}</Text>
            <FadeUp>
              {posts.map((p) => (
                <Animated.View key={p.id} exiting={FadeOut.duration(300)} layout={LinearTransition.duration(300)}>
                  <SavedPostRow post={p} />
                </Animated.View>
              ))}
            </FadeUp>
          </>
        ) : (
          <EmptyState icon={meaningIcons.savedPost} title={t.empty.postsTitle} body={t.empty.posts} actionLabel={t.goFelles} onAction={() => safePush('/fellesskap')} />
        )
      ) : tab === 'search' ? (
        searchesQ.isError ? (
          <ErrorState onRetry={() => void searchesQ.refetch()} />
        ) : searchesQ.isLoading ? (
          <Loading />
        ) : searches.length ? (
          <>
            <Text style={[text.meta, styles.intro]}>{t.intro.search}</Text>
            <FadeUp>
              {searches.map((s) => (
                <Animated.View key={s.id} exiting={FadeOut.duration(300)} layout={LinearTransition.duration(300)}>
                  <SearchRow search={s} onMore={() => setSearchId(s.id)} />
                </Animated.View>
              ))}
            </FadeUp>
          </>
        ) : (
          <EmptyState icon="search" title={t.empty.searchTitle} body={t.empty.search} actionLabel={t.explore} onAction={() => safePush('/oppdrag-liste')} />
        )
      ) : followedQ.isError ? (
        <ErrorState onRetry={() => void followedQ.refetch()} />
      ) : followedQ.isLoading ? (
        <Loading />
      ) : followedIds.length ? (
        <>
          <Text style={[text.meta, styles.intro]}>{t.intro.helpers}</Text>
          <FadeUp>
            {followedIds.map((id) => (
              <FollowedRow key={id} profileId={id} />
            ))}
          </FadeUp>
        </>
      ) : (
        <EmptyState icon="users" title={t.empty.helpersTitle} body={t.empty.helpers} actionLabel={t.explore} onAction={() => safePush('/')} />
      )}

      <View style={styles.bottom} />

      <Sheet visible={!!sel} onClose={() => setSearchId(null)} kind="menu" title={sel ? queryOf(sel) : ''}>
        {sel ? <SearchSheetBody search={sel} close={() => setSearchId(null)} /> : null}
      </Sheet>
    </Screen>
  );
}

function Loading() {
  return (
    <View style={styles.skel}>
      <RowGroupSkeleton count={3} />
    </View>
  );
}

// ------------------------------------------------------------------
// Oppføringer
// ------------------------------------------------------------------

/** `.xlr` – photo, title, «area · when» (or «helper · area»), the price in bold and the type, red heart right. */
function SavedJobRow({ listing: l }: { listing: Listing }) {
  const toggleSaved = useToggleSavedListing();
  const open = isOpenListing(l.status);
  const offer = isOffer(l);
  const kindLabel = offer ? t.kinds.offer : t.kinds.need;
  const place = l.location.place || l.location.municipality;
  const when = l.task?.scheduledText;
  const sub = offer ? `${shortName(l.owner.displayName)} · ${place}` : when ? `${place} · ${when.charAt(0).toLowerCase()}${when.slice(1)}` : place;
  // the listing's own price, the same words as on Hjem and the oppdrag (round 14: one price per job)
  const price = open ? homePrice(l) : isTakenListing(l.status) ? t.taken : t.unavailable;
  const remove = () => {
    haptics.light();
    toggleSaved.mutate(l.id);
    toast.success(t.removed, { icon: meaningIcons.savedListing, bottom: TOAST_BOTTOM, action: { label: t.undo, onPress: () => toggleSaved.mutate(l.id) } });
  };
  return (
    <LrRow
      title={l.title}
      sub={sub}
      icon={categoryArtId(l.category.slug)}
      photoUri={l.images[0]?.url}
      off={!open}
      accessibilityLabel={t.rowA11y(l.title, sub, price, kindLabel)}
      onPress={() => safePush(`/oppdrag/${l.id}`)}
      status={
        <View style={styles.priceRow}>
          <Text style={text.lgPrice} numberOfLines={1}>
            {price}
          </Text>
          <Text style={[text.lgKind, styles.shrink]} numberOfLines={1}>{`· ${kindLabel}`}</Text>
        </View>
      }
      right={
        <IconButton
          icon="heart"
          iconFilled
          iconColor={colors.heart}
          variant="flat"
          accessibilityLabel={t.removeA11y(l.title)}
          onPress={remove}
        />
      }
    />
  );
}

// ------------------------------------------------------------------
// Innlegg (saved posts)
// ------------------------------------------------------------------

/** Event → the arrangement page; a loan → that neighbour's things on Utlån; anything else → the oppslag. */
function postHref(p: NoticeboardPost): string {
  if (eventTypeOf(p)) return `/arrangement/${p.id}`;
  if (p.kind === 'TOOL_LEND') return `/utlan?profil=${p.authorProfileId}`;
  return `/oppslagstavle?oppslag=${p.id}`;
}

function postLook(p: NoticeboardPost): { icon: IconName; type: string } {
  if (eventTypeOf(p)) return { icon: 'party', type: t.postEvent };
  if (p.kind === 'TOOL_LEND') return { icon: meaningIcons.lend, type: t.postLend };
  return { icon: noticeLook(p).icon, type: postKindLabel(p) };
}

/** `.lg-ss` – type icon, title, «{type} · {forfatter} · {sted/dato}», a filled bookmark that removes it. */
function SavedPostRow({ post: p }: { post: NoticeboardPost }) {
  const toggle = useToggleSavedNotice();
  const author = useProfile(p.authorProfileId).data?.displayName ?? '';
  const look = postLook(p);
  const place = p.place || p.municipality;
  const last = eventTypeOf(p) && p.eventAt ? shortDate(p.eventAt).toLocaleLowerCase('nb-NO') : p.kind !== 'TOOL_LEND' && p.replies ? t.replies(p.replies) : place;
  const sub = [look.type, author, last].filter(Boolean).join(' · ');
  const remove = () => {
    haptics.light();
    toggle.mutate(p.id);
    toast.success(t.removed, { icon: meaningIcons.savedPost, bottom: TOAST_BOTTOM, action: { label: t.undo, onPress: () => toggle.mutate(p.id) } });
  };
  return (
    <SsRow
      icon={look.icon}
      title={p.title}
      sub={sub}
      onPress={() => safePush(postHref(p))}
      right={
        <IconButton
          icon={meaningIcons.savedPost}
          iconFilled
          iconColor={colors.ink}
          variant="flat"
          accessibilityLabel={t.removeA11y(p.title)}
          onPress={remove}
        />
      }
    />
  );
}

/** `.lg-ss` – a 44 pt warm icon tile, title and a quiet line, one button right; a hairline under it. */
function SsRow({
  icon,
  title,
  sub,
  extra,
  onPress,
  a11y,
  right,
}: {
  icon: IconName;
  title: string;
  sub: string;
  extra?: ReactNode;
  onPress: () => void;
  a11y?: string;
  right: ReactNode;
}) {
  return (
    <View style={styles.ss}>
      <Pressable accessibilityRole="link" accessibilityLabel={a11y ?? `${title}, ${sub}`} onPress={onPress} style={({ pressed }) => [styles.ssMain, pressed && styles.pressed]}>
        <View style={styles.ssIc}>
          <Icon name={icon} size={20} color={colors.ink} />
        </View>
        <View style={styles.flex}>
          <Text style={text.lrTitle} numberOfLines={2}>
            {title}
          </Text>
          <Text style={[text.lgSub, styles.mt2]}>{sub}</Text>
          {extra}
        </View>
      </Pressable>
      {right}
    </View>
  );
}

// ------------------------------------------------------------------
// Søk
// ------------------------------------------------------------------

const queryOf = (s: SavedSearchRecord) => s.filter.query?.trim() || s.name;

/** «Trenger hjelp · Nabokommuner · Nyeste først» – what the saved search filters on. */
function filtersOf(s: SavedSearchRecord): string {
  const f = s.filter;
  const out: string[] = [];
  // our own filter words are lower case after a «·» («Lillehammer · bare min kommune»); category names stay as they are
  const word = (s: string) => (out.length ? midLine(s) : s);
  if (f.type) out.push(f.type === 'SERVICE_OFFER' ? t.kinds.offer : t.kinds.need);
  const slugs = f.categorySlugs?.length ? f.categorySlugs : f.categorySlug && f.categorySlug !== 'alle' ? [f.categorySlug] : [];
  for (const slug of slugs) out.push(categoryBySlug(slug).label);
  const m = f.municipalities ?? [];
  if (m.length === 1) out.push(m[0]);
  else if (m.length > 1) out.push(word(t.neighbours));
  if (typeof f.maxDistanceKm === 'number') out.push(word(t.distance(f.maxDistanceKm)));
  if (f.verifiedOnly) out.push(word(t.verifiedOnly));
  if (s.sort === 'NEWEST') out.push(word(t.newest));
  if (s.sort === 'PRICE') out.push(word(t.cheapest));
  if (s.sort === 'DISTANCE') out.push(word(t.nearest));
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

/** `.lg-ss` – search tile, the word, the filters and the alert state, a lime «N nye treff» pill, a ⋯ button. */
function SearchRow({ search: s, onMore }: { search: SavedSearchRecord; onMore: () => void }) {
  const fresh = useFreshHits(s);
  const run = useRunSearch();
  const q = queryOf(s);
  const sub = [filtersOf(s), t.alertState(!!s.alert)].filter(Boolean).join(' · ');
  return (
    <SsRow
      icon="search"
      title={q}
      sub={sub.charAt(0).toUpperCase() + sub.slice(1)}
      a11y={t.runA11y(q)}
      onPress={() => run(s)}
      extra={
        fresh ? (
          <View style={styles.newPill}>
            <Text style={text.lgNew} numberOfLines={1}>
              {t.hits(fresh)}
            </Text>
          </View>
        ) : null
      }
      right={<IconButton icon="more" variant="flat" accessibilityLabel={t.searchMore(q)} onPress={onMore} />}
    />
  );
}

/** The ⋯ sheet of a saved search: «Kjør søket», the alert switch, «Slett søket» (acts at once, with «Angre»). */
function SearchSheetBody({ search: s, close }: { search: SavedSearchRecord; close: () => void }) {
  const remove = useRemoveSavedSearch();
  const add = useAddSavedSearch();
  const setAlert = useSetSavedSearchAlert();
  const run = useRunSearch();
  // optimistic switch, falls back to the stored value if saving fails
  const [local, setLocal] = useState<boolean | null>(null);
  const on = local ?? !!s.alert;

  const toggle = (next: boolean) => {
    haptics.light();
    setLocal(next);
    setAlert.mutate(
      { id: s.id, alert: next },
      {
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
      <OptionRow
        icon="search"
        title={t.run}
        onPress={() => {
          close();
          run(s);
        }}
      />
      <OptionRow
        icon="bell"
        title={t.alertRow}
        sub={on ? t.alertOn : t.alertOff}
        onPress={() => toggle(!on)}
        right={<Toggle value={on} onValueChange={toggle} accessibilityLabel={t.alertRow} />}
      />
      <OptionRow icon="trash" title={t.deleteSearch} danger last onPress={del} />
    </View>
  );
}

// ------------------------------------------------------------------
// Hjelpere
// ------------------------------------------------------------------

/** «Snømåking og hage» – the first two things the helper says they can do. */
function skillsOf(slugs: string[] | undefined): string {
  const labels = (slugs ?? []).slice(0, 2).map((s) => categoryBySlug(s).label);
  return labels.map((l, i) => (i ? l.toLowerCase() : l)).join(' og ');
}

/**
 * `.lg-h` – a helper I follow: photo, name, «what they help with · area» and «★ 4,9 · 23 jobber», with «Følger» to
 * stop following. Everything comes from the person's own profile record, the same numbers as on Profil (§3).
 */
function FollowedRow({ profileId }: { profileId: string }) {
  const { data: p } = useProfile(profileId);
  const toggleFollow = useToggleFollow();
  const name = p?.displayName ?? '…';
  const rating = p ? ratingText(p) : null;
  const place = p ? p.location.place || p.location.municipality : '';
  const sub = [skillsOf(p?.categorySlugs), place].filter(Boolean).join(' · ');
  const facts = p ? (rating || p.completedTasks ? t.helperFacts(rating, p.completedTasks ?? 0) : t.newHelper) : '';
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
    <View style={styles.h}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={[name, sub, facts].filter(Boolean).join(', ')}
        onPress={() => safePush(`/profil/${profileId}`)}
        style={({ pressed }) => [styles.hMain, pressed && styles.pressed]}
      >
        <Avatar uri={p?.avatarUrl} initials={p?.initials ?? '?'} seed={profileId} size={sizes.lgHelperAv} />
        <View style={styles.flex}>
          <Text style={text.lrTitle} numberOfLines={1}>
            {name}
          </Text>
          {sub ? <Text style={[text.lgSub, styles.mt2]}>{sub}</Text> : null}
          {facts ? (
            <View style={styles.rate}>
              {rating ? <Icon name="star" size={13} color={colors.ink} /> : null}
              <Text style={text.lgRate} numberOfLines={1}>
                {facts}
              </Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      <Button label={t.following} variant="outline" size="sm" block={false} accessibilityLabel={t.unfollowA11y(name)} onPress={unfollow} style={styles.centerSelf} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  // Button block={false} sits at the top of its row; the design centres it (.lg-h align-items:center)
  centerSelf: { alignSelf: 'center' },
  mt2: { marginTop: 2 },
  pressed: { opacity: 0.7 },
  // a sideways row must not grow: next to a flex:1 empty state RN-web stretched the chips tall
  filterRow: { flexGrow: 0, flexShrink: 0 },
  filters: { gap: 8, paddingHorizontal: screenPadding, paddingTop: 14, paddingBottom: 4, alignItems: 'center' },
  skel: { paddingHorizontal: screenPadding, paddingTop: 14 },
  // `.xsm` intro, `margin:14px 20px 4px`
  intro: { marginTop: 14, marginBottom: 4, marginHorizontal: screenPadding },
  note: { marginTop: 16, marginHorizontal: screenPadding },
  bottom: { height: 60 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  // `.lg-ss{padding:14px 8px 14px 20px;box-shadow:0 1px 0 line2}`
  ss: { flexDirection: 'row', alignItems: 'center', paddingRight: 8, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  ssMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingLeft: screenPadding },
  ssIc: {
    width: sizes.lgSearchIcon,
    height: sizes.lgSearchIcon,
    borderRadius: radius.lr,
    backgroundColor: colors.warm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newPill: { alignSelf: 'flex-start', marginTop: 5, minHeight: 22, paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: colors.lime, justifyContent: 'center' },
  // `.lg-h{padding:12px 8px 12px 20px;gap:12px}` – the «Følger» button sits right, 20 from the edge
  h: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: screenPadding },
  hMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: screenPadding },
  rate: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
});

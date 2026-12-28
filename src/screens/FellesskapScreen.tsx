import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import type { Donation, NoticeboardPost } from '@/domain/types';
import { formatPrice, nok } from '@/domain/price';
import { quarterLabel } from '@/lib/datetime';
import { isEnabled } from '@/config/featureFlags';
import { upcomingEvents } from '@/components/community/EventsCalendar';
import { NeighbourOffers, SupportCard, WeatherAlertCard, YouthCorner } from '@/components/community/FellesTop';
import { HovedpartnerCard } from '@/components/community/PartnerCards';
import { PartnerTile } from '@/components/community/PartnerTile';
import { usePartnerImpressions } from '@/components/community/usePartnerImpressions';
import { PostCard, photosOf } from '@/components/noticeboard/PostCard';
import { CommentsSheet, ComposeSheet, type Compose } from '@/components/noticeboard/NoticeSheets';
import { PostMenuSheet } from '@/screens/NoticeboardScreen';
import { LendItemForm, LendItemFormById } from '@/components/lend/LendItemForm';
import { ImageViewer } from '@/components/ImageViewer';
import { ShareEventSheet } from '@/components/ShareCards';
import {
  useAppSettings,
  useDeleteNoticeboardPost,
  useDonations,
  useMyNabolag,
  useNoticeboard,
  usePartners,
  useSavedNoticeIds,
  useToggleNoticeLike,
  useToggleSavedNotice,
  useUpdateNoticeboardPost,
} from '@/api/queries';
import { useCommunitySummary } from '@/api/communityQueries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { confirm } from '@/lib/confirm';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { shareNotice } from '@/lib/share';
import { toast } from '@/lib/toast';
import { useTabReselect } from '@/lib/tabReselect';
import { colors, fonts, radius, screenPadding, shadow, text } from '@/theme/theme';
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  OptionCard,
  RowSkeleton,
  Screen,
  SectionHeader,
  Sheet,
  SubHeader,
  TextLink,
  pullRefreshControl,
  usePullRefresh,
  type IconName,
} from '@/components/ui';

/** «Oppslag, 4 nye»: oppslag from the last week count as new. */
const NEW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** The feed shows four posts, then «Vis flere» shows this many before «Åpne oppslagstavla». */
const FEED_FIRST = 4;
const FEED_MORE = 10;
/** The rail card is narrower than the screen, so the next one peeks in (`.pt-hc` 300 px). */
const RAIL_CARD = 300;
/** «Helter og støttespillere»: this many logos in the stack and names in the line. */
const STACK = 3;
const NAMED = 2;

type Shortcut = { key: string; label: string; icon: IconName; path: string; badge?: number };

/**
 * Fellesskap (2027): the area button («Lillehammer ⌄» – Hele kommunen or one of my nabolag), search and varsler,
 * a rail of shortcuts, «Del noe med naboene», a farevarsel, Lokale partnere, the newest oppslag as a feed, and
 * «Støtte til lag» / «Denne uka». Youth get the same page under /fellesskap-ung, with their own header.
 */
export function FellesskapScreen() {
  const pull = usePullRefresh();
  // tap «Fellesskap» again: back to the top
  const scrollRef = useRef<ScrollView>(null);
  useTabReselect('fellesskap', () => scrollRef.current?.scrollTo({ y: 0, animated: true }));
  const router = useRouter();
  const me = useCurrentUser();
  const { municipality, municipalities, ready } = useLocationScope();
  const kommune = me.municipality || municipality || '';
  const t = nb.felles27.home;
  const partnersQuery = usePartners();
  const partners = useMemo(() => partnersQuery.data ?? [], [partnersQuery.data]);
  const settings = useAppSettings();
  const donations = useDonations().data ?? [];
  const posts = useNoticeboard();
  const summary = useCommunitySummary(kommune).data;
  const myNabolag = useMyNabolag(!!me.id).data ?? [];
  const [openedAt] = useState(() => Date.now());

  // one of my nabolag only (0108), chosen in «Vis innlegg fra»
  const [onlyNabolag, setOnlyNabolag] = useState<string | null>(null);
  const only = myNabolag.find((n) => n.id === onlyNabolag);
  const areaName = only ? only.place : kommune;
  const [sheet, setSheet] = useState<'area' | 'support' | 'week' | null>(null);
  const [story, setStory] = useState<Donation | null>(null);

  // Partners are managed on the website: fresh every time the tab is opened (and live through
  // PlatformRealtime while it is open).
  const refetchPartners = partnersQuery.refetch;
  useFocusEffect(
    useCallback(() => {
      void refetchPartners();
    }, [refetchPartners]),
  );
  const main = partners.filter((p) => p.featured).slice(0, settings.maxHovedpartnere);
  // lokale helter and støttespillere in my kommune (no kommune = «Hele Innlandet»); wait for the profile
  const local = ready ? partners.filter((p) => !p.featured && (!municipalities.length || !p.municipality || municipalities.includes(p.municipality))) : [];
  const heroesFirst = [...local.filter((p) => p.localHero), ...local.filter((p) => !p.localHero)];
  const { cardRef, check } = usePartnerImpressions(kommune, `${partners.length}|${ready}`);
  const given = donations.reduce((sum, d) => sum + d.amountKr, 0);

  // ---------------------------------------------------------------- feed
  const scoped = useMemo(
    () =>
      (posts.data ?? []).filter(
        (p) => (!municipalities.length || municipalities.includes(p.municipality)) && (!onlyNabolag || p.neighbourhoodId === onlyNabolag),
      ),
    [posts.data, municipalities, onlyNabolag],
  );
  // «Skjul fra feeden» only hides it here, for this visit; it stays on Oppslagstavla
  const [hidden, setHidden] = useState<string[]>([]);
  const byNewest = useMemo(
    () => scoped.filter((p) => !hidden.includes(p.id)).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    [scoped, hidden],
  );
  const newPosts = scoped.filter((p) => Date.parse(p.createdAt) >= openedAt - NEW_WINDOW_MS).length;
  const [more, setMore] = useState(false);
  const feed = byNewest.slice(0, more ? FEED_MORE : FEED_FIRST);

  const savedIds = useSavedNoticeIds().data ?? [];
  const toggleSaved = useToggleSavedNotice();
  const toggleLike = useToggleNoticeLike();
  const update = useUpdateNoticeboardPost();
  const del = useDeleteNoticeboardPost();
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<NoticeboardPost | null>(null);
  const [editing, setEditing] = useState<NoticeboardPost | null>(null);
  const [compose, setCompose] = useState<Compose | null>(null);
  const [composeKey, setComposeKey] = useState(0);
  const [lendForm, setLendForm] = useState<{ title?: string } | null>(null);
  const [lendEditId, setLendEditId] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ post: NoticeboardPost; index: number } | null>(null);
  const [shareEvent, setShareEvent] = useState<NoticeboardPost | null>(null);
  const author = { id: me.id, name: me.displayName, initials: me.initials, avatarUrl: me.avatarUrl };
  const openCompose = () => {
    setComposeKey((n) => n + 1);
    setCompose({});
  };
  const closeMenu = (then: () => void) => {
    setMenuFor(null);
    then();
  };
  const toggleDone = (post: NoticeboardPost) =>
    update.mutate(
      { id: post.id, patch: { done: !post.doneAt } },
      {
        onSuccess: () => toast.success(post.doneAt ? nb.noticeboard.reopened : nb.noticeboard.markedDone, { icon: post.doneAt ? 'undo' : 'check', bottom: 100 }),
        onError: () => toast.error(nb.toast.genericError, { bottom: 100 }),
      },
    );
  const remove = async (id: string) => {
    const b = nb.felles27.board;
    const ok = await confirm({ title: b.removeTitle, message: b.removeBody, destructive: true, confirmLabel: b.removeOk });
    if (ok) del.mutate(id, { onSuccess: () => toast.success(nb.noticeboard.deleted, { bottom: 100 }) });
  };
  const save = (id: string) => {
    const was = savedIds.includes(id);
    toggleSaved.mutate(id, {
      onSuccess: () => toast.success(was ? nb.noticeboard.unsaved : nb.noticeboard.saved, { icon: was ? 'x' : 'bookmark', bottom: 100 }),
      onError: () => toast.error(nb.toast.genericError, { bottom: 100 }),
    });
  };

  const shortcuts: Shortcut[] = [
    { key: 'notice', label: t.sc.notice, icon: 'pinned', path: '/oppslagstavle', badge: newPosts },
    { key: 'partners', label: t.sc.partners, icon: 'building', path: '/partnere' },
    { key: 'lend', label: t.sc.lend, icon: 'package', path: '/utlan' },
    { key: 'nabolag', label: t.sc.nabolag, icon: 'home', path: '/nabolag' },
    { key: 'orgs', label: t.sc.orgs, icon: 'award', path: '/foreninger' },
    { key: 'projects', label: t.sc.projects, icon: 'hand', path: '/prosjekter' },
    { key: 'photo', label: t.sc.photo, icon: 'camera', path: '/ukas-bilde' },
    // Sesongsjekk is a home-owner thing: not for youth
    ...(me.isYouth ? [] : [{ key: 'season', label: t.sc.season, icon: 'leaf' as IconName, path: '/sesongsjekk' }]),
    { key: 'buddies', label: t.sc.buddies, icon: 'smile', path: '/naboskap' },
  ];

  return (
    <Screen
      scroll
      spacer="nav"
      scrollRef={scrollRef}
      scrollProps={{ onScroll: check, scrollEventThrottle: 200, refreshControl: pullRefreshControl(pull) }}
      header={
        me.isYouth ? <SubHeader title={nb.youth.community} onBack={() => (router.canGoBack() ? router.back() : router.replace('/ung'))} /> : undefined
      }
    >
      <View style={[styles.top, me.isYouth && styles.topYouth]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.areaA11y(areaName)}
          onPress={() => setSheet('area')}
          hitSlop={6}
          style={({ pressed }) => [styles.area, pressed && styles.pressed]}
          testID="felles-area"
        >
          <Icon name="mappin" size={18} color={colors.ink} />
          <Text style={styles.areaText} numberOfLines={1}>
            {areaName}
          </Text>
          <Icon name="down" size={18} color={colors.ink} />
        </Pressable>
        <View style={styles.topBtns}>
          <IconButton icon="search" accessibilityLabel={t.searchA11y} onPress={() => safePush('/fellesskap-sok')} />
          {!me.isYouth ? <IconButton icon="bell" accessibilityLabel={nb.a11y.notifications} onPress={() => safePush('/varsler')} /> : null}
        </View>
      </View>
      <Text style={[text.h1, styles.h1]} accessibilityRole="header">
        {t.title}
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.railRow}
        contentContainerStyle={styles.rail}
        accessibilityLabel={t.shortcuts}
      >
        {shortcuts.map((s) => (
          <Pressable
            key={s.key}
            accessibilityRole="link"
            accessibilityLabel={s.badge ? t.scNew(s.label, s.badge) : s.label}
            onPress={() => safePush(s.path)}
            style={({ pressed }) => [styles.sc, pressed && styles.pressed]}
            testID={`felles-sc-${s.key}`}
          >
            <View style={[styles.scCircle, shadow.card]}>
              <Icon name={s.icon} size={22} color={colors.ink} />
            </View>
            <Text style={styles.scLabel} numberOfLines={1}>
              {s.label}
            </Text>
            {s.badge ? (
              <View style={styles.scBadge}>
                <Text style={styles.scBadgeText}>{s.badge}</Text>
              </View>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.compose}>
        <View style={[styles.composer, shadow.card]}>
          <Avatar initials={me.initials} uri={me.avatarUrl} seed={me.id} size={40} ring={false} />
          <Pressable accessibilityRole="button" onPress={openCompose} style={({ pressed }) => [styles.composerBtn, pressed && styles.pressed]}>
            <Text style={styles.composerText} numberOfLines={1}>
              {t.composer}
            </Text>
          </Pressable>
        </View>
        <WeatherAlertCard kommune={kommune} youth={me.isYouth} />
      </View>

      {me.isYouth ? <YouthCorner events={upcomingEvents(scoped, openedAt)} /> : null}

      {/* ---------------------------------------------------------------- partners */}
      <View style={styles.partners}>
        <SectionHeader title={nb.felles27.partners.title} actionLabel={t.seeAll} onAction={() => safePush('/partnere')} />
        <Text style={styles.partnersSub}>{t.partnersSub}</Text>
        {main.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cards}
            onScroll={check}
            scrollEventThrottle={200}
          >
            {main.map((p) => (
              <HovedpartnerCard key={p.id} ref={cardRef(p.id)} partner={p} width={RAIL_CARD} onLayout={check} />
            ))}
          </ScrollView>
        ) : null}
        {heroesFirst.length ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`${t.heroesRow}. ${t.heroesSub(heroesFirst.slice(0, NAMED).map((p) => p.name), Math.max(0, heroesFirst.length - NAMED))}`}
            onPress={() => safePush('/partnere')}
            style={({ pressed }) => [styles.heroes, shadow.card, pressed && styles.pressed]}
            testID="felles-heroes"
          >
            <View style={styles.stack}>
              {heroesFirst.slice(0, STACK).map((p, i) => (
                <PartnerTile key={p.id} partner={p} size={40} style={[styles.stackTile, i > 0 && styles.stackOver]} />
              ))}
            </View>
            <View style={styles.flex}>
              <Text style={styles.heroesTitle}>{t.heroesRow}</Text>
              <Text style={styles.heroesSub} numberOfLines={1}>
                {t.heroesSub(
                  heroesFirst.slice(0, NAMED).map((p) => p.name),
                  Math.max(0, heroesFirst.length - NAMED),
                )}
              </Text>
            </View>
            <Icon name="right" size={18} color={colors.mute} />
          </Pressable>
        ) : null}
      </View>

      {isEnabled('neighbourOffers') ? <NeighbourOffers partners={[...main, ...local]} /> : null}

      {/* ---------------------------------------------------------------- feed */}
      <View style={styles.feedSec}>
        <SectionHeader title={t.feedTitle} actionLabel={t.seeAll} onAction={() => safePush('/oppslagstavle')} />
        <View style={styles.feed}>
          {posts.isLoading ? (
            <>
              <RowSkeleton />
              <RowSkeleton />
            </>
          ) : posts.isError ? (
            <ErrorState onRetry={() => void posts.refetch()} />
          ) : feed.length ? (
            feed.map((p) => (
              <FadeUp key={p.id}>
                <PostCard
                  post={p}
                  now={openedAt}
                  fresh={false}
                  mine={p.authorProfileId === me.id}
                  meId={me.id}
                  replyWord="comment"
                  onLike={() => {
                    haptics.light();
                    toggleLike.mutate(p, { onError: () => toast.error(nb.toast.genericError, { bottom: 100 }) });
                  }}
                  onReply={() => setCommentsFor(p.id)}
                  onShare={() => (p.eventType ? setShareEvent(p) : void shareNotice(p.id, nb.noticeboard.shareText(p.title)))}
                  onMore={() => setMenuFor(p)}
                  onPhoto={(index) => setViewer({ post: p, index })}
                  onKeep={() => safePush(`/oppslagstavle?oppslag=${p.id}`)}
                  onClose={() => toggleDone(p)}
                />
              </FadeUp>
            ))
          ) : (
            <EmptyState icon="pinned" title={t.quietTitle(areaName)} body={t.quietSub} actionLabel={t.quietCta} onAction={openCompose} style={styles.empty} />
          )}
          {!more && byNewest.length > FEED_FIRST ? <Button label={t.showMore} variant="white" onPress={() => setMore(true)} /> : null}
          {more && feed.length ? <Button label={t.openBoard} iconRight="arrow" variant="white" onPress={() => safePush('/oppslagstavle')} /> : null}
        </View>
      </View>

      {/* ---------------------------------------------------------------- support and the week */}
      <View style={styles.moreSec}>
        <ListGroup>
          <ListRow
            icon="gift"
            title={t.supportRow}
            subtitle={given ? t.supportSub(formatPrice(nok(given))) : undefined}
            onPress={() => setSheet('support')}
            testID="felles-support"
          />
          <ListRow
            icon="chart"
            title={t.weekRow}
            subtitle={summary ? `${summary.weekJobs} ${nb.felles.week.heroTitle(summary.weekJobs)}` : undefined}
            onPress={() => setSheet('week')}
            testID="felles-week"
          />
        </ListGroup>
      </View>

      {/* ---------------------------------------------------------------- sheets */}
      <Sheet visible={sheet === 'area'} onClose={() => setSheet(null)} title={t.areaTitle} titleSize="h2">
        {myNabolag.length ? (
          <>
            <View style={styles.opts} accessibilityRole="radiogroup" accessibilityLabel={t.areaTitle}>
              {[{ id: null as string | null, label: t.areaAll(kommune), sub: t.areaAllSub }, ...myNabolag.map((n) => ({ id: n.id as string | null, label: t.areaNabolag(n.place), sub: t.members(n.memberCount) }))].map(
                (o) => (
                  <OptionCard key={o.id ?? 'all'} selected={onlyNabolag === o.id} onPress={() => setOnlyNabolag(o.id)} accessibilityLabel={`${o.label}, ${o.sub}`}>
                    {/* OptionCard lays children in a row; the name sits above its count as drawn */}
                    <View style={styles.optText}>
                      <Text style={text.rowTitle}>{o.label}</Text>
                      <Text style={[text.rowSub, styles.mute]}>{o.sub}</Text>
                    </View>
                  </OptionCard>
                ),
              )}
            </View>
            <TextLink
              label={t.changeNabolag}
              onPress={() => {
                setSheet(null);
                safePush('/nabolag');
              }}
              style={styles.mt6}
            />
          </>
        ) : (
          <ListGroup>
            <ListRow
              icon="home"
              title={t.joinNabolag}
              subtitle={t.joinNabolagSub}
              onPress={() => {
                setSheet(null);
                safePush('/nabolag');
              }}
            />
          </ListGroup>
        )}
        <Text style={styles.privacy}>{t.areaPrivacy}</Text>
        <Button label={t.areaShow} variant="ink" onPress={() => setSheet(null)} />
      </Sheet>

      <Sheet visible={sheet === 'support'} onClose={() => setSheet(null)} title={t.supportRow} titleSize="h2" scroll>
        <SupportCard kommune={kommune} bare />
        {donations.length ? (
          <>
            <Text style={styles.lbl}>{t.given}</Text>
            {donations.map((d) => (
              <ListRow
                key={d.id}
                title={d.recipient}
                subtitle={d.storyTitle ? `${quarterLabel(d.period)} · ${nb.felles.support.story}` : quarterLabel(d.period)}
                value={formatPrice(nok(d.amountKr))}
                chevron={false}
                onPress={
                  d.storyTitle
                    ? () => {
                        setSheet(null);
                        setStory(d);
                      }
                    : undefined
                }
              />
            ))}
          </>
        ) : null}
        <TextLink
          label={t.seeOrgs}
          onPress={() => {
            setSheet(null);
            safePush('/foreninger');
          }}
          style={styles.mt6}
        />
      </Sheet>

      <Sheet visible={!!story} onClose={() => setStory(null)} hideClose>
        {story ? (
          <>
            <Text style={[text.cap, styles.mute]}>{`${story.recipient} · ${formatPrice(nok(story.amountKr))}`}</Text>
            <Text style={[text.h2, styles.mt6]}>{story.storyTitle}</Text>
            {story.storyBody ? <Text style={[text.body, styles.ink2, styles.mt10]}>{story.storyBody}</Text> : null}
            <Button
              label={t.storyBack}
              variant="fill"
              onPress={() => {
                setStory(null);
                setSheet('support');
              }}
              style={styles.mt20}
            />
          </>
        ) : null}
      </Sheet>

      <Sheet visible={sheet === 'week'} onClose={() => setSheet(null)} hideClose>
        <Text style={[text.cap, styles.mute]}>{t.weekTitle(kommune)}</Text>
        <View style={styles.weekBig}>
          <Text style={styles.weekNum}>{summary?.weekJobs ?? 0}</Text>
          <Text style={[text.title, styles.flex]}>{nb.felles.week.heroTitle(summary?.weekJobs ?? 0)}</Text>
        </View>
        <View style={styles.stats}>
          {[
            [summary?.weekJobs ?? 0, nb.felles.week.jobs],
            [summary?.weekNotices ?? 0, nb.felles.week.notices],
            [summary?.weekEvents ?? 0, nb.felles.week.events],
          ].map(([n, label]) => (
            <View key={String(label)} style={styles.stat}>
              <Text style={styles.statNum}>{n}</Text>
              <Text style={styles.statLabel}>{label}</Text>
            </View>
          ))}
        </View>
        <Button label={t.weekOk} variant="ink" onPress={() => setSheet(null)} style={styles.mt22} />
      </Sheet>

      <ComposeSheet
        key={composeKey}
        visible={!!compose}
        kommune={kommune}
        place={me.place || kommune}
        me={author}
        startAudience={onlyNabolag ?? undefined}
        onClose={() => setCompose(null)}
        onLend={(title) => {
          setCompose(null);
          setLendForm({ title });
        }}
        onPublished={() => setCompose(null)}
      />
      <ComposeSheet
        key={editing?.id ?? 'edit'}
        visible={!!editing}
        editing={editing ?? undefined}
        kommune={kommune}
        place={me.place || kommune}
        me={author}
        onClose={() => setEditing(null)}
        onPublished={() => setEditing(null)}
      />
      {lendForm ? <LendItemForm userId={me.id} kommune={kommune} startTitle={lendForm.title} onClose={() => setLendForm(null)} /> : null}
      {lendEditId ? <LendItemFormById id={lendEditId} userId={me.id} onClose={() => setLendEditId(null)} /> : null}
      <CommentsSheet post={(posts.data ?? []).find((p) => p.id === commentsFor) ?? null} me={author} onClose={() => setCommentsFor(null)} />
      <PostMenuSheet
        post={menuFor}
        mine={menuFor?.authorProfileId === me.id}
        saved={!!menuFor && savedIds.includes(menuFor.id)}
        onClose={() => setMenuFor(null)}
        onEdit={(p) => closeMenu(() => (p.kind === 'TOOL_LEND' && p.lendItemId ? setLendEditId(p.lendItemId) : setEditing(p)))}
        onDone={(p) => closeMenu(() => toggleDone(p))}
        onRemove={(p) => closeMenu(() => void remove(p.id))}
        onSave={(p) => closeMenu(() => save(p.id))}
        onHide={(p) =>
          closeMenu(() => {
            setHidden((h) => [...h, p.id]);
            toast.success(nb.felles27.feed.hidden, { icon: 'eyeoff', bottom: 100 });
          })
        }
        onReport={(p) => closeMenu(() => safePush(`/rapporter?profil=${p.authorProfileId}`))}
      />
      {shareEvent ? <ShareEventSheet post={shareEvent} visible onClose={() => setShareEvent(null)} /> : null}
      <ImageViewer images={viewer ? photosOf(viewer.post) : []} index={viewer?.index ?? 0} caption={viewer?.post.title} onClose={() => setViewer(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  mute: { color: colors.mute },
  ink2: { color: colors.ink2 },
  mt6: { marginTop: 6 },
  mt10: { marginTop: 10 },
  mt20: { marginTop: 20 },
  mt22: { marginTop: 22 },
  top: { paddingTop: 12, paddingHorizontal: screenPadding, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  topYouth: { paddingTop: 0 },
  area: { flexShrink: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  areaText: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  topBtns: { flexDirection: 'row', gap: 8 },
  h1: { paddingHorizontal: screenPadding, marginTop: 14 },
  railRow: { marginTop: 20, flexGrow: 0 },
  rail: { gap: 6, paddingHorizontal: screenPadding, paddingVertical: 4 },
  sc: { width: 66, alignItems: 'center', gap: 8 },
  scCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  scLabel: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.ink, textAlign: 'center' },
  scBadge: {
    position: 'absolute',
    top: -2,
    left: 42,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },
  scBadgeText: { fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.white },
  compose: { paddingHorizontal: screenPadding, marginTop: 22, gap: 10 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.l, backgroundColor: colors.card },
  composerBtn: { flex: 1, minWidth: 0, height: 44, borderRadius: 22, backgroundColor: colors.fill, justifyContent: 'center', paddingHorizontal: 18 },
  composerText: { fontFamily: fonts.body, fontSize: 15, color: colors.mute },
  partners: { marginTop: 30 },
  partnersSub: { paddingHorizontal: screenPadding, marginBottom: 14, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.mute },
  optText: { flex: 1, minWidth: 0, gap: 2 },
  // each card keeps its own height: a card without an offer would otherwise stretch with an empty bottom half
  cards: { alignItems: 'flex-start', gap: 12, paddingHorizontal: screenPadding, paddingTop: 2, paddingBottom: 4 },
  heroes: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12, marginHorizontal: screenPadding, paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.card, backgroundColor: colors.card },
  stack: { flexDirection: 'row' },
  stackTile: { borderWidth: 2, borderColor: colors.card },
  stackOver: { marginLeft: -8 },
  heroesTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  heroesSub: { marginTop: 3, fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  feedSec: { marginTop: 30 },
  feed: { paddingHorizontal: screenPadding, gap: 12 },
  empty: { paddingVertical: 32, paddingHorizontal: 4 },
  moreSec: { paddingHorizontal: screenPadding, marginTop: 30 },
  opts: { gap: 8 },
  privacy: { ...text.cap, color: colors.mute, marginTop: 10, marginBottom: 18, marginHorizontal: 2 },
  lbl: { ...text.label, marginTop: 20, marginBottom: 4 },
  weekBig: { flexDirection: 'row', alignItems: 'baseline', gap: 12, marginTop: 8 },
  weekNum: { fontFamily: fonts.display, fontSize: 56, lineHeight: 58, letterSpacing: -1.7, color: colors.ink },
  stats: { flexDirection: 'row', gap: 10, marginTop: 22, paddingTop: 18, borderTopWidth: 1, borderTopColor: colors.line2 },
  stat: { flex: 1, minWidth: 0, gap: 4 },
  statNum: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, color: colors.ink },
  statLabel: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
});

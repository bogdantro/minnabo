/**
 * Fellesskap (final 2027, Ny-Fellesskap): «Fellesskap» with «{nabolag} nabolag · {n} naboer ⌄» under it (opens «Vis
 * innlegg fra»), search and varsler; a farevarsel from MET; the shortcut rail; Lokale partnere (hovedpartnere,
 * lokale helter, støttespillere); «Del noe med naboene»; «Nytt i nabolaget» as a feed; «Denne uka i {kommune}».
 * Youth get the same page under /fellesskap-ung with a back header (rule 5: they may see Fellesskap).
 */
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import type { NoticeboardPost } from '@/domain/types';
import { formatPrice, nok } from '@/domain/price';
import { upcomingEvents } from '@/components/community/EventsCalendar';
import { YouthCorner } from '@/components/community/FellesTop';
import { FellesPartners } from '@/components/community/FellesPartners';
import { FeedPost } from '@/components/community/FeedPost';
import { FeedComments } from '@/components/community/FeedComments';
import { FeedComposer, type ComposeType } from '@/components/community/FeedComposer';
import { FeedPostMenu } from '@/components/community/FeedPostMenu';
import { usePartnerImpressions } from '@/components/community/usePartnerImpressions';
import { photosOf } from '@/components/noticeboard/PostCard';
import { ComposeSheet } from '@/components/noticeboard/NoticeSheets';
import { LendItemFormById } from '@/components/lend/LendItemForm';
import { ImageViewer } from '@/components/ImageViewer';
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
  useUnreadNotificationCount,
  useUpdateNoticeboardPost,
} from '@/api/queries';
import { useCommunitySummary } from '@/api/communityQueries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { useLocalSet } from '@/lib/localSet';
import { useMetAlert } from '@/lib/metAlerts';
import { confirm } from '@/lib/confirm';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { shareNotice } from '@/lib/share';
import { toast } from '@/lib/toast';
import { useTabReselect } from '@/lib/tabReselect';
import { colors, fonts, radius, screenPadding, text } from '@/theme/theme';
import {
  Avatar,
  Button,
  ErrorState,
  Icon,
  IconButton,
  OptionRow,
  RowSkeleton,
  Screen,
  SectionHeader,
  Sheet,
  pullRefreshControl,
  usePullRefresh,
  type IconName,
} from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';
import { HomeTabBar } from '@/components/HomeTabBar';

const t = nb.xFelles;
/** «Oppslag, 4 nye»: oppslag from the last week count as new. */
const NEW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** The feed shows this many; the rest are on Oppslagstavla («Åpne oppslagstavla»). */
const FEED_MAX = 10;

type Shortcut = { key: keyof typeof t.sc; icon: IconName; path: string; badge?: number };
/** null = the first of my nabolag (or the whole kommune when I'm in none) */
type Scope = string | 'all' | null;

export function FellesskapScreen() {
  const pull = usePullRefresh();
  const scrollRef = useRef<ScrollView>(null);
  useTabReselect('fellesskap', () => scrollRef.current?.scrollTo({ y: 0, animated: true }));
  const me = useCurrentUser();
  const { municipality, municipalities, ready } = useLocationScope();
  const kommune = me.municipality || municipality || '';
  const posts = useNoticeboard();
  const myNabolag = useMyNabolag(!!me.id);
  const nabolagList = useMemo(() => myNabolag.data ?? [], [myNabolag.data]);
  const unread = useUnreadNotificationCount();
  const summary = useCommunitySummary(kommune).data;
  const donations = useDonations().data ?? [];
  const [openedAt] = useState(() => Date.now());

  // ---------------------------------------------------------------- «Vis innlegg fra»
  const [scope, setScope] = useState<Scope>(null);
  const [scopePick, setScopePick] = useState<Scope>(null);
  const [areaOpen, setAreaOpen] = useState(false);
  const current = scope === 'all' ? null : (nabolagList.find((n) => n.id === scope) ?? nabolagList[0] ?? null);
  // the header and the sheet read the members count from the same nabolag row (change log §3)
  const areaLabel = current ? t.areaLine(current.place, current.memberCount) : t.areaAll(kommune);
  const pickedId = scopePick === 'all' ? 'all' : ((nabolagList.find((n) => n.id === scopePick) ?? nabolagList[0])?.id ?? 'all');

  // ---------------------------------------------------------------- partners
  const partnersQuery = usePartners();
  const partners = useMemo(() => partnersQuery.data ?? [], [partnersQuery.data]);
  const settings = useAppSettings();
  // Partners are managed on the website: fresh every time the tab is opened.
  const refetchPartners = partnersQuery.refetch;
  useFocusEffect(
    useCallback(() => {
      void refetchPartners();
    }, [refetchPartners]),
  );
  const main = partners.filter((p) => p.featured).slice(0, settings.maxHovedpartnere);
  // lokale helter and støttespillere in my kommune (no kommune = «Hele Innlandet»); wait for the profile
  const local = ready ? partners.filter((p) => !p.featured && (!municipalities.length || !p.municipality || municipalities.includes(p.municipality))) : [];
  const { cardRef, check } = usePartnerImpressions(kommune, `${partners.length}|${ready}`);

  // ---------------------------------------------------------------- the farevarsel
  const alert = useMetAlert(kommune || undefined).data;
  const alertKey = alert ? `${alert.title}|${alert.until ?? ''}` : '';
  const [hiddenAlerts, hideAlert] = useLocalSet('minnabo.hiddenMetAlerts.v1', 20);
  const showAlert = !!alert && !hiddenAlerts.includes(alertKey);
  const [alertOpen, setAlertOpen] = useState(false);
  const level = alert ? nb.felles27.home.levels[alert.level] : '';
  const snow = !!alert && /snø/i.test(alert.title);

  // ---------------------------------------------------------------- the feed
  const [hidden, setHidden] = useState<string[]>([]);
  const inKommune = useMemo(
    () => (posts.data ?? []).filter((p) => !municipalities.length || municipalities.includes(p.municipality)),
    [posts.data, municipalities],
  );
  const currentId = current?.id ?? null;
  const feedAll = useMemo(
    () =>
      inKommune
        .filter((p) => !hidden.includes(p.id) && (!currentId || !p.neighbourhoodId || p.neighbourhoodId === currentId))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    [inKommune, hidden, currentId],
  );
  const feed = feedAll.slice(0, FEED_MAX);
  const newPosts = inKommune.filter((p) => Date.parse(p.createdAt) >= openedAt - NEW_WINDOW_MS).length;
  const audienceOf = (p: NoticeboardPost) => {
    const n = p.neighbourhoodId ? nabolagList.find((x) => x.id === p.neighbourhoodId) : undefined;
    return n ? t.areaNabolag(n.place) : p.neighbourhoodId ? t.areaNabolag(p.place) : t.wholeKommune;
  };

  const savedIds = useSavedNoticeIds().data ?? [];
  const toggleSaved = useToggleSavedNotice();
  const toggleLike = useToggleNoticeLike();
  const update = useUpdateNoticeboardPost();
  const del = useDeleteNoticeboardPost();
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeKey, setComposeKey] = useState(0);
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<NoticeboardPost | null>(null);
  const [editing, setEditing] = useState<NoticeboardPost | null>(null);
  const [lendEditId, setLendEditId] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ post: NoticeboardPost; index: number } | null>(null);
  const author = { id: me.id, name: me.displayName, initials: me.initials, avatarUrl: me.avatarUrl };
  const openComposer = () => {
    setComposeType(undefined);
    setComposeKey((n) => n + 1);
    setComposeOpen(true);
  };
  // «Til Fellesskap» on «Hva vil du legge ut?»: /fellesskap?skriv=post|ev|lend|velg&n=<nonce> opens the composer
  const params = useLocalSearchParams<{ skriv?: string; n?: string }>();
  const [composeType, setComposeType] = useState<ComposeType | undefined>(undefined);
  const [handledSkriv, setHandledSkriv] = useState('');
  const skriv = typeof params.skriv === 'string' ? params.skriv : '';
  const skrivKey = skriv ? `${skriv}:${params.n ?? ''}` : '';
  if (skrivKey && skrivKey !== handledSkriv) {
    setHandledSkriv(skrivKey);
    setComposeType(skriv === 'post' || skriv === 'ev' || skriv === 'lend' ? skriv : undefined);
    setComposeKey((n) => n + 1);
    setComposeOpen(true);
  }

  const save = (p: NoticeboardPost) => {
    const was = savedIds.includes(p.id);
    toggleSaved.mutate(p.id, {
      onSuccess: () =>
        was
          ? toast.success(t.unsaved, { icon: 'x' })
          : toast.success(t.saved, { icon: 'bookmark', action: { label: t.seeSaved, onPress: () => safePush('/lagrede') } }),
      onError: () => toast.error(nb.toast.genericError),
    });
  };
  const hide = (p: NoticeboardPost) => {
    setHidden((h) => [...h, p.id]);
    toast.success(t.hidden, { icon: 'eye', action: { label: t.undo, onPress: () => setHidden((h) => h.filter((id) => id !== p.id)) } });
  };
  const toggleDone = (p: NoticeboardPost) =>
    update.mutate(
      { id: p.id, patch: { done: !p.doneAt } },
      {
        onSuccess: () => toast.success(p.doneAt ? nb.noticeboard.reopened : nb.noticeboard.markedDone, { icon: p.doneAt ? 'undo' : 'check' }),
        onError: () => toast.error(nb.toast.genericError),
      },
    );
  const remove = async (p: NoticeboardPost) => {
    const b = nb.felles27.board;
    const ok = await confirm({ title: b.removeTitle, message: b.removeBody, destructive: true, confirmLabel: b.removeOk });
    if (ok) del.mutate(p.id, { onSuccess: () => toast.success(nb.noticeboard.deleted) });
  };

  const shortcuts: Shortcut[] = [
    { key: 'notice', icon: 'pinned', path: '/oppslagstavle', badge: newPosts },
    { key: 'partners', icon: 'building', path: '/partnere' },
    { key: 'lend', icon: 'repeat', path: '/utlan' },
    { key: 'nabolag', icon: 'pin', path: '/nabolag' },
    { key: 'orgs', icon: 'users', path: '/foreninger' },
    { key: 'projects', icon: 'heart', path: '/prosjekter' },
    { key: 'photo', icon: 'camera', path: '/ukas-bilde' },
    // Sesongsjekk is a home-owner thing: not for youth
    ...(me.isYouth ? [] : [{ key: 'season' as const, icon: 'sun' as IconName, path: '/sesongsjekk' }]),
    { key: 'buddies', icon: 'hand', path: '/naboskap' },
  ];
  const given = donations.reduce((sum, d) => sum + d.amountKr, 0);
  const weekJobs = summary?.weekJobs ?? 0;

  return (
    <Screen
      white
      scroll
      statusCover
      spacer="nav"
      scrollRef={scrollRef}
      scrollProps={{ onScroll: check, scrollEventThrottle: 200, refreshControl: pullRefreshControl(pull) }}
      // A youth reaches Fellesskap from the youth tab bar (on /fellesskap-ung, outside the adult tabs), so the page
      // draws that bar itself; an adult gets it from the tabs layout.
      footer={me.isYouth ? <HomeTabBar active="fellesskap" /> : undefined}
      testID="fellesskap"
    >
      {/* ---------------------------------------------------------------- the top */}
      <View style={styles.top}>
        <View style={styles.tl}>
          <Text style={text.h1} accessibilityRole="header">
            {t.title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.areaA11y(current ? t.areaNabolag(current.place) : t.wholeKommune.toLowerCase())}
            onPress={() => {
              setScopePick(scope);
              setAreaOpen(true);
            }}
            hitSlop={{ top: 10, bottom: 10 }}
            style={styles.area}
            testID="felles-area"
          >
            <Icon name="mappin" size={14} color={colors.mute} />
            <Text style={styles.areaText} numberOfLines={1}>
              {areaLabel}
            </Text>
            <Icon name="down" size={14} color={colors.mute} />
          </Pressable>
        </View>
        <View style={styles.topBtns}>
          <IconButton icon="search" accessibilityLabel={t.searchA11y} onPress={() => safePush('/fellesskap-sok')} />
          {!me.isYouth ? <IconButton icon="bell" dot={unread > 0} accessibilityLabel={t.bellA11y} onPress={() => safePush('/varsler')} /> : null}
        </View>
      </View>

      {showAlert && alert ? (
        <Pressable accessibilityRole="button" onPress={() => setAlertOpen(true)} style={({ pressed }) => [styles.alert, pressed && styles.pressed]} testID="met-alert">
          <View style={styles.alertIc}>
            <Icon name={snow ? 'snomaking' : 'alert'} size={18} color={colors.feAlertInk} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.alertT} numberOfLines={2}>
              {t.alertTitle(level, alert.title.toLowerCase())}
            </Text>
            {!me.isYouth ? <Text style={styles.alertS}>{t.alertHelp}</Text> : null}
          </View>
          <Icon name="right" size={16} color={colors.feAlertSub} />
        </Pressable>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scRow} contentContainerStyle={styles.sc} accessibilityLabel={t.shortcuts}>
        {shortcuts.map((s) => (
          <Pressable
            key={s.key}
            accessibilityRole="link"
            accessibilityLabel={s.badge ? t.scNew(t.sc[s.key], s.badge) : t.sc[s.key]}
            onPress={() => safePush(s.path)}
            style={({ pressed }) => [styles.scItem, pressed && styles.pressed]}
            testID={`felles-sc-${s.key}`}
          >
            <View style={styles.scIc}>
              <Icon name={s.icon} size={24} color={colors.ink} />
            </View>
            <Text style={styles.scLabel} numberOfLines={2}>
              {t.sc[s.key]}
            </Text>
            {s.badge ? (
              <View style={styles.nw}>
                <Text style={styles.nwText} maxFontSizeMultiplier={1.2}>
                  {s.badge}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>

      {me.isYouth ? <YouthCorner events={upcomingEvents(inKommune, openedAt)} /> : null}

      <FellesPartners
        main={main}
        heroes={local.filter((p) => p.localHero)}
        supporters={local.filter((p) => !p.localHero)}
        place={kommune}
        kommune={kommune}
        cardRef={cardRef}
        onSeen={check}
      />

      {/* ---------------------------------------------------------------- the feed */}
      <SectionHeader
        title={t.feedTitle}
        subtitle={current ? t.feedSubNabolag(kommune) : t.feedSubAll(kommune)}
        actionLabel={t.seeAll}
        onAction={() => safePush('/oppslagstavle')}
        style={styles.sec}
      />
      {/* «Del noe med naboene» sits under the heading's line, as the first thing in the feed (user, 2027-01-01) */}
      <View style={styles.compWrap}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.composerA11y} onPress={openComposer} style={({ pressed }) => [styles.comp, pressed && styles.pressed]} testID="felles-composer">
          <Avatar initials={me.initials} uri={me.avatarUrl} seed={me.id} size={36} ring={false} me />
          <Text style={styles.compText} numberOfLines={1}>
            {t.composer}
          </Text>
          <View style={styles.compPh}>
            <Icon name="image" size={18} color={colors.ink} />
          </View>
        </Pressable>
      </View>
      {posts.isLoading ? (
        <View style={styles.pad}>
          <RowSkeleton />
          <RowSkeleton />
          <RowSkeleton />
        </View>
      ) : posts.isError ? (
        <View style={styles.pad}>
          <ErrorState onRetry={() => void posts.refetch()} />
        </View>
      ) : feed.length ? (
        <>
          <View style={styles.feed}>
            {feed.map((p) => (
              <FeedPost
                key={p.id}
                post={p}
                now={openedAt}
                meId={me.id}
                youth={me.isYouth}
                audience={audienceOf(p)}
                onMore={() => setMenuFor(p)}
                onLike={() => {
                  haptics.light();
                  toggleLike.mutate(p, { onError: () => toast.error(nb.toast.genericError) });
                }}
                onComments={() => setCommentsFor(p.id)}
                onPhoto={(index) => setViewer({ post: p, index })}
              />
            ))}
          </View>
          <View style={styles.boardBtn}>
            <Button label={t.openBoard} variant="outline" onPress={() => safePush('/oppslagstavle')} testID="felles-open-board" />
          </View>
        </>
      ) : (
        <View style={styles.empty} testID="felles-empty">
          <View style={styles.emptyIc}>
            <Icon name="pinned" size={26} color={colors.ink2} />
          </View>
          <Text style={styles.emptyT}>{t.quietTitle(current?.place ?? kommune)}</Text>
          <Text style={styles.emptyS}>{t.quietSub}</Text>
          <View style={styles.mt8}>
            <Button label={t.quietCta} size="sm" block={false} align="center" onPress={openComposer} />
          </View>
        </View>
      )}

      {/* ---------------------------------------------------------------- the week */}
      <SectionHeader title={t.weekTitle(kommune)} style={styles.sec} />
      {weekJobs ? (
        <View style={styles.stats}>
          <Pressable accessibilityRole="link" accessibilityLabel={`${weekJobs} ${t.weekHelped}`} onPress={() => safePush('/aret-ditt')} style={[styles.stat, styles.statDk]} testID="felles-week">
            <Text style={[styles.statN, styles.statNDk]}>{weekJobs}</Text>
            <Text style={[styles.statS, styles.statSDk]}>{t.weekHelped}</Text>
          </Pressable>
          <Pressable accessibilityRole="link" accessibilityLabel={`${formatPrice(nok(given))} ${t.weekGiven}`} onPress={() => safePush('/foreninger')} style={styles.stat} testID="felles-given">
            <Text style={styles.statN} numberOfLines={1} adjustsFontSizeToFit>
              {formatPrice(nok(given))}
            </Text>
            <Text style={styles.statS}>{t.weekGiven}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.zero} testID="felles-week-zero">
          <Text style={styles.zeroT}>{t.weekZeroTitle}</Text>
          <Text style={styles.zeroS}>{t.weekZeroBody}</Text>
          <View style={styles.mt4}>
            <Button label={t.weekZeroCta} size="sm" block={false} onPress={() => safePush('/legg-ut')} />
          </View>
        </View>
      )}
      <View style={styles.end} />

      {/* ---------------------------------------------------------------- sheets */}
      <Sheet visible={areaOpen} onClose={() => setAreaOpen(false)} title={t.areaTitle} testID="felles-area-sheet">
        <View accessibilityRole="radiogroup" accessibilityLabel={t.areaTitle}>
          {nabolagList.map((n) => (
            <OptionRow
              key={n.id}
              icon="pin"
              title={t.areaNabolag(n.place)}
              sub={t.areaNabSub(n.memberCount)}
              selected={pickedId === n.id}
              onPress={() => setScopePick(n.id)}
              testID={`felles-scope-${n.id}`}
            />
          ))}
          <OptionRow icon="map" title={t.areaAll(kommune)} sub={t.areaAllSub} selected={pickedId === 'all'} onPress={() => setScopePick('all')} testID="felles-scope-all" />
        </View>
        <OptionRow
          icon="pin"
          title={nabolagList.length ? t.changeNabolag : t.joinNabolag}
          sub={nabolagList.length ? t.changeNabolagSub : t.joinNabolagSub}
          last
          onPress={() => {
            setAreaOpen(false);
            safePush('/nabolag');
          }}
        />
        <View style={styles.privacy}>
          <Icon name="lock" size={15} color={colors.mute} />
          <Text style={styles.privacyText}>{t.areaPrivacy}</Text>
        </View>
        <Button
          label={t.areaShow}
          onPress={() => {
            setScope(scopePick === null ? null : pickedId);
            setAreaOpen(false);
          }}
          testID="felles-area-apply"
        />
      </Sheet>

      <Sheet visible={alertOpen && !!alert} onClose={() => setAlertOpen(false)} kind="menu" testID="met-alert-sheet">
        {alert ? (
          <>
            <View style={styles.alertPill}>
              <Text style={styles.alertPillText}>{level}</Text>
            </View>
            <Text style={styles.alertH} {...HEADING_2}>
              {alert.title}
            </Text>
            {alert.description ? <Text style={styles.alertD}>{alert.description}</Text> : null}
            <Text style={styles.alertSrc}>{t.alertSource}</Text>
            {!me.isYouth ? (
              <Button
                label={t.alertPost}
                onPress={() => {
                  setAlertOpen(false);
                  safePush(snow ? '/legg-ut?kategori=snomaking' : '/legg-ut');
                }}
              />
            ) : null}
            <View style={styles.mt8}>
              <Button
                label={t.alertHide}
                variant="fill"
                onPress={() => {
                  setAlertOpen(false);
                  hideAlert(alertKey);
                  toast.success(t.alertHidden, { icon: 'eye' });
                }}
                testID="met-alert-hide"
              />
            </View>
          </>
        ) : null}
      </Sheet>

      <FeedComposer
        key={composeKey}
        visible={composeOpen}
        me={author}
        kommune={kommune}
        place={me.place || kommune}
        nabolag={current ? { id: current.id, place: current.place } : null}
        onClose={() => setComposeOpen(false)}
        initialType={composeType}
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
      {lendEditId ? <LendItemFormById id={lendEditId} userId={me.id} onClose={() => setLendEditId(null)} /> : null}
      <FeedComments post={(posts.data ?? []).find((p) => p.id === commentsFor) ?? null} me={author} onClose={() => setCommentsFor(null)} />
      <FeedPostMenu
        post={menuFor}
        mine={menuFor?.authorProfileId === me.id}
        saved={!!menuFor && savedIds.includes(menuFor.id)}
        onClose={() => setMenuFor(null)}
        onSave={save}
        onShare={(p) => void shareNotice(p.id, nb.noticeboard.shareText(p.title))}
        onHide={hide}
        onEdit={(p) => (p.kind === 'TOOL_LEND' && p.lendItemId ? setLendEditId(p.lendItemId) : setEditing(p))}
        onDone={toggleDone}
        onRemove={(p) => void remove(p)}
        onReported={(p) => setHidden((h) => [...h, p.id])}
      />
      <ImageViewer images={viewer ? photosOf(viewer.post) : []} index={viewer?.index ?? 0} caption={viewer?.post.title} onClose={() => setViewer(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  pad: { paddingHorizontal: screenPadding },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6, paddingHorizontal: screenPadding },
  tl: { flex: 1, minWidth: 0, marginRight: 12 },
  area: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, paddingVertical: 4, alignSelf: 'flex-start', maxWidth: '100%' },
  areaText: { flexShrink: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.mute },
  topBtns: { flexDirection: 'row', gap: 8 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, marginHorizontal: screenPadding, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.card, backgroundColor: colors.feAlertBg },
  alertIc: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.feAlertTile, alignItems: 'center', justifyContent: 'center' },
  alertT: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 18.1, color: colors.feAlertInk },
  alertS: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.feAlertSub },
  alertPill: { alignSelf: 'flex-start', minHeight: 24, paddingHorizontal: 10, borderRadius: 12, justifyContent: 'center', backgroundColor: colors.feAlertTile },
  alertPillText: { ...text.pill, color: colors.feAlertInk },
  alertH: { marginTop: 12, fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: colors.ink },
  alertD: { marginTop: 8, fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink2 },
  alertSrc: { marginTop: 8, marginBottom: 18, fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  scRow: { flexGrow: 0 },
  sc: { gap: 4, paddingTop: 20, paddingLeft: 14, paddingRight: 34 },
  scItem: { width: 76, alignItems: 'center', gap: 8 },
  scIc: { width: 58, height: 58, borderRadius: 18, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  scLabel: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.ink, textAlign: 'center' },
  nw: { position: 'absolute', top: -2, right: 8, minWidth: 20, minHeight: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  nwText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.white },
  compWrap: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 14 },
  comp: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: screenPadding, paddingVertical: 10, paddingLeft: 12, paddingRight: 10, borderRadius: 30, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  compText: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 15, color: colors.mute },
  compPh: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
  sec: { marginTop: 30 },
  feed: { borderTopWidth: 1, borderTopColor: colors.line },
  boardBtn: { paddingTop: 18, paddingHorizontal: screenPadding },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 32, paddingHorizontal: screenPadding },
  emptyIc: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyT: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 22, color: colors.ink, textAlign: 'center' },
  emptyS: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute, textAlign: 'center' },
  stats: { flexDirection: 'row', gap: 10, paddingHorizontal: screenPadding },
  stat: { flex: 1, minWidth: 0, gap: 6, padding: 18, borderRadius: radius.card, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  statDk: { backgroundColor: colors.ink, borderColor: colors.ink },
  statN: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, letterSpacing: -0.9, color: colors.ink },
  statNDk: { color: colors.lime },
  statS: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.2, color: colors.ink2 },
  statSDk: { color: colors.onInk75 },
  zero: { marginHorizontal: screenPadding, padding: 20, gap: 8, borderRadius: radius.card, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand, alignItems: 'flex-start' },
  zeroT: { fontFamily: fonts.display, fontSize: 18, lineHeight: 21.6, color: colors.ink },
  zeroS: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.ink2 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, marginBottom: 16 },
  privacyText: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  end: { height: 12 },
});

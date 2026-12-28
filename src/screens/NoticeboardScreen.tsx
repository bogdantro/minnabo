import { ShareEventSheet } from '@/components/ShareCards';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { FadeInUp, LinearTransition } from 'react-native-reanimated';
import { MoreMenuSheet } from '@/components/community/FellesTop';
import { serverMessage } from '@/lib/errors';
import { ImageViewer } from '@/components/ImageViewer';
import { PostCard, photosOf } from '@/components/noticeboard/PostCard';
import { CommentsSheet, ComposeSheet, HostPinRow, type Compose } from '@/components/noticeboard/NoticeSheets';
import type { NoticeboardPost } from '@/domain/types';
import nb from '@/i18n/nb';
import {
  useDeleteNoticeboardPost,
  useKeepNotice,
  useMyNabolag,
  useNoticeboard,
  useSavedNoticeIds,
  useToggleNoticeLike,
  useToggleSavedNotice,
  useUpdateNoticeboardPost,
} from '@/api/queries';
import { usePinNotice } from '@/api/communityQueries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { confirm } from '@/lib/confirm';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { shareNotice } from '@/lib/share';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, screenPadding, text } from '@/theme/theme';
import { LendItemForm, LendItemFormById } from '@/components/lend/LendItemForm';
import { NOTICE_TYPES, noticeType, type NoticeType } from '@/components/community/noticeKinds';
import {
  Button,
  Chip,
  EmptyState,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  Note,
  RowSkeleton,
  Screen,
  SearchField,
  Sheet,
  SubHeader,
} from '@/components/ui';

type Filter = 'ALL' | NoticeType;
// wait for the layout to settle before scrolling to an opened oppslag
const FOCUS_SCROLL_DELAY_MS = 300;
/** The board shows this many oppslag, then «Vis N til» (as drawn). */
const PAGE = 4;
const FRESH_MS = 2400;

/**
 * Oppslagstavla (2027): a search field, the kinds as chips and the neighbours' oppslag. «⋯» holds «Vis oppslag
 * fra» and «Mer i nabolaget» (the map, Utlån, Ukas bilde, lag, prosjekter …); the pen writes a new oppslag.
 */
export function NoticeboardScreen() {
  const router = useRouter();
  const me = useCurrentUser();
  const scope = useLocationScope();
  const kommune = me.municipality || scope.municipality || '';
  const { data, isLoading, isError, refetch } = useNoticeboard();
  const del = useDeleteNoticeboardPost();
  const savedIds = useSavedNoticeIds().data ?? [];
  const toggleSaved = useToggleSavedNotice();
  const toggleLike = useToggleNoticeLike();
  const update = useUpdateNoticeboardPost();
  const t = nb.felles27.board;
  // `nabolag`: «Skriv oppslag» on a nabolag page starts the sheet with that nabolag as the audience
  // `oppslag`: a link to one oppslag (search, a varsel, a shared link) shows it first, marked (2026-11-15);
  // `svar=1` (an answer to my oppslag) opens the answers under it as well
  const { oppslag, svar, ny, tittel, tekst, nabolag } = useLocalSearchParams<{
    oppslag?: string;
    svar?: string;
    ny?: string;
    tittel?: string;
    tekst?: string;
    nabolag?: string;
  }>();
  const focusId = typeof oppslag === 'string' && oppslag ? oppslag : null;
  const [commentsFor, setCommentsFor] = useState<string | null>(svar === '1' ? focusId : null);
  const [focusClosed, setFocusClosed] = useState<string | null>(null);
  // a new link while Oppslagstavla is already open (the same screen gets new params): follow it
  const linkKey = `${focusId ?? ''}|${svar ?? ''}`;
  const [seenLink, setSeenLink] = useState(linkKey);
  if (seenLink !== linkKey) {
    setSeenLink(linkKey);
    setFocusClosed(null);
    setCommentsFor(svar === '1' ? focusId : null);
  }
  // «Sett den?» on a savnet dyr opens the answers with a start written for you (0108)
  const [prefill, setPrefill] = useState('');
  const pin = usePinNotice();
  // an arrangement is shared as a picture (0108)
  const [shareEvent, setShareEvent] = useState<NoticeboardPost | null>(null);
  const [editing, setEditing] = useState<NoticeboardPost | null>(null);
  const [menuFor, setMenuFor] = useState<NoticeboardPost | null>(null);
  const [viewer, setViewer] = useState<{ post: NoticeboardPost; index: number } | null>(null);
  const keep = useKeepNotice();
  const keepNotice = (post: NoticeboardPost) =>
    keep.mutate(post.id, {
      onSuccess: () => {
        haptics.success();
        toast.success(nb.noticeboard.stillKept, { icon: 'check', bottom: 100 });
      },
      onError: () => toast.error(nb.toast.genericError, { bottom: 100 }),
    });
  // «Søk i oppslagene»: title, text and place, case and æøå as typed
  const [q, setQ] = useState('');
  const toggleDone = (post: NoticeboardPost) =>
    update.mutate(
      { id: post.id, patch: { done: !post.doneAt } },
      {
        onSuccess: () => toast.success(post.doneAt ? nb.noticeboard.reopened : nb.noticeboard.markedDone, { icon: post.doneAt ? 'undo' : 'check', bottom: 100 }),
        onError: () => toast.error(nb.toast.genericError, { bottom: 100 }),
      },
    );
  const save = (id: string) => {
    const was = savedIds.includes(id);
    toggleSaved.mutate(id, {
      onSuccess: () => toast.success(was ? nb.noticeboard.unsaved : nb.noticeboard.saved, { icon: was ? 'x' : 'bookmark', bottom: 100 }),
      onError: () => toast.error(nb.toast.genericError, { bottom: 100 }),
    });
  };
  const like = (post: NoticeboardPost) => {
    haptics.light();
    toggleLike.mutate(post, { onError: () => toast.error(nb.toast.genericError, { bottom: 100 }) });
  };

  const [filter, setFilter] = useState<Filter>('ALL');
  // «Vis N til»: back to one page whenever the kind or the search changes
  const [showAll, setShowAll] = useState(false);
  const pickFilter = (f: Filter) => {
    setFilter(f);
    setShowAll(false);
  };
  const myNabolag = useMyNabolag(!!me.id).data ?? [];
  const [mineOnly, setMineOnly] = useState(false);
  // «Del hjelper med naboene» on Publisert opens the sheet with the text written for you
  const [compose, setCompose] = useState<Compose | null>(ny === '1' ? {} : null);
  // a new key each time, so a quick action starts on its own type with a clean form
  const [composeKey, setComposeKey] = useState(0);
  // «Lån ut» is a thing on Utlån too (0107): it has its own form, the same one as on Utlån
  const [lendForm, setLendForm] = useState<{ title?: string } | null>(null);
  const [lendEditId, setLendEditId] = useState<string | null>(null);
  const openCompose = (start: Compose) => {
    if (start.type === 'TOOL_LEND') {
      setLendForm({});
      return;
    }
    setComposeKey((n) => n + 1);
    setCompose(start);
  };
  const [freshId, setFreshId] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [now] = useState(() => Date.now());
  const writing = !!compose || !!lendForm || !!editing;

  useEffect(() => {
    if (!freshId) return;
    const timer = setTimeout(() => setFreshId(null), FRESH_MS);
    return () => clearTimeout(timer);
  }, [freshId]);

  const scoped = (data ?? [])
    .filter((p) => !scope.municipalities.length || scope.municipalities.includes(p.municipality))
    .filter((p) => !mineOnly || !myNabolag.length || !!p.neighbourhoodId);
  const query = q.trim().toLocaleLowerCase('nb-NO');
  const matching = useMemo(
    () => (query ? scoped.filter((p) => [p.title, p.body, p.place].some((s) => s?.toLocaleLowerCase('nb-NO').includes(query))) : scoped),
    [scoped, query],
  );
  // a vert's pinned oppslag (0108) come first, newest pin at the top; then the newest oppslag
  const all = (filter === 'ALL' ? matching : matching.filter((p) => noticeType(p) === filter))
    .slice()
    .sort((a, b) => (b.pinnedAt ? Date.parse(b.pinnedAt) : 0) - (a.pinnedAt ? Date.parse(a.pinnedAt) : 0));
  // found among every oppslag, not only the filtered list: a link must never land on nothing
  const focusPost = focusId && focusClosed !== focusId ? (data ?? []).find((p) => p.id === focusId) : undefined;
  const list = focusPost ? all.filter((p) => p.id !== focusPost.id) : all;
  const feed = showAll || query ? list : list.slice(0, PAGE);
  const rest = list.length - feed.length;
  const scopeNote = mineOnly && myNabolag.length ? t.scopeNote : query && all.length ? t.hits(all.length) : '';
  // the opened oppslag sits under the search and the chips: scroll it into view, once per link
  const scrollRef = useRef<ScrollView>(null);
  const listY = useRef(0);
  const scrolledFor = useRef<string | null>(null);
  const onListLayout = (e: LayoutChangeEvent) => {
    listY.current = e.nativeEvent.layout.y;
  };
  const onFocusLayout = (e: LayoutChangeEvent) => {
    if (!focusPost || scrolledFor.current === focusPost.id) return;
    scrolledFor.current = focusPost.id;
    const focusY = e.nativeEvent.layout.y;
    // a child is measured before its parent, so the list's own place is known a moment later
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, listY.current + focusY - 12), animated: true }), FOCUS_SCROLL_DELAY_MS);
  };
  const author = { id: me.id, name: me.displayName, initials: me.initials, avatarUrl: me.avatarUrl };

  const card = (p: NoticeboardPost) => (
    <PostCard
      post={p}
      now={now}
      fresh={p.id === freshId}
      mine={p.authorProfileId === me.id}
      meId={me.id}
      onLike={() => like(p)}
      onReply={() => setCommentsFor(p.id)}
      onShare={() => (p.eventType ? setShareEvent(p) : void shareNotice(p.id, nb.noticeboard.shareText(p.title)))}
      onMore={() => setMenuFor(p)}
      onPhoto={(index) => setViewer({ post: p, index })}
      onKeep={() => keepNotice(p)}
      onClose={() => toggleDone(p)}
      onSeen={() => {
        setPrefill(nb.felles.topics.seenItPrefill);
        setCommentsFor(p.id);
      }}
    />
  );

  const back = () => (router.canGoBack() ? router.back() : router.replace(me.isYouth ? '/ung' : '/fellesskap'));
  const remove = async (id: string) => {
    const ok = await confirm({ title: t.removeTitle, message: t.removeBody, destructive: true, confirmLabel: t.removeOk });
    if (ok) del.mutate(id, { onSuccess: () => toast.success(nb.noticeboard.deleted, { bottom: 100 }) });
  };
  const closeMenu = (then: () => void) => {
    setMenuFor(null);
    then();
  };
  const kinds: Filter[] = ['ALL', ...NOTICE_TYPES];

  return (
    <>
      <Screen
        scroll
        scrollRef={scrollRef}
        spacer="none"
        header={
          <SubHeader
            title={t.title}
            subtitle={kommune || undefined}
            onBack={back}
            sideWidth={96}
            right={
              <View style={styles.headBtns}>
                <IconButton icon="more" variant="ghost" accessibilityLabel={t.moreA11y} onPress={() => setMoreOpen(true)} testID="tavle-more" />
                <IconButton icon="edit" accessibilityLabel={nb.noticeboard.newPost} onPress={() => openCompose({})} />
              </View>
            }
          />
        }
      >
        <FadeUp style={styles.search}>
          <SearchField
            value={q}
            onChangeText={(v) => {
              setQ(v);
              setShowAll(false);
            }}
            placeholder={nb.noticeboard.searchPh}
            accessibilityLabel={nb.noticeboard.searchA11y}
            onClear={() => setQ('')}
            clearLabel={nb.noticeboard.searchClear}
            testID="board-search"
          />
        </FadeUp>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          style={styles.chipsRow}
          accessibilityRole="radiogroup"
          accessibilityLabel={nb.noticeboard.kindLabel}
          // while a writing sheet is open its own type radios carry the same names; hide these from screen readers
          accessibilityElementsHidden={writing}
          importantForAccessibility={writing ? 'no-hide-descendants' : 'auto'}
        >
          {kinds.map((k) => (
            <Chip key={k} role="radio" selected={filter === k} label={k === 'ALL' ? nb.noticeboard.all : nb.noticeboard.kinds[k]} onPress={() => pickFilter(k)} />
          ))}
        </ScrollView>
        {scopeNote ? <Text style={styles.scopeNote}>{scopeNote}</Text> : null}

        <View style={styles.list} onLayout={onListLayout}>
          {isLoading ? (
            <>
              <RowSkeleton />
              <RowSkeleton />
            </>
          ) : isError ? (
            <ErrorState onRetry={() => void refetch()} />
          ) : null}
          {/* a link to an oppslag that is gone says so, instead of quietly showing the board */}
          {!isLoading && !isError && data && focusId && focusClosed !== focusId && !focusPost ? (
            <View testID="focused-gone">
              <Note icon="info">{nb.noticeboard.focusGone}</Note>
            </View>
          ) : null}
          {!isLoading && !isError && focusPost ? (
            <View onLayout={onFocusLayout}>
              <FadeUp style={styles.focus} testID="focused-oppslag">
                <View style={styles.focusHead}>
                  <Icon name="pinned" size={15} color={colors.ink} />
                  <Text style={[styles.focusLabel, styles.flex]}>{nb.noticeboard.focusLabel}</Text>
                  <Button label={nb.noticeboard.focusClose} variant="ghost" size="sm" block={false} onPress={() => setFocusClosed(focusPost.id)} />
                </View>
                <View style={styles.focusRing}>{card(focusPost)}</View>
              </FadeUp>
            </View>
          ) : null}
          {isLoading || isError ? null : feed.length ? (
            feed.map((p) => (
              <Animated.View key={p.id} entering={p.id === freshId ? FadeInUp.springify().damping(14) : undefined} layout={LinearTransition.duration(300)}>
                {card(p)}
              </Animated.View>
            ))
          ) : focusPost ? null : query ? (
            <EmptyState icon="search" title={t.searchNone(q.trim())} body={t.searchNoneSub} style={styles.empty}>
              <Button label={nb.noticeboard.searchClear} variant="white" size="sm" block={false} align="center" onPress={() => setQ('')} />
            </EmptyState>
          ) : (
            <EmptyState
              icon="pinned"
              title={t.emptyTitle}
              body={kommune ? t.emptySub(kommune) : undefined}
              actionLabel={t.write}
              onAction={() => openCompose({})}
              style={styles.empty}
            />
          )}
          {!isLoading && !isError && rest > 0 ? <Button label={t.showMore(rest)} variant="white" onPress={() => setShowAll(true)} /> : null}
        </View>
        <View style={styles.bottom} />
      </Screen>

      <ComposeSheet
        key={composeKey}
        visible={!!compose}
        startType={compose?.type}
        startPhoto={compose?.photo}
        startTitle={composeKey === 0 && typeof tittel === 'string' ? tittel : undefined}
        startBody={composeKey === 0 && typeof tekst === 'string' ? tekst : undefined}
        startAudience={composeKey === 0 && typeof nabolag === 'string' ? nabolag : undefined}
        kommune={kommune}
        place={me.place || kommune}
        me={author}
        onClose={() => setCompose(null)}
        onLend={(title) => {
          setCompose(null);
          setLendForm({ title });
        }}
        onPublished={(post) => {
          setCompose(null);
          if (filter !== 'ALL' && filter !== noticeType(post)) pickFilter('ALL');
          setFreshId(post.id);
        }}
      />
      {lendForm ? <LendItemForm userId={me.id} kommune={kommune} startTitle={lendForm.title} onClose={() => setLendForm(null)} /> : null}
      {lendEditId ? <LendItemFormById id={lendEditId} userId={me.id} onClose={() => setLendEditId(null)} /> : null}
      {/* the same sheet, prefilled, for the owner's "Rediger" */}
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
      <CommentsSheet
        post={(data ?? []).find((p) => p.id === commentsFor) ?? null}
        me={author}
        prefill={prefill}
        onClose={() => {
          setCommentsFor(null);
          setPrefill('');
        }}
      />
      <PostMenuSheet
        post={menuFor}
        mine={menuFor?.authorProfileId === me.id}
        saved={!!menuFor && savedIds.includes(menuFor.id)}
        onClose={() => setMenuFor(null)}
        onEdit={(p) => closeMenu(() => (p.kind === 'TOOL_LEND' && p.lendItemId ? setLendEditId(p.lendItemId) : setEditing(p)))}
        onDone={(p) => closeMenu(() => toggleDone(p))}
        onRemove={(p) => closeMenu(() => void remove(p.id))}
        onSave={(p) => closeMenu(() => save(p.id))}
        onReport={(p) => closeMenu(() => safePush(`/rapporter?profil=${p.authorProfileId}`))}
        onPin={(p, on) =>
          closeMenu(() =>
            pin.mutate(
              { noticeId: p.id, pin: on },
              {
                onSuccess: () => toast.success(on ? nb.felles.nabolag.pinnedToast : nb.felles.nabolag.unpinnedToast, { bottom: 100 }),
                onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: 100 }),
              },
            ),
          )
        }
      />
      <MoreMenuSheet
        visible={moreOpen}
        onClose={() => setMoreOpen(false)}
        youth={me.isYouth}
        kommune={kommune}
        mineOnly={mineOnly}
        onScope={myNabolag.length ? (mine) => {
          setMineOnly(mine);
          setShowAll(false);
        } : undefined}
      />
      {shareEvent ? <ShareEventSheet post={shareEvent} visible onClose={() => setShareEvent(null)} /> : null}
      <ImageViewer images={viewer ? photosOf(viewer.post) : []} index={viewer?.index ?? 0} caption={viewer?.post.title} onClose={() => setViewer(null)} />
    </>
  );
}

/**
 * «⋯» on one oppslag (2027): mine – Rediger, Marker som avsluttet / Åpne igjen, Fjern oppslaget;
 * someone else's – Lagre oppslaget / Fjern fra lagrede, Rapporter. A nabolag's vert can also pin it.
 */
export function PostMenuSheet({
  post,
  mine,
  saved,
  onClose,
  onEdit,
  onDone,
  onRemove,
  onSave,
  onReport,
  onPin,
  onHide,
}: {
  post: NoticeboardPost | null;
  mine: boolean;
  saved: boolean;
  onClose: () => void;
  onEdit: (p: NoticeboardPost) => void;
  onDone: (p: NoticeboardPost) => void;
  onRemove: (p: NoticeboardPost) => void;
  onSave: (p: NoticeboardPost) => void;
  onReport: (p: NoticeboardPost) => void;
  onPin?: (p: NoticeboardPost, on: boolean) => void;
  /** «Skjul fra feeden» – only in the Fellesskap feed */
  onHide?: (p: NoticeboardPost) => void;
}) {
  const t = nb.felles27.board;
  return (
    <Sheet visible={!!post} onClose={onClose} hideClose>
      {post ? (
        <>
          <Text style={styles.menuTitle} numberOfLines={1}>
            {post.title}
          </Text>
          <ListGroup>
            {mine ? (
              <>
                <ListRow icon="edit" title={t.menuEdit} chevron={false} onPress={() => onEdit(post)} />
                <ListRow
                  icon={post.doneAt ? 'undo' : 'check'}
                  title={post.doneAt ? nb.noticeboard.menuReopen : nb.noticeboard.menuDone}
                  chevron={false}
                  onPress={() => onDone(post)}
                />
                <ListRow icon="trash" danger title={nb.noticeboard.remove} chevron={false} onPress={() => onRemove(post)} />
              </>
            ) : (
              <>
                <ListRow icon="bookmark" title={saved ? t.unsave : t.save} chevron={false} onPress={() => onSave(post)} />
                {onHide ? <ListRow icon="eyeoff" title={nb.felles27.feed.hide} chevron={false} onPress={() => onHide(post)} /> : null}
                <ListRow icon="flag" danger title={t.report} chevron={false} onPress={() => onReport(post)} />
              </>
            )}
            {onPin ? <HostPinRow post={post} onPin={(on) => onPin(post, on)} /> : null}
          </ListGroup>
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headBtns: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end' },
  search: { paddingHorizontal: screenPadding, marginTop: 10 },
  chipsRow: { marginTop: 14, flexGrow: 0 },
  chips: { gap: 8, paddingHorizontal: screenPadding },
  scopeNote: { ...text.cap, color: colors.mute, paddingHorizontal: screenPadding, marginTop: 12 },
  list: { paddingHorizontal: screenPadding, marginTop: 18, gap: 12 },
  empty: { paddingVertical: 40, paddingHorizontal: 4 },
  focus: { gap: 8 },
  focusHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  focusLabel: { fontFamily: fonts.bodyBold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.ink },
  focusRing: { borderWidth: 2, borderColor: colors.ink, borderRadius: radius.card + 4, padding: 2 },
  menuTitle: { ...text.cap, color: colors.mute, textAlign: 'center', marginBottom: 12 },
  bottom: { height: 120 },
});

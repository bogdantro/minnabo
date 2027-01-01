import { ShareEventSheet } from '@/components/ShareCards';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInUp, LinearTransition } from 'react-native-reanimated';
import { serverMessage } from '@/lib/errors';
import { ImageViewer } from '@/components/ImageViewer';
import { HomeTabBar } from '@/components/HomeTabBar';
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
import { colors, fonts, screenPadding } from '@/theme/theme';
import { LendItemForm, LendItemFormById } from '@/components/lend/LendItemForm';
import { NOTICE_TYPES, noticeType, type NoticeType } from '@/components/community/noticeKinds';
import { Button, Chip, EmptyState, ErrorState, FadeUp, Icon, IconButton, Note, OptionRow, RowSkeleton, Screen, Sheet } from '@/components/ui';

type Filter = 'ALL' | NoticeType;
// wait for the layout to settle before scrolling to an opened oppslag
const FOCUS_SCROLL_DELAY_MS = 300;
/** The board shows this many oppslag, then «Vis N til» (Ny-Oppslagstavle: `n: 5`). */
const PAGE = 5;
const FRESH_MS = 2400;

/**
 * Oppslagstavla (final 2027, Ny-Oppslagstavle): back, «Oppslagstavla» with «Hele {kommune} ⌄» under it (opens «Vis
 * oppslag fra»), search (Søk i Fellesskap) and «+» (a new oppslag); the kinds as chips; the neighbours' oppslag as a
 * flat feed with «Vis N til» / «Vis færre». ⋯ on an oppslag: Lagre / Fjern fra lagrede, Skjul (with «Angre»), Del,
 * Rapporter; my own: Rediger, Marker som avsluttet, Del, Fjern.
 */
export function NoticeboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const scope = useLocationScope();
  const kommune = me.municipality || scope.municipality || '';
  const { data, isLoading, isError, refetch } = useNoticeboard();
  const del = useDeleteNoticeboardPost();
  const savedIds = useSavedNoticeIds().data ?? [];
  const toggleSaved = useToggleSavedNotice();
  const toggleLike = useToggleNoticeLike();
  const update = useUpdateNoticeboardPost();
  const t = nb.xFelles2.board;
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
  // «Sett den?» on a savnet dyr and «Det er min» open the answers with a start written for you (0108)
  const [prefill, setPrefill] = useState('');
  const pin = usePinNotice();
  // an arrangement is shared as a picture (0108)
  const [shareEvent, setShareEvent] = useState<NoticeboardPost | null>(null);
  const [editing, setEditing] = useState<NoticeboardPost | null>(null);
  const [menuFor, setMenuFor] = useState<NoticeboardPost | null>(null);
  const [viewer, setViewer] = useState<{ post: NoticeboardPost; index: number } | null>(null);
  // «Skjul dette oppslaget»: hidden here until the screen closes, «Angre» in the toast brings it back
  const [hidden, setHidden] = useState<string[]>([]);
  const keep = useKeepNotice();
  const keepNotice = (post: NoticeboardPost) =>
    keep.mutate(post.id, {
      onSuccess: () => {
        haptics.success();
        toast.success(nb.noticeboard.stillKept, { icon: 'check' });
      },
      onError: () => toast.error(nb.toast.genericError),
    });
  const toggleDone = (post: NoticeboardPost) =>
    update.mutate(
      { id: post.id, patch: { done: !post.doneAt } },
      {
        onSuccess: () => toast.success(post.doneAt ? nb.noticeboard.reopened : nb.noticeboard.markedDone, { icon: post.doneAt ? 'undo' : 'check' }),
        onError: () => toast.error(nb.toast.genericError),
      },
    );
  // one behaviour everywhere (change log «Saved posts»): «Lagret» + «Se lagrede», «Fjernet fra lagrede»
  const save = (id: string) => {
    const was = savedIds.includes(id);
    toggleSaved.mutate(id, {
      onSuccess: () =>
        was
          ? toast.success(t.unsaved, { icon: 'x' })
          : toast.success(t.saved, { icon: 'bookmark', action: { label: t.seeSaved, onPress: () => safePush('/lagrede') } }),
      onError: () => toast.error(nb.toast.genericError),
    });
  };
  const hide = (post: NoticeboardPost) => {
    setHidden((h) => [...h, post.id]);
    toast.success(t.hidden, { icon: 'eye', action: { label: t.undo, onPress: () => setHidden((h) => h.filter((id) => id !== post.id)) } });
  };
  const like = (post: NoticeboardPost) => {
    haptics.light();
    toggleLike.mutate(post, { onError: () => toast.error(nb.toast.genericError) });
  };

  const [filter, setFilter] = useState<Filter>('ALL');
  // «Vis N til» / «Vis færre»: back to one page whenever the kind or the scope changes
  const [showAll, setShowAll] = useState(false);
  const pickFilter = (f: Filter) => {
    setFilter(f);
    setShowAll(false);
  };
  // «Vis oppslag fra»: the whole kommune or one of my nabolag (the place and its members come from the same row)
  const myNabolag = (useMyNabolag(!!me.id).data ?? []).filter((n) => n.isMember);
  const [scopeId, setScopeId] = useState<string>('all');
  const [scopeOpen, setScopeOpen] = useState(false);
  const scopeNab = scopeId === 'all' ? null : (myNabolag.find((n) => n.id === scopeId) ?? null);
  const scopeLabel = scopeNab ? t.scopeNabolag(scopeNab.place) : t.scopeAll(kommune);
  // «Lagre» starts a clean form each time
  const [compose, setCompose] = useState<Compose | null>(ny === '1' ? {} : null);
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
  const [now] = useState(() => Date.now());
  const writing = !!compose || !!lendForm || !!editing;

  useEffect(() => {
    if (!freshId) return;
    const timer = setTimeout(() => setFreshId(null), FRESH_MS);
    return () => clearTimeout(timer);
  }, [freshId]);

  const scoped = (data ?? [])
    .filter((p) => !hidden.includes(p.id))
    .filter((p) => !scope.municipalities.length || scope.municipalities.includes(p.municipality))
    .filter((p) => !scopeNab || p.neighbourhoodId === scopeNab.id || p.place === scopeNab.place);
  // a vert's pinned oppslag (0108) come first, newest pin at the top; then the newest oppslag
  const all = (filter === 'ALL' ? scoped : scoped.filter((p) => noticeType(p) === filter))
    .slice()
    .sort((a, b) => (b.pinnedAt ? Date.parse(b.pinnedAt) : 0) - (a.pinnedAt ? Date.parse(a.pinnedAt) : 0));
  // found among every oppslag, not only the filtered list: a link must never land on nothing
  const focusPost = focusId && focusClosed !== focusId ? (data ?? []).find((p) => p.id === focusId) : undefined;
  const list = focusPost ? all.filter((p) => p.id !== focusPost.id) : all;
  const feed = showAll ? list : list.slice(0, PAGE);
  const canMore = list.length > PAGE;
  // the opened oppslag sits under the chips: scroll it into view, once per link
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
      onMore={() => setMenuFor(p)}
      onPhoto={(index) => setViewer({ post: p, index })}
      onKeep={() => keepNotice(p)}
      onClose={() => toggleDone(p)}
      onSeen={() => {
        setPrefill(nb.felles.topics.seenItPrefill);
        setCommentsFor(p.id);
      }}
      onItsMine={() => {
        setPrefill(t.itsMinePrefill);
        setCommentsFor(p.id);
      }}
    />
  );

  const back = () => (router.canGoBack() ? router.back() : router.replace(me.isYouth ? '/ung' : '/fellesskap'));
  const remove = async (id: string) => {
    const b = nb.felles27.board;
    const ok = await confirm({ title: b.removeTitle, message: b.removeBody, destructive: true, confirmLabel: b.removeOk });
    if (ok) del.mutate(id, { onSuccess: () => toast.success(nb.noticeboard.deleted) });
  };
  const share = (p: NoticeboardPost) => (p.eventType ? setShareEvent(p) : void shareNotice(p.id, nb.noticeboard.shareText(p.title)));
  const kinds: Filter[] = ['ALL', ...NOTICE_TYPES];
  const kindLabel = (k: Filter) => (k === 'ALL' ? nb.noticeboard.all : nb.noticeboard.kinds[k]);

  return (
    <>
      <Screen
        scroll
        white
        scrollRef={scrollRef}
        spacer="nav"
        header={
          <View style={[styles.hd, { paddingTop: insets.top + 4 }]}>
            <IconButton icon="left" variant="flat" accessibilityLabel={nb.common.back} onPress={back} testID="tavle-back" />
            <View style={styles.hdText}>
              <Text style={styles.h1} accessibilityRole="header" numberOfLines={1}>
                {t.title}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.scopeA11y(scopeLabel)}
                onPress={() => setScopeOpen(true)}
                hitSlop={{ top: 12, bottom: 12 }}
                style={styles.area}
                testID="tavle-scope"
              >
                <Icon name="mappin" size={13} color={colors.mute} />
                <Text style={styles.areaText} numberOfLines={1}>
                  {scopeLabel}
                </Text>
                <Icon name="down" size={13} color={colors.mute} />
              </Pressable>
            </View>
            <IconButton icon="search" variant="flat" accessibilityLabel={t.searchA11y} onPress={() => safePush('/fellesskap-sok')} testID="tavle-search" />
            <IconButton icon="plus" variant="flat" accessibilityLabel={t.newA11y} onPress={() => openCompose({})} testID="tavle-new" />
          </View>
        }
        footer={<HomeTabBar active="fellesskap" />}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          style={styles.chipsRow}
          accessibilityRole="radiogroup"
          accessibilityLabel={t.filterGroup}
          // while a writing sheet is open its own type radios carry the same names; hide these from screen readers
          accessibilityElementsHidden={writing}
          importantForAccessibility={writing ? 'no-hide-descendants' : 'auto'}
        >
          {kinds.map((k) => (
            <Chip key={k} role="radio" size="sm" selected={filter === k} label={kindLabel(k)} onPress={() => pickFilter(k)} style={styles.chip} testID={`tavle-kind-${k}`} />
          ))}
        </ScrollView>

        <View style={styles.list} onLayout={onListLayout}>
          {isLoading ? (
            <View style={styles.px}>
              <RowSkeleton />
              <RowSkeleton />
            </View>
          ) : isError ? (
            <ErrorState onRetry={() => void refetch()} />
          ) : null}
          {/* a link to an oppslag that is gone says so, instead of quietly showing the board */}
          {!isLoading && !isError && data && focusId && focusClosed !== focusId && !focusPost ? (
            <View testID="focused-gone" style={styles.focusPad}>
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
                {card(focusPost)}
              </FadeUp>
            </View>
          ) : null}
          {isLoading || isError ? null : feed.length ? (
            feed.map((p) => (
              <Animated.View key={p.id} entering={p.id === freshId ? FadeInUp.springify().damping(14) : undefined} layout={LinearTransition.duration(300)}>
                {card(p)}
              </Animated.View>
            ))
          ) : focusPost ? null : (
            <View testID="tavle-empty">
            <EmptyState
              icon="pinned"
              title={filter === 'ALL' ? t.emptyAll : t.emptyTitle(kindLabel(filter))}
              body={t.emptySub}
              actionLabel={t.emptyBtn}
              onAction={() => openCompose({})}
            />
            </View>
          )}
        </View>
        {!isLoading && !isError && canMore ? (
          <View style={styles.more}>
            <Button
              label={showAll ? t.fewer : t.more(list.length - PAGE)}
              variant="outline"
              onPress={() => setShowAll((v) => !v)}
              testID="tavle-more"
            />
          </View>
        ) : null}
      </Screen>

      <Sheet visible={scopeOpen} onClose={() => setScopeOpen(false)} title={t.scopeTitle} testID="tavle-scope-sheet">
        <View accessibilityRole="radiogroup" accessibilityLabel={t.scopeTitle}>
          <OptionRow
            icon="globe"
            title={t.scopeAll(kommune)}
            sub={t.scopeAllSub}
            selected={scopeId === 'all'}
            onPress={() => {
              setScopeId('all');
              setShowAll(false);
              setScopeOpen(false);
            }}
            testID="tavle-scope-all"
          />
          {myNabolag.map((n) => (
            <OptionRow
              key={n.id}
              icon="home"
              title={t.scopeNabolag(n.place)}
              sub={t.scopeNabolagSub}
              selected={scopeId === n.id}
              onPress={() => {
                setScopeId(n.id);
                setShowAll(false);
                setScopeOpen(false);
              }}
              testID={`tavle-scope-${n.id}`}
            />
          ))}
        </View>
        {/* not on the board: the map of oppslag lived in the old ⋯ «Mer i nabolaget» menu (docs/LEFT_OUT.md) */}
        <OptionRow
          icon="map"
          title={t.onMap}
          sub={t.onMapSub}
          last
          onPress={() => {
            setScopeOpen(false);
            safePush('/kart?mode=notice');
          }}
          testID="tavle-map"
        />
      </Sheet>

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
        onEdit={(p) => (p.kind === 'TOOL_LEND' && p.lendItemId ? setLendEditId(p.lendItemId) : setEditing(p))}
        onDone={toggleDone}
        onRemove={(p) => void remove(p.id)}
        onSave={(p) => save(p.id)}
        onHide={hide}
        onShare={share}
        onReport={(p) => safePush(`/rapporter?profil=${p.authorProfileId}`)}
        onPin={(p, on) =>
          pin.mutate(
            { noticeId: p.id, pin: on },
            {
              onSuccess: () => toast.success(on ? nb.felles.nabolag.pinnedToast : nb.felles.nabolag.unpinnedToast),
              onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
            },
          )
        }
      />
      {shareEvent ? <ShareEventSheet post={shareEvent} visible onClose={() => setShareEvent(null)} /> : null}
      <ImageViewer images={viewer ? photosOf(viewer.post) : []} index={viewer?.index ?? 0} caption={viewer?.post.title} onClose={() => setViewer(null)} />
    </>
  );
}

/**
 * «⋯» on one oppslag (final 2027, «Valg»): someone else's – Lagre / Fjern fra lagrede, Skjul dette oppslaget, Del,
 * Rapporter; mine – Rediger, Marker som avsluttet / Åpne igjen, Del, Fjern oppslaget. A nabolag's vert can also pin
 * it. A menu sheet: no ✕ (tap outside or pick).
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
  onShare,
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
  onHide?: (p: NoticeboardPost) => void;
  onShare?: (p: NoticeboardPost) => void;
}) {
  const t = nb.xFelles2.board;
  // the menu closes first, then the action runs (a confirm or a toast never sits under the sheet)
  const pick = (fn: (p: NoticeboardPost) => void) => () => {
    if (!post) return;
    const p = post;
    onClose();
    fn(p);
  };
  return (
    <Sheet visible={!!post} onClose={onClose} kind="menu" testID="tavle-menu">
      {post ? (
        mine ? (
          <>
            <OptionRow icon="edit" title={nb.felles27.board.menuEdit} onPress={pick(onEdit)} testID="tavle-menu-edit" />
            <OptionRow icon={post.doneAt ? 'undo' : 'check'} title={post.doneAt ? nb.noticeboard.menuReopen : nb.noticeboard.menuDone} onPress={pick(onDone)} />
            {onShare ? <OptionRow icon="share" title={t.share} onPress={pick(onShare)} /> : null}
            {onPin ? <HostPinRow post={post} onPin={(on) => pick((p) => onPin(p, on))()} /> : null}
            <OptionRow icon="trash" danger title={nb.noticeboard.remove} onPress={pick(onRemove)} last testID="tavle-menu-remove" />
          </>
        ) : (
          <>
            <OptionRow icon="bookmark" title={saved ? t.unsave : t.save} onPress={pick(onSave)} testID="tavle-menu-save" />
            {onHide ? <OptionRow icon="eye" title={t.hide} sub={t.hideSub} onPress={pick(onHide)} testID="tavle-menu-hide" /> : null}
            {onShare ? <OptionRow icon="share" title={t.share} onPress={pick(onShare)} /> : null}
            {onPin ? <HostPinRow post={post} onPin={(on) => pick((p) => onPin(p, on))()} /> : null}
            <OptionRow icon="flag" danger title={t.report} onPress={pick(onReport)} last testID="tavle-menu-report" />
          </>
        )
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  px: { paddingHorizontal: screenPadding },
  // `.ot-hd`
  hd: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingBottom: 12, backgroundColor: colors.white }, // room under «Hele Lillehammer» so posts don't scroll right up to it
  hdText: { flex: 1, minWidth: 0, paddingLeft: 4 },
  h1: { fontFamily: fonts.display, fontSize: 22, lineHeight: 25.3, letterSpacing: -0.44, color: colors.ink },
  area: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 3, alignSelf: 'flex-start', maxWidth: '100%' },
  areaText: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.mute },
  // `.xfl`
  chipsRow: { flexGrow: 0 },
  chip: { minHeight: 34 },
  chips: { gap: 8, paddingTop: 4, paddingBottom: 4, paddingHorizontal: screenPadding },
  list: { marginTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
  more: { paddingTop: 18, paddingHorizontal: screenPadding },
  focus: { gap: 0 },
  focusPad: { padding: screenPadding },
  focusHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: screenPadding, paddingTop: 12, backgroundColor: colors.limeTint },
  focusLabel: { fontFamily: fonts.bodyBold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.ink },

});

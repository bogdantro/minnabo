import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Conversation } from '@/domain/types';
import nb from '@/i18n/nb';
import { EmptyScene } from '@/components/ui/EmptyScene';
import {
  useArchiveConversation,
  useConversations,
  useMarkConversationsRead,
  useMinNaboMarkRead,
  useMinNaboThread,
  useMyAgreements,
  useReceivedProposals,
  useSentProposals,
  useToggleBlock,
} from '@/api/queries';
import { useConversationFlags, useEventChats, useInboxFlags, useMessageSearch, type EventChat } from '@/api/inboxQueries';
import { apiClient } from '@/api/client';
import { mutedConversations } from '@/lib/mutedConversations';
import { inboxLocal, useInboxLocal } from '@/lib/inboxLocal';
import { useChatDrafts } from '@/lib/chatDrafts';
import { useTypingChannel } from '@/api/realtime';
import { SwipeRow, type SwipeAction } from '@/components/SwipeRow';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { dayMonth, daysAgo, formatTime } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { useTabReselect } from '@/lib/tabReselect';
import { toast } from '@/lib/toast';
import { serverMessage } from '@/lib/errors';
import { formatPrice } from '@/domain/price';
import { categoryArtId } from '@/domain/categories';
import { scamSignals } from '@/domain/chatSafety';
import { EVENT_ICON, eventTypeOf } from '@/components/community/noticeKinds';
import { colors, fonts, motion, screenPadding, text } from '@/theme/theme';
import { NAV_OCCUPIED } from '@/components/BottomNav';
import { HitRow, MessageRow, type MessageRowProps } from '@/components/inbox/MessageRow';
import { BulkBar, MoreSheet, NewChatSheet, QuickReplySheet, RowMenuSheet, type FolderKey, type RowMenu } from '@/components/inbox/InboxExtras';
import { ChatScreen } from '@/screens/ChatScreen';
import { agendaFor, inFolder, isSnoozed, rowStatus, waitingOnMe, waitingOnThem, withinDays } from '@/domain/inboxModel';
import {
  Avatar,
  Chip,
  ChipRow,
  FadeUp,
  Icon,
  IconButton,
  LargeHeader,
  ListScreen,
  SearchField,
  Skeleton,
  StateView,
  pullRefreshControl,
  usePullRefresh,
} from '@/components/ui';

const t = nb.meld27.meldinger;

type MainFilter = 'alle' | 'uleste' | 'need' | 'offer' | 'group';
type Filter = MainFilter | 'arkiv' | FolderKey;
const MAIN: MainFilter[] = ['alle', 'uleste', 'need', 'offer', 'group'];
/** Faces in the row at the top. */
const MAX_FACES = 8;
/** Rows that listen for «skriver …» (one realtime channel each). */
const TYPING_ROWS = 8;
/** Side by side (list + chat) from this window width: tablets and the web. */
const TWO_PANES_FROM = 900;
const LIST_PANE_W = 400;
const SKELETONS = [1, 2, 3, 4, 5];
/** «Har bilder» / «Siste uke» / «Siste måned» while searching */
const REFINE = [
  { key: 'media', label: t.refineMedia },
  { key: 7, label: t.refineWeek },
  { key: 30, label: t.refineMonth },
] as const;

type Item =
  | { kind: 'official'; key: string; at: string }
  | { kind: 'conv'; key: string; c: Conversation; at: string }
  | { kind: 'group'; key: string; chat: EventChat; at: string };

/** today «09:27», yesterday «I går», this week «Ons», older «14. des» */
const timeOf = (iso: string) => {
  const d = daysAgo(iso);
  if (d <= 0) return formatTime(iso);
  if (d === 1) return nb.inbox.groups.yday;
  if (d < 7) return ['Søn', 'Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør'][new Date(iso).getDay()];
  return dayMonth(iso);
};
/** «lør 26. des» */
const dayLabel = (iso: string) => {
  const d = new Date(iso);
  return `${['søn', 'man', 'tir', 'ons', 'tor', 'fre', 'lør'][d.getDay()]} ${dayMonth(iso)}`;
};
const first = (name: string) => name.split(' ')[0];

/** Meldinger tab (design/2027/screens/Meldinger.dc.html); route /innboks. */
export function InnboksScreen() {
  const router = useRouter();
  const me = useCurrentUser();
  const { width } = useWindowDimensions();
  const twoPanes = width >= TWO_PANES_FROM;
  const [paneId, setPaneId] = useState<string | null>(null);
  const { data, isLoading, isError, isFetching, refetch } = useConversations();
  const pull = usePullRefresh();
  // tap «Meldinger» again: back to the top
  const listRef = useRef<FlatList<Item> | null>(null);
  useTabReselect('innboks', () => listRef.current?.scrollToOffset({ offset: 0, animated: true }));
  // The tab stays mounted: coming back from a chat must show its newest message.
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  const markRead = useMarkConversationsRead();
  const archive = useArchiveConversation();
  const setFlags = useConversationFlags();
  const toggleBlock = useToggleBlock();
  const agenda = useMyAgreements().data ?? [];
  const received = useReceivedProposals().data ?? [];
  const sent = useSentProposals(!!me.id).data ?? [];
  const flags = useInboxFlags(!!me.id).data;
  const minnabo = useMinNaboThread().data ?? [];
  const minnaboRead = useMinNaboMarkRead();
  const events = useEventChats(!!me.id);
  const local = useInboxLocal();
  const drafts = useChatDrafts();
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('alle');
  const [q, setQ] = useState('');
  const [onlyMedia, setOnlyMedia] = useState(false);
  const [days, setDays] = useState<7 | 30 | null>(null);
  const [menuKey, setMenuKey] = useState<string | null>(null);
  const [quickKey, setQuickKey] = useState<string | null>(null);
  const [more, setMore] = useState<'more' | 'folders' | 'settings' | null>(null);
  const [newChat, setNewChat] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  // "Merk alle som lest" is applied locally at once and sent after the Angre window.
  const [readHere, setReadHere] = useState<Set<string> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<string[]>([]);
  const [now] = useState(() => Date.now());

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        if (pending.current.length) markRead.mutate(pending.current);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- flush once on unmount
    [],
  );

  const everything = useMemo(() => (data ?? []).filter((c) => !local.isHidden(c.id, c.lastMessageAt)), [data, local]);
  // archived chats have their own place; nothing else counts them
  const convs = useMemo(() => everything.filter((c) => !c.archived), [everything]);
  const archivedList = useMemo(() => everything.filter((c) => c.archived), [everything]);
  const isUnread = (c: Conversation) => (c.unread || local.markedUnread(c.id)) && !readHere?.has(c.id);
  const awake = convs.filter((c) => !isSnoozed(c, now));
  const needle = q.trim().toLowerCase();
  const written = useMemo(() => new Set(flags?.written ?? []), [flags]);
  const media = useMemo(() => new Set(flags?.media ?? []), [flags]);
  const ctx = { now, agenda, written };
  const inF = (f: FolderKey, c: Conversation) => (f === 'client' || f === 'helper' ? c.role === f : inFolder(f, c, ctx));
  const folderCount = (f: FolderKey) => (f === 'snoozed' ? convs.filter((c) => isSnoozed(c, now)) : awake.filter((c) => inF(f, c))).length;
  const isMuted = (c: Conversation) => mutedConversations.has(c.id) || (!!c.mutedUntil && Date.parse(c.mutedUntil) > now);
  const adv = !MAIN.includes(filter as MainFilter) && filter !== 'arkiv' ? (filter as FolderKey) : null;
  const ready = !isLoading && !isError;

  // MinNabo's own thread, at the top while there is one
  const lastOfficial = minnabo[minnabo.length - 1];
  const officialUnreadN = minnabo.filter((m) => m.fromAdmin && !m.readAt).length;
  const officialUnread = (officialUnreadN > 0 || local.markedUnread('minnabo')) && !readHere?.has('minnabo');
  const officialPreview = lastOfficial ? `${lastOfficial.fromAdmin ? '' : t.you}${lastOfficial.title ?? lastOfficial.body}` : '';
  const groupAt = (g: EventChat) => g.last?.createdAt ?? g.post.createdAt;
  const groupPreview = (g: EventChat) =>
    g.last ? `${g.last.authorProfileId === me.id ? t.you : g.lastAuthor ? `${first(g.lastAuthor.displayName)}: ` : ''}${g.last.body}` : t.group.noMessages;
  const groupUnread = (key: string) => local.markedUnread(key) && !readHere?.has(key);

  const matches = (hay: string) => !needle || hay.toLowerCase().includes(needle);
  const keepConv = (c: Conversation) => {
    if (filter === 'uleste' && !isUnread(c)) return false;
    if (filter === 'group') return false;
    if (filter === 'need' && (c.listing.type !== 'TASK_REQUEST' || c.notice)) return false;
    if (filter === 'offer' && c.listing.type !== 'SERVICE_OFFER') return false;
    if (adv && !inF(adv, c)) return false;
    if (onlyMedia && !media.has(c.id)) return false;
    if (days && !withinDays(c.lastMessageAt, days, now)) return false;
    return matches(`${c.counterpart.displayName} ${c.listing.title} ${c.lastMessagePreview}`);
  };
  const base = filter === 'arkiv' ? archivedList : filter === 'snoozed' ? convs : awake;
  const showOfficial =
    !!lastOfficial && !selecting && (filter === 'alle' || (filter === 'uleste' && officialUnread)) && !onlyMedia && matches(`${nb.minnabo.name} ${officialPreview}`);
  const groupsShown =
    filter === 'alle' || filter === 'group' || filter === 'uleste'
      ? events.chats.filter(
          (g) => (filter !== 'uleste' || groupUnread(`g-${g.post.id}`)) && !onlyMedia && (!days || withinDays(groupAt(g), days, now)) && matches(`${g.post.title} ${groupPreview(g)}`),
        )
      : [];
  const pinned = base.filter((c) => c.pinnedAt && keepConv(c)).sort((a, b) => Date.parse(b.pinnedAt!) - Date.parse(a.pinnedAt!));
  const rest: Item[] = [
    ...base.filter((c) => !c.pinnedAt && keepConv(c)).map((c) => ({ kind: 'conv' as const, key: c.id, c, at: c.lastMessageAt })),
    ...groupsShown.map((g) => ({ kind: 'group' as const, key: `g-${g.post.id}`, chat: g, at: groupAt(g) })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const items: Item[] = ready
    ? [
        ...(showOfficial ? [{ kind: 'official' as const, key: 'minnabo', at: lastOfficial!.createdAt }] : []),
        ...pinned.map((c) => ({ kind: 'conv' as const, key: c.id, c, at: c.lastMessageAt })),
        ...rest,
      ]
    : [];
  const unreadN = awake.filter(isUnread).length + (officialUnread ? 1 : 0);
  const search = useMessageSearch(needle);
  const hits = needle && ready ? (search.data ?? []).filter((h) => convs.some((c) => c.id === h.conversationId)).slice(0, 12) : [];

  // the faces at the top (Messenger): who is active now first, then the newest conversations; never a suspicious one
  const people = useMemo(() => {
    const seen = new Set<string>();
    return [...convs.filter((c) => !isSnoozed(c, now) && !scamSignals(c.lastMessageMine === false ? c.lastMessagePreview : '', false).includes('MONEY'))]
      .sort((a, b) => Number(!!b.counterpart.online) - Number(!!a.counterpart.online) || Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt))
      .filter((c) => (seen.has(c.counterpart.id) ? false : (seen.add(c.counterpart.id), true)))
      .slice(0, MAX_FACES);
  }, [convs, now]);

  // ---- opening
  const open = (id: string, messageId?: string) => {
    inboxLocal.setUnread(id, false);
    if (twoPanes) setPaneId(id);
    else safePush(`/chat/${id}${messageId ? `?melding=${messageId}` : ''}`);
  };
  const openItem = (it: Item) => {
    if (selecting) {
      if (it.kind === 'official') return;
      togglePick(it.key);
      return;
    }
    if (it.kind === 'conv') open(it.c.id);
    else {
      inboxLocal.setUnread(it.key, false);
      safePush(it.kind === 'official' ? '/minnabo' : `/arrangement/${it.chat.post.id}/chat`);
    }
  };

  // ---- the row's choices
  const setArchived = (c: Conversation, archived: boolean) => {
    archive.mutate({ id: c.id, archived }, { onError: () => toast.error(nb.toast.genericError) });
    toast.success(archived ? t.toast.archived : t.toast.unarchived, {
      icon: 'archive',
      action: { label: t.toast.undo, onPress: () => archive.mutate({ id: c.id, archived: !archived }) },
    });
  };
  const flagged = (c: Conversation, f: Parameters<typeof setFlags.mutate>[0]['flags'], ok: string, icon: 'pinned' | 'clock' | 'belloff' | 'bell') =>
    setFlags.mutate({ id: c.id, flags: f }, { onSuccess: () => toast.success(ok, { icon }), onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)) });
  const swipeActions = (c: Conversation): SwipeAction[] => [
    ...(isUnread(c) ? [{ key: 'read', label: nb.inbox.swipeRead, icon: 'checks' as const, tone: 'cyan' as const, onPress: () => readToggle(c.id, true) }] : []),
    { key: 'more', label: nb.innboks.menu.more, icon: 'more', tone: 'lime', onPress: () => setMenuKey(c.id) },
    { key: 'archive', label: c.archived ? nb.inbox.swipeRestore : nb.inbox.swipeArchive, icon: 'archive', tone: 'ink', onPress: () => setArchived(c, !c.archived) },
  ];
  /** read on the server when it is unread there; «Merk som ulest» lives on the device */
  const readToggle = (key: string, read: boolean) => {
    inboxLocal.setUnread(key, !read);
    if (!read) return;
    if (key === 'minnabo') {
      if (officialUnreadN) minnaboRead.mutate();
      return;
    }
    const c = everything.find((x) => x.id === key);
    if (c?.unread) markRead.mutate([key]);
  };

  const markAll = () => {
    setMore(null);
    const ids = awake.filter(isUnread).map((c) => c.id);
    const localIds = [...ids.filter((id) => local.markedUnread(id)), ...(officialUnread ? ['minnabo'] : [])];
    if (!ids.length && !officialUnread) return;
    pending.current = ids.filter((id) => everything.find((c) => c.id === id)?.unread);
    setReadHere(new Set([...ids, ...(officialUnread ? ['minnabo'] : [])]));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      localIds.forEach((id) => inboxLocal.setUnread(id, false));
      if (officialUnreadN) minnaboRead.mutate();
      markRead.mutate(pending.current, { onSettled: () => setReadHere(null) });
      pending.current = [];
    }, motion.durations.toastVisible + 400);
    toast.success(t.toast.allRead, {
      icon: 'checks',
      action: {
        label: t.toast.undo,
        onPress: () => {
          clearTimeout(timer.current);
          timer.current = undefined;
          pending.current = [];
          setReadHere(null);
        },
      },
    });
  };

  // ---- «Velg samtaler»
  const togglePick = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const endSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
  };
  const bulk = (fn: (ids: string[]) => void, icon: 'checks' | 'belloff' | 'archive') => {
    // groups can't be archived or muted from here (there is no column for it): only conversations
    const ids = [...picked].filter((id) => everything.some((c) => c.id === id));
    fn(ids);
    toast.success(t.toast.updated(picked.size), { icon });
    endSelecting();
  };

  // ---- the row's status line
  const offerPrice = (c: Conversation, mine: boolean) => {
    const p = (mine ? sent : received).filter((x) => x.conversationId === c.id).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
    return p?.price?.amountMinor ? formatPrice(p.price) : null;
  };
  const statusOf = (c: Conversation): MessageRowProps['status'] => {
    const s = rowStatus(c, agenda);
    const agreed = !!agendaFor(c, agenda);
    const signals = c.lastMessageMine === false ? scamSignals(c.lastMessagePreview, agreed) : [];
    if (signals.includes('MONEY')) return { label: t.status.money, tone: 'urgent' };
    if (signals.includes('ACCOUNT') || signals.includes('CODES')) return { label: t.status.suspicious, tone: 'urgent' };
    if (s?.kind === 'agreedAt') return { label: t.status.agreedAt(dayLabel(s.at!)), tone: 'ok' };
    if (s?.kind === 'agreed' || (!s && c.statusTag === 'OFFER_ACCEPTED')) return { label: t.status.agreed, tone: 'ok' };
    if (s?.kind === 'review') return { label: t.status.review, tone: 'warn' };
    if (s?.kind === 'done') return { label: t.status.done, plain: true };
    if (c.statusTag === 'REVISION_PENDING') return { label: t.status.revision, tone: 'warn' };
    if (c.statusTag === 'NEW_OFFER') {
      // on an oppdrag the helper sends it; on a «Tilbyr hjelp» the owner (the helper) does: it is mine when I am the helper
      const mine = c.role === 'helper';
      const price = offerPrice(c, mine);
      return mine
        ? { label: price ? t.status.offerSentAt(price) : t.status.offerSent, tone: 'offer' }
        : { label: price ? t.status.newOfferAt(price) : t.status.newOffer, tone: 'warn' };
    }
    if (waitingOnMe(c, now)) return { label: t.status.waitingMe, tone: 'warn' };
    if (waitingOnThem(c, now)) return { label: t.status.waitingThem, plain: true };
    return { label: c.notice?.title ?? c.listing.title, plain: true };
  };
  const statusText = (s: MessageRowProps['status']) => s?.label ?? '';

  const rowProps = (it: Item, i: number): MessageRowProps => {
    const sel = selecting ? (picked.has(it.key) ? t.picked : t.notPicked) : `. ${t.holdHint}`;
    if (it.kind === 'official') {
      return {
        thumb: { kind: 'official' },
        name: nb.minnabo.name,
        verified: true,
        time: timeOf(it.at),
        unread: officialUnread,
        unreadCount: officialUnreadN,
        preview: officialPreview,
        pinned: true,
        status: { label: t.official, plain: true },
        accessibilityLabel: `${t.rowA11y(nb.minnabo.name, t.official, '', officialPreview, officialUnread ? Math.max(officialUnreadN, 1) : 0)}${sel}`,
        onPress: () => openItem(it),
        onLongPress: () => setMenuKey(it.key),
        onMore: () => setMenuKey(it.key),
      };
    }
    if (it.kind === 'group') {
      const g = it.chat;
      const ev = eventTypeOf(g.post);
      const members = g.rsvps ? g.rsvps.going + g.rsvps.maybe + 1 : null;
      const eventAt = g.post.eventAt!;
      const past = Date.parse(eventAt) < now;
      const line = past
        ? t.group.closes(dayMonth(new Date(Date.parse(eventAt) + 7 * 86_400_000).toISOString()))
        : `${shortDay(eventAt)}${members ? ` · ${t.group.members(members)}` : ''}`;
      const u = groupUnread(it.key);
      return {
        thumb: { kind: 'tile', icon: ev ? EVENT_ICON[ev] : 'users' },
        name: g.post.title,
        time: timeOf(it.at),
        unread: u,
        preview: groupPreview(g),
        status: { label: line, plain: true },
        selecting,
        selected: picked.has(it.key),
        accessibilityLabel: `${t.rowA11y(g.post.title, line, '', groupPreview(g), u ? 1 : 0)}${sel}`,
        onPress: () => openItem(it),
        onLongPress: () => setMenuKey(it.key),
        onMore: () => setMenuKey(it.key),
      };
    }
    const c = it.c;
    const u = isUnread(c);
    const status = statusOf(c);
    const agreedAddr = !!agendaFor(c, agenda);
    const last = `${c.lastMessageMine ? t.you : ''}${c.lastMessagePreview}`;
    void i;
    return {
      thumb: c.listing.imageUrl
        ? { kind: 'photo', uri: c.listing.imageUrl, icon: categoryArtId(c.listing.categorySlug ?? 'annet') }
        : { kind: 'tile', icon: c.notice ? 'comment' : categoryArtId(c.listing.categorySlug ?? 'annet') },
      face: { initials: c.counterpart.initials, uri: c.counterpart.avatarUrl, seed: c.counterpart.id },
      name: c.counterpart.displayName,
      time: timeOf(c.lastMessageAt),
      unread: u,
      unreadCount: c.unreadCount,
      preview: last,
      draft: drafts[c.id],
      delivery: c.lastMessageDelivery,
      warn: c.lastMessageMine === false && scamSignals(c.lastMessagePreview, agreedAddr).some((s) => s === 'MONEY' || s === 'ACCOUNT' || s === 'CODES'),
      muted: isMuted(c),
      pinned: !!c.pinnedAt,
      status,
      selecting,
      selected: picked.has(c.id),
      accessibilityLabel: `${t.rowA11y(c.counterpart.displayName, c.listing.title, statusText(status) === c.listing.title ? '' : statusText(status), last, u ? Math.max(c.unreadCount ?? 1, 1) : 0)}${c.pinnedAt ? `, ${nb.innboks.filters.pinned}` : ''}${sel}`,
      onPress: () => openItem(it),
      onLongPress: () => setMenuKey(c.id),
      onMore: () => setMenuKey(c.id),
      actions: selecting ? undefined : swipeActions(c),
    };
  };

  // ---- the menu's target
  const menuConv = menuKey ? everything.find((c) => c.id === menuKey) : undefined;
  const menuGroup = menuKey?.startsWith('g-') ? events.chats.find((g) => `g-${g.post.id}` === menuKey) : undefined;
  const offersOn = (listingId: string) => everything.filter((c) => c.listing.id === listingId && c.role === 'client' && c.listing.type === 'TASK_REQUEST').length;
  const menu: RowMenu | null =
    menuKey === 'minnabo'
      ? { key: 'minnabo', name: nb.minnabo.name, sub: t.official, head: { kind: 'official' }, unread: officialUnread, full: false, canReply: false }
      : menuGroup
        ? {
            key: menuKey!,
            name: menuGroup.post.title,
            sub: menuGroup.post.eventAt ? shortDay(menuGroup.post.eventAt) : menuGroup.post.place,
            head: { kind: 'group', icon: EVENT_ICON[eventTypeOf(menuGroup.post) ?? 'DUGNAD'] },
            unread: groupUnread(menuKey!),
            full: false,
            canReply: true,
          }
        : menuConv
          ? {
              key: menuConv.id,
              name: menuConv.counterpart.displayName,
              sub: menuConv.notice?.title ?? menuConv.listing.title,
              head: { kind: 'person', initials: menuConv.counterpart.initials, uri: menuConv.counterpart.avatarUrl, seed: menuConv.counterpart.id },
              unread: isUnread(menuConv),
              full: true,
              canReply: true,
              pinned: !!menuConv.pinnedAt,
              archived: !!menuConv.archived,
              muted: isMuted(menuConv),
              snoozed: isSnoozed(menuConv, now),
              compare: menuConv.role === 'client' && menuConv.listing.type === 'TASK_REQUEST' && menuConv.statusTag === 'NEW_OFFER' ? offersOn(menuConv.listing.id) : undefined,
            }
          : null;
  const closeMenu = () => setMenuKey(null);
  const withConv = (fn: (c: Conversation) => void) => () => {
    const c = menuConv;
    closeMenu();
    if (c) fn(c);
  };

  // ---- quick reply
  const quickConv = quickKey ? everything.find((c) => c.id === quickKey) : undefined;
  const quickGroup = quickKey?.startsWith('g-') ? events.chats.find((g) => `g-${g.post.id}` === quickKey) : undefined;
  const quickTarget = quickConv
    ? { title: t.quick.title(first(quickConv.counterpart.displayName)), sub: quickConv.lastMessagePreview }
    : quickGroup
      ? { title: t.quick.title(t.quick.group), sub: groupPreview(quickGroup) }
      : null;
  const sendQuick = (body: string) =>
    quickConv ? apiClient.sendMessage(quickConv.id, body).then(() => void refetch()) : quickGroup ? apiClient.postEventMessage(quickGroup.post.id, body) : Promise.resolve();

  const header = (
    <LargeHeader
      title={t.title}
      actions={
        <>
          <IconButton variant="card" icon="edit" accessibilityLabel={t.newChat} onPress={() => setNewChat(true)} />
          <IconButton variant="card" icon="more" accessibilityLabel={t.more} onPress={() => setMore('more')} />
        </>
      }
    />
  );

  const emptyBox = (icon: Parameters<typeof Icon>[0]['name'], title: string, sub?: string, action?: { label: string; ink?: boolean; onPress: () => void }) => (
    <StateView icon={icon} tone="neutral" title={title} body={sub} actionLabel={action?.label} onAction={action?.onPress} compact ink={action?.ink} style={styles.empty} />
  );

  const emptyState = () => {
    if (!ready || items.length) return null;
    if (needle) return hits.length ? null : emptyBox('search', t.noHits, t.noHitsSub, { label: t.clear, onPress: () => setQ('') });
    if (filter === 'uleste') return emptyBox('checks', t.caughtUp, undefined, { label: t.showAll, onPress: () => setFilter('alle') });
    if (filter === 'group') return emptyBox('users', t.emptyGroups, t.emptyGroupsSub, { label: t.showAll, onPress: () => setFilter('alle') });
    if (filter === 'arkiv') return emptyBox('archive', t.empty.arkiv);
    if (filter === 'alle') return emptyBox('msg', t.emptyTitle, t.emptySub, { label: t.findJob, ink: true, onPress: () => router.replace('/') });
    return emptyBox('msg', t.empty[filter], undefined, { label: t.showAll, onPress: () => setFilter('alle') });
  };

  const listPane = (
    <ListScreen
      listRef={listRef}
      data={items}
      keyExtractor={(r) => r.key}
      resetKey={`${filter}|${needle}|${onlyMedia}|${days}`}
      gap={0}
      spacer="nav"
      refreshControl={pullRefreshControl(pull)}
      listHeader={
        <View>
          {header}
          <View style={[styles.px, styles.mt4]}>
            <SearchField value={q} onChangeText={setQ} placeholder={t.search} testID="meldinger-search" />
            {q ? (
              <IconButton icon="x" variant="ghost" iconSize={18} accessibilityLabel={t.clear} onPress={() => setQ('')} style={styles.clearQ} />
            ) : null}
          </View>

          {!needle && !selecting && filter === 'alle' && ready && people.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stories} style={styles.mt18} accessibilityLabel={t.faces}>
              {people.map((c) => (
                <Pressable
                  key={c.counterpart.id}
                  accessibilityRole="link"
                  accessibilityLabel={`${c.counterpart.displayName}${c.counterpart.online ? `, ${t.activeNow}` : ''}`}
                  onPress={() => open(c.id)}
                  style={({ pressed }) => [styles.story, pressed && styles.dim]}
                >
                  <Avatar initials={c.counterpart.initials} uri={c.counterpart.avatarUrl} seed={c.counterpart.id} size={56} online={c.counterpart.online} />
                  <Text style={styles.storyName} numberOfLines={1}>
                    {first(c.counterpart.displayName)}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          {needle ? (
            <View style={styles.mt14} accessibilityLabel={t.refine}>
              <ChipRow>
                {REFINE.map((r) => {
                  const on = r.key === 'media' ? onlyMedia : days === r.key;
                  return (
                    <Chip
                      key={String(r.key)}
                      label={r.label}
                      selected={on}
                      onPress={() => (r.key === 'media' ? setOnlyMedia((v) => !v) : setDays((d) => (d === r.key ? null : r.key)))}
                    />
                  );
                })}
              </ChipRow>
            </View>
          ) : null}

          {!needle && filter !== 'arkiv' && ready ? (
            <View style={styles.mt16} accessibilityRole="tablist" accessibilityLabel={t.filterLabel}>
              <ChipRow>
                {MAIN.map((f) => {
                  const n = f === 'uleste' ? unreadN : 0;
                  return (
                    <Chip
                      key={f}
                      label={t.filters[f]}
                      selected={filter === f}
                      onPress={() => setFilter(f)}
                      accessibilityLabel={n ? t.unreadA11y(t.filters[f], n) : t.filters[f]}
                      trailing={n ? <Text style={[styles.chipN, filter === f && styles.chipNOn]}>{n}</Text> : undefined}
                    />
                  );
                })}
                {adv ? (
                  <Chip
                    label={t.folders[adv]}
                    selected
                    onPress={() => setFilter('alle')}
                    accessibilityLabel={t.clearFolderA11y(t.folders[adv])}
                    trailing={<Icon name="x" size={16} color={colors.white} />}
                  />
                ) : null}
              </ChipRow>
            </View>
          ) : null}

          {!needle && filter === 'arkiv' && ready ? (
            <View style={styles.archHead}>
              <IconButton icon="back" variant="ghost" accessibilityLabel={t.backToInbox} onPress={() => setFilter('alle')} />
              <Text style={text.h3} accessibilityRole="header">
                {t.archived}
              </Text>
            </View>
          ) : null}

          {hits.length ? (
            <View testID="message-hits">
              <Text style={[text.tLabel, styles.px, styles.hitHead]}>{t.hits(hits.length)}</Text>
              {hits.map((h) => {
                const c = convs.find((x) => x.id === h.conversationId)!;
                const mine = h.authorId !== c.counterpart.id;
                return (
                  <HitRow
                    key={h.messageId}
                    initials={c.counterpart.initials}
                    uri={c.counterpart.avatarUrl}
                    seed={c.counterpart.id}
                    name={c.counterpart.displayName}
                    when={timeOf(h.createdAt)}
                    text={`${h.kind === 'AUDIO' ? nb.innboks.search.voice : ''}${mine ? t.you : ''}${h.text}`}
                    needle={needle}
                    onPress={() => open(h.conversationId, h.messageId)}
                  />
                );
              })}
              {items.length ? <Text style={[text.tLabel, styles.px, styles.chatsHead]}>{t.chats}</Text> : null}
            </View>
          ) : null}

          <View style={styles.mt8}>
            {!needle && !selecting && filter === 'alle' && ready && archivedList.length ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.archivedA11y(archivedList.length)}
                onPress={() => setFilter('arkiv')}
                style={({ pressed }) => [styles.arch, pressed && styles.pressed]}
              >
                <View style={styles.archIc}>
                  <Icon name="archive" size={21} color={colors.ink2} />
                </View>
                <Text style={styles.archText}>{t.archived}</Text>
                <Text style={styles.archN}>{archivedList.length}</Text>
              </Pressable>
            ) : null}
            {isLoading ? (
              <View testID="meldinger-loading">
                {SKELETONS.map((k) => (
                  <View key={k} style={styles.sk}>
                    <Skeleton width={56} height={56} radius={16} />
                    <View style={styles.skText}>
                      <Skeleton width="46%" height={13} />
                      <Skeleton width="78%" height={11} />
                      <Skeleton width="36%" height={10} />
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
            {isError ? (
              <StateView
                icon="wifioff"
                tone="neutral"
                title={t.errorTitle}
                body={t.errorBody}
                actionLabel={isFetching ? t.retrying : t.retry}
                actionIcon="refresh"
                onAction={() => void refetch()}
                actionLoading={isFetching}
                compact
                style={styles.empty}
              />
            ) : null}
          </View>
        </View>
      }
      empty={emptyState()}
      renderItem={({ item: it, index: i }) => {
        const props = rowProps(it, i);
        if (it.kind !== 'conv' || selecting)
          return (
            <FadeUp delay={i < 8 ? Math.min(i + 3, 10) * 40 : 0}>
              <MessageRow {...props} />
            </FadeUp>
          );
        return (
          // only the first screenful fades in; later pages appear at once
          <FadeUp delay={i < 8 ? Math.min(i + 3, 10) * 40 : 0}>
            <SwipeRow id={it.c.id} openId={openRow} onOpenChange={setOpenRow} actions={swipeActions(it.c)}>
              {i < TYPING_ROWS ? <TypingRow id={it.c.id} {...props} /> : <MessageRow {...props} />}
            </SwipeRow>
          </FadeUp>
        );
      }}
    />
  );

  const paneConv = paneId ? everything.find((c) => c.id === paneId) : undefined;

  return (
    <View style={styles.flex}>
      {twoPanes ? (
        <View style={styles.panes}>
          <View style={styles.listPane}>{listPane}</View>
          {/* room for the floating tab bar, so it never covers the text field */}
          <View style={[styles.chatPane, { paddingBottom: NAV_OCCUPIED + 8 }]}>
            {paneConv ? (
              <ChatScreen key={paneConv.id} conversation={paneConv} onBack={() => setPaneId(null)} />
            ) : (
              <View style={styles.paneEmpty}>
                <EmptyScene icon="msg" tone="cyan" />
                <Text style={[text.meta, styles.center]}>{t.emptySub}</Text>
              </View>
            )}
          </View>
        </View>
      ) : (
        listPane
      )}

      {selecting ? (
        <BulkBar
          count={picked.size}
          onRead={() => bulk((ids) => ids.forEach((id) => readToggle(id, true)), 'checks')}
          onMute={() => bulk((ids) => ids.forEach((id) => !mutedConversations.has(id) && mutedConversations.toggle(id)), 'belloff')}
          onArchive={() => bulk((ids) => ids.forEach((id) => archive.mutate({ id, archived: true })), 'archive')}
          onDone={endSelecting}
        />
      ) : null}

      <RowMenuSheet
        menu={menu}
        onClose={closeMenu}
        onReply={() => {
          const k = menuKey;
          closeMenu();
          setQuickKey(k);
        }}
        onRead={() => {
          if (!menu) return;
          const read = menu.unread;
          closeMenu();
          readToggle(menu.key, read);
          toast.success(read ? t.toast.read : t.toast.unread, { icon: read ? 'checks' : 'mail' });
        }}
        onPin={withConv((c) => flagged(c, { pinned: !c.pinnedAt }, c.pinnedAt ? t.toast.unpinned : t.toast.pinned, 'pinned'))}
        onMute={(until) => {
          const c = menuConv;
          closeMenu();
          if (!c) return;
          if (until === 'always') {
            if (!mutedConversations.has(c.id)) mutedConversations.toggle(c.id);
            toast.success(t.toast.muted, { icon: 'belloff' });
          } else if (until === 'off') {
            if (mutedConversations.has(c.id)) mutedConversations.toggle(c.id);
            if (c.mutedUntil) flagged(c, { mutedUntil: null }, t.toast.unmuted, 'bell');
            else toast.success(t.toast.unmuted, { icon: 'bell' });
          } else flagged(c, { mutedUntil: until }, t.toast.muted, 'belloff');
        }}
        onSnooze={(until) => {
          const c = menuConv;
          closeMenu();
          if (c) flagged(c, { snoozeUntil: until }, until ? t.toast.snoozed : t.toast.saved, 'clock');
        }}
        onCompare={withConv((c) => safePush(`/tilbud/sammenlign/${c.listing.id}`))}
        onArchive={withConv((c) => setArchived(c, !c.archived))}
        onReport={withConv((c) => safePush(`/rapporter?profil=${c.counterpart.id}`))}
        onBlock={withConv((c) =>
          toggleBlock.mutate(c.counterpart.id, {
            onSuccess: () => toast.info(t.toast.blocked(first(c.counterpart.displayName)), { icon: 'ban' }),
            onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
          }),
        )}
        onDelete={withConv((c) => {
          inboxLocal.hide(c.id, c.lastMessageAt);
          toast.success(t.toast.deleted, { icon: 'trash', action: { label: t.toast.undo, onPress: () => inboxLocal.unhide(c.id) } });
        })}
      />
      <QuickReplySheet target={quickTarget} onClose={() => setQuickKey(null)} onSend={sendQuick} />
      <MoreSheet
        page={more}
        onPage={setMore}
        onClose={() => setMore(null)}
        canMarkAll={ready && unreadN > 0}
        onSelect={() => {
          setMore(null);
          setPicked(new Set());
          setSelecting((s) => !s);
        }}
        onMarkAll={markAll}
        folder={adv}
        folderCount={folderCount}
        onFolder={(f) => {
          setMore(null);
          setFilter(f);
        }}
        archivedCount={archivedList.length}
        onArchive={() => {
          setMore(null);
          setQ('');
          setFilter('arkiv');
        }}
      />
      <NewChatSheet
        visible={newChat}
        onClose={() => setNewChat(false)}
        people={people.map((c) => ({
          id: c.id,
          name: c.counterpart.displayName,
          initials: c.counterpart.initials,
          uri: c.counterpart.avatarUrl,
          seed: c.counterpart.id,
          about: c.notice?.title ?? c.listing.title,
          online: c.counterpart.online,
        }))}
        onOpen={(id) => {
          setNewChat(false);
          open(id);
        }}
        onFind={() => {
          setNewChat(false);
          router.replace('/');
        }}
      />
    </View>
  );
}

/** «Lør 2. jan» */
function shortDay(iso: string) {
  const d = new Date(iso);
  return `${['Søn', 'Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør'][d.getDay()]} ${dayMonth(iso)}`;
}

/** A row that also shows «skriver …» while the other person types (the first rows only: one channel each). */
function TypingRow({ id, ...props }: MessageRowProps & { id: string }) {
  const { counterpartTyping } = useTypingChannel(id);
  return <MessageRow {...props} typing={counterpartTyping} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  px: { paddingHorizontal: screenPadding },
  center: { textAlign: 'center' },
  dim: { opacity: 0.75 },
  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  clearQ: { position: 'absolute', right: screenPadding + 4, top: 4 },
  stories: { gap: 16, paddingHorizontal: screenPadding, paddingVertical: 2 },
  story: { width: 60, alignItems: 'center', gap: 7 },
  storyName: { width: 64, textAlign: 'center', fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 14.4, color: colors.ink },
  chipN: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, opacity: 0.6 },
  chipNOn: { color: colors.white },
  archHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 10, paddingRight: screenPadding, marginTop: 14 },
  hitHead: { marginTop: 24, marginBottom: 4 },
  chatsHead: { marginTop: 18, marginBottom: 4 },
  arch: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingVertical: 4, paddingHorizontal: screenPadding },
  pressed: { backgroundColor: colors.pressTint },
  archIc: { width: 56, alignItems: 'center' },
  archText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15.5, color: colors.ink },
  archN: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.mute },
  sk: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 10, paddingHorizontal: screenPadding, minHeight: 86 },
  skText: { flex: 1, gap: 9 },
  empty: { paddingVertical: 56, paddingHorizontal: 32 },
  panes: { flex: 1, flexDirection: 'row' },
  listPane: { width: LIST_PANE_W, borderRightWidth: 1, borderRightColor: colors.line2 },
  chatPane: { flex: 1 },
  paneEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 30 },
});

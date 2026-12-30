import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import type { EventMessage, RsvpStatus } from '@/domain/types';
import {
  useCanUseEventChat,
  useEventMessages,
  useEventRsvps,
  useNoticeboard,
  usePostEventMessage,
  useProfile,
  useSetEventRsvp,
} from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { formatDayLabel, isSameDay } from '@/lib/calendar';
import { dayMonth, formatTime, shortDate } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useLocalSet } from '@/lib/localSet';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { avatarColors, colors, fonts, shadow, text } from '@/theme/theme';
import {
  Avatar,
  Button,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  Segmented,
  Sheet,
  Skeleton,
  StateView,
  StatusTag,
  Toggle,
  avatarColorFor,
} from '@/components/ui';

const WEB_ROWS = Platform.OS === 'web' ? 1 : undefined;

const t = nb.meld27.eventChat;
const MAX = 1000;
/** The chat closes a week after the arrangement (can_use_event_chat in 0101). */
const OPEN_AFTER = 7 * 86_400_000;
/** Names in the header before «og 9 til». */
const HEADER_NAMES = 3;
/** People in «Om gruppen» before «Se alle». */
const PEOPLE_FIRST = 4;

type Answer = 'GOING' | 'MAYBE' | 'NO';

/**
 * Gruppechat for an arrangement (0101, ArrangementChat.dc.html): everyone who answered «Kommer» or
 * «Kanskje», and the one who made it. Adults only. Read-only and then gone for the app a week after.
 */
export function EventChatScreen({ noticeId }: { noticeId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const post = (useNoticeboard().data ?? []).find((p) => p.id === noticeId);
  const open = useCanUseEventChat(noticeId);
  const allowed = open.data === true;
  const { data, isLoading, isError, isRefetching, refetch } = useEventMessages(noticeId, allowed);
  const rsvps = useEventRsvps(noticeId).data;
  const setRsvp = useSetEventRsvp(noticeId);
  const postMsg = usePostEventMessage(noticeId);
  const host = useProfile(post?.authorProfileId ?? '').data;
  // device-local: group chats have no row on the server to keep a mute on (see docs/LEFT_OUT.md)
  const [mutedIds, toggleMuted] = useLocalSet('minnabo.mutedEventChats.v1');
  const muted = mutedIds.includes(noticeId);
  const [draft, setDraft] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const scroll = useRef<ScrollView>(null);

  const isHost = post?.authorProfileId === me.id;
  const closesAt = post?.eventAt ? new Date(Date.parse(post.eventAt) + OPEN_AFTER).toISOString() : null;
  const members = (rsvps?.going ?? 0) + (rsvps?.maybe ?? 0) + 1;
  const time = post?.eventAt ? `kl. ${formatTime(post.eventAt)}` : '';
  const messages = data ?? [];
  const blocked = open.isFetched && !allowed;
  const lockKind = me.isYouth ? 'youth' : post?.eventAt && Date.parse(post.eventAt) + OPEN_AFTER < openedAt ? 'closed' : 'notJoined';
  // «Kan ikke» (NOT_GOING, 0135) reads as no answer here: the chat is for «Kommer» and «Kanskje»
  const answer: Answer = rsvps?.mine === 'GOING' || rsvps?.mine === 'MAYBE' ? rsvps.mine : 'NO';

  // the header names: the host first, then those who come
  const goingIds = (rsvps?.goingIds ?? []).filter((id) => id !== post?.authorProfileId);
  const memberIds = [post?.authorProfileId, ...goingIds].filter((x): x is string => !!x);

  // the event page (Ny-Arrangement) lives at /arrangement/<id>; the chat is /arrangement/<id>/chat
  const back = () => (router.canGoBack() ? router.back() : router.replace(`/arrangement/${noticeId}`));
  const seeEvent = () => safePush(`/arrangement/${noticeId}`);
  const send = () => {
    const body = draft.trim();
    if (!body || postMsg.isPending) return;
    postMsg.mutate(body, {
      onSuccess: () => {
        haptics.light();
        setDraft('');
      },
      onError: (e) => toast.error(serverMessage(e, nb.eventChat.sendFailed)),
    });
  };
  const answerWith = (a: Answer, joining = false) => {
    if (a === answer) return;
    // «Kan ikke» is remembered since 0135, so the event page shows it too
    const status: RsvpStatus | null = a === 'NO' ? 'NOT_GOING' : a;
    setRsvp.mutate(status, {
      onSuccess: () => {
        haptics.light();
        toast.success(joining && a === 'GOING' ? t.toast.joined : a === 'NO' ? t.toast.none : t.toast[a]);
        // «Kan ikke» takes me out of the chat, «Kommer» lets me in
        void open.refetch();
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };

  const rsvpLine = !allowed
    ? t.rsvp.none(time, post?.place ?? '')
    : isHost
      ? t.rsvp.host(time)
      : answer === 'MAYBE'
        ? t.rsvp.MAYBE(time)
        : t.rsvp.GOING(time);
  const rsvpTone = !allowed ? 'plain' : answer === 'MAYBE' ? 'warn' : 'ok';
  const day = post?.eventAt ? shortDate(post.eventAt).split(' ') : null;

  return (
    <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.head}>
        <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
          <IconButton icon="back" variant="ghost" accessibilityLabel={nb.chat.back} onPress={back} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.whoA11y(post?.title ?? nb.eventChat.title, members)}
            onPress={() => setInfoOpen(true)}
            style={({ pressed }) => [styles.who, pressed && styles.whoPressed]}
          >
            <View style={styles.pair}>
              <MemberFace id={memberIds[0]} style={styles.pairA} />
              <MemberFace id={memberIds[1] ?? me.id} style={styles.pairB} />
            </View>
            <View style={styles.whoText}>
              <Text style={styles.nm} numberOfLines={1}>
                {post?.title ?? nb.eventChat.title}
              </Text>
              <HeaderNames ids={memberIds} total={members} />
            </View>
          </Pressable>
          <IconButton icon="more" variant="ghost" accessibilityLabel={t.info} onPress={() => setInfoOpen(true)} />
        </View>
        {post ? (
          <View style={styles.ev}>
            <Pressable accessibilityRole="link" accessibilityLabel={t.evA11y(post.title, post.eventAt ? `${shortDate(post.eventAt)} ${time}` : '')} onPress={seeEvent} style={styles.evLink}>
              <View style={styles.date}>
                {day ? (
                  <>
                    <Text style={styles.dateDow}>{day[0].toUpperCase()}</Text>
                    <Text style={styles.dateDay}>{day[1].replace('.', '')}</Text>
                  </>
                ) : (
                  <Icon name="cal" size={20} color={colors.ink} />
                )}
              </View>
              <View style={styles.evText}>
                <Text style={styles.evTitle} numberOfLines={1}>
                  {post.title}
                </Text>
                <StatusTag label={rsvpLine} tone={rsvpTone} style={styles.shrink} />
              </View>
            </Pressable>
            <Button label={t.see} variant="white" size="sm" block={false} onPress={seeEvent} style={styles.evBtn} />
          </View>
        ) : null}
      </View>

      <ScrollView
        ref={scroll}
        style={styles.flex}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        {open.isLoading || (allowed && isLoading) ? (
          <View style={styles.sk} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="event-chat-loading">
            <Skeleton width="62%" height={42} radius={21} />
            <Skeleton width="48%" height={42} radius={21} style={styles.skMe} />
            <Skeleton width="70%" height={66} radius={21} />
          </View>
        ) : blocked ? (
          <StateView compact icon={lockKind === 'notJoined' ? 'users' : 'lock'} tone="neutral" title={t.locked[lockKind].title} body={t.locked[lockKind].body} style={styles.locked}>
            {lockKind === 'notJoined' ? (
              <View style={styles.joinRow}>
                <Button label={t.going} variant="ink" size="sm" block={false} loading={setRsvp.isPending && setRsvp.variables === 'GOING'} onPress={() => answerWith('GOING', true)} />
                <Button label={t.maybe} variant="white" size="sm" block={false} loading={setRsvp.isPending && setRsvp.variables === 'MAYBE'} onPress={() => answerWith('MAYBE', true)} />
              </View>
            ) : null}
          </StateView>
        ) : isError || open.isError ? (
          <StateView
            compact
            icon="wifioff"
            tone="neutral"
            title={nb.meld27.meldinger.errorTitle}
            body={nb.meld27.meldinger.errorBody}
            actionLabel={isRefetching ? nb.meld27.meldinger.retrying : nb.meld27.meldinger.retry}
            actionIcon="refresh"
            onAction={() => {
              void open.refetch();
              void refetch();
            }}
            style={styles.locked}
          />
        ) : messages.length ? (
          messages.map((m, i) => {
            const prev = messages[i - 1];
            const next = messages[i + 1];
            const newDay = !prev || !isSameDay(new Date(prev.createdAt), new Date(m.createdAt));
            const nextNewDay = !next || !isSameDay(new Date(next.createdAt), new Date(m.createdAt));
            return (
              <View key={m.id}>
                {newDay ? (
                  <View style={styles.pillWrap}>
                    <Text style={[styles.pill, shadow.card]}>{formatDayLabel(new Date(m.createdAt))}</Text>
                  </View>
                ) : null}
                <Line
                  m={m}
                  mine={m.authorProfileId === me.id}
                  host={m.authorProfileId === post?.authorProfileId}
                  first={newDay || prev?.authorProfileId !== m.authorProfileId}
                  last={nextNewDay || next?.authorProfileId !== m.authorProfileId}
                />
              </View>
            );
          })
        ) : (
          <Text style={[text.tSmall, styles.center, styles.empty]}>{t.empty}</Text>
        )}

        {allowed && closesAt ? <Text style={[text.cap, styles.center, styles.closes]}>{t.closes(dayMonth(closesAt))}</Text> : null}
      </ScrollView>

      {allowed ? (
        <View style={[styles.composer, { paddingBottom: Math.max(28, insets.bottom + 10) }]}>
          <View style={[styles.field, shadow.card]}>
            <TextInput
              value={draft}
              onChangeText={(v) => setDraft(v.slice(0, MAX))}
              onSubmitEditing={send}
              returnKeyType="send"
              placeholder={t.placeholder}
              placeholderTextColor={colors.mute}
              accessibilityLabel={t.inputLabel}
              maxLength={MAX}
              multiline
              // a web textarea starts two rows tall; one row like the design, it still grows
              numberOfLines={WEB_ROWS}
              style={styles.input}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.send}
            accessibilityState={{ disabled: !draft.trim() || postMsg.isPending }}
            disabled={!draft.trim() || postMsg.isPending}
            onPress={send}
            style={({ pressed }) => [styles.go, (!draft.trim() || postMsg.isPending) && [styles.goOff, shadow.card], pressed && styles.pressed]}
          >
            <Icon name="send" size={21} color={draft.trim() ? colors.lime : colors.faint} />
          </Pressable>
        </View>
      ) : null}

      <GroupSheet
        visible={infoOpen}
        onClose={() => setInfoOpen(false)}
        title={post?.title ?? nb.eventChat.title}
        sub={[post?.eventAt ? `${shortDate(post.eventAt)} ${time}` : '', post?.place ?? ''].filter(Boolean).join(' · ')}
        canAnswer={allowed && !isHost}
        answer={answer}
        onAnswer={(a) => answerWith(a)}
        muted={muted}
        onToggleMute={() => {
          toggleMuted(noticeId);
          toast.info(muted ? t.unmuted : t.muted, { icon: 'bell' });
        }}
        onSeeEvent={() => {
          setInfoOpen(false);
          seeEvent();
        }}
        onReport={() => {
          setInfoOpen(false);
          safePush('/rapporter');
        }}
        hostId={post?.authorProfileId}
        goingIds={goingIds}
        maybe={rsvps?.maybe ?? 0}
        members={members}
        meId={me.id}
        myAnswer={isHost ? null : answer}
        hostName={host?.displayName}
      />
    </KeyboardAvoidingView>
  );
}

/** «Kari, Jonas, Nora og 9 til» under the title. */
function HeaderNames({ ids, total }: { ids: string[]; total: number }) {
  const a = useProfile(ids[0] ?? '').data;
  const b = useProfile(ids[1] ?? '').data;
  const c = useProfile(ids[2] ?? '').data;
  const names = [a, b, c].filter(Boolean).map((p) => p!.displayName.split(' ')[0]).slice(0, HEADER_NAMES);
  if (!names.length) return <Text style={styles.st}>{t.members(total)}</Text>;
  return (
    <Text style={styles.st} numberOfLines={1}>
      {t.who(names, Math.max(0, total - names.length))}
    </Text>
  );
}

function MemberFace({ id, style }: { id?: string; style: object }) {
  const p = useProfile(id ?? '').data;
  return <Avatar initials={p?.initials ?? '·'} uri={p?.avatarUrl} seed={id ?? 'x'} size={24} ring style={style} />;
}

/** One message; the name only on the first of a run, the face on the last (`.ac-row`). */
function Line({ m, mine, host, first, last }: { m: EventMessage; mine: boolean; host: boolean; first: boolean; last: boolean }) {
  const who = useProfile(m.authorProfileId).data;
  const join = 8;
  if (mine) {
    return (
      <View style={[styles.row, styles.me, first && styles.first]}>
        <View style={[styles.colMe, styles.bub, styles.bubMe, !last && { borderBottomRightRadius: join }, !first && { borderTopRightRadius: join }]}>
          <Text style={[styles.body, styles.white]}>{m.body}</Text>
          <View style={styles.stRow}>
            <Text style={[styles.time, styles.timeMe]}>{formatTime(m.createdAt)}</Text>
            <Icon name="checks" size={15} color={colors.lime} />
          </View>
        </View>
      </View>
    );
  }
  const tone = avatarColors[avatarColorFor(m.authorProfileId)];
  return (
    <View style={[styles.row, first && styles.first]}>
      {last ? <Avatar initials={who?.initials ?? '·'} uri={who?.avatarUrl} seed={m.authorProfileId} size={28} ring={false} /> : <View style={styles.avsp} />}
      <View style={[styles.col, styles.bub, styles.bubThem, shadow.card, !last && { borderBottomLeftRadius: join }, !first && { borderTopLeftRadius: join }]}>
        {first ? (
          <Text style={[styles.name, { color: tone.fg }]}>
            {who?.displayName ?? ''}
            {host ? <Text style={styles.hostTag}>{`  ${t.host}`}</Text> : null}
          </Text>
        ) : null}
        <Text style={styles.body}>{m.body}</Text>
        <View style={styles.stRow}>
          <Text style={styles.time}>{formatTime(m.createdAt)}</Text>
        </View>
      </View>
    </View>
  );
}

/** «Om gruppen»: my answer, the arrangement, mute, who comes, report. */
function GroupSheet({
  visible,
  onClose,
  title,
  sub,
  canAnswer,
  answer,
  onAnswer,
  muted,
  onToggleMute,
  onSeeEvent,
  onReport,
  hostId,
  goingIds,
  maybe,
  members,
  meId,
  myAnswer,
  hostName,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  sub: string;
  canAnswer: boolean;
  answer: Answer;
  onAnswer: (a: Answer) => void;
  muted: boolean;
  onToggleMute: () => void;
  onSeeEvent: () => void;
  onReport: () => void;
  hostId?: string;
  goingIds: string[];
  maybe: number;
  members: number;
  meId: string;
  myAnswer: Answer | null;
  hostName?: string;
}) {
  const [all, setAll] = useState(false);
  const people = [hostId, ...goingIds].filter((x): x is string => !!x);
  const shown = all ? people : people.slice(0, PEOPLE_FIRST);
  return (
    <Sheet visible={visible} onClose={onClose} title={title} subtitle={sub || undefined} scroll heightRatio={0.85}>
      {canAnswer ? (
        <Segmented<Answer>
          accessibilityLabel={t.answerA11y}
          options={[
            { value: 'GOING', label: t.going },
            { value: 'MAYBE', label: t.maybe },
            { value: 'NO', label: t.cant },
          ]}
          value={answer}
          onChange={onAnswer}
          style={styles.seg}
        />
      ) : null}
      <View style={styles.mt12}>
        <ListGroup tone="page">
          <ListRow icon="arrangement" title={t.seeEvent} onPress={onSeeEvent} />
          <ListRow icon="bell" title={t.mute} chevron={false} right={<Toggle value={muted} onValueChange={onToggleMute} accessibilityLabel={t.mute} />} />
        </ListGroup>
      </View>
      <Text style={styles.lbl}>{t.members(members)}</Text>
      <ListGroup tone="page">
        {shown.map((id) => (
          <Person key={id} id={id} host={id === hostId} me={id === meId} myAnswer={myAnswer} hostName={id === hostId ? hostName : undefined} />
        ))}
        {!all && people.length > PEOPLE_FIRST ? <ListRow title={t.seeAll} value={t.moreN(people.length - PEOPLE_FIRST)} chevron={false} onPress={() => setAll(true)} /> : null}
        {maybe > 0 ? <ListRow title={t.maybeMore(maybe)} /> : null}
      </ListGroup>
      <View style={styles.mt12}>
        <ListGroup tone="page">
          <ListRow icon="flag" danger title={t.report} onPress={onReport} />
        </ListGroup>
      </View>
    </Sheet>
  );
}

function Person({ id, host, me, myAnswer, hostName }: { id: string; host: boolean; me: boolean; myAnswer: Answer | null; hostName?: string }) {
  const p = useProfile(id).data;
  const name = p?.displayName ?? hostName ?? '';
  const sub = host ? `${t.host2} · ${t.personGoing.toLowerCase()}` : me && myAnswer === 'MAYBE' ? t.maybe : t.personGoing;
  return (
    <ListRow
      leading={<Avatar initials={p?.initials ?? '·'} uri={p?.avatarUrl} seed={id} size={40} ring={false} me={me} />}
      title={me ? `${name} ${t.you}` : name}
      subtitle={sub}
      onPress={() => safePush(me ? '/profil' : `/profil/${id}`)}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.chatBg },
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  white: { color: colors.white },
  pressed: { transform: [{ scale: 0.92 }] },
  head: { backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line, zIndex: 6 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 8, paddingBottom: 6 },
  who: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 2, paddingHorizontal: 4, borderRadius: 14 },
  whoPressed: { backgroundColor: colors.pressTint },
  whoText: { flex: 1, minWidth: 0, gap: 3 },
  nm: { fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 20, color: colors.ink },
  st: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16, color: colors.mute },
  pair: { width: 40, height: 40 },
  pairA: { position: 'absolute', left: 0, top: 0 },
  pairB: { position: 'absolute', right: 0, bottom: 0 },
  ev: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 2, marginHorizontal: 12, marginBottom: 12, padding: 8, borderRadius: 18, backgroundColor: colors.bg },
  evLink: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  date: { width: 48, height: 48, borderRadius: 13, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', gap: 1 },
  dateDow: { fontFamily: fonts.bodySemi, fontSize: 10.5, lineHeight: 11, letterSpacing: 0.42, color: colors.mute },
  dateDay: { fontFamily: fonts.display, fontSize: 19, lineHeight: 20, letterSpacing: -0.57, color: colors.ink },
  evText: { flex: 1, minWidth: 0, gap: 5 },
  evTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  evBtn: { height: 40, paddingHorizontal: 16 },
  list: { paddingTop: 4, paddingHorizontal: 12, paddingBottom: 16 },
  sk: { gap: 12, paddingTop: 16 },
  skMe: { alignSelf: 'flex-end' },
  locked: { paddingTop: 32 },
  joinRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  center: { textAlign: 'center', alignSelf: 'stretch' },
  empty: { paddingVertical: 24 },
  closes: { marginTop: 20 },
  pillWrap: { alignItems: 'center', marginTop: 14, marginBottom: 4 },
  pill: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.white,
    overflow: 'hidden',
    fontFamily: fonts.bodyMedium,
    fontSize: 12.5,
    color: colors.ink2,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 2 },
  first: { marginTop: 12 },
  me: { justifyContent: 'flex-end' },
  avsp: { width: 28 },
  col: { maxWidth: '80%', minWidth: 0 },
  colMe: { maxWidth: '80%' },
  bub: { paddingTop: 7, paddingBottom: 7, paddingLeft: 13, paddingRight: 11, borderRadius: 20 },
  bubMe: { backgroundColor: colors.ink },
  bubThem: { backgroundColor: colors.white },
  name: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 17, marginBottom: 2 },
  hostTag: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.mute },
  body: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 22, color: colors.ink },
  stRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3, marginTop: 1 },
  time: { fontFamily: fonts.body, fontSize: 11, color: colors.mute },
  timeMe: { color: colors.onInk72 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingTop: 6, paddingRight: 10, paddingLeft: 12, backgroundColor: colors.chatBg },
  field: { flex: 1, minWidth: 0, minHeight: 46, borderRadius: 23, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16, justifyContent: 'center' },
  input: { minWidth: 0, minHeight: 44, maxHeight: 120, paddingVertical: 11, fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  go: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  goOff: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  seg: { marginBottom: 4 },
  mt12: { marginTop: 12 },
  lbl: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 13, color: colors.mute, marginTop: 20, marginBottom: 10, marginHorizontal: 4 },
});

import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import type { EventAnswer, EventMessage, RsvpStatus } from '@/domain/types';
import { useCanUseEventChat, useEventMessages, useEventRsvps, useNoticeboard, usePostEventMessage, useProfile, useSetEventRsvp } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { isSameDay } from '@/lib/calendar';
import { dayMonth, formatTime, shortDate } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useLocalSet } from '@/lib/localSet';
import { safePush } from '@/lib/nav';
import { toast, useToastOffset } from '@/lib/toast';
import { colors, fonts, radius, sizes } from '@/theme/theme';
import { Avatar, Button, Icon, IconButton, OptionRow, Sheet, Skeleton, StateView, type IconName } from '@/components/ui';
import { Bubble, ChatDay, ChatHead, ChatInput, ChatRow, ChatSys, ChatTime, SenderName, chatDayLabel, chatStyles } from '@/components/chat/ChatParts';

const t = nb.meld27.eventChat;
const X = nb.xChat.event;
const MAX = 1000;
/** The chat closes a week after the arrangement (can_use_event_chat in 0101). */
const OPEN_AFTER = 7 * 86_400_000;
/** Names in the header before «og 9 til». */
const HEADER_NAMES = 3;
/** People in «Om gruppen» before «Vis alle». */
const PEOPLE_FIRST = 5;
/** The toast sits above the text field, or above the «Kommer» / «Kanskje» panel (board: 100 / 150). */
const TOAST_INPUT = 100;
const TOAST_JOIN = 150;

type Answer = 'GOING' | 'MAYBE' | 'NO';

/**
 * Gruppechat for an arrangement (0101, Ny-ArrangementChat): everyone who answered «Kommer» or «Kanskje»,
 * and the one who made it. Adults only. Read-only and then gone for the app a week after.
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
  const closed = !!post?.eventAt && Date.parse(post.eventAt) + OPEN_AFTER < openedAt;
  const members = (rsvps?.going ?? 0) + (rsvps?.maybe ?? 0) + 1;
  const time = post?.eventAt ? `kl. ${formatTime(post.eventAt)}` : '';
  const messages = data ?? [];
  const blocked = open.isFetched && !allowed;
  // «Kan ikke» (NOT_GOING, 0135) or no answer: not in the chat
  const answer: Answer = rsvps?.mine === 'GOING' || rsvps?.mine === 'MAYBE' ? rsvps.mine : 'NO';
  const lock: 'youth' | 'closed' | 'join' | null = !blocked ? null : me.isYouth ? 'youth' : closed ? 'closed' : 'join';
  useToastOffset(lock === 'join' ? TOAST_JOIN : TOAST_INPUT);

  // the host first, then those who come, then «Kanskje»
  const answers = rsvps?.answers ?? [];
  const memberIds = [post?.authorProfileId, ...answers.map((a) => a.profileId).filter((id) => id !== post?.authorProfileId)].filter((x): x is string => !!x);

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
  const answerWith = (a: Answer) => {
    if (a === answer) return;
    // «Kan ikke» is remembered since 0135, so the event page shows it too
    const status: RsvpStatus | null = a === 'NO' ? 'NOT_GOING' : a;
    setRsvp.mutate(status, {
      onSuccess: () => {
        haptics.light();
        toast.success(X.toast[a]);
        // «Kan ikke» takes me out of the chat, «Kommer» lets me in
        void open.refetch();
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };
  const toggleMute = () => {
    toggleMuted(noticeId);
    toast.info(muted ? X.unmuted : X.muted, { icon: 'bell' });
  };

  const rsvp: { line: string; tone: 'ok' | 'warn' | 'no'; icon: IconName } = isHost
    ? { line: X.rsvp.host(time), tone: 'ok', icon: 'check' }
    : answer === 'GOING'
      ? { line: X.rsvp.GOING(time), tone: 'ok', icon: 'check' }
      : answer === 'MAYBE'
        ? { line: X.rsvp.MAYBE(time), tone: 'warn', icon: 'clock' }
        : { line: X.rsvp.NO(time), tone: 'no', icon: 'x' };
  const day = post?.eventAt ? shortDate(post.eventAt).split(' ') : null;
  const hostFirst = host?.displayName.split(' ')[0];
  // three fixed lookups (hooks can't loop); the host is the first of them
  const n1 = useProfile(memberIds[1] ?? '').data;
  const n2 = useProfile(memberIds[2] ?? '').data;
  const names = [host, n1, n2].filter((p) => !!p).map((p) => p!.displayName.split(' ')[0]).slice(0, HEADER_NAMES);
  const whoLine = names.length ? t.who(names, Math.max(0, members - names.length)) : t.members(members);

  return (
    <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ChatHead
        onBack={back}
        face={<Faces hostId={post?.authorProfileId} more={Math.max(0, members - 1)} />}
        title={post?.title ?? nb.eventChat.title}
        sub={whoLine}
        onWho={() => setInfoOpen(true)}
        whoA11y={X.info}
        right={
          <IconButton
            icon="bell"
            variant="flat"
            accessibilityLabel={muted ? X.unmute : X.mute}
            onPress={toggleMute}
            style={muted ? styles.mutedBell : undefined}
          />
        }
      />
      {post ? (
        <Pressable accessibilityRole="link" accessibilityLabel={t.evA11y(post.title, post.eventAt ? `${shortDate(post.eventAt).toLocaleLowerCase('nb-NO')} ${time}` : '')} onPress={seeEvent} style={styles.pin}>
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
          <View style={styles.pinText}>
            <Text style={styles.pinTitle} numberOfLines={1}>
              {post.title}
            </Text>
            <View style={styles.pinLine}>
              <Icon name={rsvp.icon} size={13} color={rsvp.tone === 'ok' ? colors.limeDeep : rsvp.tone === 'warn' ? colors.warn : colors.mute} />
              <Text style={[styles.pinSub, rsvp.tone === 'warn' && styles.pinWarn, rsvp.tone === 'no' && styles.pinNo]} numberOfLines={1}>
                {rsvp.line}
              </Text>
            </View>
          </View>
          <View style={styles.see} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text style={styles.seeText}>{X.see}</Text>
          </View>
        </Pressable>
      ) : null}

      <ScrollView
        ref={scroll}
        style={styles.flex}
        contentContainerStyle={chatStyles.body}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        {open.isLoading || (allowed && isLoading) ? (
          <View style={styles.sk} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="event-chat-loading">
            <Skeleton width="62%" height={42} radius={20} />
            <Skeleton width="48%" height={42} radius={20} style={styles.skMe} />
            <Skeleton width="70%" height={66} radius={20} />
          </View>
        ) : lock === 'youth' ? (
          <StateView compact icon="lock" tone="neutral" title={t.locked.youth.title} body={X.youth} style={styles.locked} />
        ) : lock ? (
          <StateView compact icon={lock === 'join' ? 'users' : 'lock'} tone="neutral" title={t.locked[lock === 'join' ? 'notJoined' : 'closed'].title} style={styles.locked} />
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
        ) : (
          <>
            {hostFirst ? <ChatSys icon="pinned">{X.pinned(hostFirst)}</ChatSys> : null}
            {messages.length ? null : <Text style={styles.empty}>{X.empty}</Text>}
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const next = messages[i + 1];
              const newDay = !prev || !isSameDay(new Date(prev.createdAt), new Date(m.createdAt));
              const nextNewDay = !next || !isSameDay(new Date(next.createdAt), new Date(m.createdAt));
              return (
                <View key={m.id}>
                  {newDay ? <ChatDay label={chatDayLabel(m.createdAt)} /> : null}
                  <Line
                    m={m}
                    mine={m.authorProfileId === me.id}
                    host={m.authorProfileId === post?.authorProfileId}
                    first={newDay || prev?.authorProfileId !== m.authorProfileId}
                    last={nextNewDay || next?.authorProfileId !== m.authorProfileId}
                  />
                </View>
              );
            })}
            {closesAt ? <ChatSys>{t.closes(dayMonth(closesAt))}</ChatSys> : null}
          </>
        )}
      </ScrollView>

      {allowed ? (
        <ChatInput value={draft} onChangeText={(v) => setDraft(v.slice(0, MAX))} onSend={send} placeholder={X.placeholder} accessibilityLabel={t.inputLabel} maxLength={MAX} busy={postMsg.isPending} />
      ) : lock === 'join' ? (
        <View style={[styles.join, { paddingBottom: Math.max(34, insets.bottom + 10) }]}>
          <Text style={styles.joinText}>{X.join}</Text>
          <View style={styles.joinRow}>
            <Button label={X.maybe} variant="outline" block={false} loading={setRsvp.isPending && setRsvp.variables === 'MAYBE'} onPress={() => answerWith('MAYBE')} style={styles.flex} />
            <Button label={X.going} block={false} loading={setRsvp.isPending && setRsvp.variables === 'GOING'} onPress={() => answerWith('GOING')} style={styles.flex} />
          </View>
        </View>
      ) : lock === 'closed' ? (
        <View style={[styles.closed, { paddingBottom: Math.max(34, insets.bottom + 10) }]}>
          <Text style={styles.closedText}>
            <Text style={styles.closedLead}>{X.closedLead}</Text>
            {X.closedBody}
          </Text>
        </View>
      ) : null}

      <GroupSheet
        visible={infoOpen}
        onClose={() => setInfoOpen(false)}
        lead={X.infoLead([post?.eventAt ? `Kl. ${formatTime(post.eventAt)}` : '', post?.place ?? ''].filter(Boolean).join(' · '))}
        canAnswer={allowed && !isHost}
        answer={answer}
        onAnswer={answerWith}
        going={rsvps?.going ?? 0}
        maybe={rsvps?.maybe ?? 0}
        hostId={post?.authorProfileId}
        hostName={host?.displayName}
        answers={answers.filter((a) => a.profileId !== post?.authorProfileId)}
        members={members}
        meId={me.id}
        onReport={() => {
          setInfoOpen(false);
          safePush('/rapporter');
        }}
      />
    </KeyboardAvoidingView>
  );
}

/** The host's face and a lime «+11» (`.ac-av`). */
function Faces({ hostId, more }: { hostId?: string; more: number }) {
  const p = useProfile(hostId ?? '').data;
  return (
    <View style={styles.faces}>
      <Avatar initials={p?.initials ?? '·'} uri={p?.avatarUrl} seed={hostId ?? 'x'} size={30} ring style={styles.faceA} />
      <View style={[styles.faceB, styles.more]}>
        <Text style={styles.moreText}>{`+${more}`}</Text>
      </View>
    </View>
  );
}

/** One message; the name over the first of a run, the face and the time after the last (`.xm`). */
function Line({ m, mine, host, first, last }: { m: EventMessage; mine: boolean; host: boolean; first: boolean; last: boolean }) {
  const who = useProfile(m.authorProfileId).data;
  return (
    <>
      <ChatRow
        mine={mine}
        showFace={last}
        face={<Avatar initials={who?.initials ?? '·'} uri={who?.avatarUrl} seed={m.authorProfileId} size={sizes.chatFace} ring={false} />}
        name={!mine && first ? <SenderName name={who?.displayName ?? ''} tag={host ? X.host : undefined} /> : undefined}
      >
        <Bubble mine={mine}>{m.body}</Bubble>
      </ChatRow>
      {last ? <ChatTime mine={mine}>{formatTime(m.createdAt)}</ChatTime> : null}
    </>
  );
}

/** «Om gruppen»: my answer, the counts, who is in the chat, report. */
function GroupSheet({
  visible,
  onClose,
  lead,
  canAnswer,
  answer,
  onAnswer,
  going,
  maybe,
  hostId,
  hostName,
  answers,
  members,
  meId,
  onReport,
}: {
  visible: boolean;
  onClose: () => void;
  lead: string;
  canAnswer: boolean;
  answer: Answer;
  onAnswer: (a: Answer) => void;
  going: number;
  maybe: number;
  hostId?: string;
  hostName?: string;
  answers: EventAnswer[];
  members: number;
  meId: string;
  onReport: () => void;
}) {
  const [all, setAll] = useState(false);
  const people: { id: string; status: 'HOST' | 'GOING' | 'MAYBE'; party: number }[] = [
    ...(hostId ? [{ id: hostId, status: 'HOST' as const, party: 1 }] : []),
    ...answers.map((a) => ({ id: a.profileId, status: a.status, party: a.party })),
  ];
  const shown = all ? people : people.slice(0, PEOPLE_FIRST);
  return (
    <Sheet visible={visible} onClose={onClose} title={X.info} scroll heightRatio={0.88}>
      <Text style={styles.lead}>{lead}</Text>
      {canAnswer ? (
        <>
          <Text style={styles.gh}>{X.yourAnswer}</Text>
          <View style={styles.rsvp} accessibilityRole="radiogroup" accessibilityLabel={X.yourAnswer}>
            {(
              [
                ['GOING', X.going],
                ['MAYBE', X.maybe],
                ['NO', X.cant],
              ] as const
            ).map(([value, label]) => {
              const on = answer === value;
              return (
                <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onAnswer(value)} style={[styles.rsvpBtn, on && styles.rsvpOn]}>
                  <Text style={[styles.rsvpText, on && styles.rsvpTextOn]} numberOfLines={1}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
      <View style={styles.sum}>
        {X.sum(going, maybe).map((s, i) => (
          <Text key={s} style={styles.sumText}>
            {i ? `·  ${s}` : s}
          </Text>
        ))}
      </View>
      <Text style={styles.gh}>{X.members(members)}</Text>
      {shown.map((p) => (
        <Person key={p.id} id={p.id} status={p.status} party={p.party} me={p.id === meId} hostName={p.status === 'HOST' ? hostName : undefined} myAnswer={answer} />
      ))}
      {people.length > PEOPLE_FIRST ? <Button label={all ? X.showFewer : X.showAll(people.length)} variant="outline" size="sm" onPress={() => setAll(!all)} style={styles.mt12} /> : null}
      <View style={styles.mt12}>
        <OptionRow icon="flag" danger title={X.report} onPress={onReport} last />
      </View>
    </Sheet>
  );
}

function Person({ id, status, party, me, hostName, myAnswer }: { id: string; status: 'HOST' | 'GOING' | 'MAYBE'; party: number; me: boolean; hostName?: string; myAnswer: Answer }) {
  const p = useProfile(id).data;
  const name = p?.displayName ?? hostName ?? '';
  const mine = me && status !== 'HOST' ? myAnswer : null;
  const sub =
    status === 'HOST'
      ? X.hostSub
      : (mine ?? status) === 'MAYBE'
        ? X.personMaybe
        : mine === 'NO'
          ? X.personNo
          : party > 1
            ? `${X.personGoing} · ${party} personer`
            : X.personGoing;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}${me ? ` ${X.you}` : ''}, ${sub}`} onPress={() => safePush(me ? '/profil' : `/profil/${id}`)} style={styles.mem}>
      <Avatar initials={p?.initials ?? '·'} uri={p?.avatarUrl} seed={id} size={40} ring={false} me={me} />
      <View style={styles.flex}>
        <Text style={styles.memName} numberOfLines={1}>
          {me ? `${name} ${X.you}` : name}
        </Text>
        <Text style={styles.memSub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.white },
  flex: { flex: 1, minWidth: 0 },
  mt12: { marginTop: 12 },
  mutedBell: { opacity: 0.4 },
  faces: { width: 44, height: 40 },
  faceA: { position: 'absolute', left: 0, top: 0 },
  faceB: { position: 'absolute', right: 0, bottom: 0 },
  more: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.limeT, alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 0 2px ${colors.white}` },
  moreText: { fontFamily: fonts.display, fontSize: 10, color: colors.ink2 },
  pin: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 16, backgroundColor: colors.warm, boxShadow: `0 1px 0 ${colors.sand}`, zIndex: 4 },
  date: { width: sizes.chatDateW, height: sizes.chatDateH, borderRadius: radius.s, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  dateDow: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 11, letterSpacing: 0.66, color: colors.danger },
  dateDay: { fontFamily: fonts.display, fontSize: 19, lineHeight: 21, color: colors.ink },
  pinText: { flex: 1, minWidth: 0 },
  pinTitle: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 18, color: colors.ink },
  pinLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  pinSub: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 15, color: colors.limeDeep },
  pinWarn: { color: colors.warn },
  pinNo: { color: colors.mute },
  see: { minHeight: sizes.buttonSm, paddingHorizontal: 16, borderRadius: radius.button, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
  seeText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  sk: { gap: 12, paddingTop: 16 },
  skMe: { alignSelf: 'flex-end' },
  locked: { paddingTop: 32 },
  empty: { alignSelf: 'center', paddingVertical: 16, fontFamily: fonts.body, fontSize: 13.5, color: colors.mute, textAlign: 'center' },
  join: { paddingTop: 14, paddingHorizontal: 16, backgroundColor: colors.white, boxShadow: `0 -1px 0 ${colors.line}` },
  joinText: { marginBottom: 10, fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 18.2, color: colors.ink2, textAlign: 'center' },
  joinRow: { flexDirection: 'row', gap: 8 },
  closed: { paddingTop: 14, paddingHorizontal: 16, backgroundColor: colors.line2 },
  closedText: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 18.9, color: colors.ink2, textAlign: 'center' },
  closedLead: { fontFamily: fonts.bodyBold },
  lead: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute },
  gh: { marginTop: 16, marginBottom: 4, fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 13, letterSpacing: 0.65, textTransform: 'uppercase', color: colors.mute },
  rsvp: { flexDirection: 'row', gap: 8, marginTop: 8, marginBottom: 4 },
  rsvpBtn: { flex: 1, minHeight: sizes.chatRsvp, borderRadius: radius.day, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
  rsvpOn: { backgroundColor: colors.ink },
  rsvpText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  rsvpTextOn: { color: colors.white },
  sum: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 4 },
  sumText: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 17.5, color: colors.ink2 },
  mem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  memName: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  memSub: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 15.6, color: colors.mute },
});

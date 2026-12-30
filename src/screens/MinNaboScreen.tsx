import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from '@/components/ui/Image';
import { useFocusEffect, useRouter } from 'expo-router';
import type { MinNaboMessage } from '@/api/ApiClient';
import nb from '@/i18n/nb';
import { useMinNaboMarkRead, useMinNaboReply, useMinNaboThread, useMinNaboVote, useMySettings, useUpdateNotificationPrefs } from '@/api/queries';
import { withDefaultPrefs } from '@/api/ApiClient';
import { formatTime } from '@/lib/datetime';
import { isSameDay } from '@/lib/calendar';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useLocalSet } from '@/lib/localSet';
import { toast, useToastOffset } from '@/lib/toast';
import { CHIP_HIT_SLOP, colors, fonts, radius, sizes } from '@/theme/theme';
import { Button, Icon, IconButton, OptionRow, Pill, Sheet, Skeleton, StateView } from '@/components/ui';
import { Bubble, ChatDay, ChatHead, ChatInput, ChatRow, ChatTime, ChatTyping, chatDayLabel, chatStyles } from '@/components/chat/ChatParts';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { minnaboLinks, type MinNaboLink } from '@/domain/minnaboLinks';
import { safePush } from '@/lib/nav';

const logo = require('../../assets/logo-icon.png');
const t = nb.meld27.minnabo;
const X = nb.xChat.minnabo;
const MAX = 2000;
/** How long «MinNabo skriver» shows before a standard answer, so it reads as a reply and not a glitch. */
const ANSWER_DELAY_MS = 1200;
/** The toast sits above the text field (change log › toasts; `.xtoast` bottom 100 on the board). */
const TOAST_BOTTOM = 100;
/** «Trygt på MinNabo» stays hidden once closed (this phone). */
const TIP_KEY = 'minnabo.mnTipHidden.v1';

type Topic = (typeof t.topics)[number];
/** A standard answer to a topic chip. Shown on this phone only – the question itself goes to MinNabo. */
type LocalAnswer = { id: string; body: string; createdAt: string; links: string[] };
/** A reply the server didn't take: shown with «Ikke sendt · Prøv igjen» until it goes through. */
type Failed = { id: string; body: string; createdAt: string };
type Row = { m: MinNaboMessage; local?: LocalAnswer; failed?: boolean };

/**
 * The thread with «MinNabo» (0066, Ny-MinNabo): messages, news and polls from MinNabo, my answers,
 * and the topic chips with standard answers. Opened from the pinned row in Meldinger and from the varsel.
 */
export function MinNaboScreen() {
  const router = useRouter();
  const { data, isLoading, isError, isRefetching, refetch } = useMinNaboThread(true);
  const markRead = useMinNaboMarkRead();
  const reply = useMinNaboReply();
  const vote = useMinNaboVote();
  const youth = useCurrentUser().isYouth;
  const settings = useMySettings().data;
  const updatePrefs = useUpdateNotificationPrefs();
  const [hidden, toggleHidden] = useLocalSet(TIP_KEY);
  const [draft, setDraft] = useState('');
  const [used, setUsed] = useState<string[]>([]);
  const [answers, setAnswers] = useState<LocalAnswer[]>([]);
  const [failed, setFailed] = useState<Failed[]>([]);
  const [typing, setTyping] = useState(false);
  const [menu, setMenu] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const scroll = useRef<ScrollView>(null);
  useToastOffset(TOAST_BOTTOM);

  const messages = data ?? [];
  const unread = messages.some((m) => m.fromAdmin && !m.readAt);
  const mark = markRead.mutate;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  // seeing the thread reads it
  useEffect(() => {
    if (unread) mark();
  }, [unread, mark]);
  useEffect(() => {
    const list = timers.current;
    return () => list.forEach(clearTimeout);
  }, []);

  const prefs = withDefaultPrefs(settings?.notificationPrefs);
  const newsMuted = prefs.minnaboNews === false;
  const toggleNews = () => {
    setMenu(false);
    updatePrefs.mutate(
      { ...prefs, minnaboNews: newsMuted },
      { onSuccess: () => toast.success(newsMuted ? X.unmuted : X.muted, { icon: 'bell' }), onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)) },
    );
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/innboks'));
  const send = (body: string, answer?: Topic, retryId?: string) => {
    if (!body || reply.isPending) return;
    reply.mutate(body, {
      onSuccess: () => {
        haptics.light();
        if (retryId) {
          setFailed((f) => f.filter((x) => x.id !== retryId));
          toast.success(X.sent);
        }
        if (!answer) return;
        setTyping(true);
        timers.current.push(
          setTimeout(() => {
            setTyping(false);
            setAnswers((a) => [...a, { id: `local-${answer.key}`, body: answer.a, createdAt: new Date().toISOString(), links: answer.links }]);
          }, ANSWER_DELAY_MS),
        );
      },
      onError: (e) => {
        if (answer) {
          setUsed((u) => u.filter((k) => k !== answer.key));
          toast.error(serverMessage(e, nb.minnabo.sendFailed));
          return;
        }
        // what I wrote stays in the thread with «Prøv igjen», so nothing is lost
        if (!retryId) setFailed((f) => [...f, { id: `failed-${Date.now()}`, body, createdAt: new Date().toISOString() }]);
      },
    });
  };
  const sendDraft = () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    send(body);
  };
  const pickTopic = (topic: Topic) => {
    setUsed((u) => [...u, topic.key]);
    send(topic.q, topic);
  };
  const pick = (m: MinNaboMessage, option: number) => {
    if (!m.broadcastId || m.pollClosed || m.myVote === option) return;
    haptics.light();
    vote.mutate(
      { broadcastId: m.broadcastId, option },
      { onSuccess: () => toast.success(X.voted), onError: (e) => toast.error(serverMessage(e, nb.minnabo.voteFailed)) },
    );
  };

  // server messages, this phone's standard answers and my unsent replies, in time order
  const rows: Row[] = [
    ...messages.map((m) => ({ m })),
    ...answers.map((a) => ({ m: { id: a.id, fromAdmin: true, body: a.body, createdAt: a.createdAt, kind: 'MESSAGE' as const }, local: a })),
    ...failed.map((f) => ({ m: { id: f.id, fromAdmin: false, body: f.body, createdAt: f.createdAt, kind: 'MESSAGE' as const }, failed: true })),
  ].sort((a, b) => a.m.createdAt.localeCompare(b.m.createdAt));
  const topics = t.topics.filter((x) => !used.includes(x.key));
  const tip = !hidden.includes('tip');

  return (
    <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ChatHead
        onBack={back}
        face={<Logo size={sizes.chatHeadFace} />}
        title={X.name}
        titleAfter={
          <View accessible accessibilityLabel={X.official}>
            <Icon name="verified" size={15} color={colors.blue} />
          </View>
        }
        sub={X.sub}
        right={<IconButton icon="more" variant="flat" accessibilityLabel={X.options} onPress={() => setMenu(true)} />}
      />
      {tip ? (
        <View style={styles.tip} testID="minnabo-tip">
          <Icon name="shield" size={18} color={colors.ink} />
          <View style={styles.flex}>
            <Text style={styles.tipTitle}>{X.tipTitle}</Text>
            <Text style={styles.tipSub}>{X.tipSub}</Text>
          </View>
          <IconButton icon="x" variant="flat" accessibilityLabel={X.tipHide} onPress={() => toggleHidden('tip')} />
        </View>
      ) : null}

      <ScrollView
        ref={scroll}
        style={styles.flex}
        contentContainerStyle={chatStyles.body}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        {isLoading ? (
          <View style={styles.sk} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="minnabo-loading">
            <Skeleton width="76%" height={72} radius={20} />
            <Skeleton width="50%" height={42} radius={20} style={styles.skMe} />
            <Skeleton width="80%" height={96} radius={20} />
          </View>
        ) : isError ? (
          <StateView
            compact
            icon="wifioff"
            tone="neutral"
            title={nb.meld27.meldinger.errorTitle}
            body={nb.meld27.meldinger.errorBody}
            actionLabel={isRefetching ? nb.meld27.meldinger.retrying : nb.meld27.meldinger.retry}
            actionIcon="refresh"
            onAction={() => void refetch()}
            style={styles.error}
          />
        ) : (
          <>
            {rows.length ? null : <Text style={styles.empty}>{X.empty}</Text>}
            {rows.map((r, i) => {
              const prev = rows[i - 1]?.m;
              const newDay = !prev || !isSameDay(new Date(prev.createdAt), new Date(r.m.createdAt));
              return (
                <View key={r.m.id}>
                  {newDay ? <ChatDay label={chatDayLabel(r.m.createdAt)} /> : null}
                  {r.m.fromAdmin ? (
                    <FromMinNabo m={r.m} local={r.local} youth={youth} onPick={pick} />
                  ) : (
                    <Mine m={r.m} failed={!!r.failed} onRetry={() => send(r.m.body, undefined, r.m.id)} />
                  )}
                </View>
              );
            })}
            {/* the topic chips: one tap asks MinNabo a common question (`.mn-faq`) */}
            {topics.length ? (
              <View>
                <ChatRow mine={false} showFace face={<Logo size={sizes.chatFace} />}>
                  <Bubble mine={false}>{X.faq}</Bubble>
                </ChatRow>
                <View style={styles.faq} accessibilityLabel={t.topicsLabel}>
                  {topics.map((x) => (
                    <FaqChip key={x.key} label={x.label} onPress={() => pickTopic(x)} />
                  ))}
                </View>
              </View>
            ) : null}
            {typing ? <ChatTyping name={X.name} /> : null}
          </>
        )}
      </ScrollView>

      <ChatInput value={draft} onChangeText={(v) => setDraft(v.slice(0, MAX))} onSend={sendDraft} placeholder={X.placeholder} maxLength={MAX} />

      <Sheet visible={menu} onClose={() => setMenu(false)} kind="menu">
        <OptionRow icon="bell" title={newsMuted ? X.unmute : X.mute} sub={X.muteSub} onPress={toggleNews} />
        <OptionRow
          icon="info"
          title={X.help}
          onPress={() => {
            setMenu(false);
            safePush('/hjelp');
          }}
        />
        <OptionRow
          icon="shield"
          title={X.safety}
          last
          onPress={() => {
            setMenu(false);
            safePush('/sikkerhet');
          }}
        />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

/** The MinNabo mark on an ink disc (`.mn-logo`). */
function Logo({ size }: { size: number }) {
  return (
    <View style={[styles.logo, { width: size, height: size, borderRadius: size / 2 }]}>
      <Image source={logo} style={{ width: size * 0.62, height: size * 0.62 }} resizeMode="contain" accessibilityIgnoresInvertColors />
    </View>
  );
}

function Mine({ m, failed, onRetry }: { m: MinNaboMessage; failed: boolean; onRetry: () => void }) {
  return (
    <>
      <ChatRow mine>
        <Bubble mine>{m.body}</Bubble>
      </ChatRow>
      {failed ? (
        <View style={styles.err}>
          <Icon name="alert" size={13} color={colors.danger} />
          <Text style={styles.errText}>{X.notSent}</Text>
          <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}>
            <Text style={styles.errRetry}>{X.retry}</Text>
          </Pressable>
        </View>
      ) : (
        <ChatTime mine>{formatTime(m.createdAt)}</ChatTime>
      )}
    </>
  );
}

function FromMinNabo({ m, local, youth, onPick }: { m: MinNaboMessage; local?: LocalAnswer; youth: boolean; onPick: (m: MinNaboMessage, option: number) => void }) {
  const links = minnaboLinks(m.attachments, youth);
  const extra = (local?.links ?? []).map((k) => t.answerLinks[k]).filter(Boolean);
  const buttons = [...links.filter((l): l is Extract<MinNaboLink, { kind: 'button' }> => l.kind === 'button').map((l) => ({ key: l.key, label: l.label, path: l.path })), ...extra.map((l) => ({ key: l.path, label: l.label, path: l.path }))];
  const cards = links.filter((l): l is Extract<MinNaboLink, { kind: 'card' }> => l.kind === 'card');
  const card = m.kind !== 'MESSAGE';
  return (
    <>
      {card ? (
        <View style={styles.card} testID={buttons.length || cards.length ? 'minnabo-links' : undefined}>
          <View style={[styles.cardBody, m.kind === 'POLL' && styles.cardBodyPoll]}>
            <Pill label={m.kind === 'POLL' ? t.poll : t.news} tone={m.kind === 'POLL' ? 'sand' : 'lime'} style={styles.pill} />
            {m.title ? <Text style={styles.cardTitle}>{m.title}</Text> : null}
            {m.kind === 'POLL' && !m.title ? <Text style={styles.cardTitle}>{m.body}</Text> : m.body ? <Text style={[styles.cardText, m.kind === 'POLL' && styles.cardTextPoll]}>{m.body}</Text> : null}
            {m.kind !== 'POLL'
              ? buttons.map((b) => <Button key={b.key} label={b.label} variant="fill" size="sm" onPress={() => safePush(b.path)} style={styles.cardBtn} />)
              : null}
          </View>
          {m.kind === 'POLL' && m.pollOptions ? <Poll m={m} onPick={onPick} /> : null}
        </View>
      ) : (
        <ChatRow mine={false} showFace face={<Logo size={sizes.chatFace} />}>
          <Bubble mine={false}>{m.body}</Bubble>
        </ChatRow>
      )}
      {(!card && buttons.length) || cards.length ? (
        <View testID={card ? undefined : 'minnabo-links'}>
          {!card && buttons.length ? (
            <View style={styles.faq}>
              {buttons.map((b) => (
                <FaqChip key={b.key} label={b.label} onPress={() => safePush(b.path)} />
              ))}
            </View>
          ) : null}
          {cards.length ? (
            <View style={styles.org}>
              {cards.map((c) => (
                <OrgCard key={c.key} link={c} />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      <ChatTime mine={false}>{formatTime(m.createdAt)}</ChatTime>
    </>
  );
}

/** `.mn-poll` – options as bars; the result shows after I vote or when the poll has closed. */
function Poll({ m, onPick }: { m: MinNaboMessage; onPick: (m: MinNaboMessage, option: number) => void }) {
  const total = (m.pollCounts ?? []).reduce((a, b) => a + b, 0);
  const shown = !!m.pollCounts && (!!m.myVote || !!m.pollClosed);
  return (
    <>
      <View style={styles.poll} accessibilityRole="radiogroup">
        {(m.pollOptions ?? []).map((label, i) => {
          const option = i + 1;
          const mine = m.myVote === option;
          const count = m.pollCounts?.[i];
          const pct = !shown || count === undefined ? undefined : total ? Math.round((count / total) * 100) : 0;
          return (
            <Pressable
              key={label}
              accessibilityRole="radio"
              accessibilityState={{ selected: mine, disabled: !!m.pollClosed }}
              accessibilityLabel={t.optionA11y(label, mine, pct)}
              disabled={!!m.pollClosed}
              onPress={() => onPick(m, option)}
              style={[styles.option, !shown && styles.optionVote]}
            >
              {pct !== undefined ? <View style={[styles.fill, mine && styles.fillMe, { width: `${pct}%` }]} /> : null}
              <Text style={styles.optionText} numberOfLines={1}>
                {label}
              </Text>
              {pct !== undefined ? <Text style={styles.optionText}>{`${pct} %`}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      {shown ? <Text style={styles.pollFoot}>{m.pollClosed ? X.pollClosed(total) : X.pollVoted(total)}</Text> : null}
    </>
  );
}

/** `.mn-faq .xchip` – white with a 1.5 ink ring, 36 high. */
function FaqChip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={CHIP_HIT_SLOP} style={({ pressed }) => [styles.faqChip, pressed && styles.pressed]}>
      <Text style={styles.faqText} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const CARD_ICON = { partner: 'building', nabolag: 'home', lag: 'users' } as const;

/** `.mn-org a` – a business, nabolag or lag MinNabo attached. */
function OrgCard({ link }: { link: Extract<MinNaboLink, { kind: 'card' }> }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${link.name}${link.sub ? `. ${link.sub}` : ''}. ${link.cta}`}
      onPress={() => safePush(link.path)}
      style={({ pressed }) => [styles.orgRow, pressed && styles.pressed]}
    >
      <View style={styles.orgLogo}>
        {link.logo ? <Image source={{ uri: link.logo }} style={styles.orgImg} resizeMode="cover" accessibilityIgnoresInvertColors /> : <Icon name={CARD_ICON[link.type]} size={18} color={colors.ink} />}
      </View>
      <View style={styles.flex}>
        <Text style={styles.orgName} numberOfLines={1}>
          {link.name}
        </Text>
        {link.sub ? (
          <Text style={styles.orgSub} numberOfLines={1}>
            {link.sub}
          </Text>
        ) : null}
      </View>
      <Icon name="right" size={16} color={colors.mute} />
    </Pressable>
  );
}

/** Cards and the topic chips start where a bubble starts: after the 28 face and the 8 gap (`margin-left: 36px`). */
const INDENT = sizes.chatFace + 8;

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.white },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.8 },
  logo: { backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4, paddingLeft: 16, paddingRight: 8, backgroundColor: colors.limeT },
  tipTitle: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 16.2, color: colors.ink },
  tipSub: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.ink2 },
  sk: { gap: 12, paddingTop: 12 },
  skMe: { alignSelf: 'flex-end' },
  error: { paddingTop: 24 },
  empty: { alignSelf: 'center', paddingVertical: 16, fontFamily: fonts.body, fontSize: 13.5, color: colors.mute },
  faq: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4, marginLeft: INDENT },
  faqChip: { minHeight: 36, paddingHorizontal: 15, borderRadius: 18, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.white, justifyContent: 'center' },
  faqText: { fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.ink },
  card: { alignSelf: 'flex-start', width: sizes.chatCard, maxWidth: '84%', marginVertical: 2, marginLeft: INDENT, borderRadius: radius.chatBubble, borderWidth: 1, borderColor: colors.ringIb, overflow: 'hidden', backgroundColor: colors.white },
  cardBody: { paddingTop: 12, paddingHorizontal: 14, paddingBottom: 14 },
  cardBodyPoll: { paddingBottom: 10 },
  pill: { alignSelf: 'flex-start' },
  cardTitle: { marginTop: 6, fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20, color: colors.ink },
  cardText: { marginTop: 4, marginBottom: 12, fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.ink2 },
  cardTextPoll: { marginBottom: 0 },
  cardBtn: { alignSelf: 'stretch' },
  poll: { gap: 8, paddingHorizontal: 14, paddingBottom: 14 },
  option: {
    minHeight: sizes.chatPollOption,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: radius.chatPoll,
    backgroundColor: colors.line2,
    overflow: 'hidden',
  },
  optionVote: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.ringIb },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.limeT },
  fillMe: { backgroundColor: colors.lime },
  optionText: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  pollFoot: { paddingHorizontal: 14, paddingBottom: 14, marginTop: -2, fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 12.5, color: colors.mute },
  org: { gap: 8, alignSelf: 'flex-start', width: sizes.chatCard, maxWidth: '84%', marginLeft: INDENT, marginTop: 4 },
  orgRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.chatOrg, borderWidth: 1, borderColor: colors.ringIb },
  orgLogo: { width: 36, height: 36, borderRadius: radius.chatOrgLogo, backgroundColor: colors.limeT, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  orgImg: { width: 36, height: 36 },
  orgName: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16.8, color: colors.ink },
  orgSub: { marginTop: 2, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  err: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end', marginTop: 2, marginHorizontal: 4, marginBottom: 6 },
  errText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.danger },
  errRetry: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.ink, textDecorationLine: 'underline', paddingVertical: 6 },
});

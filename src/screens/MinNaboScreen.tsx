import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from '@/components/ui/Image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MinNaboMessage } from '@/api/ApiClient';
import nb from '@/i18n/nb';
import { useMinNaboMarkRead, useMinNaboReply, useMinNaboThread, useMinNaboVote } from '@/api/queries';
import { formatTime } from '@/lib/datetime';
import { formatDayLabel, isSameDay } from '@/lib/calendar';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, shadow, text } from '@/theme/theme';
import { Button, Chip, Icon, IconButton, Skeleton, StateView, TypingIndicator, VerifiedIcon } from '@/components/ui';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { minnaboLinks, type MinNaboLink } from '@/domain/minnaboLinks';
import { safePush } from '@/lib/nav';

const WEB_ROWS = Platform.OS === 'web' ? 1 : undefined;

const logo = require('../../assets/logo-icon.png');
const t = nb.meld27.minnabo;
const MAX = 2000;
/** How long «MinNabo skriver» shows before a standard answer, so it reads as a reply and not a glitch. */
const ANSWER_DELAY_MS = 1200;

type Topic = (typeof t.topics)[number];
/** A standard answer to a topic chip. Shown on this phone only – the question itself goes to MinNabo. */
type LocalAnswer = { id: string; body: string; createdAt: string; links: string[] };
type Row = { m: MinNaboMessage; local?: LocalAnswer };

/**
 * The thread with «MinNabo» (0066, MinNabo.dc.html): messages, news and polls from MinNabo,
 * and my answers. Opened from the pinned row in Meldinger and from the varsel.
 */
export function MinNaboScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data, isLoading, isError, isRefetching, refetch } = useMinNaboThread(true);
  const markRead = useMinNaboMarkRead();
  const reply = useMinNaboReply();
  const vote = useMinNaboVote();
  const youth = useCurrentUser().isYouth;
  const [draft, setDraft] = useState('');
  const [used, setUsed] = useState<string[]>([]);
  const [answers, setAnswers] = useState<LocalAnswer[]>([]);
  const [typing, setTyping] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const scroll = useRef<ScrollView>(null);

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

  const back = () => (router.canGoBack() ? router.back() : router.replace('/innboks'));
  const ask = (body: string, answer?: Topic) => {
    if (!body || reply.isPending) return;
    reply.mutate(body, {
      onSuccess: () => {
        haptics.light();
        if (!answer) {
          setDraft('');
          return;
        }
        setTyping(true);
        timers.current.push(
          setTimeout(() => {
            setTyping(false);
            setAnswers((a) => [...a, { id: `local-${answer.key}`, body: answer.a, createdAt: new Date().toISOString(), links: answer.links }]);
          }, ANSWER_DELAY_MS),
        );
      },
      onError: (e) => {
        if (answer) setUsed((u) => u.filter((k) => k !== answer.key));
        toast.error(serverMessage(e, nb.minnabo.sendFailed));
      },
    });
  };
  const pickTopic = (topic: Topic) => {
    setUsed((u) => [...u, topic.key]);
    ask(topic.q, topic);
  };
  const pick = (m: MinNaboMessage, option: number) => {
    if (!m.broadcastId || m.pollClosed || m.myVote === option) return;
    haptics.light();
    vote.mutate({ broadcastId: m.broadcastId, option }, { onError: (e) => toast.error(serverMessage(e, nb.minnabo.voteFailed)) });
  };

  // server messages and this phone's standard answers, in time order
  const rows: Row[] = [
    ...messages.map((m) => ({ m })),
    ...answers.map((a) => ({ m: { id: a.id, fromAdmin: true, body: a.body, createdAt: a.createdAt, kind: 'MESSAGE' as const }, local: a })),
  ].sort((a, b) => a.m.createdAt.localeCompare(b.m.createdAt));
  const topics = t.topics.filter((x) => !used.includes(x.key));
  const canSend = !!draft.trim() && !reply.isPending;

  return (
    <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.head}>
        <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
          <IconButton icon="back" variant="ghost" accessibilityLabel={nb.chat.back} onPress={back} />
          <View style={styles.who} accessible accessibilityLabel={`${t.name}, ${t.official}`}>
            <Logo size={40} />
            <View style={styles.whoText}>
              <View style={styles.nmRow}>
                <Text style={styles.nm}>{t.name}</Text>
                <VerifiedIcon size={16} />
              </View>
              <Text style={styles.st}>{t.official}</Text>
            </View>
          </View>
          <IconButton icon="info" variant="ghost" accessibilityLabel={t.help} onPress={() => safePush('/hjelp')} />
        </View>
        <View style={styles.ctx}>
          <View style={styles.ctxTh}>
            <Icon name="shield" size={22} color={colors.ink} />
          </View>
          <View style={styles.ctxText}>
            <Text style={styles.ctxTitle} numberOfLines={1}>
              {t.safeTitle}
            </Text>
            <Text style={styles.ctxSub} numberOfLines={1}>
              {t.safeSub}
            </Text>
          </View>
          <Button label={t.safeTips} variant="white" size="sm" block={false} onPress={() => safePush('/sikkerhet')} style={styles.ctxBtn} />
        </View>
      </View>

      <ScrollView
        ref={scroll}
        style={styles.flex}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        <View style={styles.intro}>
          <Logo size={56} />
          <Text style={[text.title, styles.introTitle]} accessibilityRole="header">
            {t.name}
          </Text>
          <Text style={[text.tSmall, styles.center]}>{t.lead}</Text>
        </View>

        {isLoading ? (
          <View style={styles.sk} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="minnabo-loading">
            <Skeleton width="76%" height={72} radius={21} />
            <Skeleton width="50%" height={42} radius={21} style={styles.skMe} />
            <Skeleton width="80%" height={96} radius={21} />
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
        ) : rows.length ? (
          rows.map((r, i) => {
            const prev = rows[i - 1]?.m;
            const next = rows[i + 1]?.m;
            const newDay = !prev || !isSameDay(new Date(prev.createdAt), new Date(r.m.createdAt));
            const nextNewDay = !next || !isSameDay(new Date(next.createdAt), new Date(r.m.createdAt));
            const first = newDay || prev?.fromAdmin !== r.m.fromAdmin;
            const last = nextNewDay || next?.fromAdmin !== r.m.fromAdmin;
            return (
              <View key={r.m.id}>
                {newDay ? (
                  <View style={styles.pillWrap}>
                    <Text style={[styles.pill, shadow.card]}>{formatDayLabel(new Date(r.m.createdAt))}</Text>
                  </View>
                ) : null}
                {r.m.fromAdmin ? (
                  <FromMinNabo m={r.m} local={r.local} youth={youth} first={first} last={last} onPick={pick} />
                ) : (
                  <Mine m={r.m} first={first} last={last} />
                )}
              </View>
            );
          })
        ) : (
          <Text style={[text.tSmall, styles.center, styles.empty]}>{t.empty}</Text>
        )}
        {typing ? (
          <View style={[styles.row, styles.first]}>
            <Logo size={28} />
            <TypingIndicator name={t.name} />
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.composer, { paddingBottom: Math.max(28, insets.bottom + 10) }]}>
        {!isLoading && !isError && !typing && topics.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.qr} accessibilityLabel={t.topicsLabel}>
            {topics.map((x) => (
              <Chip key={x.key} label={x.label} size="sm" onPress={() => pickTopic(x)} style={styles.qrChip} />
            ))}
          </ScrollView>
        ) : null}
        <View style={styles.crow}>
          <View style={[styles.field, shadow.card]}>
            <TextInput
              value={draft}
              onChangeText={(v) => setDraft(v.slice(0, MAX))}
              onSubmitEditing={() => ask(draft.trim())}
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
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onPress={() => ask(draft.trim())}
            style={({ pressed }) => [styles.go, !canSend && [styles.goOff, shadow.card], pressed && styles.pressed]}
          >
            <Icon name="send" size={21} color={canSend ? colors.lime : colors.faint} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** The MinNabo mark on a white disc with a hairline (`.av.mn-logo`). */
function Logo({ size }: { size: number }) {
  return (
    <View style={[styles.logo, { width: size, height: size, borderRadius: size / 2 }]}>
      <Image source={logo} style={{ width: size * 0.62, height: size * 0.62 }} accessibilityIgnoresInvertColors />
    </View>
  );
}

/** Bubble corners (`.bub.f/.m/.l`): a run of bubbles from one side shares a single rounded outline. */
function corners(mine: boolean, first: boolean, last: boolean) {
  const side = mine ? 'Right' : 'Left';
  const join = 8;
  return {
    ...(!last ? { [`borderBottom${side}Radius`]: join } : null),
    ...(!first ? { [`borderTop${side}Radius`]: join } : null),
  };
}

function Mine({ m, first, last }: { m: MinNaboMessage; first: boolean; last: boolean }) {
  return (
    <View style={[styles.row, styles.me, first && styles.first]}>
      <View style={[styles.colMe, styles.bub, styles.bubMe, corners(true, first, last)]}>
        <Text style={[styles.body, styles.white]}>{m.body}</Text>
        <View style={styles.stRow}>
          <Text style={[styles.time, styles.timeMe]}>{formatTime(m.createdAt)}</Text>
          <Icon name="checks" size={15} color={colors.lime} />
        </View>
      </View>
    </View>
  );
}

function FromMinNabo({
  m,
  local,
  youth,
  first,
  last,
  onPick,
}: {
  m: MinNaboMessage;
  local?: LocalAnswer;
  youth: boolean;
  first: boolean;
  last: boolean;
  onPick: (m: MinNaboMessage, option: number) => void;
}) {
  const links = minnaboLinks(m.attachments, youth);
  const extra = (local?.links ?? []).map((k) => t.answerLinks[k]).filter(Boolean);
  const total = (m.pollCounts ?? []).reduce((a, b) => a + b, 0);
  const rich = !!m.title || m.kind !== 'MESSAGE' || links.length > 0 || extra.length > 0;
  return (
    <View style={[styles.row, first && styles.first]}>
      {last ? <Logo size={28} /> : <View style={styles.avsp} />}
      <View style={[styles.col, styles.bub, styles.bubThem, rich && styles.rich, corners(false, first, last)]}>
        {m.kind !== 'MESSAGE' ? (
          <View style={styles.kindRow}>
            <Icon name={m.kind === 'POLL' ? 'chart' : 'sparkle'} size={14} color={colors.mute} />
            <Text style={styles.kind}>{m.kind === 'POLL' ? t.poll : t.news}</Text>
          </View>
        ) : null}
        {m.title ? (
          <Text style={styles.title} accessibilityRole="header">
            {m.title}
          </Text>
        ) : null}
        {m.body ? <Text style={styles.body}>{m.body}</Text> : null}

        {m.kind === 'POLL' && m.pollOptions ? (
          <View style={styles.options} accessibilityRole="radiogroup">
            {m.pollOptions.map((label, i) => {
              const option = i + 1;
              const mine = m.myVote === option;
              const count = m.pollCounts?.[i];
              const pct = count === undefined ? undefined : total ? Math.round((count / total) * 100) : 0;
              return (
                <Pressable
                  key={label}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: mine, disabled: !!m.pollClosed }}
                  accessibilityLabel={t.optionA11y(label, mine, pct)}
                  disabled={!!m.pollClosed}
                  onPress={() => onPick(m, option)}
                  style={[styles.option, mine && styles.optionMine]}
                >
                  {pct !== undefined ? <View style={[styles.fill, { width: `${pct}%` }]} /> : null}
                  <Text style={[styles.optionText, mine && styles.optionTextMine]}>{label}</Text>
                  {mine ? <Icon name="check" size={16} color={colors.ink} /> : null}
                  {pct !== undefined ? <Text style={styles.pct}>{`${pct} %`}</Text> : null}
                </Pressable>
              );
            })}
            {m.pollClosed || m.myVote ? <Text style={styles.pollMeta}>{m.pollClosed ? t.pollClosed(total) : t.pollVoted(total)}</Text> : null}
          </View>
        ) : null}

        {links.length || extra.length ? (
          <View style={styles.links} testID="minnabo-links">
            {links.map((l) => (l.kind === 'button' ? <LinkButton key={l.key} label={l.label} path={l.path} /> : <LinkCard key={l.key} link={l} />))}
            {extra.map((l) => (
              <LinkButton key={l.path} label={l.label} path={l.path} />
            ))}
          </View>
        ) : null}
        {rich ? (
          <Text style={[styles.time, styles.timeBelow]}>{formatTime(m.createdAt)}</Text>
        ) : (
          <View style={styles.stRow}>
            <Text style={styles.time}>{formatTime(m.createdAt)}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

/** A button MinNabo attached: «Se Fellesskap», «Velg kommune» … (`.b-fill`) */
function LinkButton({ label, path }: { label: string; path: string }) {
  return <Button label={label} variant="fill" size="sm" onPress={() => safePush(path)} />;
}

const CARD_ICON = { partner: 'building', nabolag: 'home', lag: 'award' } as const;

/** A business, nabolag or lag MinNabo attached (`.mn-card`). */
function LinkCard({ link }: { link: Extract<MinNaboLink, { kind: 'card' }> }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${link.name}${link.sub ? `. ${link.sub}` : ''}. ${link.cta}`}
      onPress={() => safePush(link.path)}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.cardTh}>
        {link.logo ? (
          <Image source={{ uri: link.logo }} style={styles.cardImg} resizeMode="cover" accessibilityIgnoresInvertColors />
        ) : (
          <Icon name={CARD_ICON[link.type]} size={20} color={colors.ink} />
        )}
      </View>
      <View style={styles.flex}>
        <Text style={styles.cardName} numberOfLines={1}>
          {link.name}
        </Text>
        {link.sub ? (
          <Text style={styles.cardSub} numberOfLines={1}>
            {link.sub}
          </Text>
        ) : null}
      </View>
      <Icon name="right" size={16} color={colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.chatBg },
  flex: { flex: 1, minWidth: 0 },
  white: { color: colors.white },
  pressed: { transform: [{ scale: 0.92 }] },
  head: { backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line, zIndex: 6 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 8, paddingBottom: 6 },
  who: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 2, paddingHorizontal: 4 },
  whoText: { flex: 1, minWidth: 0, gap: 3 },
  nmRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nm: { fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 20, color: colors.ink },
  st: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16, color: colors.mute },
  logo: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ctx: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 2, marginHorizontal: 12, marginBottom: 12, padding: 8, borderRadius: 18, backgroundColor: colors.bg },
  ctxTh: { width: 48, height: 48, borderRadius: 13, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  ctxText: { flex: 1, minWidth: 0, gap: 5 },
  ctxTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  ctxSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16, color: colors.mute },
  ctxBtn: { height: 40, paddingHorizontal: 16 },
  list: { paddingTop: 4, paddingHorizontal: 12, paddingBottom: 16 },
  intro: { alignItems: 'center', gap: 6, paddingTop: 20, paddingHorizontal: 16, paddingBottom: 4 },
  introTitle: { marginTop: 4, textAlign: 'center' },
  // Full width, then centred line by line: a shrink-wrapped Text in a centred column can look left-aligned.
  center: { textAlign: 'center', alignSelf: 'stretch' },
  empty: { paddingVertical: 16 },
  error: { paddingTop: 24 },
  sk: { gap: 12, paddingTop: 12 },
  skMe: { alignSelf: 'flex-end' },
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
  col: { maxWidth: '84%', minWidth: 0 },
  colMe: { maxWidth: '78%' },
  bub: { paddingTop: 8, paddingBottom: 7, paddingLeft: 13, paddingRight: 11, borderRadius: 20 },
  bubMe: { backgroundColor: colors.ink },
  bubThem: { backgroundColor: colors.white },
  rich: { paddingTop: 12, paddingHorizontal: 14, paddingBottom: 9 },
  kindRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  kind: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.mute },
  title: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 21, color: colors.ink, marginBottom: 4 },
  body: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 22, color: colors.ink },
  stRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3, marginTop: 2 },
  time: { fontFamily: fonts.body, fontSize: 11, color: colors.mute },
  timeMe: { color: colors.onInk72 },
  timeBelow: { alignSelf: 'flex-end', marginTop: 8 },
  options: { gap: 8, marginTop: 12 },
  option: {
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
  },
  optionMine: { borderWidth: 1.5, borderColor: colors.ink },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.fill },
  optionText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14.5, color: colors.ink },
  optionTextMine: { fontFamily: fonts.bodySemi },
  pct: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  pollMeta: { fontFamily: fonts.body, fontSize: 12.5, color: colors.mute },
  links: { gap: 8, marginTop: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, paddingLeft: 8, paddingRight: 12, borderRadius: 16, backgroundColor: colors.bg },
  cardPressed: { backgroundColor: colors.fill },
  cardTh: { width: 40, height: 40, borderRadius: radius.s, overflow: 'hidden', backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  cardImg: { width: 40, height: 40 },
  cardName: { fontFamily: fonts.bodySemi, fontSize: 14.5, color: colors.ink },
  cardSub: { fontFamily: fonts.body, fontSize: 13, color: colors.mute },
  composer: { backgroundColor: colors.chatBg, paddingTop: 2 },
  qr: { gap: 8, paddingHorizontal: 10, paddingTop: 4, paddingBottom: 6 },
  qrChip: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, height: 38, borderRadius: 19 },
  crow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingTop: 4, paddingRight: 10, paddingLeft: 12 },
  field: { flex: 1, minWidth: 0, minHeight: 46, borderRadius: 23, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16, justifyContent: 'center' },
  input: { minWidth: 0, minHeight: 44, maxHeight: 120, paddingVertical: 11, fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  go: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  goOff: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
});

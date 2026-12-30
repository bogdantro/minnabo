import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { inEventChat, type NoticeboardPost, type NoticeReactionEmoji } from '@/domain/types';
import nb from '@/i18n/nb';
import {
  useEventRsvps,
  useNoticePoll,
  useNoticeQueue,
  useNoticeReactions,
  useNoticeReservations,
  useProfile,
  useReserveNotice,
  useSetEventRsvp,
  useSetNoticeReaction,
  useSettleReservation,
  useVoteNoticePoll,
} from '@/api/queries';
import { formatTime, monthShort, shortDate } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { REACTIONS } from '@/domain/reactions';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, shadow, text } from '@/theme/theme';
import { Avatar, Button, Icon, StatusTag } from '@/components/ui';

const BOTTOM = 100;
/** «Ingen har svart ennå» shows on an oppslag nobody has answered after this long. */
export const ANSWER_PROMPT_AFTER = 24 * 60 * 60 * 1000;
/** The group chat stays open a week after the arrangement (can_use_event_chat in 0101). */
const CHAT_OPEN_AFTER = 7 * 86_400_000;

const fail = (e: unknown) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: BOTTOM });

/** Is this oppslag an arrangement (a dugnad or any other kind)? */
export const isEvent = (p: Pick<NoticeboardPost, 'isDugnad' | 'eventType'>) => !!p.isDugnad || !!p.eventType;

/** `.ot-box` – the grey box inside a post that holds an arrangement, a queue, a poll or a loan. */
export function PostBox({ children, row = false, style, testID }: { children: ReactNode; row?: boolean; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <View style={[styles.box, row && styles.boxRow, style]} testID={testID}>
      {children}
    </View>
  );
}

/** `.ot-date` – «JAN / 2» on a white tile. */
export function DateTile({ iso }: { iso: string }) {
  return (
    <View style={[styles.dateTile, shadow.card]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={styles.dateMon}>{monthShort(iso).toUpperCase()}</Text>
      <Text style={styles.dateDay}>{new Date(iso).getDate()}</Text>
    </View>
  );
}

// ------------------------------------------------------------------
// Arrangement: when, who comes, «Kommer» / «Kanskje», the group chat
// ------------------------------------------------------------------
export function EventPanel({
  post,
  mine,
  youth,
  now,
  showWhen = true,
  onLeave,
  children,
}: {
  post: NoticeboardPost;
  mine: boolean;
  youth: boolean;
  now: number;
  /** off where the date is already shown above (the popup in «Skjer i nærheten») */
  showWhen?: boolean;
  /** called before going to the group chat, so a popup can close first */
  onLeave?: () => void;
  /** more rows inside the same box (frivillige, «Hvem tar med hva») */
  children?: ReactNode;
}) {
  const { data } = useEventRsvps(post.id);
  const set = useSetEventRsvp(post.id);
  const going = data?.going ?? 0;
  const maybe = data?.maybe ?? 0;
  const myAnswer = data?.mine ?? null;
  const over = !!post.doneAt || (!!post.eventAt && Date.parse(post.eventAt) < now);
  // never for youth (rule 5)
  const chatOpen = !youth && (mine || inEventChat(myAnswer)) && (!post.eventAt || Date.parse(post.eventAt) > now - CHAT_OPEN_AFTER);
  const t = nb.events;
  const answers = going || maybe ? [t.goingCount(going), maybe ? t.maybeCount(maybe) : null].filter(Boolean).join(' · ') : t.nobodyYet;

  const answer = (status: 'GOING' | 'MAYBE') => {
    const next = myAnswer === status ? null : status;
    set.mutate(next, {
      onSuccess: () => {
        haptics.success();
        toast.success(next === 'GOING' ? t.goingToast : next === 'MAYBE' ? t.maybeToast : t.leftToast, { icon: next ? 'check' : 'x', bottom: BOTTOM });
      },
      onError: fail,
    });
  };

  return (
    <PostBox>
      {post.eventAt && showWhen ? (
        <View style={styles.row12}>
          <DateTile iso={post.eventAt} />
          <View style={styles.flex}>
            <Text style={styles.when}>{`${shortDate(post.eventAt)} kl. ${formatTime(post.eventAt)}`}</Text>
            {/* the place first, then the answers: «Stampesletta · 8 kommer · 3 kanskje» */}
            <Text style={text.hint}>
              {post.place ? `${post.place} · ` : ''}
              <Text>{answers}</Text>
            </Text>
          </View>
        </View>
      ) : (
        <Text style={text.hint}>{answers}</Text>
      )}
      {over ? (
        <StatusTag label={t.over} tone="ok" />
      ) : !mine ? (
        <View style={styles.two} accessibilityRole="radiogroup" accessibilityLabel={nb.felles27.post.rsvpGroup}>
          {(['GOING', 'MAYBE'] as const).map((s) => {
            const on = myAnswer === s;
            const label = s === 'GOING' ? t.going : t.maybe;
            return (
              <Pressable
                key={s}
                accessibilityRole="radio"
                accessibilityState={{ selected: on, disabled: set.isPending }}
                accessibilityLabel={t.rsvpA11y(label, on)}
                disabled={set.isPending}
                onPress={() => answer(s)}
                style={({ pressed }) => [styles.choice, on ? styles.choiceOn : shadow.inputLine, pressed && styles.pressed]}
              >
                <Icon name={s === 'GOING' ? 'check' : 'hourglass'} size={18} color={on ? colors.white : colors.ink} />
                <Text style={[styles.choiceText, on && styles.white]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {children}
      {chatOpen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t.chat}, ${t.chatSub(going)}`}
          onPress={() => {
            onLeave?.();
            safePush(`/arrangement/${post.id}/chat`);
          }}
          style={({ pressed }) => [styles.rowLink, pressed && styles.pressed]}
        >
          <Icon name="msg" size={21} color={colors.ink} />
          <View style={styles.flex}>
            <Text style={text.rowTitle}>{t.chat}</Text>
            <Text style={text.rowSub}>{t.chatSub(going)}</Text>
          </View>
          <Icon name="right" size={18} color={colors.soft} />
        </Pressable>
      ) : null}
    </PostBox>
  );
}

// ------------------------------------------------------------------
// Avstemning (`.ot-poll`): bars with the share of votes once I have voted; tap again to take it back
// ------------------------------------------------------------------
export function PollPanel({ post, now }: { post: NoticeboardPost; now: number }) {
  const { data } = useNoticePoll(post.id, !!post.pollOptions?.length);
  const vote = useVoteNoticePoll(post.id);
  const options = post.pollOptions ?? [];
  if (!options.length) return null;
  const closed = !!post.doneAt || (!!post.pollClosesAt && Date.parse(post.pollClosesAt) < now);
  const total = data?.total ?? 0;
  const mine = data?.mine ?? null;
  const voted = mine !== null && mine !== undefined;
  // the shares show once I have voted (or it is closed), so the poll doesn't push the first voters
  const showShares = (voted || closed) && total > 0;
  const b = nb.xFelles2.board;
  // «fre 1. jan»: a weekday mid-line is lowercase (copy standard)
  const ends = post.pollClosesAt ? shortDate(post.pollClosesAt).toLocaleLowerCase('nb-NO') : '';
  const line = closed ? b.pollClosed(total) : voted ? b.pollVoted(total, ends) : b.pollLine(total, ends);
  return (
    <View style={styles.pollWrap}>
      <View style={styles.poll} accessibilityRole="radiogroup" accessibilityLabel={nb.poll.title}>
        {options.map((label, i) => {
          const n = data?.counts[i] ?? 0;
          const pct = total ? Math.round((n / total) * 100) : 0;
          const on = mine === i;
          return (
            <Pressable
              key={`${i}-${label}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, disabled: closed }}
              accessibilityLabel={nb.poll.voteA11y(label, pct, on)}
              disabled={closed || vote.isPending}
              onPress={() => {
                haptics.select();
                vote.mutate(on ? null : i, { onError: fail });
              }}
              style={({ pressed }) => [styles.option, showShares ? styles.optionVoted : shadow.ringPoll, pressed && styles.pressed]}
              testID={`poll-${post.id}-${i}`}
            >
              {showShares ? <View style={[styles.optionFill, on && styles.optionFillMine, { width: `${pct}%` }]} /> : null}
              <Text style={styles.optionText} numberOfLines={2}>
                {label}
              </Text>
              {showShares ? <Text style={styles.optionText}>{`${pct} %`}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.pollLine}>{line}</Text>
    </View>
  );
}

// ------------------------------------------------------------------
// «Jeg vil ha den»: a queue on «Gis bort» (`.ot-q` + the button)
// ------------------------------------------------------------------
function QueueLine({ children }: { children: ReactNode }) {
  return (
    <View style={styles.q}>
      <Icon name="users" size={16} color={colors.ink2} />
      <Text style={styles.qText}>{children}</Text>
    </View>
  );
}

export function QueuePanel({ post, mine, authorFirst, onReply }: { post: NoticeboardPost; mine: boolean; authorFirst: string; onReply: () => void }) {
  const q = useNoticeQueue(post.id, !mine);
  const list = useNoticeReservations(post.id, mine);
  const reserve = useReserveNotice(post.id);
  const settle = useSettleReservation(post.id);
  const t = nb.queue;
  const b = nb.xFelles2.board;

  if (mine) {
    const waiting = (list.data ?? []).filter((r) => r.status === 'QUEUED' || r.status === 'OFFERED');
    const front = waiting.find((r) => r.status === 'OFFERED');
    if (post.doneAt) return null;
    return (
      <>
        <QueueLine>{t.waiting(waiting.length)}</QueueLine>
        {front ? (
          <View style={styles.acts}>
            <FrontRow
              profileId={front.profileId}
              busy={settle.isPending}
              onTaken={() =>
                settle.mutate(true, {
                  onSuccess: () => {
                    haptics.success();
                    toast.success(t.takenToast, { icon: 'check', bottom: BOTTOM });
                  },
                  onError: fail,
                })
              }
              onNoShow={() =>
                settle.mutate(false, {
                  onSuccess: () => toast.info(t.nextToast, { icon: 'users', bottom: BOTTOM }),
                  onError: fail,
                })
              }
            />
          </View>
        ) : null}
      </>
    );
  }

  if (post.doneAt) return null;
  const myStatus = q.data?.mine ?? '';
  const inQueue = myStatus === 'QUEUED' || myStatus === 'OFFERED';
  const toggle = () =>
    reserve.mutate(!inQueue, {
      onSuccess: (place) => {
        haptics.success();
        if (inQueue) toast.info(b.queueLeft, { icon: 'x', bottom: BOTTOM });
        else toast.success(b.queueJoined(place), { icon: 'gift', bottom: BOTTOM });
      },
      onError: fail,
    });
  const line = myStatus === 'OFFERED' ? b.queueFirst(authorFirst) : myStatus === 'QUEUED' ? b.queueMine(q.data?.position ?? 0, authorFirst) : b.queueLine(q.data?.waiting ?? 0);
  return (
    <>
      <QueueLine>{line}</QueueLine>
      <View style={styles.acts}>
        {myStatus === 'OFFERED' ? <Button label={t.write} icon="msg" variant="ink" size="sm" block={false} onPress={onReply} /> : null}
        <Button
          label={inQueue ? b.queueLeave : b.queueJoin}
          variant={inQueue ? 'outline' : 'ink'}
          size="sm"
          block={false}
          loading={reserve.isPending}
          onPress={toggle}
          testID={`queue-${post.id}`}
        />
      </View>
    </>
  );
}

function FrontRow({ profileId, busy, onTaken, onNoShow }: { profileId: string; busy: boolean; onTaken: () => void; onNoShow: () => void }) {
  const who = useProfile(profileId).data;
  const t = nb.queue;
  return (
    <View style={styles.gap10}>
      <View style={styles.row12}>
        <Avatar initials={who?.initials ?? '·'} uri={who?.avatarUrl} seed={profileId} size={32} ring={false} />
        <Text style={[text.label, styles.flex]} numberOfLines={1}>
          {t.ownerFirst(who?.displayName ?? '')}
        </Text>
      </View>
      <View style={styles.two}>
        <Button label={t.noShow} icon="x" variant="white" size="sm" block={false} disabled={busy} onPress={onNoShow} style={styles.grow} />
        <Button label={t.taken} icon="check" size="sm" block={false} loading={busy} onPress={onTaken} style={styles.grow} />
      </View>
    </View>
  );
}

// ------------------------------------------------------------------
// Reactions: the five emoji under an oppslag. The picker opens from the smile in the post's action row.
// ------------------------------------------------------------------
export function ReactionBar({ post, meId, open, onPicked }: { post: NoticeboardPost; meId: string; open: boolean; onPicked?: () => void }) {
  const { data } = useNoticeReactions(post.id);
  const set = useSetNoticeReaction(post.id);
  const all = data ?? [];
  const counts = REACTIONS.map((e) => ({ emoji: e, n: all.filter((r) => r.emoji === e).length, on: all.some((r) => r.emoji === e && r.profileId === meId) }));
  const shown = counts.filter((c) => c.n > 0 || open);
  if (!shown.length) return null;
  const toggle = (emoji: NoticeReactionEmoji, on: boolean) => {
    haptics.light();
    set.mutate({ emoji, on: !on }, { onError: fail });
    onPicked?.();
  };
  return (
    <View style={styles.reactRow}>
      {shown.map((c) => (
        <Pressable
          key={c.emoji}
          accessibilityRole="button"
          accessibilityState={{ selected: c.on }}
          accessibilityLabel={nb.reactions.a11y(c.emoji, c.n, c.on)}
          onPress={() => toggle(c.emoji, c.on)}
          style={({ pressed }) => [styles.react, c.on ? shadow.focus : shadow.inputLine, pressed && styles.pressed]}
        >
          <Text style={styles.emoji}>{c.emoji}</Text>
          {c.n ? <Text style={styles.reactN}>{c.n}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: 16, marginBottom: 14, padding: 14, borderRadius: radius.m, backgroundColor: colors.bg, gap: 12 },
  boxRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingRight: 10, paddingLeft: 14 },
  flex: { flex: 1, minWidth: 0 },
  gap8: { gap: 8 },
  gap10: { gap: 10 },
  row6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  row12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pressed: { opacity: 0.75 },
  white: { color: colors.white },
  dateTile: { width: 48, height: 52, borderRadius: radius.s, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  dateMon: { fontFamily: fonts.bodySemi, fontSize: 10.5, lineHeight: 11, letterSpacing: 0.63, color: colors.mute },
  dateDay: { fontFamily: fonts.display, fontSize: 20, lineHeight: 22, letterSpacing: -0.6, color: colors.ink },
  when: { ...text.title, fontSize: 15 },
  two: { flexDirection: 'row', gap: 8 },
  choice: { flex: 1, minHeight: 44, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.white },
  choiceOn: { backgroundColor: colors.ink },
  choiceText: { ...text.buttonSm, color: colors.ink },
  rowLink: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, paddingHorizontal: 2, paddingVertical: 4 },
  // `.ot-po`: 46 high, a 1.5 pt ring; once voted line2 with a lime-tint bar (mine: lime)
  pollWrap: { marginTop: 12 },
  poll: { gap: 8 },
  option: { minHeight: 46, borderRadius: radius.s, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 14, overflow: 'hidden' },
  optionVoted: { backgroundColor: colors.line2 },
  optionFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.limeTint },
  optionFillMine: { backgroundColor: colors.lime },
  optionText: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 14.5, color: colors.ink },
  pollLine: { marginTop: 8, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute },
  // `.ot-q`
  q: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.line2 },
  qText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 17.55, color: colors.ink2 },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  btnRow: { flexDirection: 'row', gap: 8 },
  grow: { flexGrow: 1, flexBasis: 0 },
  reactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 16, paddingBottom: 12 },
  react: { minHeight: 36, minWidth: 44, paddingHorizontal: 10, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.white },
  emoji: { fontSize: 16, lineHeight: 20 },
  reactN: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink2 },
});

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
// Avstemning: bars with the share of votes; tap again to take it back
// ------------------------------------------------------------------
export function PollPanel({ post, now }: { post: NoticeboardPost; now: number }) {
  const { data } = useNoticePoll(post.id, !!post.pollOptions?.length);
  const vote = useVoteNoticePoll(post.id);
  const options = post.pollOptions ?? [];
  if (!options.length) return null;
  const closed = !!post.doneAt || (!!post.pollClosesAt && Date.parse(post.pollClosesAt) < now);
  const total = data?.total ?? 0;
  const mine = data?.mine ?? null;
  const t = nb.poll;
  return (
    <PostBox style={styles.gap8}>
      <View style={styles.row6} accessibilityRole="radiogroup" accessibilityLabel={t.title}>
        <Icon name="chart" size={16} color={colors.mute} />
        <Text style={text.hint}>{closed ? `${t.votes(total)} · ${nb.felles27.post.pollClosed}` : t.votes(total)}</Text>
      </View>
      {options.map((label, i) => {
        const n = data?.counts[i] ?? 0;
        const pct = total ? Math.round((n / total) * 100) : 0;
        const on = mine === i;
        return (
          <Pressable
            key={`${i}-${label}`}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled: closed }}
            accessibilityLabel={t.voteA11y(label, pct, on)}
            disabled={closed || vote.isPending}
            onPress={() => {
              haptics.select();
              vote.mutate(on ? null : i, { onError: fail });
            }}
            style={({ pressed }) => [styles.option, on ? shadow.focus : shadow.inputLine, pressed && styles.pressed]}
          >
            {/* the bar shows only once someone has voted, so an empty poll doesn't look decided */}
            {total ? <View style={[styles.optionFill, { width: `${pct}%` }]} /> : null}
            <Text style={[styles.optionText, on && styles.optionTextOn]} numberOfLines={2}>
              {label}
            </Text>
            {total ? <Text style={[styles.optionText, on && styles.optionTextOn]}>{`${pct} %`}</Text> : null}
          </Pressable>
        );
      })}
    </PostBox>
  );
}

// ------------------------------------------------------------------
// «Jeg vil ha den»: a queue on «Gis bort»
// ------------------------------------------------------------------
export function QueuePanel({ post, mine, authorFirst, onReply }: { post: NoticeboardPost; mine: boolean; authorFirst: string; onReply: () => void }) {
  const q = useNoticeQueue(post.id, !mine);
  const list = useNoticeReservations(post.id, mine);
  const reserve = useReserveNotice(post.id);
  const settle = useSettleReservation(post.id);
  const t = nb.queue;

  if (mine) {
    const waiting = (list.data ?? []).filter((r) => r.status === 'QUEUED' || r.status === 'OFFERED');
    const front = waiting.find((r) => r.status === 'OFFERED');
    if (post.doneAt) return null;
    if (!front) {
      return (
        <PostBox row>
          <Text style={[text.hint, styles.flex]}>{t.waiting(waiting.length)}</Text>
        </PostBox>
      );
    }
    return (
      <PostBox>
        <Text style={text.hint}>{t.waiting(waiting.length)}</Text>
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
      </PostBox>
    );
  }

  if (post.doneAt) return null;
  const myStatus = q.data?.mine ?? '';
  const inQueue = myStatus === 'QUEUED' || myStatus === 'OFFERED';
  const toggle = () =>
    reserve.mutate(!inQueue, {
      onSuccess: (place) => {
        haptics.success();
        if (inQueue) toast.info(t.leftToast, { icon: 'x', bottom: BOTTOM });
        else toast.success(t.joinedToast(place), { icon: 'gift', bottom: BOTTOM });
      },
      onError: fail,
    });
  const line = myStatus === 'OFFERED' ? t.first : myStatus === 'QUEUED' ? t.place(q.data?.position ?? 0) : t.waiting(q.data?.waiting ?? 0);
  return (
    <PostBox row={myStatus !== 'OFFERED'}>
      {myStatus === 'OFFERED' ? (
        <View>
          <Text style={text.label}>{line}</Text>
          <Text style={text.hint}>{t.firstSub(authorFirst)}</Text>
        </View>
      ) : (
        <Text style={[text.hint, styles.flex]}>{line}</Text>
      )}
      <View style={myStatus === 'OFFERED' ? styles.two : styles.btnRow}>
        {myStatus === 'OFFERED' ? <Button label={t.write} icon="msg" variant="ink" size="sm" block={false} onPress={onReply} style={styles.grow} /> : null}
        <Button
          label={inQueue ? t.leave : t.join}
          variant={inQueue ? 'white' : 'ink'}
          size="sm"
          block={false}
          loading={reserve.isPending}
          onPress={toggle}
          style={myStatus === 'OFFERED' ? styles.grow : undefined}
        />
      </View>
    </PostBox>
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
  choice: { flex: 1, height: 44, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.white },
  choiceOn: { backgroundColor: colors.ink },
  choiceText: { ...text.buttonSm, color: colors.ink },
  rowLink: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, paddingHorizontal: 2, paddingVertical: 4 },
  option: { height: 46, borderRadius: radius.s, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, overflow: 'hidden' },
  optionFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.fill2 },
  optionText: { flexShrink: 1, flexGrow: 1, fontFamily: fonts.bodyMedium, fontSize: 14.5, color: colors.ink },
  optionTextOn: { fontFamily: fonts.bodySemi },
  btnRow: { flexDirection: 'row', gap: 8 },
  grow: { flexGrow: 1, flexBasis: 0 },
  reactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 16, paddingBottom: 12 },
  react: { minHeight: 36, minWidth: 44, paddingHorizontal: 10, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.white },
  emoji: { fontSize: 16, lineHeight: 20 },
  reactN: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink2 },
});

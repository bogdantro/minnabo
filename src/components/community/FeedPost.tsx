/**
 * One post in Fellesskap's «Nytt i nabolaget» (final 2027, Ny-Fellesskap `.fe-post`): avatar, name and
 * «{nabolag} · {tid}», the ⋯ menu, a kind pill, the title and text, the photos (swipe; tap = full screen), and per
 * kind: an arrangement (date tile, «{n} kommer · {n} kanskje», «Kommer» / «Kanskje», «Gruppechat»), a loan
 * («Ledig i dag · gratis», «Spør om å låne»). Then «♡ Lik» and «Kommenter» with their counts.
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import nb from '@/i18n/nb';
import { inEventChat, type NoticeboardPost } from '@/domain/types';
import { useEventRsvps, useProfile, useSetEventRsvp } from '@/api/queries';
import { agoShort, dayMonth, formatTime, monthShort } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, screenPadding } from '@/theme/theme';
import { Avatar, Button, Chip, Icon, IconButton, Pill, type IconName, type PillTone } from '@/components/ui';
import { Image } from '@/components/ui/Image';
import { eventTypeOf, noticeType } from '@/components/community/noticeKinds';
import { photosOf } from '@/components/noticeboard/PostCard';
import { PostSale } from '@/components/noticeboard/Sale';

const t = nb.xFelles;

/** The group chat stays open this long after the arrangement (can_use_event_chat in 0101). */
export const EVENT_CHAT_OPEN_AFTER = 7 * 24 * 60 * 60 * 1000;

const WEEKDAYS = ['Søndag', 'Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag'];

/** «Lørdag 2. jan · kl. 12:00» (copy standard: «kl. HH:MM»). */
export function eventWhen(iso: string): string {
  const d = new Date(iso);
  return `${WEEKDAYS[d.getDay()]} ${dayMonth(iso)} · kl. ${formatTime(iso)}`;
}

/** An arrangement that is over (marked done, or its time has passed). */
export const eventOver = (p: NoticeboardPost, now: number) => !!p.doneAt || (!!p.eventAt && Date.parse(p.eventAt) < now);

/** The kind pill on a post (`.fe-tag`): Arrangement / Ferdig / Utlån / Gis bort / Mistet og funnet / Spørsmål. */
export function postTag(p: NoticeboardPost, now: number): { label: string; icon: IconName; tone: PillTone } | null {
  if (eventTypeOf(p)) return eventOver(p, now) ? { label: t.tags.done, icon: 'check', tone: 'sand' } : { label: t.tags.event, icon: 'cal', tone: 'blue' };
  if (p.topic === 'RECOMMEND') return { label: t.tags.ask, icon: 'info', tone: 'warn' };
  const type = noticeType(p);
  if (type === 'SALE') return p.soldAt ? { label: t.tags.sold, icon: 'check', tone: 'sand' } : { label: t.tags.sale, icon: 'tag', tone: 'red' };
  if (type === 'TOOL_LEND') return { label: t.tags.lend, icon: 'repeat', tone: 'green' };
  if (type === 'GIVEAWAY') return { label: t.tags.giveaway, icon: 'gift', tone: 'green' };
  if (type === 'LOST_FOUND') return { label: t.tags.lost, icon: 'key', tone: 'warn' };
  return null;
}

/** `.fe-ev .dt`: the month in red capitals over the day. */
export function DateTile({ iso, label }: { iso: string; /** «LØR» on the event page instead of the month */ label?: string }) {
  const d = new Date(iso);
  return (
    <View style={styles.dt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={styles.dtMon} maxFontSizeMultiplier={1.2}>
        {(label ?? monthShort(iso)).toUpperCase()}
      </Text>
      <Text style={styles.dtDay} maxFontSizeMultiplier={1.2}>
        {d.getDate()}
      </Text>
    </View>
  );
}

// ------------------------------------------------------------
// Photos: swipe between them, «1/2» and dots when there are more
// ------------------------------------------------------------
function Photos({ post, onOpen }: { post: NoticeboardPost; onOpen: (index: number) => void }) {
  const { width } = useWindowDimensions();
  const photos = photosOf(post);
  const w = width - screenPadding * 2;
  const [at, setAt] = useState(0);
  if (!photos.length) return null;
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / w);
    if (i !== at) setAt(i);
  };
  return (
    <View style={[styles.photos, { width: w }]}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={64}>
        {photos.map((uri, i) => (
          <Pressable key={uri + i} accessibilityRole="imagebutton" accessibilityLabel={t.photoA11y(i + 1, photos.length)} onPress={() => onOpen(i)} style={{ width: w, height: PHOTO_H }}>
            <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          </Pressable>
        ))}
      </ScrollView>
      {photos.length > 1 ? (
        <>
          <View style={styles.cnt} pointerEvents="none">
            <Text style={styles.cntText} maxFontSizeMultiplier={1.2}>{`${at + 1}/${photos.length}`}</Text>
          </View>
          <View style={styles.pdots} pointerEvents="none">
            {photos.map((u, i) => (
              <View key={u + i} style={[styles.pdot, i === at && styles.pdotOn]} />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}
const PHOTO_H = 230;

// ------------------------------------------------------------
// The arrangement block with «Kommer» / «Kanskje»
// ------------------------------------------------------------
function EventBlock({ post, mine, youth, now }: { post: NoticeboardPost; mine: boolean; youth: boolean; now: number }) {
  const rsvps = useEventRsvps(post.id).data;
  const set = useSetEventRsvp(post.id);
  const answer = rsvps?.mine ?? null;
  const over = eventOver(post, now);
  const going = rsvps?.people ?? 0;
  const maybe = rsvps?.maybe ?? 0;
  const chatOpen = !youth && (mine || inEventChat(answer)) && (!post.eventAt || Date.parse(post.eventAt) > now - EVENT_CHAT_OPEN_AFTER);
  const closes = post.eventAt ? dayMonth(new Date(Date.parse(post.eventAt) + EVENT_CHAT_OPEN_AFTER).toISOString()) : '';
  const line = over
    ? chatOpen && closes
      ? t.wasThere(going, closes)
      : t.wasThereNoChat(going)
    : going || maybe
      ? t.counts(going, maybe)
      : t.nobodyYet;

  // «Kommer» and «Kanskje» toggle: tapping the chosen one takes the answer back
  const pick = (status: 'GOING' | 'MAYBE') => {
    const next = answer === status ? null : status;
    haptics.light();
    set.mutate(next, {
      onSuccess: () =>
        toast.success(next === 'GOING' ? (youth ? nb.xFelles.event.goingToast : t.joinedToast) : next === 'MAYBE' ? t.maybeToast : t.leftToast, {
          icon: next ? 'check' : 'x',
        }),
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };

  return (
    <>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${post.title}. ${post.eventAt ? eventWhen(post.eventAt) : ''}. ${line}`}
        onPress={() => safePush(`/arrangement/${post.id}`)}
        style={({ pressed }) => [styles.ev, pressed && styles.pressed]}
        testID={`feed-event-${post.id}`}
      >
        {post.eventAt ? <DateTile iso={post.eventAt} /> : null}
        <View style={styles.flex}>
          {post.eventAt ? <Text style={styles.evWhen}>{eventWhen(post.eventAt)}</Text> : null}
          <Text style={styles.evLine}>{line}</Text>
        </View>
      </Pressable>
      {(!over && !mine) || chatOpen ? (
        <View style={styles.acts}>
          {!over && !mine ? (
            <View style={styles.acts0} accessibilityRole="radiogroup" accessibilityLabel={nb.xFelles.event.replyGroup}>
              <Chip
                label={t.going}
                icon="check"
                role="radio"
                selected={answer === 'GOING'}
                onPress={() => pick('GOING')}
                style={styles.chip}
                testID={`feed-going-${post.id}`}
              />
              <Chip label={t.maybe} role="radio" selected={answer === 'MAYBE'} onPress={() => pick('MAYBE')} style={styles.chip} testID={`feed-maybe-${post.id}`} />
            </View>
          ) : null}
          {chatOpen ? <Chip label={t.groupChat} icon="msg" onPress={() => safePush(`/arrangement/${post.id}/chat`)} style={styles.chip} testID={`feed-chat-${post.id}`} /> : null}
        </View>
      ) : null}
    </>
  );
}

// ------------------------------------------------------------
// The card
// ------------------------------------------------------------
export function FeedPost({
  post,
  now,
  meId,
  youth,
  audience,
  onMore,
  onLike,
  onComments,
  onPhoto,
}: {
  post: NoticeboardPost;
  now: number;
  meId: string;
  youth: boolean;
  /** «Nordre Ål nabolag» or «Hele kommunen» */
  audience: string;
  onMore: () => void;
  onLike: () => void;
  onComments: () => void;
  onPhoto: (index: number) => void;
}) {
  const author = useProfile(post.authorProfileId).data;
  const mine = post.authorProfileId === meId;
  const tag = postTag(post, now);
  const isEvent = !!eventTypeOf(post);
  const isLend = noticeType(post) === 'TOOL_LEND';
  const likes = post.likes ?? 0;
  const replies = post.replies ?? 0;
  const name = author?.displayName ?? '';

  return (
    <View style={styles.post} testID={`feed-post-${post.id}`}>
      <View style={styles.hd}>
        <Avatar initials={author?.initials ?? '·'} uri={author?.avatarUrl} seed={post.authorProfileId} size={42} />
        <View style={styles.flex}>
          <Text style={styles.who} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>{`${audience} · ${agoShort(post.createdAt, new Date(now))}`}</Text>
        </View>
        <IconButton icon="more" variant="flat" accessibilityLabel={t.postMenuA11y(post.title || name)} onPress={onMore} testID={`feed-more-${post.id}`} />
      </View>
      {tag ? (
        <View style={styles.tag}>
          <Pill label={tag.label} icon={tag.icon} tone={tag.tone} />
        </View>
      ) : null}
      {/* the words open the oppslag's own page, with its svar (0191) */}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={nb.xFelles.oppslag.open(post.title || name)}
        onPress={() => safePush(`/oppslag/${post.id}`)}
        testID={`feed-open-${post.id}`}
      >
        {post.title ? <Text style={styles.title}>{post.title}</Text> : null}
        {post.body ? <Text style={styles.body}>{post.body}</Text> : null}
      </Pressable>
      <Photos post={post} onOpen={onPhoto} />
      <PostSale post={post} meId={meId} />
      {isEvent ? <EventBlock post={post} mine={mine} youth={youth} now={now} /> : null}
      {isLend && !post.doneAt ? (
        <>
          <View style={styles.acts}>
            <Pill label={t.lendFree} icon="check" tone="green" />
          </View>
          {!mine ? (
            <View style={styles.acts}>
              <Button label={t.lendAsk} size="sm" variant="ink" block={false} onPress={() => safePush(`/utlan?profil=${post.authorProfileId}`)} />
            </View>
          ) : null}
        </>
      ) : null}
      <View style={styles.metaRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: !!post.likedByMe }}
          accessibilityLabel={post.likedByMe ? t.unlikeA11y : t.likeA11y}
          onPress={onLike}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
          style={styles.metaBtn}
          testID={`feed-like-${post.id}`}
        >
          <Icon name={post.likedByMe ? 'heartf' : 'heart'} size={18} color={post.likedByMe ? colors.danger : colors.mute} />
          <Text style={[styles.metaText, post.likedByMe && styles.on]}>{likes ? String(likes) : t.like}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.commentsA11y(replies)}
          onPress={onComments}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
          style={styles.metaBtn}
          testID={`feed-comments-${post.id}`}
        >
          <Icon name="comment" size={18} color={colors.mute} />
          <Text style={styles.metaText}>{replies ? String(replies) : t.comment}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  post: { paddingVertical: 18, paddingHorizontal: screenPadding, borderBottomWidth: 8, borderBottomColor: colors.line2 },
  hd: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  who: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  meta: { marginTop: 3, fontFamily: fonts.body, fontSize: 13, lineHeight: 15.6, color: colors.mute },
  tag: { flexDirection: 'row', marginTop: 12 },
  title: { marginTop: 14, fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 22.1, letterSpacing: -0.17, color: colors.ink },
  body: { marginTop: 6, fontFamily: fonts.body, fontSize: 15, lineHeight: 22.5, color: colors.ink2 },
  photos: { height: PHOTO_H, marginTop: 14, borderRadius: radius.note, overflow: 'hidden', backgroundColor: colors.sand },
  cnt: { position: 'absolute', right: 10, top: 10, minHeight: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: colors.fePhotoCount, justifyContent: 'center' },
  cntText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.white },
  pdots: { position: 'absolute', left: 0, right: 0, bottom: 10, flexDirection: 'row', justifyContent: 'center', gap: 5 },
  pdot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.onInk55 },
  pdotOn: { backgroundColor: colors.white, transform: [{ scale: 1.15 }] },
  ev: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14, padding: 14, borderRadius: radius.card, backgroundColor: colors.warm },
  dt: { width: 56, height: 60, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.sand },
  dtMon: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 11, letterSpacing: 0.66, color: colors.danger },
  dtDay: { marginTop: 4, fontFamily: fonts.display, fontSize: 24, lineHeight: 24, color: colors.ink },
  evWhen: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19.5, color: colors.ink },
  evLine: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.ink2 },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  acts0: { flexDirection: 'row', gap: 8 },
  chip: { minHeight: 40 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 14 },
  metaBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  metaText: { fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.mute },
  on: { color: colors.danger },
});

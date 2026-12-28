import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, runOnJS } from 'react-native-reanimated';
import type { NoticeboardPost } from '@/domain/types';
import nb from '@/i18n/nb';
import { useProfile } from '@/api/queries';
import { agoShort } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { colors, fonts, radius, shadow, text } from '@/theme/theme';
import { LendPanel } from '@/components/lend/LendPanel';
import { eventTypeOf, noticeType } from '@/components/community/noticeKinds';
import { EventExtras, TopicPanel } from '@/components/noticeboard/TopicPanels';
import { ANSWER_PROMPT_AFTER, EventPanel, PollPanel, PostBox, QueuePanel, ReactionBar, isEvent } from '@/components/noticeboard/NoticePanels';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { Avatar, Button, Icon, IconButton, Note, StatusTag, type IconName } from '@/components/ui';
import { Image } from '@/components/ui/Image';

/** Long text is folded after this many lines, with «Se mer» (like any feed). */
const FOLD_LINES = 4;
/** Photo height as a share of the card's width (5:4, a little lower than Instagram's 4:5 so text stays in view). */
const PHOTO_RATIO = 0.8;
/** A drag this far sideways (px) starts moving the photos; up-and-down first scrolls the feed instead. */
const SWIPE_START = 12;
/** Let go after a quarter of a photo, or with a quick flick (px/s), and it moves to the next. */
const SWIPE_SHARE = 0.25;
const SWIPE_SPEED = 500;
const SNAP = { damping: 22, stiffness: 220, mass: 0.8 };

/** «Arrangement», «Gis bort», «Mistet og funnet» … – the kind word in a post's meta line and in Søk i Fellesskap. */
export function postKindLabel(post: NoticeboardPost): string {
  const ev = eventTypeOf(post);
  if (ev) return nb.events.types[ev];
  if (post.topic) return nb.felles.topics.names[post.topic];
  const type = noticeType(post);
  return type === 'LOST_FOUND' ? nb.felles27.post.lostFound : nb.noticeboard.kindsShort[type];
}

export const photosOf = (p: NoticeboardPost) => (p.imageUrls?.length ? p.imageUrls : p.imageUrl ? [p.imageUrl] : []);

/**
 * One oppslag in a feed (2027 `.post`): avatar, name and «Type · sted · tid», the ⋯ menu, the title and text with
 * «Se mer», the photos (swipe; double tap = «Liker»), the grey box for an arrangement, a queue, a poll or a loan,
 * and the action row: Liker, Svar (or Kommenter on Fellesskap), Reager and Del. Lagre lives in the ⋯ menu.
 */
export function PostCard({
  post,
  now,
  fresh,
  mine,
  meId,
  replyWord = 'reply',
  onLike,
  onReply,
  onShare,
  onMore,
  onPhoto,
  onKeep,
  onClose,
  onSeen,
}: {
  post: NoticeboardPost;
  now: number;
  fresh: boolean;
  mine: boolean;
  meId: string;
  /** «Svar» on Oppslagstavla, «Kommenter» in the Fellesskap feed (as drawn) */
  replyWord?: 'reply' | 'comment';
  onLike: () => void;
  onReply: () => void;
  onShare: () => void;
  onMore: () => void;
  onPhoto: (index: number) => void;
  onKeep: () => void;
  onClose: () => void;
  /** «Sett den?» on a savnet dyr: opens the answers with a start written (0108) */
  onSeen?: () => void;
}) {
  const { data: author } = useProfile(post.authorProfileId);
  const { isYouth } = useCurrentUser();
  const authorFirst = (author?.displayName ?? '').split(' ')[0];
  const hasPoll = !!post.pollOptions?.length;
  const queue = post.kind === 'GIVEAWAY' && !post.doneAt;
  // «Ingen har svart ennå»: someone else's oppslag that nobody has answered for a day
  const unanswered = !mine && !post.doneAt && !(post.replies ?? 0) && now - Date.parse(post.createdAt) > ANSWER_PROMPT_AFTER;
  const likes = post.likes ?? 0;
  const replies = post.replies ?? 0;
  const liked = !!post.likedByMe;
  const [folded, setFolded] = useState(true);
  const [long, setLong] = useState(false);
  const [reacting, setReacting] = useState(false);
  const t = nb.felles27.post;
  const kind = postKindLabel(post);
  const meta = [
    post.pinnedAt ? t.pinned : null,
    kind,
    // a nabolag-only oppslag says so («Bare Vingnes»): the reader should know who else can see it
    post.neighbourhoodId ? nb.noticeboard.onlyNabolag(post.place) : post.place,
    fresh ? 'nå' : agoShort(post.createdAt, new Date(now)),
    post.doneAt ? (post.autoClosed ? t.autoDone : t.done) : null,
    post.editedAt ? t.edited : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const comment = replyWord === 'comment';

  return (
    <View style={[styles.card, shadow.card, fresh && styles.fresh]} testID={`notice-${post.id}`}>
      <View style={styles.head}>
        <Avatar initials={author?.initials ?? '·'} uri={author?.avatarUrl} seed={post.authorProfileId} size={40} ring={false} />
        <View style={styles.flex}>
          <Text style={styles.who} numberOfLines={1}>
            {author?.displayName ?? ''}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <IconButton icon="more" variant="ghost" iconColor={colors.mute} accessibilityLabel={nb.noticeboard.moreAria(post.title)} onPress={onMore} />
      </View>

      <View style={styles.textBlock}>
        <Text style={styles.title}>{post.title}</Text>
        {post.body ? (
          <>
            <Text
              style={styles.body}
              numberOfLines={folded ? FOLD_LINES : undefined}
              onTextLayout={(e) => {
                if (!long && e.nativeEvent.lines.length > FOLD_LINES) setLong(true);
              }}
            >
              {post.body}
            </Text>
            {long ? (
              <Pressable accessibilityRole="button" onPress={() => setFolded((f) => !f)} hitSlop={4} style={styles.more}>
                <Text style={styles.moreText}>{folded ? nb.noticeboard.seeMore : nb.noticeboard.seeLess}</Text>
              </Pressable>
            ) : null}
          </>
        ) : null}
        {unanswered ? <StatusTag label={t.waiting} tone="warn" style={styles.waiting} /> : null}
      </View>

      {mine && post.stillAskedAt && !post.doneAt ? <StillCurrent onKeep={onKeep} onClose={onClose} /> : null}
      {mine && post.autoClosed && post.doneAt ? (
        <Note icon="hourglass" style={styles.autoNote}>
          {nb.noticeboard.autoClosedNote}
        </Note>
      ) : null}

      <PhotoCarousel post={post} liked={liked} onLike={onLike} onOpen={onPhoto} />

      {post.topic && !post.doneAt ? (
        <PostBox>
          <TopicPanel post={post} mine={mine} now={now} onSeen={onSeen ?? onReply} />
        </PostBox>
      ) : null}
      {isEvent(post) ? (
        <EventPanel post={post} mine={mine} youth={isYouth} now={now}>
          <EventExtras post={post} mine={mine} meId={meId} youth={isYouth} now={now} />
        </EventPanel>
      ) : null}
      {post.kind === 'TOOL_LEND' ? <LendPanel post={post} meId={meId} mine={mine} /> : null}
      {queue ? <QueuePanel post={post} mine={mine} authorFirst={authorFirst} onReply={onReply} /> : null}
      {hasPoll ? <PollPanel post={post} now={now} /> : null}

      <ReactionBar post={post} meId={meId} open={reacting} onPicked={() => setReacting(false)} />

      <View style={styles.actions}>
        <LikeAction title={post.title} on={liked} count={likes} onPress={onLike} />
        <Action
          icon="comment"
          label={replies ? String(replies) : comment ? t.comment : t.reply}
          a11y={comment ? t.commentAria(replies) : t.replyAria(replies, post.title)}
          onPress={onReply}
        />
        <View style={styles.flex} />
        <Action icon="smile" a11y={nb.reactions.pickA11y} on={reacting} onPress={() => setReacting((v) => !v)} />
        <Action icon="share" a11y={t.shareAria(post.title)} onPress={onShare} />
      </View>
    </View>
  );
}

/**
 * The photos, one at a time: drag sideways to the next (finger on a phone, mouse in a browser), «2/5» in the
 * corner and dots under them (Instagram). Up-and-down still scrolls the feed. A tap opens the photo big; a
 * double tap gives a «Liker» with a heart that pops up. In a browser there are also arrows to click.
 */
function PhotoCarousel({ post, liked, onLike, onOpen }: { post: NoticeboardPost; liked: boolean; onLike: () => void; onOpen: (index: number) => void }) {
  const photos = photosOf(post);
  const n = photos.length;
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState(0);
  const x = useSharedValue(0);
  const start = useSharedValue(0);
  const burst = useSharedValue(0);
  const burstStyle = useAnimatedStyle(() => ({ opacity: burst.get(), transform: [{ scale: 0.6 + burst.get() * 0.5 }] }));
  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  if (!n) return null;

  const w = width || 340;
  const height = Math.round(w * PHOTO_RATIO);
  const shown = Math.min(at, n - 1);

  const goTo = (i: number) => {
    const next = Math.max(0, Math.min(n - 1, i));
    setAt(next);
    x.set(withSpring(-next * w, SNAP));
  };
  const likeByTap = () => {
    haptics.light();
    burst.set(withSequence(withSpring(1, { damping: 9, stiffness: 220 }), withTiming(1, { duration: 280 }), withTiming(0, { duration: 220 })));
    // a double tap only ever adds a like, like on Instagram
    if (!liked) onLike();
  };

  // sideways only: a mostly vertical drag is left to the feed's scrolling
  const pan = Gesture.Pan()
    .enabled(n > 1)
    .activeOffsetX([-SWIPE_START, SWIPE_START])
    .failOffsetY([-SWIPE_START, SWIPE_START])
    .onStart(() => {
      start.set(x.get());
    })
    .onUpdate((e) => {
      const min = -(n - 1) * w;
      let next = start.get() + e.translationX;
      // a little give past the first and the last photo
      if (next > 0) next = next * 0.3;
      if (next < min) next = min + (next - min) * 0.3;
      x.set(next);
    })
    .onEnd((e) => {
      const from = Math.round(-start.get() / w);
      const far = Math.abs(e.translationX) > w * SWIPE_SHARE || Math.abs(e.velocityX) > SWIPE_SPEED;
      const dir = e.translationX < 0 ? 1 : -1;
      runOnJS(goTo)(far ? from + dir : from);
    });
  const double = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(260)
    .onEnd(() => runOnJS(likeByTap)());
  const single = Gesture.Tap().onEnd(() => runOnJS(onOpen)(shown));
  const gesture = Gesture.Race(pan, Gesture.Exclusive(double, single));

  return (
    <View
      onLayout={(e) => {
        const next = e.nativeEvent.layout.width;
        setWidth(next);
        // keep showing the same photo when the width changes (rotation, first layout)
        x.set(-Math.min(at, n - 1) * next);
      }}
      style={styles.carousel}
    >
      <GestureDetector gesture={gesture}>
        <View style={[styles.viewport, { height }]} collapsable={false}>
          <Animated.View style={[styles.photoRow, { width: w * n, height }, rowStyle]}>
            {photos.map((uri, i) => (
              <View
                key={`${uri}-${i}`}
                accessible
                accessibilityRole="imagebutton"
                accessibilityLabel={n > 1 ? nb.noticeboard.photoN(post.title, i + 1, n) : nb.noticeboard.openPhoto(post.title)}
                accessibilityHint={nb.noticeboard.photoHint}
                onAccessibilityTap={() => onOpen(i)}
                style={{ width: w, height }}
              >
                {/* the picture itself takes no touches: in a browser it would otherwise start the browser's own image drag */}
                <View style={StyleSheet.absoluteFill} pointerEvents="none">
                  <Image source={{ uri }} style={[StyleSheet.absoluteFill, styles.photoBg]} resizeMode="cover" accessibilityIgnoresInvertColors />
                </View>
              </View>
            ))}
          </Animated.View>
        </View>
      </GestureDetector>
      <Animated.View pointerEvents="none" style={[styles.burst, { height }, burstStyle]}>
        <Icon name="heart" size={86} color={colors.white} filled />
      </Animated.View>
      {n > 1 ? (
        <>
          <View style={styles.counter} pointerEvents="none">
            <Text style={styles.counterText}>{nb.noticeboard.photoCount(shown + 1, n)}</Text>
          </View>
          {/* a mouse can't always drag nicely: arrows in the browser, like Instagram on the web */}
          {Platform.OS === 'web' && shown > 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={nb.noticeboard.photoPrev} onPress={() => goTo(shown - 1)} style={[styles.arrow, styles.arrowL, { top: height / 2 - 16 }]}>
              <Icon name="left" size={18} color={colors.ink} />
            </Pressable>
          ) : null}
          {Platform.OS === 'web' && shown < n - 1 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={nb.noticeboard.photoNext} onPress={() => goTo(shown + 1)} style={[styles.arrow, styles.arrowR, { top: height / 2 - 16 }]}>
              <Icon name="right" size={18} color={colors.ink} />
            </Pressable>
          ) : null}
          <View style={styles.dots}>
            {photos.map((_, i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={nb.noticeboard.photoGoTo(i + 1, n)}
                onPress={() => goTo(i)}
                hitSlop={6}
                style={[styles.dot, i === shown && styles.dotOn]}
              />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

/** «Liker» with a small bounce when it turns on; the count replaces the word once someone likes it. */
// the label names the oppslag («Lik …, 3 liker»): a screen reader lists many «Liker» buttons on one feed
function LikeAction({ title, on, count, onPress }: { title: string; on: boolean; count: number; onPress: () => void }) {
  const s = useSharedValue(1);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={nb.noticeboard.likeAria(title, count)}
      onPress={() => {
        if (!on) s.set(withSequence(withSpring(1.35, { damping: 6, stiffness: 400 }), withSpring(1)));
        onPress();
      }}
      style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
    >
      <Animated.View style={pop}>
        <Icon name={on ? 'heartf' : 'heart'} size={20} color={on ? colors.red : colors.mute} />
      </Animated.View>
      <Text style={[styles.actionText, on && styles.actionOn]} numberOfLines={1}>
        {count ? String(count) : nb.felles27.post.like}
      </Text>
    </Pressable>
  );
}

function Action({ icon, label, on = false, a11y, onPress }: { icon: IconName; label?: string; on?: boolean; a11y: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={a11y} onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}>
      <Icon name={icon} size={20} color={on ? colors.ink : colors.mute} />
      {label ? (
        <Text style={[styles.actionText, on && styles.actionOn]} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** For the owner, when the app asks after 14 days (0099): keep it, or close it. */
function StillCurrent({ onKeep, onClose }: { onKeep: () => void; onClose: () => void }) {
  return (
    <View style={styles.still} testID="notice-still">
      <View style={styles.stillTop}>
        <View style={styles.stillIcon}>
          <Icon name="hourglass" size={18} color={colors.ink} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.stillTitle}>{nb.noticeboard.stillTitle}</Text>
          <Text style={[text.meta, styles.f125]}>{nb.noticeboard.stillText}</Text>
        </View>
      </View>
      <View style={styles.stillBtns}>
        <Button label={nb.noticeboard.stillDone} variant="white" size="sm" block={false} onPress={onClose} style={styles.flex} />
        <Button label={nb.noticeboard.stillKeep} icon="check" size="sm" block={false} onPress={onKeep} style={styles.flex} />
      </View>
    </View>
  );
}

const PAD = 16;

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  f125: { fontSize: 12.5 },
  card: { borderRadius: radius.card, backgroundColor: colors.surface, overflow: 'hidden' },
  fresh: { borderWidth: 2, borderColor: colors.lime },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 16, paddingBottom: 10, paddingLeft: PAD, paddingRight: 6 },
  who: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  textBlock: { paddingHorizontal: PAD, paddingBottom: 14, gap: 4 },
  title: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 21.6, letterSpacing: -0.16, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 23, color: colors.ink2 },
  more: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' },
  moreText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  waiting: { marginTop: 10 },
  autoNote: { marginHorizontal: PAD, marginBottom: 12 },
  carousel: { position: 'relative', marginBottom: 14 },
  // userSelect: no text/image selection while dragging with a mouse
  viewport: { overflow: 'hidden', userSelect: 'none' },
  photoRow: { flexDirection: 'row' },
  arrow: { position: 'absolute', width: 32, height: 32, borderRadius: 16, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', opacity: 0.92 },
  arrowL: { left: 10 },
  arrowR: { right: 10 },
  photoBg: { backgroundColor: colors.track },
  burst: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  counter: { position: 'absolute', top: 12, right: 12, height: 26, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.photoCount, justifyContent: 'center' },
  counterText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.white },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, paddingTop: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.dotIdle27 },
  dotOn: { backgroundColor: colors.ink },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2, marginHorizontal: 8, paddingTop: 4, paddingBottom: 6, paddingHorizontal: 0, borderTopWidth: 1, borderTopColor: colors.line2 },
  action: { minHeight: 44, minWidth: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: radius.pill },
  actionPressed: { backgroundColor: colors.bg },
  actionText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.mute },
  actionOn: { color: colors.ink },
  still: { marginHorizontal: PAD, marginBottom: 14, padding: 14, gap: 12, borderRadius: radius.m, backgroundColor: colors.bg },
  stillTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stillIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  stillTitle: { ...text.title, fontSize: 15.5, marginBottom: 2 },
  stillBtns: { flexDirection: 'row', gap: 8 },
});

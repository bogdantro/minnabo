import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, runOnJS } from 'react-native-reanimated';
import { inEventChat, type NoticeboardPost } from '@/domain/types';
import nb from '@/i18n/nb';
import { useEventRsvps, useProfile, useSetEventRsvp } from '@/api/queries';
import { agoShort, formatTime, shortDate } from '@/lib/datetime';
import { HEADING_2 } from '@/lib/a11yLevel';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, screenPadding, text } from '@/theme/theme';
import { LendPanel } from '@/components/lend/LendPanel';
import { eventTypeOf, noticeType } from '@/components/community/noticeKinds';
import { DateTile, EVENT_CHAT_OPEN_AFTER, eventOver } from '@/components/community/FeedPost';
import { EventExtras, TopicPanel } from '@/components/noticeboard/TopicPanels';
import { ANSWER_PROMPT_AFTER, PollPanel, QueuePanel, ReactionBar, isEvent } from '@/components/noticeboard/NoticePanels';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { Avatar, Button, Chip, Icon, IconButton, Note, StatusTag } from '@/components/ui';
import { Image } from '@/components/ui/Image';
import { PostSale } from '@/components/noticeboard/Sale';

/** Long text is folded after this many lines, with «Se mer» (like any feed). */
const FOLD_LINES = 4;
/** `.fe-post .img`: the photo is 210 high inside the post's side padding. */
const PHOTO_H = 210;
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
 * One oppslag on Oppslagstavla (final 2027, Ny-Oppslagstavle `.fe-post`): avatar, name and «Type · sted · tid», the ⋯
 * menu, «Festet av nabolaget», the title (a level-2 heading) and text with «Se mer», the photos, then per kind: an
 * arrangement (date tile, «Kommer» / «Kanskje» / «Detaljer»), a queue («Jeg vil ha den»), a strømbrudd («Hos meg
 * også»), a loan («Spør om lån»), a poll, «Det er min» on mistet og funnet. Then ♡ and the comments with their counts.
 * Lagre, Skjul, Del and Rapporter live in the ⋯ menu.
 */
export function PostCard({
  post,
  now,
  fresh,
  mine,
  meId,
  onLike,
  onReply,
  onPhoto,
  onKeep,
  onClose,
  onSeen,
  onItsMine,
  onMore,
  onOpen,
  unfolded = false,
}: {
  post: NoticeboardPost;
  now: number;
  fresh: boolean;
  mine: boolean;
  meId: string;
  onLike: () => void;
  onReply: () => void;
  onMore: () => void;
  onPhoto: (index: number) => void;
  onKeep: () => void;
  onClose: () => void;
  /** «Sett den?» on a savnet dyr: opens the answers with a start written (0108) */
  onSeen?: () => void;
  /** «Det er min» on mistet og funnet: opens the answers with a start written */
  onItsMine?: () => void;
  /** the title and text open the oppslag's own page (0191); not on that page itself */
  onOpen?: () => void;
  /** the oppslag's own page: the whole text from the start */
  unfolded?: boolean;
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
  const [folded, setFolded] = useState(!unfolded);
  const [long, setLong] = useState(false);
  const t = nb.felles27.post;
  const b = nb.xFelles2.board;
  const kind = postKindLabel(post);
  const meta = [
    kind,
    // a nabolag-only oppslag says so («Bare Vingnes»): the reader should know who else can see it
    post.neighbourhoodId ? nb.noticeboard.onlyNabolag(post.place) : post.place,
    fresh ? 'nå' : agoShort(post.createdAt, new Date(now)),
    post.doneAt ? (post.autoClosed ? t.autoDone : t.done) : null,
    post.editedAt ? t.edited : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const lost = noticeType(post) === 'LOST_FOUND' && !post.doneAt && !mine;

  return (
    <View style={[styles.post, fresh && styles.fresh]} testID={`notice-${post.id}`}>
      <View style={styles.head}>
        <Avatar initials={author?.initials ?? '·'} uri={author?.avatarUrl} seed={post.authorProfileId} size={42} ring={false} />
        <View style={styles.flex}>
          <Text style={styles.who} numberOfLines={1}>
            {author?.displayName ?? ''}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <IconButton icon="more" variant="flat" accessibilityLabel={b.menuA11y(post.title)} onPress={onMore} testID={`post-more-${post.id}`} />
      </View>
      {post.pinnedAt ? (
        <View style={styles.pin} testID={`post-pinned-${post.id}`}>
          <Icon name="pinned" size={12} color={colors.ink} />
          <Text style={styles.pinText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {b.pinned}
          </Text>
        </View>
      ) : null}

      {onOpen ? (
        <Pressable accessibilityRole="link" accessibilityLabel={nb.xFelles.oppslag.open(post.title)} onPress={onOpen} testID={`post-open-${post.id}`}>
          <Text style={styles.title} {...HEADING_2}>
            {post.title}
          </Text>
        </Pressable>
      ) : (
        <Text style={styles.title} {...HEADING_2}>
          {post.title}
        </Text>
      )}
      {post.body ? (
        <>
          <View>
            <Text style={styles.body} numberOfLines={folded ? FOLD_LINES : undefined}>
              {post.body}
            </Text>
            {/* An invisible full copy tells how many lines the text really has: on iPhone a text already cut to
                four lines reports only four, so «Se mer» never showed and long oppslag couldn't be read (TestFlight). */}
            <Text
              style={[styles.body, styles.measure]}
              aria-hidden
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              onTextLayout={(e) => {
                if (!long && e.nativeEvent.lines.length > FOLD_LINES) setLong(true);
              }}
              testID={`post-measure-${post.id}`}
            >
              {post.body}
            </Text>
          </View>
          {long ? (
            <Pressable accessibilityRole="button" onPress={() => setFolded((f) => !f)} hitSlop={4} style={styles.more}>
              <Text style={styles.moreText}>{folded ? nb.noticeboard.seeMore : nb.noticeboard.seeLess}</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
      {unanswered ? <StatusTag label={t.waiting} tone="warn" style={styles.waiting} /> : null}

      {mine && post.stillAskedAt && !post.doneAt ? <StillCurrent onKeep={onKeep} onClose={onClose} /> : null}
      {mine && post.autoClosed && post.doneAt ? (
        <Note icon="hourglass" style={styles.autoNote}>
          {nb.noticeboard.autoClosedNote}
        </Note>
      ) : null}

      {/* in a list the photo opens the oppslag's page like the title; on that page it opens the photo full screen */}
      <PhotoCarousel post={post} liked={liked} onLike={onLike} onOpen={onPhoto} opensPost={!!onOpen && !unfolded} />
      <PostSale post={post} meId={meId} />

      {isEvent(post) ? (
        <>
          <BoardEvent post={post} mine={mine} youth={isYouth} now={now} />
          <EventExtras post={post} mine={mine} meId={meId} youth={isYouth} now={now} />
        </>
      ) : null}
      {post.topic && !post.doneAt ? <TopicPanel post={post} mine={mine} now={now} onSeen={onSeen ?? onReply} /> : null}
      {post.kind === 'TOOL_LEND' ? <LendPanel post={post} meId={meId} mine={mine} /> : null}
      {queue ? <QueuePanel post={post} mine={mine} authorFirst={authorFirst} onReply={onReply} /> : null}
      {hasPoll ? <PollPanel post={post} now={now} /> : null}
      {lost ? (
        <View style={styles.acts}>
          <Button label={b.itsMine} variant="fill" size="sm" block={false} onPress={onItsMine ?? onReply} testID={`post-itsmine-${post.id}`} />
        </View>
      ) : null}

      <ReactionBar post={post} meId={meId} open={false} />

      <View style={styles.metaRow}>
        <LikeAction on={liked} count={likes} onPress={onLike} testID={`post-like-${post.id}`} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={b.comments(replies)}
          onPress={onReply}
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          style={styles.metaBtn}
          testID={`post-comments-${post.id}`}
        >
          <Icon name="comment" size={18} color={colors.mute} />
          <Text style={styles.metaText}>{String(replies)}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ------------------------------------------------------------
// The arrangement (`.fe-ev` + `.fe-acts`): «Kommer» / «Kanskje» toggle, «Detaljer» opens the event page
// ------------------------------------------------------------
function BoardEvent({ post, mine, youth, now }: { post: NoticeboardPost; mine: boolean; youth: boolean; now: number }) {
  const rsvps = useEventRsvps(post.id).data;
  const set = useSetEventRsvp(post.id);
  const b = nb.xFelles2.board;
  const answer = rsvps?.mine ?? null;
  const going = rsvps?.going ?? 0;
  const maybe = rsvps?.maybe ?? 0;
  const over = eventOver(post, now);
  // never for youth (rule 5); open a week after the arrangement (can_use_event_chat in 0101)
  const chatOpen = !youth && (mine || inEventChat(answer)) && (!post.eventAt || Date.parse(post.eventAt) > now - EVENT_CHAT_OPEN_AFTER);
  const line = [post.place, nb.xFelles.counts(going, maybe)].filter(Boolean).join(' · ');
  const open = () => safePush(`/arrangement/${post.id}`);
  const pick = (status: 'GOING' | 'MAYBE') => {
    const next = answer === status ? null : status;
    haptics.light();
    set.mutate(next, {
      onSuccess: () => toast.success(next === 'GOING' ? b.goingToast : next === 'MAYBE' ? b.maybeToast : b.leftToast, { icon: next ? 'check' : 'x', bottom: 100 }),
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: 100 }),
    });
  };
  return (
    <>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${post.eventAt ? b.evWhen(shortDate(post.eventAt), formatTime(post.eventAt)) : post.title}. ${line}`}
        onPress={open}
        style={({ pressed }) => [styles.ev, pressed && styles.pressed]}
        testID={`post-event-${post.id}`}
      >
        {post.eventAt ? <DateTile iso={post.eventAt} /> : null}
        <View style={styles.flex}>
          {post.eventAt ? <Text style={styles.evWhen}>{b.evWhen(shortDate(post.eventAt), formatTime(post.eventAt))}</Text> : null}
          <Text style={styles.evLine}>{line}</Text>
        </View>
        <Icon name="right" size={16} color={colors.mute} />
      </Pressable>
      <View style={styles.acts}>
        {!over && !mine ? (
          <View style={styles.acts0} accessibilityRole="radiogroup" accessibilityLabel={nb.felles27.post.rsvpGroup}>
            <Chip label={b.going} icon="check" role="radio" selected={answer === 'GOING'} onPress={() => pick('GOING')} style={styles.chip} testID={`post-going-${post.id}`} />
            <Chip label={b.maybe} role="radio" selected={answer === 'MAYBE'} onPress={() => pick('MAYBE')} style={styles.chip} testID={`post-maybe-${post.id}`} />
          </View>
        ) : null}
        <Chip label={b.details} onPress={open} style={styles.chip} testID={`post-details-${post.id}`} />
        {chatOpen ? <Chip label={b.groupChat} icon="msg" onPress={() => safePush(`/arrangement/${post.id}/chat`)} style={styles.chip} /> : null}
      </View>
    </>
  );
}

/**
 * The photos, one at a time: drag sideways to the next (finger on a phone, mouse in a browser), «2/5» in the
 * corner and dots under them (Instagram). Up-and-down still scrolls the feed. A tap opens the photo big; a
 * double tap gives a «Liker» with a heart that pops up. In a browser there are also arrows to click.
 */
function PhotoCarousel({ post, liked, onLike, onOpen, opensPost }: { post: NoticeboardPost; liked: boolean; onLike: () => void; onOpen: (index: number) => void; opensPost?: boolean }) {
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
  const height = PHOTO_H;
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
                // In a list a tap opens the oppslag, not the viewer; «Bilde i av n» stays so a screen reader still hears where it is
                accessibilityLabel={n > 1 ? nb.noticeboard.photoN(post.title, i + 1, n) : opensPost ? nb.xFelles.oppslag.open(post.title) : nb.noticeboard.openPhoto(post.title)}
                accessibilityHint={opensPost ? (n > 1 ? nb.xFelles.oppslag.openHint : undefined) : nb.noticeboard.photoHint}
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

/** ♡ with the count (`.fe-meta`), a small bounce when it turns on. */
function LikeAction({ on, count, onPress, testID }: { on: boolean; count: number; onPress: () => void; testID?: string }) {
  const s = useSharedValue(1);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  const b = nb.xFelles2.board;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={on ? b.unlikeA11y : b.likeA11y}
      onPress={() => {
        if (!on) s.set(withSequence(withSpring(1.35, { damping: 6, stiffness: 400 }), withSpring(1)));
        onPress();
      }}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      style={styles.metaBtn}
      testID={testID}
    >
      <Animated.View style={pop}>
        <Icon name="heart" filled={on} size={18} color={on ? colors.danger : colors.mute} />
      </Animated.View>
      <Text style={[styles.metaText, on && styles.on]} numberOfLines={1}>
        {String(count)}
      </Text>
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

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  f125: { fontSize: 12.5 },
  // `.fe-post`: flat on the page, an 8 pt line2 band between posts
  post: { paddingVertical: 18, paddingHorizontal: screenPadding, borderBottomWidth: 8, borderBottomColor: colors.line2, backgroundColor: colors.white },
  fresh: { backgroundColor: colors.limeTint },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  who: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  meta: { marginTop: 3, fontFamily: fonts.body, fontSize: 13, lineHeight: 15.6, color: colors.mute },
  pin: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 24, paddingHorizontal: 9, marginTop: 12, borderRadius: 12, backgroundColor: colors.limeTint },
  pinText: { fontFamily: fonts.bodyBold, fontSize: 11.5, color: colors.ink },
  title: { marginTop: 14, fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 22.1, letterSpacing: -0.17, color: colors.ink },
  body: { marginTop: 6, fontFamily: fonts.body, fontSize: 15, lineHeight: 22.5, color: colors.ink2 },
  measure: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  more: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' },
  moreText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  waiting: { marginTop: 10 },
  autoNote: { marginTop: 12 },
  carousel: { position: 'relative', marginTop: 14 },
  // userSelect: no text/image selection while dragging with a mouse
  viewport: { overflow: 'hidden', userSelect: 'none', borderRadius: radius.m },
  photoRow: { flexDirection: 'row' },
  arrow: { position: 'absolute', width: 32, height: 32, borderRadius: 16, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', opacity: 0.92 },
  arrowL: { left: 10 },
  arrowR: { right: 10 },
  photoBg: { backgroundColor: colors.sand },
  burst: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  counter: { position: 'absolute', top: 10, right: 10, minHeight: 24, paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: colors.fePhotoCount, justifyContent: 'center' },
  counterText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.white },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, paddingTop: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.dotIdle27 },
  dotOn: { backgroundColor: colors.ink },
  // `.fe-ev`
  ev: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14, padding: 14, borderRadius: radius.card, backgroundColor: colors.warm },
  evWhen: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19.5, color: colors.ink },
  evLine: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.ink2 },
  // `.fe-acts`
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  acts0: { flexDirection: 'row', gap: 8 },
  chip: { minHeight: 40 },
  // `.fe-meta`
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 14 },
  metaBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, minWidth: 40 },
  metaText: { fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.mute },
  on: { color: colors.danger },
  still: { marginTop: 14, padding: 14, gap: 12, borderRadius: radius.m, backgroundColor: colors.warm },
  stillTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stillIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  stillTitle: { ...text.title, fontSize: 15.5, marginBottom: 2 },
  stillBtns: { flexDirection: 'row', gap: 8 },
});

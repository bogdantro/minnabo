/**
 * The comments under a Fellesskap post (final 2027, Ny-Fellesskap-Kommentarer): «{n} kommentarer» with ✕, the
 * post's author and title under it, the comments as bubbles with «{tid} · Lik · Svar · ♡ n», answers indented
 * under their comment, and the writing field pinned at the bottom (the keyboard's key says «Send»).
 * A long press on a comment opens «Slett» (own comment or own post) / «Rapporter» (someone else's).
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import type { NoticeComment, NoticeboardPost } from '@/domain/types';
import { useAddNoticeComment, useDeleteNoticeComment, useNoticeComments, useProfile } from '@/api/queries';
import { useCommentLikes, useToggleCommentLike } from '@/api/communityQueries';
import { agoShort } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { MIN_TOUCH, colors, fonts, radius } from '@/theme/theme';
import { Avatar, ErrorState, Icon, Input, Note, OptionRow, RowSkeleton, Sheet, Spinner } from '@/components/ui';
import { eventTypeOf } from '@/components/community/noticeKinds';
import type { Me } from '@/components/noticeboard/NoticeSheets';

const t = nb.xFelles;
const COMMENT_MAX = 500;

type ReplyTo = { threadId: string; name: string };

export function FeedComments({ post, me, onClose }: { post: NoticeboardPost | null; me: Me; onClose: () => void }) {
  const add = useAddNoticeComment(post?.id ?? '');
  const comments = useNoticeComments(post?.id ?? '');
  const count = post ? (comments.data?.length ?? post.replies ?? 0) : 0;
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ReplyTo | null>(null);
  const author = useProfile(post?.authorProfileId ?? '').data;
  const close = () => {
    setReplyTo(null);
    setDraft('');
    onClose();
  };

  // «@Kari …» in front of an answer, and the answer goes under the comment's thread (one level, see 0099)
  const send = () => {
    const body = draft.trim();
    if (!body || add.isPending || !post) return;
    const text = replyTo ? `@${replyTo.name} ${body}` : body;
    add.mutate(replyTo ? { body: text, parentId: replyTo.threadId } : text, {
      onSuccess: () => {
        setDraft('');
        setReplyTo(null);
        haptics.light();
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };

  const empty = !draft.trim();
  const footer = !post ? null : post.doneAt ? (
    <Note icon="check">{t.commentDone}</Note>
  ) : (
    <View style={styles.foot}>
      {replyTo ? (
        <View style={styles.rep} testID="comment-replying">
          <Text style={styles.repText} numberOfLines={1}>
            {`${t.replying} `}
            <Text style={styles.repName}>{replyTo.name}</Text>
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t.replyCancel} onPress={() => setReplyTo(null)} hitSlop={8} style={styles.repX}>
            <Icon name="x" size={14} color={colors.ink2} />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.cin}>
        <Avatar initials={me.initials} uri={me.avatarUrl} seed={me.id} size={36} ring={false} />
        <Input
          value={draft}
          onChangeText={(v) => setDraft(v.slice(0, COMMENT_MAX))}
          placeholder={post && eventTypeOf(post) ? t.commentPhEvent : t.commentPh}
          accessibilityLabel={t.commentLabel}
          returnKeyType="send"
          enterKeyHint="send"
          submitBehavior="submit"
          onSubmitEditing={send}
          containerStyle={styles.inWrap}
          style={styles.input}
          testID="comment-input"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.commentSend}
          accessibilityState={{ disabled: empty || add.isPending }}
          disabled={empty || add.isPending}
          onPress={send}
          style={({ pressed }) => [styles.send, empty && styles.sendOff, pressed && styles.pressed]}
          testID="comment-send"
        >
          {add.isPending ? <Spinner size={18} color={colors.lime} /> : <Icon name="send" size={18} color={empty ? colors.mute : colors.lime} />}
        </Pressable>
      </View>
    </View>
  );

  return (
    <Sheet visible={!!post} onClose={close} title={count ? t.comments(count) : t.commentsTitle} scroll heightRatio={0.88} footer={footer} testID="feed-comments">
      {post ? (
        <>
          <View style={styles.ctx}>
            <Avatar initials={author?.initials ?? '·'} uri={author?.avatarUrl} seed={post.authorProfileId} size={32} ring={false} />
            <View style={styles.flex}>
              <Text style={styles.ctxName} numberOfLines={1}>
                {author?.displayName ?? ''}
              </Text>
              <Text style={styles.ctxTitle} numberOfLines={1}>
                {post.title || post.body}
              </Text>
            </View>
          </View>
          <Comments post={post} meId={me.id} query={comments} onReply={(r) => setReplyTo(r)} onReport={(c) => {
            close();
            safePush(`/rapporter?kommentar=${c.id}&profil=${c.authorProfileId}`);
          }} />
        </>
      ) : null}
    </Sheet>
  );
}

function Comments({
  post,
  meId,
  query,
  onReply,
  onReport,
}: {
  post: NoticeboardPost;
  meId: string;
  query: ReturnType<typeof useNoticeComments>;
  onReply: (to: ReplyTo) => void;
  onReport: (c: NoticeComment) => void;
}) {
  const { data, isLoading, isError, refetch } = query;
  const del = useDeleteNoticeComment(post.id);
  const likesData = useCommentLikes(post.id).data;
  const toggleLike = useToggleCommentLike(post.id);
  const [now] = useState(() => Date.now());
  const [menuFor, setMenuFor] = useState<NoticeComment | null>(null);
  const rows = useMemo(() => {
    const list = data ?? [];
    const top = list.filter((c) => !c.parentId || !list.some((x) => x.id === c.parentId));
    return top.flatMap((c) => [{ c, threadId: c.id, nested: false }, ...list.filter((x) => x.parentId === c.id).map((x) => ({ c: x, threadId: c.id, nested: true }))]);
  }, [data]);

  if (isLoading) return <RowSkeleton />;
  if (isError) return <ErrorState onRetry={() => void refetch()} />;
  if (!rows.length) {
    return (
      <View style={styles.empty} testID="comments-empty">
        <View style={styles.emptyIcon}>
          <Icon name="comment" size={26} color={colors.ink2} />
        </View>
        <Text style={styles.emptyTitle}>{t.commentsNone}</Text>
        <Text style={styles.emptySub}>{t.commentsNoneSub}</Text>
      </View>
    );
  }
  const canDelete = (c: NoticeComment) => c.authorProfileId === meId || post.authorProfileId === meId;
  return (
    <View style={styles.list}>
      {rows.map(({ c, threadId, nested }) => (
        <CommentRow
          key={c.id}
          comment={c}
          now={now}
          nested={nested}
          like={likesData?.[c.id] ?? { count: 0, mine: false }}
          onLike={() => toggleLike.mutate(c.id, { onError: () => toast.error(nb.toast.genericError) })}
          onReply={post.doneAt ? undefined : (name) => onReply({ threadId, name })}
          onMenu={canDelete(c) || c.authorProfileId !== meId ? () => setMenuFor(c) : undefined}
        />
      ))}
      <Sheet visible={!!menuFor} onClose={() => setMenuFor(null)} kind="menu">
        {menuFor && canDelete(menuFor) ? (
          <OptionRow
            icon="trash"
            title={t.commentDelete}
            danger
            onPress={() => {
              const c = menuFor;
              setMenuFor(null);
              del.mutate(c.id, { onError: () => toast.error(nb.toast.genericError) });
            }}
          />
        ) : null}
        {menuFor && menuFor.authorProfileId !== meId ? (
          <OptionRow
            icon="flag"
            title={t.commentReport}
            danger
            onPress={() => {
              const c = menuFor;
              setMenuFor(null);
              onReport(c);
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

function CommentRow({
  comment: c,
  now,
  nested,
  like,
  onLike,
  onReply,
  onMenu,
}: {
  comment: NoticeComment;
  now: number;
  nested: boolean;
  like: { count: number; mine: boolean };
  onLike: () => void;
  onReply?: (name: string) => void;
  onMenu?: () => void;
}) {
  const author = useProfile(c.authorProfileId).data;
  const first = author?.displayName?.split(' ')[0] ?? '';
  return (
    <View style={[styles.row, nested && styles.rowNested]} testID={`comment-${c.id}`}>
      <Avatar initials={author?.initials ?? '·'} uri={author?.avatarUrl} seed={c.authorProfileId} size={nested ? 28 : 36} ring={false} />
      <View style={styles.flex}>
        <Pressable onLongPress={onMenu} delayLongPress={350} accessibilityHint={onMenu ? t.postMenuA11y(t.commentsTitle) : undefined} style={styles.bub}>
          <Text style={styles.name}>{author?.displayName ?? ''}</Text>
          <Text style={styles.body}>{c.body}</Text>
        </Pressable>
        <View style={styles.ac}>
          <Text style={styles.acText}>{agoShort(c.createdAt, new Date(now))}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: like.mine }}
            accessibilityLabel={like.mine ? t.commentLiked : t.commentLike}
            onPress={onLike}
            hitSlop={12}
            testID={`comment-like-${c.id}`}
          >
            <Text style={[styles.acText, like.mine && styles.on]}>{like.mine ? t.commentLiked : t.commentLike}</Text>
          </Pressable>
          {onReply ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`${t.commentReply} ${author?.displayName ?? ''}`} onPress={() => onReply(first)} hitSlop={12} testID={`comment-reply-${c.id}`}>
              <Text style={styles.acText}>{t.commentReply}</Text>
            </Pressable>
          ) : null}
          {like.count > 0 ? (
            <View style={styles.lk}>
              <Icon name="heart" size={13} color={colors.danger} />
              <Text style={[styles.acText, styles.on]}>{String(like.count)}</Text>
            </View>
          ) : null}
          {onMenu ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t.postMenuA11y(t.commentsTitle)} onPress={onMenu} hitSlop={12} style={like.count > 0 ? null : styles.menuRight}>
              <Icon name="more" size={14} color={colors.faint} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  ctx: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  ctxName: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 16.2, color: colors.ink },
  ctxTitle: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
  list: { paddingBottom: 8 },
  row: { flexDirection: 'row', gap: 12, paddingTop: 12, paddingBottom: 4 },
  rowNested: { paddingLeft: 48 },
  bub: { alignSelf: 'flex-start', maxWidth: '100%', paddingVertical: 10, paddingHorizontal: 14, borderTopLeftRadius: 4, borderTopRightRadius: 18, borderBottomLeftRadius: 18, borderBottomRightRadius: 18, backgroundColor: colors.line2 },
  name: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 16.2, color: colors.ink },
  body: { marginTop: 3, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20.3, color: colors.ink },
  ac: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 6, marginLeft: 4 },
  acText: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  on: { color: colors.danger },
  lk: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4 },
  menuRight: { marginLeft: 'auto' },
  empty: { alignItems: 'center', paddingVertical: 40, paddingHorizontal: 10, gap: 6 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyTitle: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 22, color: colors.ink, textAlign: 'center' },
  emptySub: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute, textAlign: 'center' },
  foot: { paddingTop: 10 },
  rep: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingVertical: 8, paddingLeft: 12, paddingRight: 8, borderRadius: 10, backgroundColor: colors.line2 },
  repText: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 13, color: colors.ink2 },
  repName: { fontFamily: fonts.bodySemi },
  repX: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cin: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  inWrap: { flex: 1, minWidth: 0 },
  input: { minHeight: MIN_TOUCH, height: MIN_TOUCH, borderWidth: 0, borderRadius: radius.pill, backgroundColor: colors.line2, paddingHorizontal: 16, fontSize: 15 },
  send: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  sendOff: { backgroundColor: colors.line },
});

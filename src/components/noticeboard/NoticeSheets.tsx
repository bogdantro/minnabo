/**
 * The sheets under an oppslag, shared by Oppslagstavla and the Fellesskap feed: «Svar» (the public comments),
 * the compose sheet (new and «Rediger») and the vert's «Fest» row.
 */
import { useMemo, useState, type Ref } from 'react';
import { serverMessage } from '@/lib/errors';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type TextInput } from 'react-native';
import { Image } from '@/components/ui/Image';
import { DateField } from '@/components/ui/DateField';
import { TimeField } from '@/components/ui/TimeField';
import type { EventType, NoticeComment, NoticeKind, NoticeboardPost } from '@/domain/types';
import nb from '@/i18n/nb';
import {
  useCreateNoticeboardPost,
  useMyNabolag,
  useProfile,
  useAddNoticeComment,
  useDeleteNoticeComment,
  useNoticeComments,
  useUpdateNoticeboardPost,
} from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { postedAgo } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { pickAndUpload } from '@/lib/uploads';
import { colors, fonts, radius, text, MIN_TOUCH } from '@/theme/theme';
import { EVENT_ICON, EVENT_TYPES, NOTICE_STYLE, NOTICE_TYPES, TOPIC_STYLE, noticeType, type NoticeType } from '@/components/community/noticeKinds';
import { AudienceMenu } from '@/components/community/AudienceMenu';
import { SaleFields, draftFromSale, emptySaleDraft, saleFromDraft, type SaleDraft } from './Sale';
import { ADULT_ONLY_TOPICS, NOTICE_TOPICS, type NoticeTopic } from '@/domain/community';
import { useCommentLikes, useMyOrganisations, useNabolagDetails, useToggleCommentLike } from '@/api/communityQueries';
import {
  Avatar,
  Button,
  Chip,
  ErrorState,
  ErrorText,
  Icon,
  IconButton,
  Input,
  ListRow,
  Note,
  RowSkeleton,
  Shake,
  Sheet,
  Spinner,
  TextLink,
  Toggle,
} from '@/components/ui';

type Photo = { path: string; url: string };
/** Photos on one oppslag (0099); the first is the one in the feed. */
const MAX_PHOTOS = 6;
export type Compose = { type?: NoticeType; photo?: Photo };

/** The day from the date field + "10:00" → ISO. */
const eventIso = (d: Date, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const at = new Date(d);
  at.setHours(h || 0, m || 0, 0, 0);
  return at.toISOString();
};
const TITLE_MAX = 60;
/** «Avstemning»: 2–6 choices (notice_poll_options_check in 0101). */
const POLL_MIN = 2;
const POLL_MAX = 6;
const POLL_OPTION_MAX = 60;
const TEXT_MAX = 400;
const COMMENT_MAX = 500;

export type Me = { id: string; name: string; initials: string; avatarUrl?: string };

/**
 * "Svar": public comments under one oppslag, like the comments on a post in Instagram (2026-11-10): the
 * svar first, oldest at the top, and the writing field pinned at the bottom with your own picture.
 */
export function CommentsSheet({ post, me, prefill, onClose }: { post: NoticeboardPost | null; me: Me; prefill?: string; onClose: () => void }) {
  // «Svar» under one svar: the answer goes under that thread (one level, see 0099)
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const close = () => {
    setReplyTo(null);
    onClose();
  };
  const footer = post ? <CommentComposer post={post} me={me} prefill={prefill} replyTo={replyTo} onClearReply={() => setReplyTo(null)} /> : null;

  return (
    <Sheet visible={!!post} onClose={close} title={nb.noticeboard.commentsTitle} subtitle={post?.title} titleSize="h2" scroll heightRatio={0.85} footer={footer}>
      {post ? (
        <Comments
          post={post}
          meId={me.id}
          onReplyTo={setReplyTo}
          onReport={(c) => {
            close();
            safePush(`/rapporter?kommentar=${c.id}&profil=${c.authorProfileId}`);
          }}
        />
      ) : null}
    </Sheet>
  );
}

/**
 * The writing field under the svar, with your own picture: in the «Svar» sheet and pinned at the bottom of the
 * oppslag page. «Svarer Kari» above it when answering one svar – Kari gets a varsel by name (0191).
 */
export function CommentComposer({
  post,
  me,
  prefill,
  replyTo,
  onClearReply,
  inputRef,
}: {
  post: NoticeboardPost;
  me: Me;
  prefill?: string;
  replyTo: { id: string; name: string } | null;
  onClearReply: () => void;
  inputRef?: Ref<TextInput>;
}) {
  const add = useAddNoticeComment(post.id);
  const [draft, setDraft] = useState('');
  // «Sett den?»: the answer starts with a few words written for you, once per opened oppslag
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null);
  if (prefill && prefilledFor !== `${post.id}|${prefill}`) {
    setPrefilledFor(`${post.id}|${prefill}`);
    setDraft(prefill);
  }

  const send = () => {
    const t = draft.trim();
    if (!t || add.isPending) return;
    add.mutate(replyTo ? { body: t, parentId: replyTo.id } : t, {
      onSuccess: () => {
        setDraft('');
        onClearReply();
        haptics.light();
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };

  if (post.doneAt) return <Note icon="check">{nb.noticeboard.doneNote}</Note>;
  return (
    <View style={styles.cfoot}>
      {replyTo ? (
        <View style={styles.replyChip} testID="comment-replying">
          <Icon name="reply" size={14} color={colors.limeDeep} />
          <Text style={styles.replyChipText} numberOfLines={1}>
            {nb.noticeboard.replyingTo(replyTo.name)}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={nb.noticeboard.replyCancel} onPress={onClearReply} hitSlop={10} style={styles.replyChipX}>
            <Icon name="x" size={14} color={colors.ink2} />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.cinputRow}>
        <Avatar initials={me.initials} uri={me.avatarUrl} seed={me.id} size={36} ring={false} />
        <Input
          ref={inputRef}
          value={draft}
          onChangeText={(v) => setDraft(v.slice(0, COMMENT_MAX))}
          placeholder={replyTo ? nb.noticeboard.replyingTo(replyTo.name) : nb.noticeboard.commentPh}
          multiline
          // a browser starts a multi-line field two lines tall; the design's pill is one line (44 pt) until you write more
          numberOfLines={Platform.OS === 'web' ? 1 : undefined}
          accessibilityLabel={nb.noticeboard.commentLabel}
          containerStyle={styles.flex}
          style={styles.cinput}
          testID="comment-input"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={nb.noticeboard.commentSend}
          accessibilityState={{ disabled: !draft.trim() || add.isPending }}
          disabled={!draft.trim() || add.isPending}
          onPress={send}
          style={({ pressed }) => [styles.csend, !draft.trim() && styles.csendOff, pressed && styles.pressed]}
          testID="comment-send"
        >
          {add.isPending ? <Spinner size={18} color={colors.lime} /> : <Icon name="send" size={18} color={draft.trim() ? colors.lime : colors.mute} />}
        </Pressable>
      </View>
      {draft.length > COMMENT_MAX - 100 ? <Text style={[text.hint, styles.ccount]}>{`${draft.length}/${COMMENT_MAX}`}</Text> : null}
    </View>
  );
}

export function Comments({
  post,
  meId,
  onReplyTo,
  onReport,
}: {
  post: NoticeboardPost;
  meId: string;
  onReplyTo: (to: { id: string; name: string }) => void;
  onReport: (c: NoticeComment) => void;
}) {
  const { data, isLoading, isError, refetch } = useNoticeComments(post.id);
  const del = useDeleteNoticeComment(post.id);
  const [now] = useState(() => Date.now());
  const list = useMemo(() => data ?? [], [data]);
  const mineOppslag = post.authorProfileId === meId;
  // «Anbefalinger» (0108): answers can be liked, and the most liked come first
  const recommend = post.topic === 'RECOMMEND';
  const likesData = useCommentLikes(post.id, recommend).data;
  const likes = useMemo(() => likesData ?? {}, [likesData]);
  const toggleLike = useToggleCommentLike(post.id);
  // top-level svar in order, each with its answers under it
  const threads = useMemo(() => {
    const top = list.filter((c) => !c.parentId || !list.some((x) => x.id === c.parentId));
    const ordered = recommend ? [...top].sort((a, b) => (likes[b.id]?.count ?? 0) - (likes[a.id]?.count ?? 0)) : top;
    return ordered.map((c) => ({ c, answers: list.filter((x) => x.parentId === c.id) }));
  }, [list, recommend, likes]);

  if (isLoading) return <RowSkeleton />;
  if (isError) return <ErrorState onRetry={() => void refetch()} />;
  if (!list.length) {
    return (
      <View style={styles.cemptyWrap}>
        <View style={styles.cemptyRing}>
          <View style={styles.cemptyDisc}>
            <Icon name="msg" size={26} color={colors.cyanDeep} />
          </View>
        </View>
        <Text style={styles.emptyTitle}>{nb.noticeboard.commentsEmptyTitle}</Text>
        <Text style={[text.meta, styles.cempty]}>{nb.noticeboard.noComments}</Text>
      </View>
    );
  }
  return (
    <View style={styles.cwrap}>
      <Note icon="eye">{nb.noticeboard.commentPublic}</Note>
      {threads.map(({ c, answers }) => (
        <View key={c.id} style={styles.thread}>
          {[c, ...answers].map((x) => (
            <CommentRow
              key={x.id}
              comment={x}
              now={now}
              nested={x !== c}
              byOwner={x.authorProfileId === post.authorProfileId}
              canDelete={x.authorProfileId === meId || mineOppslag}
              onDelete={() => del.mutate(x.id, { onError: () => toast.error(nb.toast.genericError) })}
              onReport={x.authorProfileId === meId ? undefined : () => onReport(x)}
              onReply={post.doneAt ? undefined : (name) => onReplyTo({ id: c.id, name })}
              like={recommend && x === c ? { count: likes[c.id]?.count ?? 0, mine: !!likes[c.id]?.mine, top: c === threads[0]?.c && (likes[c.id]?.count ?? 0) > 0 } : undefined}
              onLike={recommend && x === c ? () => toggleLike.mutate(c.id) : undefined}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/** One svar as a bubble, with the time and «Svar» under it (Facebook). */
function CommentRow({
  comment: c,
  now,
  nested = false,
  byOwner,
  canDelete,
  onDelete,
  onReport,
  onReply,
  like,
  onLike,
}: {
  /** «Anbefalinger»: likes on a top-level svar */
  like?: { count: number; mine: boolean; top: boolean };
  onLike?: () => void;
  comment: NoticeComment;
  now: number;
  /** an answer to a svar: indented under it */
  nested?: boolean;
  byOwner: boolean;
  canDelete: boolean;
  onDelete: () => void;
  /** someone else's comment can be reported */
  onReport?: () => void;
  /** «Svar» under it; not on an avsluttet oppslag */
  onReply?: (name: string) => void;
}) {
  const { data: author } = useProfile(c.authorProfileId);
  const name = author?.displayName?.split(' ')[0] ?? '';
  return (
    <View style={[styles.crow, nested && styles.crowNested]}>
      <Avatar initials={author?.initials ?? '·'} uri={author?.avatarUrl} seed={c.authorProfileId} size={nested ? 28 : 36} ring={false} />
      <View style={styles.flex}>
        <View style={styles.cbody}>
          <View style={styles.chead}>
            <Text style={styles.cname} numberOfLines={1}>
              {author?.displayName ?? ''}
            </Text>
            {byOwner ? (
              <View style={styles.ownerTag}>
                <Text style={styles.ownerTagText}>{nb.noticeboard.author}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.ctext}>{c.body}</Text>
        </View>
        <View style={styles.cunder}>
          <Text style={styles.ctime}>{postedAgo(c.createdAt, new Date(now))}</Text>
          {like && onLike ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: like.mine }}
              accessibilityLabel={nb.felles.topics.likeA11y(like.count)}
              onPress={onLike}
              hitSlop={10}
              style={styles.clike}
            >
              <Icon name="thumb" size={13} color={like.mine ? colors.limeDeep : colors.mute} />
              <Text style={[styles.creplyText, like.mine && { color: colors.limeDeep }]}>{like.count ? String(like.count) : nb.felles.topics.likeAnswer}</Text>
            </Pressable>
          ) : null}
          {like?.top ? <Text style={styles.ctop}>{nb.felles.topics.topAnswer}</Text> : null}
          {onReply ? (
            <Pressable accessibilityRole="button" accessibilityLabel={nb.noticeboard.replyToA11y(author?.displayName ?? '')} onPress={() => onReply(name)} hitSlop={10} style={styles.creply}>
              <Text style={styles.creplyText}>{nb.noticeboard.replyTo}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {canDelete ? (
        <IconButton icon="trash" variant="ghost" iconSize={16} iconColor={colors.mute} accessibilityLabel={nb.noticeboard.commentDelete} onPress={onDelete} />
      ) : null}
      {onReport ? (
        <IconButton icon="flag" variant="ghost" iconSize={16} iconColor={colors.mute} accessibilityLabel={nb.noticeboard.commentReport} onPress={onReport} />
      ) : null}
    </View>
  );
}

/**
 * «Nytt oppslag», shaped like «Lag innlegg» (Facebook, 2026-11-10): who you write as and who sees it at the
 * top, the type as coloured chips, then a big title and the text without boxes around them, the photos, and
 * «Publiser oppslag» pinned at the bottom.
 */
export function ComposeSheet({
  visible,
  editing,
  startType,
  startPhoto,
  startTitle,
  startBody,
  startAudience,
  kommune,
  place,
  me,
  onClose,
  onLend,
  onPublished,
}: {
  /** «Lån ut» picked: the thing gets the Utlån form instead (0107) */
  onLend?: (title: string) => void;
  /** a quick action under the writing box picked the type already */
  startType?: NoticeType;
  /** «Bilde» under the writing box picked it already */
  startPhoto?: Photo;
  startTitle?: string;
  startBody?: string;
  /** one of my nabolag, chosen already */
  startAudience?: string;
  visible: boolean;
  /** set → the sheet edits this oppslag instead of making a new one */
  editing?: NoticeboardPost;
  kommune: string;
  place: string;
  me: Me;
  onClose: () => void;
  onPublished: (post: NoticeboardPost) => void;
}) {
  const userId = me.id;
  const create = useCreateNoticeboardPost();
  const update = useUpdateNoticeboardPost();
  const [type, setType] = useState<NoticeType | null>(editing ? noticeType(editing) : (startType ?? (startTitle ? 'GENERAL' : null)));
  // a newer kind (0108): stored as GENERAL + topic
  const [topic, setTopic] = useState<NoticeTopic | null>(editing?.topic ?? null);
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const myOrgs = useMyOrganisations(!editing).data ?? [];
  // samkjøring is never offered to a youth account (rule 5; the database refuses it too)
  const youth = useCurrentUser().isYouth;
  const [asOrg, setAsOrg] = useState<string | null>(null);
  const isEventType = type === 'EVENT';
  const [eventKind, setEventKind] = useState<EventType>('DUGNAD');
  // «Avstemning» (0101): only on a new oppslag, like the arrangement itself
  const [pollOn, setPollOn] = useState(false);
  const [pollOpts, setPollOpts] = useState<string[]>(['', '']);
  const pollFilled = pollOpts.map((o) => o.trim()).filter(Boolean);
  const pollBad = pollOn && pollFilled.length < POLL_MIN;
  const [title, setTitle] = useState(editing?.title ?? startTitle ?? '');
  const [body, setBody] = useState(editing?.body ?? startBody ?? '');
  const [eventDay, setEventDay] = useState<Date | null>(null);
  const [eventTime, setEventTime] = useState('10:00');
  const [photos, setPhotos] = useState<Photo[]>(() => {
    if (editing) return (editing.imageUrls ?? []).map((url, i) => ({ url, path: editing.imagePaths?.[i] ?? url }));
    return startPhoto ? [startPhoto] : [];
  });
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [shake, setShake] = useState(0);
  // who can read it: null = the whole kommune, or one of my nabolag
  const myNabolag = useMyNabolag(!!userId).data ?? [];
  const [audience, setAudience] = useState<string | null>(startAudience ?? null);
  const [pickAudience, setPickAudience] = useState(false);
  const target = myNabolag.find((n) => n.id === audience);
  const audienceLabel = target ? nb.noticeboard.audienceNabolag(target.place) : nb.noticeboard.audienceAll(kommune);

  const titleBad = title.trim().length < 4;
  const textBad = body.trim().length < 10;
  // «Selges» (0191): price or «Gis bort», condition, pickup, category
  const [saleDraft, setSaleDraft] = useState<SaleDraft>(() => (editing?.sale ? draftFromSale(editing.sale) : emptySaleDraft()));
  const sale = type === 'SALE' ? saleFromDraft(saleDraft) : null;
  const saleBad = type === 'SALE' && !sale;

  const reset = () => {
    setType(null);
    setTitle('');
    setBody('');
    setPhotos([]);
    setTried(false);
    setAudience(null);
    setEventDay(null);
    setEventKind('DUGNAD');
    setPollOn(false);
    setPollOpts(['', '']);
    setSaleDraft(emptySaleDraft());
  };

  const addPhoto = async () => {
    if (!userId || busy || photos.length >= MAX_PHOTOS) return;
    setBusy(true);
    try {
      const res = await pickAndUpload({ bucket: 'listing-images', folder: userId, source: 'library', video: true });
      if (res) setPhotos((list) => [...list, { path: res.path, url: res.publicUrl }].slice(0, MAX_PHOTOS));
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError));
    } finally {
      setBusy(false);
    }
  };

  const publish = () => {
    if (!type || titleBad || textBad || saleBad || (isEventType && !eventDay && !editing) || (!editing && pollBad)) {
      setTried(true);
      if (!type) setShake((n) => n + 1);
      haptics.warning();
      return;
    }
    // an arrangement is a GENERAL oppslag with a date and a type, so older apps still show it (0090, 0101)
    const kind: NoticeKind = type === 'EVENT' || type === 'SALE' ? 'GENERAL' : type;
    if (editing) {
      update.mutate(
        { id: editing.id, patch: { kind, title: title.trim(), body: body.trim(), imagePaths: photos.map((p) => p.path), ...(sale ? { sale } : {}) } },
        {
          onSuccess: (post) => {
            haptics.success();
            toast.success(nb.noticeboard.savedEdit, { bottom: 100 });
            onPublished(post);
          },
          onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
        },
      );
      return;
    }
    create.mutate(
      {
        kind,
        title: title.trim(),
        body: body.trim(),
        place,
        municipality: kommune,
        imagePath: photos[0]?.path,
        imagePaths: photos.map((p) => p.path),
        neighbourhoodId: target?.id,
        ...(isEventType && eventDay ? { isDugnad: eventKind === 'DUGNAD', eventType: eventKind, eventAt: eventIso(eventDay, eventTime) } : {}),
        ...(isEventType && repeatWeekly ? { repeatWeekly: true } : {}),
        ...(isEventType && asOrg ? { organisationId: asOrg } : {}),
        ...(pollOn && pollFilled.length >= POLL_MIN ? { pollOptions: pollFilled } : {}),
        ...(topic && type === 'GENERAL' ? { topic } : {}),
        ...(sale ? { sale } : {}),
      },
      {
        onSuccess: (post) => {
          haptics.success();
          toast.success(nb.noticeboard.published(target?.place ?? kommune), { bottom: 100 });
          reset();
          onPublished(post);
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  };

  const footer = (
    <Button label={editing ? nb.noticeboard.saveEdit : nb.noticeboard.publish} loading={create.isPending || update.isPending} onPress={publish} />
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={editing ? nb.noticeboard.editTitle : nb.noticeboard.newPost} titleSize="h2" scroll heightRatio={0.92} footer={footer}>
      {/* who writes, and who sees it; the audience menu floats over the form like in «Nytt innlegg» */}
      <View style={styles.authorWrap}>
      <View style={styles.author}>
        <Avatar initials={me.initials} uri={me.avatarUrl} seed={me.id} size={46} ring={false} />
        <View style={styles.flex}>
          <Text style={styles.authorName} numberOfLines={1}>
            {me.name}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${nb.noticeboard.audienceLabel} ${audienceLabel}`}
            accessibilityState={{ expanded: pickAudience }}
            disabled={!!editing || !myNabolag.length}
            onPress={() => setPickAudience((v) => !v)}
            style={styles.audPill}
          >
            <Icon name={target ? 'home' : 'globe'} size={13} color={colors.ink2} />
            <Text style={styles.audText} numberOfLines={1}>
              {editing ? nb.noticeboard.shownIn(editing.municipality || kommune) : audienceLabel}
            </Text>
            {!editing && myNabolag.length ? <Icon name={pickAudience ? 'up' : 'down'} size={13} color={colors.ink2} /> : null}
          </Pressable>
        </View>
      </View>
      {pickAudience && !editing ? (
        <AudienceMenu
          caption={nb.noticeboard.audienceLabel}
          choices={[
            { key: 'all', label: nb.noticeboard.audienceAll(kommune), sub: nb.xFelles.audAllSub2, icon: 'globe' as const },
            ...myNabolag.map((n) => ({ key: n.id, label: nb.noticeboard.audienceNabolag(n.place), sub: nb.xFelles.audNabolagSub, icon: 'home' as const })),
          ]}
          value={audience ?? 'all'}
          onPick={(k) => {
            setAudience(k === 'all' ? null : k);
            setPickAudience(false);
          }}
          testID="compose-audience-menu"
        />
      ) : null}
      </View>
      {!editing && !myNabolag.length ? <Text style={[text.hint, styles.mt8]}>{nb.noticeboard.audienceNoNabolag}</Text> : null}

      <Text style={[text.label, styles.mt18, styles.mb10]}>{nb.noticeboard.composeWhat}</Text>
      <Shake shakeKey={shake}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.typeScroll} contentContainerStyle={styles.typeRow}>
          {NOTICE_TYPES.map((k) => {
            const on = type === k;
            const st = NOTICE_STYLE[k];
            return (
              <Pressable
                key={k}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={nb.noticeboard.kinds[k]}
                onPress={() => {
                  setTopic(null);
                  if (k === 'TOOL_LEND' && onLend && !editing) onLend(title.trim());
                  else setType(k);
                }}
                style={[styles.tchip, on && { backgroundColor: st.bg, borderColor: st.fg }]}
              >
                <View style={[styles.tchipIcon, { backgroundColor: on ? colors.white : st.bg }]}>
                  <Icon name={st.icon} size={15} color={st.fg} />
                </View>
                <Text style={[styles.tchipText, on && { color: st.fg }]}>{nb.noticeboard.kinds[k]}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </Shake>
      {tried && !type ? <ErrorText shakeKey={shake}>{nb.noticeboard.errKind}</ErrorText> : null}

      {/* «Flere typer» (0108): savnet dyr, overskuddsmat, samkjøring … – new oppslag only */}
      {!editing ? (
        <>
          <Text style={[text.hint, styles.mt12, styles.mb10]}>{nb.felles.topics.label}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.typeScroll} contentContainerStyle={styles.typeRow}>
            {NOTICE_TOPICS.filter((tp) => !(youth && ADULT_ONLY_TOPICS.includes(tp))).map((tp) => {
              const on = topic === tp;
              const st = TOPIC_STYLE[tp];
              return (
                <Pressable
                  key={tp}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={nb.felles.topics.names[tp]}
                  onPress={() => {
                    setTopic(on ? null : tp);
                    setType(on ? null : 'GENERAL');
                  }}
                  style={[styles.tchip, on && { backgroundColor: st.bg, borderColor: st.fg }]}
                >
                  <View style={[styles.tchipIcon, { backgroundColor: on ? colors.white : st.bg }]}>
                    <Icon name={st.icon} size={15} color={st.fg} />
                  </View>
                  <Text style={[styles.tchipText, on && { color: st.fg }]}>{nb.felles.topics.names[tp]}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {topic ? <Text style={[text.meta, styles.mt8]}>{nb.felles.topics.hints[topic]}</Text> : null}
        </>
      ) : null}

      {!editing && isEventType ? (
        <View style={styles.dugnadBox}>
          <Text style={text.label}>{nb.events.typeLabel}</Text>
          <View style={styles.eventKinds}>
            {EVENT_TYPES.map((k) => (
              <Chip key={k} label={nb.events.types[k]} icon={EVENT_ICON[k]} size="sm" selected={eventKind === k} onPress={() => setEventKind(k)} />
            ))}
          </View>
          <Text style={text.meta}>{nb.events.composeSub}</Text>
          <View style={styles.dugnadWhen}>
            <DateField label={nb.events.date} value={eventDay} onChange={setEventDay} minToday />
            {tried && !eventDay ? <ErrorText>{nb.events.dateMissing}</ErrorText> : null}
            <TimeField label={nb.events.time} value={eventTime} onChange={setEventTime} />
          </View>
          <View style={styles.repeatRow}>
            <View style={styles.flex}>
              <Text style={text.label}>{nb.felles.event.repeat}</Text>
              <Text style={text.hint}>{nb.felles.event.repeatSub}</Text>
            </View>
            <Toggle value={repeatWeekly} onValueChange={setRepeatWeekly} accessibilityLabel={nb.felles.event.repeat} />
          </View>
          {myOrgs.length ? (
            <View style={styles.eventKinds}>
              <Text style={[text.label, styles.orgLabel]}>{nb.felles.orgs.postAs}</Text>
              <Chip label={nb.felles.orgs.postAsMe} icon="user" size="sm" selected={!asOrg} onPress={() => setAsOrg(null)} />
              {myOrgs.map((o) => (
                <Chip key={o.id} label={o.name} icon="award" size="sm" selected={asOrg === o.id} onPress={() => setAsOrg(o.id)} />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* the post itself: no boxes, like writing a post */}
      <View style={styles.writeCard}>
        <Input
          value={title}
          onChangeText={setTitle}
          placeholder={topic ? nb.felles.topics.titlePh[topic] : nb.noticeboard.composeTitlePh}
          maxLength={TITLE_MAX}
          accessibilityLabel={nb.noticeboard.titleLabel}
          style={styles.titleInput}
        />
        {tried && titleBad ? <ErrorText>{nb.noticeboard.errTitle}</ErrorText> : null}
        <View style={styles.writeLine} />
        <Input
          value={body}
          onChangeText={setBody}
          placeholder={nb.noticeboard.composeBodyPh(me.name.split(' ')[0])}
          maxLength={TEXT_MAX}
          multiline
          accessibilityLabel={nb.noticeboard.textLabel}
          style={styles.bodyInput}
        />
        {tried && textBad ? <ErrorText>{nb.noticeboard.errText}</ErrorText> : null}
        <Text style={[text.counter, styles.writeCount]}>{`${body.length}/${TEXT_MAX}`}</Text>
      </View>
      {type === 'SALE' ? <SaleFields value={saleDraft} onChange={setSaleDraft} showError={tried} shakeKey={shake} /> : null}

      {pollOn && !editing ? (
        <View style={styles.pollBox}>
          <View style={styles.pollHead}>
            <Icon name="chart" size={16} color={colors.cyanDeep} />
            <Text style={[text.label, styles.flex]}>{nb.poll.title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={nb.poll.remove} onPress={() => setPollOn(false)} hitSlop={10} style={styles.pollX}>
              <Icon name="x" size={16} color={colors.ink2} />
            </Pressable>
          </View>
          {pollOpts.map((o, i) => (
            <View key={i} style={styles.pollRow}>
              <Input
                value={o}
                onChangeText={(v) => setPollOpts((list) => list.map((x, j) => (j === i ? v : x)))}
                placeholder={nb.poll.optionPh(i + 1)}
                maxLength={POLL_OPTION_MAX}
                accessibilityLabel={nb.poll.option(i + 1)}
                style={styles.flex}
              />
              {pollOpts.length > POLL_MIN ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={nb.poll.removeOption(i + 1)}
                  onPress={() => setPollOpts((list) => list.filter((_, j) => j !== i))}
                  hitSlop={8}
                  style={styles.pollX}
                >
                  <Icon name="minus" size={16} color={colors.ink2} />
                </Pressable>
              ) : null}
            </View>
          ))}
          {pollOpts.length < POLL_MAX ? (
            <TextLink label={nb.poll.addOption} icon="plus" onPress={() => setPollOpts((list) => [...list, ''])} />
          ) : null}
          {tried && pollBad ? <ErrorText>{nb.poll.errOptions}</ErrorText> : null}
        </View>
      ) : null}

      {photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos} style={styles.mt14}>
          {photos.map((p, i) => (
            <View key={p.path} style={styles.photoBig}>
              <Image source={{ uri: p.url }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
              {i === 0 ? (
                <View style={styles.coverTag}>
                  <Text style={styles.coverTagText}>{nb.noticeboard.coverPhoto}</Text>
                </View>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${nb.noticeboard.removePhoto} ${i + 1}`}
                onPress={() => setPhotos((list) => list.filter((x) => x.path !== p.path))}
                hitSlop={8}
                style={styles.photoX}
              >
                <Icon name="x" size={14} color={colors.white} />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {/* the photos and the poll are fields of their own, shaped like the other fields (TestFlight, 2027-01-01) */}
      {!editing && !pollOn ? (
        <View style={styles.fieldWrap}>
          <Text style={styles.fieldLabel}>{nb.poll.title}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={nb.poll.addA11y}
            onPress={() => setPollOn(true)}
            style={({ pressed }) => [styles.field, pressed && styles.pressed]}
            testID="compose-poll"
          >
            <Icon name="chart" size={20} color={colors.ink} />
            <Text style={[styles.fieldText, styles.flex]}>{nb.poll.addA11y}</Text>
            <Text style={styles.fieldSmall}>{nb.noticeboard.optional}</Text>
          </Pressable>
        </View>
      ) : null}
      <View style={styles.fieldWrap}>
        <Text style={styles.fieldLabel}>{nb.xFelles.photosLabel}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={nb.noticeboard.addPhoto}
          accessibilityState={{ disabled: photos.length >= MAX_PHOTOS }}
          disabled={photos.length >= MAX_PHOTOS || busy}
          onPress={addPhoto}
          style={({ pressed }) => [styles.field, photos.length >= MAX_PHOTOS && styles.addBtnOff, pressed && styles.pressed]}
          testID="compose-photo"
        >
          {busy ? <Spinner size={18} color={colors.ink} /> : <Icon name="camera" size={20} color={colors.ink} />}
          <Text style={[styles.fieldText, styles.flex]}>{nb.xFelles.photoAdd}</Text>
          <Text style={styles.fieldSmall}>{`${photos.length}/${MAX_PHOTOS}`}</Text>
        </Pressable>
      </View>

      <View style={styles.where}>
        <View style={styles.whereIcon}>
          <Icon name={target ? 'home' : 'globe'} size={16} color={colors.ink} />
        </View>
        <Text style={styles.whereText}>
          <Text style={styles.whereStrong}>{target ? nb.noticeboard.shownInNabolag(target.place) : nb.noticeboard.shownIn(kommune)}</Text>
          {`\n${nb.noticeboard.approxOnly}`}
        </Text>
      </View>
    </Sheet>
  );
}

/** «Fest øverst i nabolaget» for a vert (0108); nothing for everyone else. */
export function HostPinRow({ post, onPin }: { post: NoticeboardPost; onPin: (on: boolean) => void }) {
  const details = useNabolagDetails(post.neighbourhoodId).data;
  if (!post.neighbourhoodId || !details?.iAmHost) return null;
  return (
    <ListRow icon="pinned" title={post.pinnedAt ? nb.felles.nabolag.unpin : nb.felles.nabolag.pin} onPress={() => onPin(!post.pinnedAt)} />
  );
}

const styles = StyleSheet.create({
  clike: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28 },
  ctop: { fontFamily: fonts.bodyBold, fontSize: 11.5, color: colors.limeDeep },
  repeatRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  orgLabel: { width: '100%' },
  dugnadBox: { marginTop: 14, padding: 14, borderRadius: radius.card, backgroundColor: colors.limeSoft, gap: 12 },
  dugnadWhen: { gap: 12 },
  eventKinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pollBox: { marginTop: 14, padding: 14, borderRadius: radius.card, backgroundColor: colors.cyanTint, gap: 10 },
  pollHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pollRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pollX: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt18: { marginTop: 18 },
  // wraps: with large text four buttons in one row read «Bil… Arrange… Gi b… Lån…» (2026-11-18)
  // sized by the label, then the rest shared out: four equal widths cut «Arrangement» to «Arrang…» (2026-11-17)
  // the last line of the feed: where these oppslag come from
  mb10: { marginBottom: 10 },
  thread: { gap: 0 },
  cfoot: { gap: 8 },
  // `.fe-cin`: picture, a grey pill field and an ink send button, all centred on one line
  cinputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  csend: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  csendOff: { backgroundColor: colors.line },
  ccount: { textAlign: 'right' },
  cemptyWrap: { alignItems: 'center', paddingVertical: 28, gap: 6 },
  cemptyRing: { width: 84, height: 84, borderRadius: 42, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.cyan, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  cemptyDisc: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.cyanTint, alignItems: 'center', justifyContent: 'center' },
  // `.fe-cm .ac`: right under the bubble, lined up with its text
  cunder: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 6, marginLeft: 4 },
  ctime: { fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.mute },
  ownerTag: { minHeight: 20, paddingHorizontal: 7, borderRadius: radius.pill, backgroundColor: colors.limeTint, justifyContent: 'center' },
  ownerTagText: { fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.limeDeep },
  authorWrap: { zIndex: 10 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fieldWrap: { marginTop: 16, gap: 8 },
  fieldLabel: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18, color: colors.ink },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: MIN_TOUCH + 4, paddingHorizontal: 14, borderRadius: radius.input, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.ringIb },
  fieldText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  fieldSmall: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.mute },
  authorName: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  audPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 28, marginTop: 5, paddingHorizontal: 10, borderRadius: 14, backgroundColor: colors.line2, borderWidth: 1, borderColor: colors.ringIb },
  audText: { fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.ink2, flexShrink: 1 },
  typeRow: { gap: 8, paddingHorizontal: 20 },
  typeScroll: { marginHorizontal: -20 },
  tchip: { minHeight: 42, paddingLeft: 5, paddingRight: 14, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 7 },
  tchipIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tchipText: { fontFamily: fonts.bodyBold, fontSize: 13.5, color: colors.ink2 },
  writeCard: { marginTop: 14 }, // no box around the words, like «Nytt innlegg»
  titleInput: { borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, minHeight: 50, fontFamily: fonts.display, fontSize: 21, letterSpacing: -0.3 },
  writeLine: { height: 1, backgroundColor: colors.line },
  bodyInput: { borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, minHeight: 120, fontSize: 16, lineHeight: 23, textAlignVertical: 'top' },
  writeCount: { textAlign: 'right' },
  photoBig: { width: 150, height: 150, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.track },
  addBtnOff: { opacity: 0.4 },
  crowNested: { paddingLeft: 48 },
  creply: { alignSelf: 'flex-start', minHeight: 24, justifyContent: 'center' },
  creplyText: { fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.mute },
  replyChip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 30, paddingLeft: 10, paddingRight: 4, borderRadius: radius.pill, backgroundColor: colors.limeTint },
  replyChipText: { fontFamily: fonts.bodyBold, fontSize: 12.5, color: colors.limeDeep, flexShrink: 1 },
  replyChipX: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  photos: { flexDirection: 'row', gap: 8 },
  photoX: { position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center' },
  coverTag: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 7, minHeight: 20, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.lime },
  coverTagText: { fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.ink },
  cwrap: { gap: 6 },
  // pages are white (final 2027), so the field is line2 grey like the design, not the page colour
  cinput: { minHeight: 44, maxHeight: 120, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 22, borderWidth: 0, backgroundColor: colors.line2, fontSize: 15 },
  cempty: { textAlign: 'center', paddingVertical: 18 },
  // `.fe-cm`
  crow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 12, paddingBottom: 4 },
  // `.bub`: a grey bubble as wide as its text. It must not stretch (flex: 1 made it fill the row, so a tall
  // report/delete button pushed the time and «Svar» far below the text) and can't be the page colour (white).
  cbody: { alignSelf: 'flex-start', maxWidth: '100%', gap: 3, paddingVertical: 10, paddingHorizontal: 14, borderTopLeftRadius: 4, borderTopRightRadius: 18, borderBottomRightRadius: 18, borderBottomLeftRadius: 18, backgroundColor: colors.line2 },
  chead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cname: { fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.ink, flexShrink: 1 },
  ctext: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20, color: colors.ink },
  emptyTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink, textAlign: 'center' },
  where: { marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.m, backgroundColor: colors.bg },
  whereIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  whereText: { flex: 1, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.ink2 },
  whereStrong: { fontFamily: fonts.bodyBold, color: colors.ink },
});

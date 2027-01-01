import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, type TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShareEventSheet } from '@/components/ShareCards';
import { ImageViewer } from '@/components/ImageViewer';
import { PostCard, photosOf } from '@/components/noticeboard/PostCard';
import { CommentComposer, Comments, ComposeSheet } from '@/components/noticeboard/NoticeSheets';
import { useNoticeActions } from '@/components/noticeboard/useNoticeActions';
import { LendItemFormById } from '@/components/lend/LendItemForm';
import { PostMenuSheet } from '@/screens/NoticeboardScreen';
import type { NoticeboardPost } from '@/domain/types';
import nb from '@/i18n/nb';
import { useNoticeboard } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { safePush } from '@/lib/nav';
import { shareNotice } from '@/lib/share';
import { colors, fonts, screenPadding } from '@/theme/theme';
import { Button, ErrorState, Note, RowSkeleton, SubHeader } from '@/components/ui';

// wait for the layout to settle before scrolling down to the svar
const ANSWERS_SCROLL_DELAY_MS = 300;

/**
 * One oppslag on its own page (0191), like an oppdrag: the whole oppslag unfolded – photos, «Selges» with
 * «Send melding», the arrangement, the panels – with ⋯, likes and the svar under it, and the writing field pinned
 * at the bottom. «Svar» under one svar answers that neighbour, who gets a varsel by name. `svar=1` (a varsel about
 * an answer) scrolls down to the svar.
 */
export function OppslagScreen({ id, svar }: { id: string; svar?: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const scope = useLocationScope();
  const kommune = me.municipality || scope.municipality || '';
  const { data, isLoading, isError, refetch } = useNoticeboard();
  const post = (data ?? []).find((p) => p.id === id) ?? null;
  const { savedIds, keepNotice, toggleDone, save, like, remove, pin } = useNoticeActions();
  const author = { id: me.id, name: me.displayName, initials: me.initials, avatarUrl: me.avatarUrl };
  const t = nb.xFelles.oppslag;

  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const [prefill, setPrefill] = useState('');
  const [menuFor, setMenuFor] = useState<NoticeboardPost | null>(null);
  const [editing, setEditing] = useState<NoticeboardPost | null>(null);
  const [lendEditId, setLendEditId] = useState<string | null>(null);
  const [shareEvent, setShareEvent] = useState<NoticeboardPost | null>(null);
  const [viewer, setViewer] = useState<number | null>(null);
  const [now] = useState(() => Date.now());
  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);
  const scrolledTo = useRef(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/oppslagstavle'));
  const share = (p: NoticeboardPost) => (p.eventType ? setShareEvent(p) : void shareNotice(p.id, nb.noticeboard.shareText(p.title)));
  const write = (start = '') => {
    setPrefill(start);
    inputRef.current?.focus();
  };
  // a varsel about an answer lands on the svar, once
  const onAnswersLayout = (y: number) => {
    if (!svar || scrolledTo.current) return;
    scrolledTo.current = true;
    setTimeout(() => scrollRef.current?.scrollTo({ y, animated: true }), ANSWERS_SCROLL_DELAY_MS);
  };

  const body = isLoading ? (
    <View style={styles.pad}>
      <RowSkeleton />
      <RowSkeleton />
    </View>
  ) : isError ? (
    <ErrorState onRetry={() => void refetch()} />
  ) : !post ? (
    <View style={styles.pad} testID="oppslag-gone">
      <Note icon="info">{t.gone}</Note>
      <Button label={t.toBoard} variant="outline" onPress={() => router.replace('/oppslagstavle')} style={styles.toBoard} />
    </View>
  ) : (
    <>
      <PostCard
        post={post}
        now={now}
        fresh={false}
        unfolded
        mine={post.authorProfileId === me.id}
        meId={me.id}
        onLike={() => like(post)}
        onReply={() => write()}
        onMore={() => setMenuFor(post)}
        onPhoto={setViewer}
        onKeep={() => keepNotice(post)}
        onClose={() => toggleDone(post)}
        onSeen={() => write(nb.felles.topics.seenItPrefill)}
        onItsMine={() => write(nb.xFelles2.board.itsMinePrefill)}
      />
      <View style={styles.answers} onLayout={(e) => onAnswersLayout(e.nativeEvent.layout.y)} testID="oppslag-answers">
        <Text style={styles.h2} accessibilityRole="header">
          {t.answers}
        </Text>
        <Comments
          post={post}
          meId={me.id}
          onReplyTo={(to) => {
            setReplyTo(to);
            inputRef.current?.focus();
          }}
          onReport={(c) => safePush(`/rapporter?kommentar=${c.id}&profil=${c.authorProfileId}`)}
        />
      </View>
    </>
  );

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} testID="oppslag-screen">
      <SubHeader title={t.title} onBack={back} line />
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {body}
      </ScrollView>
      {post ? (
        <View style={[styles.foot, { paddingBottom: 10 + insets.bottom }]}>
          <CommentComposer post={post} me={author} prefill={prefill} replyTo={replyTo} onClearReply={() => setReplyTo(null)} inputRef={inputRef} />
        </View>
      ) : null}

      <PostMenuSheet
        post={menuFor}
        mine={menuFor?.authorProfileId === me.id}
        saved={!!menuFor && savedIds.includes(menuFor.id)}
        onClose={() => setMenuFor(null)}
        onEdit={(p) => (p.kind === 'TOOL_LEND' && p.lendItemId ? setLendEditId(p.lendItemId) : setEditing(p))}
        onDone={toggleDone}
        onRemove={(p) => void remove(p.id, back)}
        onSave={(p) => save(p.id)}
        onShare={share}
        onReport={(p) => safePush(`/rapporter?profil=${p.authorProfileId}`)}
        onPin={pin}
      />
      <ComposeSheet
        key={editing?.id ?? 'edit'}
        visible={!!editing}
        editing={editing ?? undefined}
        kommune={kommune}
        place={me.place || kommune}
        me={author}
        onClose={() => setEditing(null)}
        onPublished={() => setEditing(null)}
      />
      {lendEditId ? <LendItemFormById id={lendEditId} userId={me.id} onClose={() => setLendEditId(null)} /> : null}
      {shareEvent ? <ShareEventSheet post={shareEvent} visible onClose={() => setShareEvent(null)} /> : null}
      <ImageViewer images={post && viewer != null ? photosOf(post) : []} index={viewer ?? 0} caption={post?.title} onClose={() => setViewer(null)} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  content: { paddingBottom: 24 },
  pad: { padding: screenPadding, gap: 12 },
  toBoard: { alignSelf: 'flex-start' },
  answers: { paddingHorizontal: screenPadding, paddingTop: 18, borderTopWidth: 1, borderTopColor: colors.line, gap: 12 },
  h2: { fontFamily: fonts.display, fontSize: 19, letterSpacing: -0.3, color: colors.ink },
  foot: { paddingHorizontal: screenPadding, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.white },
});

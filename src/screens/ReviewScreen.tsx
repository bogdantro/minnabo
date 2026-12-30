import { useRef, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { serverMessage } from '@/lib/errors';
import nb from '@/i18n/nb';
import { askForRating } from '@/lib/appServices';
import { useListing, useMyAgreements, usePendingReviews, useProfile, useProposal, useSubmitReview } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { dayMonth } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { leaveFlow } from '@/lib/nav';
import { captureViewAsFile, shareImageFile } from '@/lib/share';
import { toast } from '@/lib/toast';
import { colors, radius, screenPadding, shadow, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import { PhotoTiles, type UploadedPhoto } from '@/components/PhotoTiles';
import { Sec2 } from '@/components/etter/Sec2';
import {
  ActionBar,
  Avatar,
  Button,
  Chip,
  DrawnCheck,
  ErrorText,
  FadeUp,
  Icon,
  Input,
  ListGroup,
  ListRow,
  NoteBox,
  Pill,
  ScaleIn,
  Screen,
  Sheet,
  SubHeader,
} from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

const t = nb.xEtter.vu;
/** Photos on one review: the design takes two (`canPh: ph.length < 2`); the server allows up to 4 (0099). */
const MAX_REVIEW_PHOTOS = 2;
const COMMENT_MAX = 400;
const TOAST_BOTTOM = 112;

/** Gi vurdering (design/final-2027/source/Ny-Vurdering.html). `initialRating` – stars chosen on the reminder's star button (PushBridge), 1–5. */
export function ReviewScreen({ proposalId, initialRating = 0 }: { proposalId: string; initialRating?: number }) {
  const router = useRouter();
  const me = useCurrentUser();
  const submit = useSubmitReview();
  const { data: proposal, isLoading, isError, refetch } = useProposal(proposalId);
  const { data: listing } = useListing(proposal?.listingId ?? '');
  const counterpartId = proposal ? (proposal.fromProfileId === me.id ? proposal.toProfileId : proposal.fromProfileId) : '';
  const { data: other } = useProfile(counterpartId);
  const agenda = useMyAgreements();
  // owed (0072): no way back until the stars are given – ReviewGate sends every other screen here
  const pending = usePendingReviews();
  const required = !!pending.data?.some((p) => p.proposalId === proposalId);
  const [rating, setRating] = useState(initialRating >= 1 && initialRating <= 5 ? Math.round(initialRating) : 0);
  const [tried, setTried] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  // photos of the finished job (0099): the server only takes ones from my own folder
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [done, setDone] = useState(false);
  // a review a youth gives or gets waits for a moderator (0094)
  const [waiting, setWaiting] = useState(false);

  if (!proposal) {
    return <FallbackScreen status={isError ? 'error' : isLoading ? 'loading' : 'empty'} onRetry={() => refetch()} title={t.title} />;
  }

  const first = (other?.displayName ?? '').split(' ')[0];
  const iAmHelper = proposal.fromProfileId === me.id;
  const already = !done && agenda.data?.find((a) => a.proposalId === proposalId)?.myRating != null;
  const ctx = [first ? (iAmHelper ? t.ctxHelper(first) : t.ctxClient(first)) : '', listing?.title].filter(Boolean).join(' · ');
  const toggleTag = (tag: string) => setTags((cur) => (cur.includes(tag) ? cur.filter((x) => x !== tag) : [...cur, tag]));
  // the next finished job still waiting for my stars
  const next = (pending.data ?? []).find((p) => p.proposalId !== proposalId);
  const note = me.isYouth
    ? { icon: 'shield' as const, tone: 'fill' as const, text: t.youthNote }
    : required
      ? { icon: 'info' as const, tone: 'fill' as const, text: t.requiredNote }
      : already
        ? { icon: 'check' as const, tone: 'ok' as const, text: t.alreadyNote }
        : null;
  // «Gi vurdering» comes after «Bekreft jobben» (one job, change log round 14)
  const leave = () => (router.canGoBack() ? router.back() : router.replace(`/fullfor/${proposalId}`));

  const send = () => {
    if (submit.isPending || !counterpartId || already) return;
    if (!rating) {
      setTried(true);
      return;
    }
    submit.mutate(
      {
        agreementProposalId: proposalId,
        listingId: proposal.listingId,
        fromProfileId: me.id,
        toProfileId: counterpartId,
        rating,
        comment: comment.trim() || undefined,
        tags: tags.length ? tags : undefined,
        // «Anbefales» is how a recommendation is given now (it was a Ja/Nei question)
        recommends: tags.includes(t.recommendTag) ? true : undefined,
        imagePaths: photos.length ? photos.map((p) => p.path) : undefined,
      },
      {
        onSuccess: (review) => {
          setWaiting(review.approval === 'PENDING');
          // a five-star moment is the best time to ask, and the only one we use
          if (rating === 5) void askForRating();
          haptics.success();
          setDone(true);
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM }),
      },
    );
  };

  return (
    <View style={styles.flex}>
      <Screen scroll header={<SubHeader title={t.title} onBack={done || required ? undefined : leave} />}>
        {done ? (
          <View style={styles.ok}>
            <DrawnCheck size={84} bg={colors.lime} tickColor={colors.ink} ring={shadow.none} tickSize={40} />
            <FadeUp delay={100}>
              <Text style={[text.flowTitle, styles.center, styles.mt18]}>{t.doneTitle}</Text>
            </FadeUp>
            <FadeUp delay={150} style={styles.okText}>
              <Text style={[text.ffLead, styles.center]}>{waiting ? t.youthDone : t.doneSub(first)}</Text>
              {waiting ? <Pill label={t.pendingPill} tone="warn" /> : null}
            </FadeUp>
            <FadeUp delay={200} style={styles.okBtns}>
              <Button label={t.share} icon="share" variant="outline" onPress={() => setShareOpen(true)} />
              <Button label={t.finish} onPress={() => leaveFlow(me.isYouth ? '/ung' : '/')} />
            </FadeUp>
            {next ? (
              <FadeUp delay={250} style={styles.nextWrap}>
                <ListGroup>
                  <ListRow
                    leading={<Avatar initials={initialsOf(next.otherName)} seed={next.otherId} size={32} />}
                    title={t.reviewAlso(next.otherName.split(' ')[0])}
                    subtitle={[next.listingTitle, dayMonth(next.completedAt)].filter(Boolean).join(' · ')}
                    onPress={() => router.replace(`/vurder/${next.proposalId}`)}
                  />
                </ListGroup>
              </FadeUp>
            ) : null}
          </View>
        ) : (
          <View>
            <FadeUp style={styles.hd}>
              <Avatar initials={other?.initials ?? '·'} uri={other?.avatarUrl} seed={counterpartId} size={84} />
              <Text style={[text.flowTitle, styles.center, styles.mt14]} {...HEADING_2}>{t.question}</Text>
              {ctx ? <Text style={[text.vuLead, styles.center, styles.mt6]}>{ctx}</Text> : null}
            </FadeUp>

            <FadeUp delay={50}>
              <View style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel={t.starsLabel}>
                {[1, 2, 3, 4, 5].map((n) => {
                  const on = n <= rating;
                  return (
                    <Pressable
                      key={n}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: rating === n }}
                      accessibilityLabel={t.starLabel(n, t.words[n])}
                      onPress={() => {
                        haptics.select();
                        setRating(n);
                      }}
                      style={({ pressed }) => [styles.star, pressed && styles.pressed]}
                    >
                      <ScaleIn key={on ? `on-${rating}` : 'off'} delay={on ? (n - 1) * 40 : 0}>
                        <Icon name="star" size={40} color={on ? colors.vuStarOn : colors.vuStarOff} filled />
                      </ScaleIn>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.word} accessibilityLiveRegion="polite">
                <Text style={[text.vuWord, !rating && styles.hint]}>{t.words[rating]}</Text>
              </View>
              {tried && !rating ? (
                <View style={styles.errCenter}>
                  <ErrorText>{t.starErr}</ErrorText>
                </View>
              ) : null}
            </FadeUp>

            <View style={styles.px}>
              {note ? (
                <NoteBox icon={note.icon} tone={note.tone} style={styles.note}>
                  {note.text}
                </NoteBox>
              ) : null}

              <Sec2 title={t.whatGood} help={t.pickMany} heading />
              <View style={styles.tags}>
                {t.tags.map((tag) => (
                  <Chip key={tag} label={tag} selected={tags.includes(tag)} accessibilityLabel={tag} onPress={() => toggleTag(tag)} />
                ))}
              </View>

              <Sec2 title={t.comment} light={t.optional} heading />
              <Input
                value={comment}
                onChangeText={(v) => setComment(v.slice(0, COMMENT_MAX))}
                multiline
                maxLength={COMMENT_MAX}
                placeholder={t.commentPh(first)}
                accessibilityLabel={t.comment}
                style={styles.textarea}
              />

              <Sec2 title={t.photo} light={t.optional} heading />
              <PhotoTiles photos={photos} max={MAX_REVIEW_PHOTOS} userId={me.id} onChange={setPhotos} testID="review-photos" />
            </View>
          </View>
        )}
        <View style={done ? styles.endDone : styles.end} />
      </Screen>

      {done ? null : (
        <ActionBar>
          <View style={styles.flex}>
            <Button label={already ? t.alreadyBtn : t.send} inactive={already} loading={submit.isPending} loadingLabel={t.sending} onPress={send} />
          </View>
        </ActionBar>
      )}

      {done ? (
        <ShareSheet
          visible={shareOpen}
          onClose={() => setShareOpen(false)}
          line={(iAmHelper ? t.shareHelper : t.shareClient)(first, listing?.title ?? '')}
          rating={rating}
        />
      ) : null}
    </View>
  );
}

/**
 * «Del at jobben er gjort» (a menu-style sheet in the design: no ✕) – the lime card as a picture. On the web
 * preview there is no picture module, so the line is shared as text.
 */
function ShareSheet({ visible, onClose, line, rating }: { visible: boolean; onClose: () => void; line: string; rating: number }) {
  const card = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  const stars = '★'.repeat(rating);
  const message = `${t.shareHead}\n${line} ${stars}`;
  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (Platform.OS !== 'web' && card.current) {
        const file = await captureViewAsFile(card.current);
        await shareImageFile(file, { title: t.share, message });
      } else {
        await Share.share({ title: t.share, message });
      }
      onClose();
      toast.success(t.shareReady, { icon: 'check' });
    } catch {
      toast.error(nb.toast.genericError);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t.share} kind="menu">
      <View ref={card} collapsable={false} style={styles.shareCard}>
        <Text style={[text.shareHead, styles.center]}>{t.shareHead}</Text>
        <Text style={[text.shareLine, styles.center, styles.mt6]}>{`${line} ${stars}`}</Text>
      </View>
      <Button label={t.shareBtn} loading={busy} onPress={() => void share()} style={styles.mt14} />
    </Sheet>
  );
}

/** "Grete Nilsen" → "GN". */
function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  px: { paddingHorizontal: screenPadding },
  center: { textAlign: 'center' },
  mt6: { marginTop: 6 },
  mt14: { marginTop: 14 },
  mt18: { marginTop: 18 },
  // `.vu-hd`
  hd: { alignItems: 'center', paddingTop: 8, paddingHorizontal: screenPadding },
  // `.vu-st`
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 20 },
  star: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.9 }] },
  // `.vu-lb`
  // `p.vu-lb` keeps the paragraph's 1em bottom margin in the design
  word: { minHeight: 20, marginTop: 6, marginBottom: 15, alignItems: 'center', justifyContent: 'center', paddingHorizontal: screenPadding },
  hint: { color: colors.mute },
  errCenter: { alignItems: 'center' },
  note: { marginTop: 16 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  textarea: { minHeight: 96, textAlignVertical: 'top' },
  // done (`.ff-ok` look)
  ok: { alignItems: 'center', paddingTop: 30, paddingHorizontal: screenPadding },
  okText: { alignItems: 'center', gap: 10, marginTop: 8 },
  okBtns: { alignSelf: 'stretch', gap: 10, marginTop: 24 },
  nextWrap: { alignSelf: 'stretch', marginTop: 16 },
  shareCard: { padding: 20, borderRadius: radius.card, backgroundColor: colors.lime },
  end: { height: 130 },
  endDone: { height: 40 },
});

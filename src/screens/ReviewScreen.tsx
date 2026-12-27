import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { serverMessage } from '@/lib/errors';
import nb from '@/i18n/nb';
import { askForRating } from '@/lib/appServices';
import { useListing, useMyAgreements, usePendingReviews, useProfile, useProposal, useSubmitReview } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { dayMonth } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { leaveFlow } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, radius, screenPadding, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import { PhotoTiles, type UploadedPhoto } from '@/components/PhotoTiles';
import { JobDoneShareSheet } from '@/components/ShareCards';
import {
  ActionBar,
  Avatar,
  Button,
  Card,
  Chip,
  FadeUp,
  Icon,
  Input,
  ListGroup,
  ListRow,
  NoteBox,
  Pill,
  ScaleIn,
  Screen,
  SectionHeader,
  SubHeader,
} from '@/components/ui';

const t = nb.etter.vu;
/** Photos on one review (0099 allows 4). */
const MAX_REVIEW_PHOTOS = 4;
const COMMENT_MAX = 400;
const TOAST_BOTTOM = 112;

/** Gi vurdering (design/2027/screens/Vurdering.dc.html). `initialRating` – stars chosen on the reminder's star button (PushBridge), 1–5. */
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
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  // photos of the finished job (0099): the server only takes ones from my own folder
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [done, setDone] = useState(false);
  // a review a youth gives or gets waits for a moderator (0094)
  const [waiting, setWaiting] = useState(false);

  if (!proposal) {
    return <FallbackScreen status={isError ? 'error' : isLoading ? 'loading' : 'empty'} onRetry={() => refetch()} title={t.formTitle} />;
  }

  const first = (other?.displayName ?? '').split(' ')[0];
  const iAmHelper = proposal.fromProfileId === me.id;
  const already = !done && agenda.data?.find((a) => a.proposalId === proposalId)?.myRating != null;
  const ctx = [first ? (iAmHelper ? t.ctxHelper(first) : t.ctxClient(first)) : '', listing?.title].filter(Boolean).join(' · ');
  const canSend = rating > 0 && !already;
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
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/avtaler'));

  const send = () => {
    if (!canSend || submit.isPending || !counterpartId) return;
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
      <Screen scroll header={<SubHeader title={done ? t.doneTitle : t.formTitle} onBack={done || required ? undefined : leave} />}>
        {done ? (
          <View>
            <View style={[styles.px, styles.doneHero]}>
              <ScaleIn>
                <View style={styles.doneBadge}>
                  <Icon name="star" size={40} color={colors.lime} filled />
                </View>
              </ScaleIn>
              <FadeUp delay={100}>
                <Text style={[text.h1, styles.center, styles.mt22]} accessibilityRole="header">
                  {t.thanks}
                </Text>
              </FadeUp>
              <FadeUp delay={150}>
                <Text style={[text.body, styles.muted, styles.center, styles.mt8]}>{waiting ? t.youthThanks : t.thanksSub(first)}</Text>
              </FadeUp>
            </View>

            <FadeUp delay={200} style={styles.mt30}>
              <SectionHeader title={t.howShown} />
              <View style={styles.px}>
                <Card pad>
                  <View style={styles.row12}>
                    <Avatar initials={me.initials} uri={me.avatarUrl} me size={40} />
                    <View style={styles.flex1}>
                      <Text style={text.title}>{shortName(me.displayName)}</Text>
                      <Text style={text.tSmall}>{[me.place || me.municipality, dayMonth(new Date().toISOString())].filter(Boolean).join(' · ')}</Text>
                    </View>
                    {waiting ? <Pill label={t.pendingPill} tone="warn" /> : null}
                  </View>
                  <View style={[styles.row10, styles.mt14]}>
                    <View style={styles.rs} accessible accessibilityRole="image" accessibilityLabel={t.starsAria(rating)}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Icon key={n} name="star" size={16} color={n <= rating ? colors.ink : colors.rateStarDim} filled />
                      ))}
                    </View>
                    <Text style={[text.tSmall, styles.word]}>{t.words[rating]}</Text>
                  </View>
                  {comment.trim() ? <Text style={[text.body, styles.mt10]}>{comment.trim()}</Text> : null}
                  {tags.length ? <Text style={[text.tSmall, styles.mt10]}>{tags.join(' · ')}</Text> : null}
                </Card>
              </View>
            </FadeUp>

            <FadeUp delay={250} style={[styles.px, styles.mt12]}>
              <ListGroup>
                {next ? (
                  <ListRow
                    leading={<Avatar initials={initialsOf(next.otherName)} seed={next.otherId} size={32} />}
                    title={t.reviewAlso(next.otherName.split(' ')[0])}
                    subtitle={[next.listingTitle, dayMonth(next.completedAt)].filter(Boolean).join(' · ')}
                    onPress={() => router.replace(`/vurder/${next.proposalId}`)}
                  />
                ) : null}
                <ListRow icon="share" title={t.share} onPress={() => setShareOpen(true)} />
              </ListGroup>
            </FadeUp>
          </View>
        ) : (
          <View>
            <FadeUp style={[styles.px, styles.who]}>
              <Avatar initials={other?.initials ?? '·'} uri={other?.avatarUrl} seed={counterpartId} size={64} verified={!!other?.verifications?.length} />
              <Text style={[text.h1, styles.center, styles.mt18]} accessibilityRole="header">
                {t.question}
              </Text>
              {ctx ? <Text style={[text.body, styles.muted, styles.center, styles.mt8]}>{ctx}</Text> : null}
            </FadeUp>

            <FadeUp delay={50} style={[styles.px, styles.mt26]}>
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
                        <Icon name="star" size={46} color={on ? colors.ink : colors.rateStarOff} filled={on} />
                      </ScaleIn>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.wordRow} accessibilityLiveRegion="polite">
                <Text style={rating ? styles.wordOn : styles.wordOff}>{t.words[rating]}</Text>
              </View>
            </FadeUp>

            {note ? (
              <View style={[styles.px, styles.mt22]}>
                <NoteBox icon={note.icon} tone={note.tone}>{note.text}</NoteBox>
              </View>
            ) : null}

            <FadeUp delay={100} style={[styles.px, styles.mt30]}>
              <View style={styles.lab}>
                <Text style={styles.labTitle}>{t.whatGood}</Text>
                <Text style={text.hint}>{t.pickMany}</Text>
              </View>
              <View style={styles.tags}>
                {t.tags.map((tag) => (
                  <Chip key={tag} label={tag} selected={tags.includes(tag)} accessibilityLabel={tag} onPress={() => toggleTag(tag)} />
                ))}
              </View>
            </FadeUp>

            <FadeUp delay={150} style={[styles.px, styles.mt30]}>
              <View style={styles.lab}>
                <Text style={styles.labTitle}>{t.comment}</Text>
                <Text style={text.hint}>{comment.length ? t.counter(comment.length, COMMENT_MAX) : t.optional}</Text>
              </View>
              <Input
                value={comment}
                onChangeText={(v) => setComment(v.slice(0, COMMENT_MAX))}
                multiline
                maxLength={COMMENT_MAX}
                placeholder={t.commentPh}
                accessibilityLabel={t.comment}
                style={styles.textarea}
              />
              <View style={styles.mt14}>
                <PhotoTiles photos={photos} max={MAX_REVIEW_PHOTOS} userId={me.id} onChange={setPhotos} testID="review-photos" />
              </View>
            </FadeUp>
          </View>
        )}
        <View style={styles.bottom} />
      </Screen>

      <ActionBar>
        <View style={styles.flex}>
          {done ? (
            <Button label={t.finish} size="lg" onPress={() => leaveFlow(me.isYouth ? '/ung' : '/avtaler')} />
          ) : (
            <Button
              label={already ? t.alreadyBtn : t.send}
              size="lg"
              inactive={!canSend}
              loading={submit.isPending}
              loadingLabel={t.sending}
              onPress={send}
            />
          )}
        </View>
      </ActionBar>

      {done ? (
        <JobDoneShareSheet
          visible={shareOpen}
          onClose={() => setShareOpen(false)}
          title={listing?.title ?? ''}
          category={listing?.category.slug ?? 'annet'}
          place={listing?.location.place || listing?.location.municipality}
          rating={rating}
          photo={photos[0]?.url ?? listing?.images[0]?.url}
        />
      ) : null}
    </View>
  );
}

/** "Mari Haugen" → "Mari H." (how reviews are signed). */
function shortName(name: string): string {
  const [f, ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${f} ${last[0]}.` : f ?? '';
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
  flex1: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  center: { textAlign: 'center' },
  muted: { color: colors.mute },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt18: { marginTop: 18 },
  mt22: { marginTop: 22 },
  mt26: { marginTop: 26 },
  mt30: { marginTop: 30 },
  row10: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  who: { alignItems: 'center', paddingTop: 10 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  star: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.88 }] },
  wordRow: { height: 24, marginTop: 10, alignItems: 'center', justifyContent: 'center' },
  wordOn: { ...text.title },
  wordOff: { ...text.tSmall },
  lab: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 12 },
  labTitle: { ...text.title },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  textarea: { minHeight: 104, textAlignVertical: 'top' },
  doneHero: { paddingTop: 20, alignItems: 'center' },
  doneBadge: { width: 88, height: 88, borderRadius: radius.pill, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  rs: { flexDirection: 'row', gap: 2 },
  word: { fontFamily: text.title.fontFamily, color: colors.ink },
  bottom: { height: 140 },
});

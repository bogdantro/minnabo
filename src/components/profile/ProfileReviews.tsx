import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Listing, PublicProfile, Review } from '@/domain/types';
import nb from '@/i18n/nb';
import { useReplyToReview } from '@/api/queries';
import { useSession } from '@/auth/session';
import { serverMessage } from '@/lib/errors';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, text } from '@/theme/theme';
import { Button, Field, Input, Sheet, TextLink } from '@/components/ui';
import { Image } from '@/components/ui/Image';
import { ImageViewer } from '@/components/ImageViewer';
import { ReviewCard27, ReviewTabs, firstName, ratingText, useReviewRoles, type ReviewRole } from '@/components/profile/Profile27';

export { firstName };

const x = nb.xProfil.prof;
const s27 = nb.oppf.prof;
const REPLY_MAX = 400;

/**
 * «Alle vurderinger» (Profil › «Se alle {n}», final 2027): a tall sheet with the count and average in the title,
 * the «Som hjelper» / «Som oppdragsgiver» tabs and every review. The reviewed person can answer under a
 * review; anyone else can report one.
 */
export function AllReviewsSheet({
  visible,
  onClose,
  profile,
  reviews,
  role,
  onRole,
}: {
  visible: boolean;
  onClose: () => void;
  profile: PublicProfile;
  reviews: Review[];
  role: ReviewRole;
  onRole: (r: ReviewRole) => void;
}) {
  const { helper, client, listings } = useReviewRoles(profile.id, reviews);
  const shown = role === 'h' ? helper : client;
  const avg = profile.rating?.count ? ratingText(profile.rating.average) : '';
  const total = profile.rating?.count ?? reviews.length;
  return (
    <Sheet visible={visible} onClose={onClose} title={x.allTitle(total, avg)} scroll heightRatio={0.88} testID="all-reviews">
      <ReviewTabs value={role} onChange={onRole} helper={helper.length} client={client.length} style={styles.tabs} />
      {shown.map((r) => (
        <ReviewCard27 key={r.id} review={r} role={role} profile={profile}>
          <ReviewExtras review={r} listing={listings[r.listingId]} profile={profile} />
        </ReviewCard27>
      ))}
      {!shown.length ? <Text style={styles.none}>{reviews.length ? x.noneInTab : s27.noReviews}</Text> : null}
    </Sheet>
  );
}

/** Under a review in the sheet: its photos, «Svar» for the reviewed person, «Rapporter» for everyone else. */
function ReviewExtras({ review: r, listing, profile }: { review: Review; listing?: Listing; profile: PublicProfile }) {
  const me = useSession().userId;
  // Only the person who was reviewed can answer, publicly, under the review.
  const canReply = me === r.toProfileId;
  const reply = useReplyToReview();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [photoAt, setPhotoAt] = useState<number | null>(null);
  const photos = r.imageUrls ?? [];
  const send = () =>
    reply.mutate(
      { reviewId: r.id, reply: draft.trim() },
      {
        onSuccess: () => {
          setOpen(false);
          toast.success(nb.profile.replySent);
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  return (
    <>
      {photos.length ? (
        <View style={styles.photos}>
          {photos.map((url, i) => (
            <Pressable key={url} accessibilityRole="imagebutton" accessibilityLabel={nb.review.photoOpen(i + 1, photos.length)} onPress={() => setPhotoAt(i)} style={styles.photo}>
              <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
            </Pressable>
          ))}
          <ImageViewer images={photoAt === null ? [] : photos} index={photoAt ?? 0} caption={listing?.title} onClose={() => setPhotoAt(null)} />
        </View>
      ) : null}
      {canReply ? (
        <TextLink
          label={r.reply ? nb.profile.replyEdit : nb.profile.replyWrite}
          icon="reply"
          onPress={() => {
            setDraft(r.reply ?? '');
            setOpen(true);
          }}
        />
      ) : null}
      {me !== r.fromProfileId && !canReply ? (
        <Pressable accessibilityRole="link" accessibilityLabel={nb.rapporter.reportReview} onPress={() => safePush(`/rapporter?vurdering=${r.id}&profil=${r.fromProfileId}`)} style={styles.reportHit}>
          <Text style={styles.report}>{s27.reportReview}</Text>
        </Pressable>
      ) : null}
      {canReply ? (
        <Sheet visible={open} onClose={() => setOpen(false)} title={nb.profile.replyTitle(firstName(profile.displayName))} subtitle={nb.profile.replySub}>
          <Field label={nb.profile.replyLabel} hint={`${draft.length}/${REPLY_MAX}`}>
            <Input
              value={draft}
              onChangeText={(t) => setDraft(t.slice(0, REPLY_MAX))}
              maxLength={REPLY_MAX}
              multiline
              placeholder={nb.profile.replyPh}
              accessibilityLabel={nb.profile.replyLabel}
              style={styles.replyInput}
            />
          </Field>
          <Button label={nb.profile.replySend} disabled={draft.trim().length < 2} loading={reply.isPending} onPress={send} style={styles.mt14} />
        </Sheet>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  tabs: { marginTop: 4 },
  none: { ...text.tSmall, color: colors.mute, paddingVertical: 16 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  photo: { width: 72, height: 72, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.track },
  reportHit: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  report: { ...text.cap, color: colors.mute, textDecorationLine: 'underline' },
  replyInput: { minHeight: 110 },
  mt14: { marginTop: 14 },
});

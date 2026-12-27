import { useState } from 'react';
import { serverMessage } from '@/lib/errors';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Listing, PublicProfile, Review } from '@/domain/types';
import { categoryArtId } from '@/domain/categories';
import nb from '@/i18n/nb';
import { useListingsByIds, useProfile, useReplyToReview } from '@/api/queries';
import { useSession } from '@/auth/session';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { dayMonthYear } from '@/lib/datetime';
import { colors, fonts, radius, screenPadding, text } from '@/theme/theme';
import { Avatar, Button, Chip, ChipRow, Field, GrowBar, Icon, Input, Pill, Sheet, TextLink } from '@/components/ui';
import { Image } from '@/components/ui/Image';
import { ImageViewer } from '@/components/ImageViewer';

type Filter = 'alle' | 'five' | 'hjelper' | 'oppdragsgiver';
type Role = 'hjelper' | 'oppdragsgiver' | undefined;
const FILTERS: Filter[] = ['alle', 'five', 'hjelper', 'oppdragsgiver'];

export const firstName = (name: string) => name.split(' ')[0] || name;

const s27 = nb.oppf.prof;
/** Reviews shown before «Vis flere» (`Profil.dc.html`: three, then the rest). */
const FIRST_SHOWN = 3;

/** Profil → the «Vurderinger» sheet: summary, filters, the reviews, «Vis flere». */
export function ProfileReviews({ profile, reviews }: { profile: PublicProfile; reviews: Review[] }) {
  const [filter, setFilter] = useState<Filter>('alle');
  const [more, setMore] = useState(false);
  const listings = useListingsByIds(Array.from(new Set(reviews.map((r) => r.listingId))));
  // The person reviewed was the oppdragsgiver when they own the oppdrag; otherwise they helped.
  const roleOf = (r: Review): Role => {
    const l = listings[r.listingId];
    if (!l) return undefined;
    return l.owner.id === profile.id ? 'oppdragsgiver' : 'hjelper';
  };
  const total = reviews.length;
  const avg = profile.rating?.average ?? (total ? reviews.reduce((s, r) => s + r.rating, 0) / total : 0);
  const dist = [5, 4, 3, 2, 1].map((s) => ({ s, n: reviews.filter((r) => Math.round(r.rating) === s).length }));
  const tags = Object.entries(
    reviews.flatMap((r) => r.tags ?? []).reduce<Record<string, number>>((acc, t) => {
      acc[t] = (acc[t] ?? 0) + 1;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const matching = reviews.filter((r) =>
    filter === 'alle' ? true : filter === 'five' ? r.rating === 5 : roleOf(r) === filter,
  );
  const shown = more ? matching : matching.slice(0, FIRST_SHOWN);
  const first = firstName(profile.displayName);
  const pick = (f: Filter) => {
    setFilter(f);
    setMore(false);
  };

  return (
    <View style={styles.wrap}>
      {/* `.pf-sum` */}
      <View style={[styles.px, styles.summary]}>
        <View style={styles.avgCol}>
          <Text style={styles.avg}>{avg.toFixed(1).replace('.', ',')}</Text>
          <Text style={styles.cap}>{nb.profile.statReviews(total)}</Text>
        </View>
        <View style={styles.distCol}>
          {dist.map((d) => (
            <View key={d.s} style={styles.distRow}>
              <Text style={[styles.distNum, styles.w12]}>{d.s}</Text>
              <GrowBar fill={total ? d.n / total : 0} color={colors.ink} height={6} style={styles.flex} />
              <Text style={[styles.distNum, styles.w22]}>{d.n}</Text>
            </View>
          ))}
        </View>
      </View>

      {tags.length ? (
        <View style={styles.px}>
          <Text style={[text.eyebrow, styles.mb10]}>{nb.profile.tagsEyebrow}</Text>
          <View style={styles.wrapRow}>
            {tags.map(([label, n]) => (
              <View key={label} style={styles.tagc}>
                <Text style={styles.tagText}>{label}</Text>
                <View style={styles.tagN}>
                  <Text style={styles.tagNText}>{n}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View accessibilityRole="radiogroup" accessibilityLabel={s27.filterLabel}>
        <ChipRow>
          {FILTERS.map((f) => (
            <Chip key={f} label={nb.profile.revFilters[f]} selected={filter === f} onPress={() => pick(f)} />
          ))}
        </ChipRow>
      </View>

      <View style={styles.px}>
        {shown.map((r) => (
          <ReviewCard key={r.id} review={r} listing={listings[r.listingId]} role={roleOf(r)} first={first} />
        ))}
        {matching.length === 0 ? (
          <View style={styles.empty}>
            <Text style={text.title}>{total ? s27.noFiltered : nb.profile.noReviews}</Text>
            {total ? <Button label={s27.showAll} variant="white" size="sm" block={false} onPress={() => pick('alle')} /> : null}
          </View>
        ) : null}
        {!more && matching.length > FIRST_SHOWN ? (
          <Button label={s27.showMore} variant="fill" onPress={() => setMore(true)} style={styles.mt14} />
        ) : null}
        <Text style={[styles.cap, styles.mt14]}>{s27.revFoot}</Text>
      </View>
    </View>
  );
}

function StarRow({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" size={size} color={i <= value ? colors.star : colors.starOff} filled />
      ))}
    </View>
  );
}

const REPLY_MAX = 400;

function ReviewCard({ review: r, listing, role, first }: { review: Review; listing?: Listing; role: Role; first: string }) {
  const { data: author } = useProfile(r.fromProfileId);
  // Only the person who was reviewed can answer, publicly, under the review.
  const me = useSession().userId;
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
  const name = author?.displayName ?? 'Nabo';
  const meta = [role === 'hjelper' ? nb.profile.roleHelper(first) : role === 'oppdragsgiver' ? nb.profile.roleClient(first) : null, dayMonthYear(r.createdAt)]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.rev}>
      <View style={styles.revHead}>
        <Avatar initials={author?.initials ?? 'N'} uri={author?.avatarUrl} seed={r.fromProfileId} size={40} ring={false} />
        <View style={styles.flex}>
          <Text style={styles.revName} numberOfLines={1}>{name}</Text>
          <Text style={[text.meta, styles.f12]}>{meta}</Text>
        </View>
        <View accessible accessibilityLabel={nb.profile.starsAria(r.rating)}>
          <StarRow value={r.rating} />
        </View>
      </View>
      {listing ? (
        <View style={styles.job}>
          <Icon name={categoryArtId(listing.category.slug)} size={14} color={colors.ink2} />
          <Text style={styles.jobText} numberOfLines={1}>{listing.title}</Text>
        </View>
      ) : null}
      {r.comment ? <Text style={styles.revText}>{r.comment}</Text> : null}
      {photos.length ? (
        <View style={styles.revPhotos}>
          {photos.map((url, i) => (
            <Pressable key={url} accessibilityRole="imagebutton" accessibilityLabel={nb.review.photoOpen(i + 1, photos.length)} onPress={() => setPhotoAt(i)} style={styles.revPhoto}>
              <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
            </Pressable>
          ))}
          <ImageViewer images={photoAt === null ? [] : photos} index={photoAt ?? 0} caption={listing?.title} onClose={() => setPhotoAt(null)} />
        </View>
      ) : null}
      {r.tags?.length ? (
        <View style={styles.wrapRow6}>
          {r.tags.map((t) => (
            <Pill key={t} label={t} tone="need" icon="check" size="sm" />
          ))}
        </View>
      ) : null}
      {r.reply ? (
        <View style={styles.reply}>
          <Text style={styles.replyFrom}>{nb.profile.replyFrom(first)}</Text>
          <Text style={styles.replyText}>{r.reply}</Text>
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
      {me !== r.fromProfileId ? (
        <Pressable accessibilityRole="link" accessibilityLabel={nb.rapporter.reportReview} onPress={() => safePush(`/rapporter?vurdering=${r.id}&profil=${r.fromProfileId}`)} style={styles.reportHit}>
          <Text style={styles.report}>{s27.reportReview}</Text>
        </Pressable>
      ) : null}
      {canReply ? (
        <Sheet visible={open} onClose={() => setOpen(false)} title={nb.profile.replyTitle(name)} subtitle={nb.profile.replySub}>
          <Field label={nb.profile.replyLabel} hint={`${draft.length}/${REPLY_MAX}`}>
            <Input
              value={draft}
              onChangeText={(t) => setDraft(t.slice(0, REPLY_MAX))}
              multiline
              placeholder={nb.profile.replyPh}
              accessibilityLabel={nb.profile.replyLabel}
              style={styles.replyInput}
            />
          </Field>
          <Button label={nb.profile.replySend} disabled={draft.trim().length < 2} loading={reply.isPending} onPress={send} style={styles.mt14} />
        </Sheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  revPhotos: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  revPhoto: { width: 72, height: 72, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.track },
  wrap: { gap: 18, paddingBottom: 8 },
  cap: { ...text.cap, color: colors.mute },
  w12: { width: 12 },
  w22: { width: 22, textAlign: 'right' },
  reportHit: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  report: { ...text.cap, color: colors.mute, textDecorationLine: 'underline' },
  px: { paddingHorizontal: screenPadding },
  flex: { flex: 1, minWidth: 0 },
  f12: { fontSize: 12 },
  mt14: { marginTop: 14 },
  reply: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.m,
    backgroundColor: colors.surface2,
    borderLeftWidth: 3,
    borderLeftColor: colors.cyan,
  },
  replyFrom: { fontFamily: fonts.bodyBold, fontSize: 12.5, color: colors.ink, marginBottom: 3 },
  replyText: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19.5, color: colors.ink },
  replyInput: { minHeight: 110 },
  mb10: { marginBottom: 10 },
  mt4: { marginTop: 4 },
  gap12: { gap: 12 },
  summary: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  avgCol: { width: 96, gap: 6 },
  avg: text.numXl,
  distCol: { flex: 1, gap: 4 },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  distNum: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 13, color: colors.mute },
  w10: { width: 10 },
  w16: { width: 16, textAlign: 'right' },
  stars: { flexDirection: 'row', gap: 1 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wrapRow6: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagc: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  tagText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  tagN: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.limeTint, alignItems: 'center', justifyContent: 'center' },
  tagNText: { fontFamily: fonts.bodyHeavy, fontSize: 11.5, color: colors.limeDeep },
  // `article` in the sheet: flat, a hairline under each
  rev: { paddingVertical: 16, gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line2 },
  revHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  revName: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 18, color: colors.ink },
  job: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: radius.s,
    backgroundColor: colors.surface2,
    maxWidth: '100%',
  },
  jobText: { fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.ink2, flexShrink: 1 },
  revText: { ...text.body, fontSize: 14.5, lineHeight: 21.75 },
  empty: { paddingVertical: 28, paddingHorizontal: 12, alignItems: 'center', gap: 12 },
});

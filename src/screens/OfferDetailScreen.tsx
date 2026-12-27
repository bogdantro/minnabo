import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { ListingQuestions } from '@/components/ListingQuestions';
import { ReliableBadge } from '@/components/ReliableBadge';
import { ShareListingSheet } from '@/components/ShareCards';
import {
  AreaBlock,
  CheckList,
  DetailGallery,
  DetailNav,
  DetailTitle,
  Facts,
  FoldText,
  MenuSheet,
  SafetySheet,
  SecTitle,
  StatusStrip,
  type Fact,
} from '@/components/listing/DetailParts';
import { useIsSaved, useListingViewCount, useProfile, useRecordListingView, useReviews } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useCategoryCatalog } from '@/hooks/useCategories';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { experienceText, freeOn, offerAvailability, weekdaysLabel } from '@/domain/offer';
import type { Listing, Review } from '@/domain/types';
import { postedAgo } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, radius, screenPadding, shadow, text } from '@/theme/theme';
import { listingPrice } from '@/components/OppdragCard';
import { ActionBar, Avatar, Button, Icon, KeyValueRow, ListGroup, ListRow, NoteBox, PaymentNote, Pill, VerifiedIcon, type IconName } from '@/components/ui';

const o27 = nb.oppf.offer;
const d = nb.oppf.detail;
const TOAST_BOTTOM = 120;
const SAFE_ICONS: IconName[] = ['msg', 'lock', 'users'];
const REVIEWS_SHOWN = 2;
const YEAR = 365.25 * 24 * 60 * 60 * 1000;

/**
 * TjenesteDetaljer – a «Tilbyr hjelp» post (0076; design/2027/screens/TjenesteDetaljer.dc.html): photos, the
 * helper with three numbers, four fact tiles, «Om hjelpen» with what they do, the price, two reviews, the public
 * questions and «Trygt for begge». «Spør om hjelp» starts a chat where the helper sends the tilbud; the owner
 * gets «Rediger», a youth account a «Kun for voksne» pill.
 */
export function OfferDetailScreen({ listing, onBack }: { listing: Listing; onBack: () => void }) {
  useCategoryCatalog();
  const me = useCurrentUser();
  const insets = useSafeAreaInsets();
  const [saved, toggleSaved] = useIsSaved(listing.id);
  const [today] = useState(() => new Date());
  const [shareOpen, setShareOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [safeOpen, setSafeOpen] = useState(false);
  const o = listing.offer;
  const owner = listing.owner;
  const isOwner = !!me.id && owner.id === me.id;
  useRecordListingView(listing.id, !isOwner && !!me.id);
  const views = useListingViewCount(listing.id, isOwner).data ?? 0;
  const reviews = (useReviews(owner.id).data ?? []).filter((r) => r.approval !== 'PENDING' && r.approval !== 'REJECTED');
  const cat = categoryArtId(listing.category.slug);
  const price = listingPrice(listing);
  const place = listing.location.place || listing.location.municipality;
  const services = (o?.services ?? []).filter((s, i, a) => s && a.indexOf(s) === i);
  const jobs = o?.completedJobs ?? owner.completedTasks ?? 0;
  const since = owner.memberSinceDate ? Math.floor((today.getTime() - Date.parse(owner.memberSinceDate)) / YEAR) : today.getFullYear() - Number(owner.memberSince || today.getFullYear());

  const facts: Fact[] = [
    ...(freeOn(listing, today)
      ? [{ icon: 'cal' as const, label: d.when, value: o27.freeToday, sub: weekdaysLabel(o?.availableWeekdays) ?? undefined }]
      : offerAvailability(listing)
        ? [{ icon: 'cal' as const, label: d.when, value: offerAvailability(listing)! }]
        : []),
    { icon: 'pin', label: d.area, value: place, sub: o?.maxDistanceKm ? o27.reach(o.maxDistanceKm) : undefined },
    ...(o?.equipmentText ? [{ icon: 'package' as const, label: o27.equipment, value: o.equipmentText }] : []),
    ...(experienceText(o?.experienceMonths) ? [{ icon: 'award' as const, label: o27.experience, value: experienceText(o?.experienceMonths)! }] : []),
  ];

  // «Spør om hjelp» goes through «Ny samtale»: the chat is only created with the first message
  const ask = () => safePush(`/chat/start?listing=${listing.id}`);
  const onSave = () => {
    toggleSaved();
    if (saved) toast.info(d.unsaved, { icon: 'x', bottom: TOAST_BOTTOM });
    else toast.success(d.saved, { icon: 'heart', bottom: TOAST_BOTTOM, action: { label: d.seeSaved, onPress: () => safePush('/lagrede') } });
  };
  const profile = () => safePush(`/profil/${owner.id}`);

  return (
    <View style={styles.wrap}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 + insets.bottom }} showsVerticalScrollIndicator={false}>
        <DetailNav
          onBack={onBack}
          shareLabel={d.shareOffer}
          onShare={() => setShareOpen(true)}
          save={isOwner ? undefined : { saved, label: saved ? d.unsave : d.saveOffer, onPress: onSave }}
          onMore={() => setMenuOpen(true)}
        />
        <DetailGallery listing={listing} label={d.galleryOffer} />
        <DetailTitle
          title={listing.title}
          photos={listing.images.length > 0}
          tag={{ label: d.offer, tone: 'offer' }}
          meta={`${categoryLabel(cat)} · ${postedAgo(listing.createdAt, today, true)}`}
        />

        {isOwner ? (
          <View style={[styles.px, styles.mt16]}>
            <NoteBox icon="eye">
              <Text style={styles.noteB}>{`${o27.ownerNoteB(views)} `}</Text>
              {o27.ownerNote}
            </NoteBox>
          </View>
        ) : me.isYouth ? (
          <View style={[styles.px, styles.mt16]}>
            <NoteBox icon="lock">{o27.youthNote}</NoteBox>
          </View>
        ) : null}

        {/* the helper */}
        <View style={[styles.px, styles.mt22]}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={d.seeProfileOf(owner.displayName)}
            onPress={profile}
            style={({ pressed }) => [styles.help, shadow.card, pressed && styles.dim]}
          >
            <View style={styles.who}>
              <Avatar initials={owner.initials} uri={owner.avatarUrl} seed={owner.id} size={64} verified />
              <View style={styles.flex}>
                <Text style={text.h3} numberOfLines={1}>
                  {owner.displayName}
                </Text>
                <View style={styles.vl}>
                  <VerifiedIcon size={16} />
                  <Text style={styles.mute}>{d.vipps}</Text>
                </View>
                {owner.youthAge != null ? <Pill label={nb.youth.marker(owner.youthAge)} tone="dark" icon="shield" size="sm" style={styles.start} /> : null}
              </View>
              <Icon name="right" size={20} color={colors.mute} />
            </View>
            <View style={styles.stats}>
              <Stat
                value={owner.rating?.count ? owner.rating.average.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '–'}
                star={!!owner.rating?.count}
                label={owner.rating?.count ? `${owner.rating.count} ${o27.reviews(owner.rating.count)}` : d.newMember}
              />
              <Stat value={String(jobs)} label={o27.jobs} line />
              <Stat value={o27.years(since)} label={o27.onApp} line />
            </View>
          </Pressable>
          <ReliableBadge profileId={owner.id} style={styles.mt8} />
        </View>

        <Facts items={facts} style={styles.mt12} />

        {/* about */}
        {o?.about || services.length ? (
          <View style={styles.mt30}>
            <SecTitle title={o27.about} />
            <View style={[styles.px, styles.gap8]}>
              {o?.about ? <FoldText testID="offer-about">{o.about.trim()}</FoldText> : null}
              <CheckList items={services} allLabel={o27.all} />
            </View>
          </View>
        ) : null}

        {/* price */}
        <View style={styles.mt30}>
          <SecTitle title={o27.price} />
          <View style={styles.px}>
            <ListGroup style={styles.kv}>
              <KeyValueRow label={price.label || o27.priceRow} value={price.label ? price.value.toLowerCase() : price.value} last />
            </ListGroup>
            <PaymentNote style={styles.mt12} />
          </View>
        </View>

        {/* reviews */}
        {reviews.length ? (
          <View style={styles.mt30}>
            <SecTitle title={o27.reviewsTitle} action={o27.seeAll(owner.rating?.count ?? reviews.length)} onAction={() => safePush(`/profil/${owner.id}?fane=vurderinger`)} />
            <View style={styles.px}>
              <ListGroup>
                {reviews.slice(0, REVIEWS_SHOWN).map((r) => (
                  <ReviewRow key={r.id} review={r} />
                ))}
              </ListGroup>
            </View>
          </View>
        ) : null}

        <View style={styles.mt30}>
          <SecTitle title={d.area} />
          <AreaBlock municipality={listing.location.municipality} place={place} />
        </View>

        {/* more */}
        <View style={[styles.px, styles.mt30]}>
          <ListGroup>
            <ListingQuestions listing={listing} meId={me.id} isOwner={isOwner} youth={me.isYouth} onContact={ask} />
            <ListRow icon="shield" title={d.safeTitle} subtitle={d.safeSub} onPress={() => setSafeOpen(true)} />
          </ListGroup>
        </View>
      </ScrollView>
      <StatusStrip />

      <ActionBar title={price.label ? `${price.label} ${price.value.toLowerCase()}` : price.value} sub={isOwner ? o27.ownerSub : owner.displayName}>
        {isOwner ? (
          <Button label={o27.edit} variant="ink" block={false} onPress={() => safePush(`/legg-ut/tilbyr?rediger=${listing.id}`)} />
        ) : me.isYouth ? (
          <Pill label={o27.youthPill} icon="lock" tone="neutral" size="lg" />
        ) : (
          <Button label={o27.ask} variant="ink" block={false} onPress={ask} testID="ask-help" />
        )}
      </ActionBar>

      <ShareListingSheet listing={listing} visible={shareOpen} onClose={() => setShareOpen(false)} />
      <MenuSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        testID="detail-menu"
        rows={[
          { icon: 'shield', title: d.menuSafety, chevron: true, onPress: () => safePush('/sikkerhet') },
          ...(isOwner ? [] : [{ icon: 'flag' as const, title: d.report, danger: true, onPress: () => safePush(`/rapporter?listing=${listing.id}`) }]),
        ]}
      />
      <SafetySheet
        visible={safeOpen}
        onClose={() => setSafeOpen(false)}
        tips={o27.safeTips.map((tip, i) => ({ icon: SAFE_ICONS[i], text: tip }))}
        onMore={() => {
          setSafeOpen(false);
          safePush('/sikkerhet');
        }}
      />
    </View>
  );
}

/** One of the three numbers under the helper (`.td-stats`). */
function Stat({ value, label, star = false, line = false }: { value: string; label: string; star?: boolean; line?: boolean }) {
  return (
    <View style={[styles.stat, line && styles.statLine]}>
      <View style={styles.statV}>
        <Text style={styles.statB}>{value}</Text>
        {star ? <Icon name="star" size={15} color={colors.ink} filled /> : null}
      </View>
      <Text style={styles.statL}>{label}</Text>
    </View>
  );
}

function ReviewRow({ review }: { review: Review }) {
  const from = useProfile(review.fromProfileId).data;
  const when = new Date(review.createdAt).toLocaleDateString('nb-NO', { month: 'long', year: 'numeric' });
  return (
    <View style={styles.rev}>
      <View style={styles.rh}>
        <Avatar initials={from?.initials ?? 'N'} uri={from?.avatarUrl} seed={review.fromProfileId} size={40} />
        <View style={styles.flex}>
          <Text style={text.title} numberOfLines={1}>
            {from?.displayName ?? nb.questions.neighbour}
          </Text>
          <Text style={styles.cap}>{when.charAt(0).toUpperCase() + when.slice(1)}</Text>
        </View>
        <View style={styles.statV} accessibilityLabel={`${review.rating} av 5 stjerner`}>
          <Icon name="star" size={14} color={colors.ink} filled />
          <Text style={text.bodySemi}>{review.rating}</Text>
        </View>
      </View>
      {review.comment ? (
        <Text style={styles.rt} numberOfLines={2}>
          {review.comment}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  px: { paddingHorizontal: screenPadding },
  flex: { flex: 1, minWidth: 0 },
  start: { alignSelf: 'flex-start', marginTop: 4 },
  dim: { opacity: 0.8 },
  gap8: { gap: 8 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  mt22: { marginTop: 22 },
  mt30: { marginTop: 30 },
  noteB: { fontFamily: text.bodySemi.fontFamily, color: colors.ink },
  mute: { ...text.tSmall, color: colors.mute },
  cap: { ...text.cap, color: colors.mute },
  // `.card.td-help`
  help: { backgroundColor: colors.card, borderRadius: radius.card, padding: 20 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  vl: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 },
  stats: { flexDirection: 'row', marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line2 },
  stat: { flex: 1, alignItems: 'center', gap: 4 },
  statLine: { borderLeftWidth: 1, borderLeftColor: colors.line2 },
  statV: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statB: text.statSm,
  statL: { ...text.cap, color: colors.mute, textAlign: 'center' },
  kv: { paddingHorizontal: 18, paddingVertical: 2 },
  rev: { padding: 16 },
  rh: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rt: { ...text.body, color: colors.ink2, marginTop: 10 },
});

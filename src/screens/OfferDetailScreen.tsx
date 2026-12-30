import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { ListingQuestions } from '@/components/ListingQuestions';
import { ReliableBadge } from '@/components/ReliableBadge';
import { ShareListingSheet } from '@/components/ShareCards';
import { ImageViewer } from '@/components/ImageViewer';
import {
  BAR_H,
  CollapsedTop,
  DetailBar,
  DetailBody,
  DetailHero,
  DetailMenu,
  DetailSection,
  DetailSub,
  DetailTitle,
  FactRows,
  FoldPara,
  HERO_H_OFFER,
  HostRow,
  PlainLink,
  ReportSheet,
  SafeCard,
  SafeSheet,
  TickList,
  barButton,
  collapseAt,
  ratingValue,
  type FactRow,
  type HeroNav,
  type MenuItem,
} from '@/components/listing/Detail27';
import { useIsSaved, useListingViewCount, useProfile, useRecordListingView, useReviews } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useCategoryCatalog } from '@/hooks/useCategories';
import { categoryArtId } from '@/domain/categories';
import { experienceText, freeOn, offerAvailability, weekdaysLabel } from '@/domain/offer';
import type { Listing, Review } from '@/domain/types';
import { postedAgo } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { toast, useToastOffset } from '@/lib/toast';
import { colors, radius, screenPadding, text } from '@/theme/theme';
import { listingPrice } from '@/components/OppdragCard';
import { Avatar, Icon, KeyValueRow, NoteBox, PaymentNote, Pill, Button, type IconName } from '@/components/ui';

const x = nb.xo;
const o = x.offer;
const old = nb.oppf.offer;
const TOAST_BOTTOM = BAR_H + 14;
const SAFE_ICONS: IconName[] = ['msg', 'users', 'lock'];
const REVIEWS_SHOWN = 6;
const REVIEW_W = 280;
const STARS = [1, 2, 3, 4, 5];
const YEAR = 365.25 * 24 * 60 * 60 * 1000;
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Ny-TjenesteDetaljer – a «Tilbyr hjelp» post (0076; design/final-2027/source/Ny-TjenesteDetaljer.html): photos,
 * the helper with three numbers, four facts, «Om hjelpen», «Dette er med», the price, reviews, the public
 * questions and «Trygt for begge». «Spør om hjelp» starts a chat where the helper sends the tilbud; the owner
 * gets «Rediger», a youth account a «Kun for voksne» pill (rule 5).
 */
export function OfferDetailScreen({ listing, onBack }: { listing: Listing; onBack: () => void }) {
  useCategoryCatalog();
  const me = useCurrentUser();
  const insets = useSafeAreaInsets();
  useToastOffset(TOAST_BOTTOM);
  const scrollRef = useRef<ScrollView>(null);
  const reviewsY = useRef(0);
  const [saved, toggleSaved] = useIsSaved(listing.id);
  const [today] = useState(() => new Date());
  const [sheet, setSheet] = useState<null | 'share' | 'menu' | 'safe' | 'report'>(null);
  const [viewer, setViewer] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const off = listing.offer;
  const owner = listing.owner;
  const first = owner.displayName.split(' ')[0];
  const isOwner = !!me.id && owner.id === me.id;
  useRecordListingView(listing.id, !isOwner && !!me.id);
  const views = useListingViewCount(listing.id, isOwner).data ?? 0;
  const reviews = (useReviews(owner.id).data ?? []).filter((r) => r.approval !== 'PENDING' && r.approval !== 'REJECTED');
  const cat = categoryArtId(listing.category.slug);
  const photos = listing.images.map((i) => i.url);
  const price = listingPrice(listing);
  const place = listing.location.place || listing.location.municipality;
  const services = (off?.services ?? []).filter((s, i, a) => s && a.indexOf(s) === i);
  // the job count comes from the helper's own profile record, the same number as on Profil, Hjem and Lagrede (§3);
  // the offer's stored `completedJobs` could drift from it, so it is not shown
  const jobs = owner.completedTasks ?? 0;
  const reviewCount = owner.rating?.count ?? 0;
  const since = owner.memberSinceDate
    ? Math.floor((today.getTime() - Date.parse(owner.memberSinceDate)) / YEAR)
    : today.getFullYear() - Number(owner.memberSince || today.getFullYear());

  // ---- facts (`.xd-facts`, no line under them: «Om hjelpen» draws its own) ----
  const days = weekdaysLabel(off?.availableWeekdays);
  const own = off?.availabilityText?.trim();
  const exp = experienceText(off?.experienceMonths);
  const facts: FactRow[] = [
    ...(freeOn(listing, today)
      ? [{ icon: 'cal' as const, title: o.freeToday, sub: own || days || undefined }]
      : offerAvailability(listing)
        ? [{ icon: 'cal' as const, title: offerAvailability(listing)! }]
        : []),
    { icon: 'pin', title: o.areaAround(place), sub: off?.maxDistanceKm ? o.reach(off.maxDistanceKm) : o.comesToYou },
    ...(off?.equipmentText ? [{ icon: 'package' as const, title: o.equipment, sub: off.equipmentText }] : []),
    ...(exp ? [{ icon: 'award' as const, title: o.experience(exp), sub: jobs ? o.experienceJobs(jobs) : undefined }] : []),
  ];

  // ---- price: «Fra 300 kr», «Timepris 250 kr/t», «Etter avtale» ----
  const priceTitle = price.label ? upperFirst(`${price.label} ${price.value}`.toLowerCase()) : price.value;
  const priceValue = price.label ? price.value.toLowerCase() : price.value.toLowerCase();

  const ask = () => safePush(`/chat/start?listing=${listing.id}`);
  const profile = () => safePush(`/profil/${owner.id}`);
  const close = () => setSheet(null);
  const onSave = () => {
    toggleSaved();
    if (saved) toast.info(nb.xo.task.unsaved, { icon: 'x', bottom: TOAST_BOTTOM });
    else toast.success(nb.xo.task.saved, { icon: 'heart', bottom: TOAST_BOTTOM, action: { label: nb.xo.task.seeSaved, onPress: () => safePush('/lagrede') } });
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const v = e.nativeEvent.contentOffset.y > collapseAt(photos.length > 0);
    if (v !== scrolled) setScrolled(v);
  };
  const goReviews = () => scrollRef.current?.scrollTo({ y: Math.max(0, reviewsY.current - 80), animated: true });

  const nav: HeroNav = {
    onBack,
    shareLabel: o.share,
    onShare: () => setSheet('share'),
    save: isOwner ? undefined : { saved, label: saved ? nb.xo.task.unsave : o.save, onPress: onSave },
    onMore: () => setSheet('menu'),
  };
  const menu: MenuItem[] = [
    { icon: 'share', title: o.menuShare, onPress: () => setSheet('share') },
    ...(isOwner
      ? []
      : [
          { icon: 'user' as const, title: o.menuProfile(first), onPress: profile },
          { icon: 'flag' as const, title: x.report, danger: true, onPress: () => setSheet('report') },
        ]),
  ];

  return (
    <View style={styles.wrap}>
      <StatusBar style={photos.length && !scrolled ? 'light' : 'dark'} />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: BAR_H + 24 + insets.bottom }}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={32}
      >
        <DetailHero images={photos} icon={cat} height={HERO_H_OFFER} nav={nav} onOpen={setViewer} />
        <DetailBody>
          <DetailTitle title={listing.title} />
          <DetailSub pills={[{ label: nb.oppf.detail.offer, icon: 'hand', tone: 'green' }]} line={`${place} · ${postedAgo(listing.createdAt, today, true)}`} />

          {isOwner ? (
            <NoteBox icon="eye" style={styles.mt16}>
              <Text style={styles.noteB}>{`${old.ownerNoteB(views)} `}</Text>
              {old.ownerNote}
            </NoteBox>
          ) : me.isYouth ? (
            <NoteBox icon="lock" style={styles.mt16}>
              {old.youthNote}
            </NoteBox>
          ) : null}

          <HostRow person={owner} onPress={profile} />
          <View style={styles.stats}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={reviewCount ? `${ratingValue(owner)}, ${o.reviews(reviewCount)}` : o.noReviews}
              onPress={goReviews}
              disabled={!reviews.length}
              style={({ pressed }) => [styles.stat, pressed && styles.dim]}
            >
              <View style={styles.statV}>
                {reviewCount ? <Icon name="star" size={15} color={colors.ink} filled /> : null}
                <Text style={text.xdStatB}>{reviewCount ? ratingValue(owner) : '–'}</Text>
              </View>
              <Text style={[text.xdStatSmall, styles.statL]} numberOfLines={1}>
                {reviewCount ? o.reviews(reviewCount) : o.noReviews}
              </Text>
            </Pressable>
            <View style={[styles.stat, styles.statLine]} accessible accessibilityLabel={`${jobs} ${o.jobs}`}>
              <Text style={text.xdStatB}>{String(jobs)}</Text>
              <Text style={[text.xdStatSmall, styles.statL]}>{o.jobs}</Text>
            </View>
            <View style={[styles.stat, styles.statLine]} accessible accessibilityLabel={`${o.years(since)} ${o.onApp}`}>
              <Text style={text.xdStatB}>{o.years(since)}</Text>
              <Text style={[text.xdStatSmall, styles.statL]} numberOfLines={1}>
                {o.onApp}
              </Text>
            </View>
          </View>
          <ReliableBadge profileId={owner.id} style={styles.mt8} />

          <FactRows items={facts} line={false} />

          {off?.about ? (
            <DetailSection title={o.about} style={styles.lineT}>
              <FoldPara testID="offer-about" chevron={false}>{off.about.trim()}</FoldPara>
            </DetailSection>
          ) : null}
          {services.length ? (
            <DetailSection title={o.incl} style={!off?.about ? styles.lineT : undefined}>
              <TickList items={services} allLabel={o.inclAll} lessLabel={o.inclFewer} />
            </DetailSection>
          ) : null}

          <DetailSection title={o.price} style={!off?.about && !services.length ? styles.lineT : undefined}>
            <KeyValueRow label={price.label || o.priceRow} value={priceValue} last />
            <PaymentNote style={styles.mt12} />
          </DetailSection>

          {reviews.length ? (
            <View onLayout={(e) => (reviewsY.current = e.nativeEvent.layout.y)}>
              <DetailSection
                title={o.reviewsTitle}
                action={{ label: o.seeAll(reviewCount || reviews.length), onPress: () => safePush(`/profil/${owner.id}?fane=vurderinger`) }}
              >
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail} contentContainerStyle={styles.railIn}>
                  {reviews.slice(0, REVIEWS_SHOWN).map((r) => (
                    <ReviewCard key={r.id} review={r} />
                  ))}
                </ScrollView>
              </DetailSection>
            </View>
          ) : null}

          <ListingQuestions listing={listing} meId={me.id} isOwner={isOwner} youth={me.isYouth} />

          <DetailSection line={false}>
            <SafeCard ring onOpen={() => setSheet('safe')} />
            {!isOwner ? <PlainLink label={x.report} onPress={() => setSheet('report')} icon="flag" small color={colors.mute} style={styles.report} testID="report-link" /> : null}
          </DetailSection>
        </DetailBody>
      </ScrollView>

      {scrolled ? <CollapsedTop title={listing.title} nav={nav} /> : null}

      <DetailBar title={priceTitle} sub={isOwner ? old.ownerSub : owner.displayName}>
        {isOwner ? (
          <Button label={o.edit} variant="outline" block={false} onPress={() => safePush(`/legg-ut/tilbyr?rediger=${listing.id}`)} style={barButton} />
        ) : me.isYouth ? (
          <Pill label={o.youthPill} icon="lock" tone="neutral" size="lg" />
        ) : (
          <Button label={o.ask} variant="ink" block={false} onPress={ask} style={barButton} testID="ask-help" />
        )}
      </DetailBar>

      <ImageViewer
        images={viewer === null ? [] : photos}
        index={viewer ?? 0}
        caption={listing.title}
        subtitle={`${owner.displayName} · ${place}`}
        onClose={() => setViewer(null)}
        onShare={() => {
          setViewer(null);
          setSheet('share');
        }}
        cta={
          !isOwner && !me.isYouth
            ? {
                title: priceTitle,
                sub: owner.displayName,
                label: o.ask,
                onPress: () => {
                  setViewer(null);
                  ask();
                },
              }
            : undefined
        }
      />
      <ShareListingSheet listing={listing} visible={sheet === 'share'} onClose={close} />
      <DetailMenu visible={sheet === 'menu'} onClose={close} items={menu} />
      <SafeSheet
        visible={sheet === 'safe'}
        onClose={close}
        tips={o.safeTips.map((tip, i) => ({ icon: SAFE_ICONS[i], title: tip, sub: i === 0 ? o.safeTip1Sub : undefined }))}
      />
      {!isOwner ? (
        <ReportSheet
          visible={sheet === 'report'}
          onClose={close}
          listingId={listing.id}
          ownerFirst={first}
          reasons={x.rep.reasonsOffer}
          doneBody={x.rep.doneOffer}
          details={false}
        />
      ) : null}
    </View>
  );
}

/** `.xd-rev` – one review in the rail: who, when, the stars and up to four lines. */
function ReviewCard({ review }: { review: Review }) {
  const from = useProfile(review.fromProfileId).data;
  const when = new Date(review.createdAt).toLocaleDateString('nb-NO', { month: 'long', year: 'numeric' });
  return (
    <View style={styles.rev}>
      <View style={styles.revHead}>
        <Avatar initials={from?.initials ?? 'N'} uri={from?.avatarUrl} seed={review.fromProfileId} size={40} />
        <View style={styles.flex}>
          <Text style={text.xdRevB} numberOfLines={1}>
            {from?.displayName ?? nb.questions.neighbour}
          </Text>
          <Text style={[text.xdRevSmall, styles.mt2]}>{upperFirst(when)}</Text>
        </View>
      </View>
      <View style={styles.stars} accessible accessibilityLabel={`${review.rating} av 5 stjerner`}>
        {STARS.map((s) => (
          <Icon key={s} name="star" size={13} color={s <= review.rating ? colors.ink : colors.line} filled />
        ))}
      </View>
      {review.comment ? (
        <Text style={text.xdRevP} numberOfLines={4}>
          {review.comment}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.8 },
  mt2: { marginTop: 2 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  noteB: { fontFamily: text.bodySemi.fontFamily, color: colors.ink },
  lineT: { borderTopWidth: 1, borderTopColor: colors.line },
  // `.xd-stats`: three numbers in one outlined box
  stats: { flexDirection: 'row', marginTop: 18, borderRadius: radius.xdStats, borderWidth: 1, borderColor: colors.ringCard },
  stat: { flex: 1, minHeight: 44, paddingVertical: 14, paddingHorizontal: 8, alignItems: 'center' },
  statLine: { borderLeftWidth: 1, borderLeftColor: colors.line },
  statV: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statL: { marginTop: 5, textAlign: 'center' },
  rail: { marginHorizontal: -screenPadding },
  railIn: { gap: 14, paddingHorizontal: screenPadding, paddingBottom: 4 },
  rev: { width: REVIEW_W, padding: 16, borderRadius: radius.xdRev, borderWidth: 1, borderColor: colors.ringCard },
  revHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stars: { flexDirection: 'row', gap: 2, marginTop: 10, marginBottom: 6 },
  report: { marginTop: 18 },
});

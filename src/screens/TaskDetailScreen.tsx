import { useEffect, useRef, useState } from 'react';
import { ModerationBanner } from '@/components/ModerationBanner';
import { FirstRefusalNote, HelperSlotsCard, NoOffersTips, ViewsCard } from '@/components/ListingOwnerCards';
import { SharedStreetCard } from '@/components/SharedStreetCard';
import { AreaMap } from '@/components/AreaMap';
import { ImageViewer } from '@/components/ImageViewer';
import { ShareListingSheet } from '@/components/ShareCards';
import { useCategoryCatalog } from '@/hooks/useCategories';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Image } from '@/components/ui/Image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Listing } from '@/domain/types';
import { categoryArtId, categoryLabel, categoryArtColors } from '@/domain/categories';
import nb from '@/i18n/nb';
import { canEditListing, canEditProposal, editListingHref, isOpenListing, isTakenListing } from '@/domain/editing';
import { isUrgent, urgentDayLabel } from '@/domain/urgent';
import { heroTransition, useHeroFlight } from '@/lib/heroTransition';
import {
  useRecordListingView,
  useIsSaved,
  useListingOfferCount,
  useProfile,
  useProposalsForListing,
  useReplyMinutes,
  useSharedContact,
  useUnreadNotificationCount,
} from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { postedAgo, replyTime } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, screenPadding, shadow, text } from '@/theme/theme';
import { listingPlace, listingPrice } from '@/components/OppdragCard';
import { hourlyEstimateKr } from '@/domain/newHelper';
import { GiTilbudSheet } from '@/components/GiTilbudSheet';
import {
  Avatar,
  Button,
  CategoryArt,
  FadeUp,
  FooterRow,
  Icon,
  IconButton,
  Note,
  Pill,
  StickyFooter,
  TextLink,
  VerifiedBadge,
  type IconKey,
} from '@/components/ui';

const logo = require('../../assets/logo-icon.png');
const GAL_H = 268;
const GAL_RADIUS = 30;
const km = (d: number) => d.toLocaleString('nb-NO', { maximumFractionDigits: 1 });

/** Oppdragsdetaljer (design/screens/Oppdragsdetaljer.dc.html). */
export function TaskDetailScreen({ listing, onBack, showTips = false }: { listing: Listing; onBack: () => void; showTips?: boolean }) {
  useCategoryCatalog(); // labels and colours follow the website's settings
  const me = useCurrentUser();
  const insets = useSafeAreaInsets();
  const unread = useUnreadNotificationCount();
  const [saved, toggleSaved] = useIsSaved(listing.id);
  const proposals = useProposalsForListing(listing.id);
  const offerCount = useListingOfferCount(listing.id).data;
  const replyMinutes = useReplyMinutes(listing.owner.id).data;
  const invitedFirst = (useProfile(listing.invitedProfileId ?? '').data?.displayName ?? '').split(' ')[0] || nb.detail.aNeighbour;
  const [sheet, setSheet] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [sentConv, setSentConv] = useState<string | null | undefined>(undefined);

  const task = listing.task;
  const owner = listing.owner;
  const first = owner.displayName.split(' ')[0];
  const isOwner = !!me.id && owner.id === me.id;
  // counted once per neighbour who opens it (never the owner)
  useRecordListingView(listing.id, !isOwner && !!me.id);
  const homeNotes = useSharedContact(!isOwner && me.id ? owner.id : undefined).data?.homeNotes;
  const cat = categoryArtId(listing.category.slug);
  const price = listingPrice(listing);
  const place = listing.location.place || listing.location.municipality;

  // My own (non-withdrawn) offer on this oppdrag → footer shows "Tilbud sendt".
  const mine = (proposals.data ?? []).find((p) => p.fromProfileId === me.id && p.status !== 'WITHDRAWN');
  const sent = sentConv !== undefined || !!mine;
  const chatId = sentConv ?? mine?.conversationId ?? null;

  const onSave = () => {
    toggleSaved();
    if (saved) toast.info(nb.detail.unsavedToast, { icon: 'x', bottom: 170 });
    else toast.success(nb.detail.savedToast, { icon: 'heart', bottom: 170 });
  };
  const openChat = (id: string | null) => {
    setSheet(false);
    safePush(id ? `/chat/${id}` : '/innboks');
  };

  const placeLine = [
    [listing.location.place, listing.location.municipality].filter((x, i, a) => x && a.indexOf(x) === i).join(', '),
    // your own oppdrag is where you live: «ca. 0 km» said nothing (2026-11-17)
    !isOwner && typeof listing.location.distanceKm === 'number' ? `ca. ${km(listing.location.distanceKm)} km` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const cells: { icon: IconKey; label: string; value: string }[] = [
    { icon: 'pin', label: nb.detail.place, value: placeLine },
    ...(task?.scheduledText ? [{ icon: 'cal' as const, label: nb.detail.date, value: task.scheduledText }] : []),
    ...(task?.durationText ? [{ icon: 'hourglass' as const, label: nb.detail.duration, value: task.durationText }] : []),
    ...(hourlyEstimateKr(listing) ? [{ icon: 'tag' as const, label: nb.detail.estimate, value: nb.detail.estimateValue(hourlyEstimateKr(listing)!) }] : []),
    { icon: 'clock', label: nb.detail.posted, value: postedAgo(listing.createdAt, new Date(), true) },
  ];

  const practical: { icon: IconKey; title: string; sub?: string }[] = [
    ...(task?.intake ?? []).filter((a) => a.label !== 'Haster').map((a) => ({ icon: 'info' as const, title: a.label, sub: a.value })),
    ...(task?.meetingNote ? [{ icon: 'users' as const, title: nb.detail.meeting, sub: task.meetingNote }] : []),
    // home notes only once you have an avtale with the owner (0057) – never on the public page
    ...(homeNotes ? [{ icon: 'home' as const, title: nb.detail.home, sub: homeNotes }] : []),
  ];
  const equipment = (task?.equipment ?? '')
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const paragraphs = (task?.description ?? '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  const badges = [
    { key: 'vipps', label: nb.detail.vipps, icon: null as IconKey | null },
    ...owner.verifications
      .filter((v) => v.verified)
      .map((v) => ({
        key: v.kind,
        label: v.kind === 'PHONE' ? nb.detail.phone : v.kind === 'EMAIL' ? nb.detail.email : nb.detail.business,
        icon: (v.kind === 'PHONE' ? 'phone' : v.kind === 'EMAIL' ? 'mail' : 'building') as IconKey,
      })),
  ];

  return (
    <View style={styles.wrap}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 170 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        {/* detail bar (scrolls away with the page; the strip below covers the status bar) */}
        <View style={[styles.dbar, { paddingTop: insets.top + 12 }]}>
          <IconButton icon="back" accessibilityLabel={nb.a11y.back} onPress={onBack} />
          <View style={styles.mid}>
            <Image source={logo} style={styles.logo} />
            <Text style={styles.midText} accessibilityRole="header">
              {nb.detail.header}
            </Text>
          </View>
          <IconButton
            icon="bell"
            iconSize={18}
            dot={unread > 0}
            accessibilityLabel={unread > 0 ? `Varsler, ${unread} uleste` : 'Varsler'}
            onPress={() => safePush('/varsler')}
          />
          <Pressable accessibilityRole="link" accessibilityLabel={nb.a11y.openProfile} onPress={() => safePush(me.isYouth ? '/ung' : '/profil')} style={styles.avbtn}>
            <Avatar initials={me.initials} uri={me.avatarUrl} me size={32} />
          </Pressable>
        </View>

        {/* gallery */}
        <FadeUp style={styles.px}>
          <Gallery listing={listing} saved={saved} onSave={isOwner ? undefined : onSave} onShare={() => setShareOpen(true)} />
        </FadeUp>

        {/* title */}
        <FadeUp delay={100} style={[styles.px, styles.titleBlock]}>
          <View style={styles.row8}>
            <Pill label={nb.detail.open} tone="need" dot size="lg" />
            {isUrgent(listing) ? <Pill label={nb.card.urgentUntil(urgentDayLabel(listing.urgentUntil!))} icon="zap" tone="warn" size="lg" /> : null}
            <Pill label={categoryLabel(cat)} tone="neutral" icon={cat} size="lg" />
            {task?.isDugnad ? <Pill label={nb.card.dugnad} tone="neutral" icon="users" size="lg" /> : null}
            {task?.recurrence ? <Pill label={nb.detail.repeats[task.recurrence]} tone="neutral" icon="repeat" size="lg" /> : null}
          </View>
          <Text style={text.h1} accessibilityRole="header">
            {listing.title}
          </Text>
          {isOwner ? <ModerationBanner listing={listing} /> : null}
          {isOwner ? <ViewsCard listing={listing} offers={offerCount?.count ?? 0} /> : null}
          {isOwner ? <NoOffersTips listing={listing} offers={offerCount?.count ?? 0} force={showTips} /> : null}
          <HelperSlotsCard listing={listing} isOwner={isOwner} />
          <SharedStreetCard listing={listing} isOwner={isOwner} />
          <FirstRefusalNote listing={listing} isOwner={isOwner} ownerFirst={first} />
          {/* "Be om hjelp igjen": only the invited helper and the owner get here */}
          {listing.invitedProfileId ? (
            <View style={styles.invited}>
              <Icon name="repeat" size={18} color={colors.cyanDeep} />
              <View style={styles.flex1}>
                <Text style={styles.invitedTitle}>
                  {isOwner ? nb.detail.invitedOwner(invitedFirst) : nb.detail.invitedYou(first)}
                </Text>
                <Text style={text.meta}>{isOwner ? nb.detail.invitedOwnerSub(invitedFirst) : nb.detail.invitedYouSub}</Text>
              </View>
            </View>
          ) : null}
        </FadeUp>

        {/* budget */}
        <FadeUp delay={150} style={[styles.px, styles.mt14]}>
          <View style={[styles.budget, shadow.card]}>
            <Text style={[text.eyebrow, styles.budgetEyebrow]}>{price.label || nb.forMeg.price}</Text>
            <Text style={[text.num, styles.budgetNum]}>{price.value}</Text>
            {price.label ? <Text style={text.meta}>{nb.detail.budgetSub(first)}</Text> : null}
          </View>
        </FadeUp>

        {/* info grid */}
        <FadeUp delay={200} style={[styles.px, styles.mt12]}>
          <View style={styles.igrid}>
            {cells.map((c) => (
              <View key={c.label} style={[styles.icell, shadow.card]}>
                <View style={styles.ic}>
                  <Icon name={c.icon} size={18} color={colors.limeDeep} />
                </View>
                <Text style={styles.icellLabel}>{c.label}</Text>
                <Text style={styles.icellValue}>{c.value}</Text>
              </View>
            ))}
          </View>
        </FadeUp>

        {/* approximate area */}
        <View style={[styles.px, styles.mt26]}>
          <Text style={styles.sec}>{nb.detail.area}</Text>
          <View style={[styles.card, styles.mapCard, shadow.card]}>
            <View accessible accessibilityRole="image" accessibilityLabel={nb.detail.areaLabel(place)}>
              <AreaMap municipality={listing.location.municipality} height={190}>
                <View style={[styles.alabel, shadow.card]}>
                  <Text style={styles.alabelText}>{place}</Text>
                </View>
              </AreaMap>
            </View>
            <Note icon="lock" style={styles.mapNote}>
              {nb.detail.areaNote}
            </Note>
          </View>
        </View>

        {paragraphs.length ? (
          <View style={[styles.px, styles.mt26]}>
            <Text style={styles.sec}>{nb.detail.description}</Text>
            {paragraphs.map((p, i) => (
              <Text key={i} style={[styles.para, i > 0 && styles.mt10]}>
                {p}
              </Text>
            ))}
          </View>
        ) : null}

        {practical.length ? (
          <View style={[styles.px, styles.mt24]}>
            <Text style={styles.sec}>{nb.detail.practical}</Text>
            <View style={[styles.card, styles.pcard, shadow.card]}>
              {practical.map((r, i) => (
                <View key={`${r.title}-${i}`} style={[styles.prow, i > 0 && styles.prowLine]}>
                  <View style={styles.pi}>
                    <Icon name={r.icon} size={16} color={colors.ink2} />
                  </View>
                  <View style={styles.gap2}>
                    <Text style={[text.label, styles.f145]}>{r.title}</Text>
                    {r.sub ? <Text style={text.meta}>{r.sub}</Text> : null}
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {equipment.length ? (
          <View style={[styles.px, styles.mt24]}>
            <Text style={styles.sec}>{nb.detail.equipment}</Text>
            <View style={styles.eqRow}>
              {equipment.map((e) => (
                <View key={e} style={styles.eq}>
                  <Icon name="check" size={16} color={colors.limeDeep} />
                  <Text style={styles.eqText}>{e}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* owner */}
        <View style={[styles.px, styles.mt26]}>
          <Text style={styles.sec}>{nb.detail.postedBy}</Text>
          <View style={[styles.card, styles.ownerCard, shadow.card]}>
            <View style={styles.row14}>
              <Avatar initials={owner.initials} uri={owner.avatarUrl} seed={owner.id} size={56} />
              <View style={styles.ownerText}>
                <Text style={[text.label, styles.f17]} numberOfLines={1}>
                  {owner.displayName}
                </Text>
                {owner.rating?.count ? (
                  <View style={styles.starsRow}>
                    <Icon name="star" size={14} color={colors.star} filled />
                    <Text style={styles.starsVal}>{km(owner.rating.average)}</Text>
                    <Text style={styles.starsMeta}>{nb.detail.ratings(owner.rating.count)}</Text>
                  </View>
                ) : null}
                {owner.memberSince ? <Text style={text.meta}>{nb.detail.memberSince(owner.memberSince)}</Text> : null}
                {owner.youthAge != null ? (
                  <Pill label={nb.youth.marker(owner.youthAge)} tone="dark" icon="shield" size="sm" style={styles.youthPill} />
                ) : null}
              </View>
              <TextLink label={nb.detail.profile} icon="right" onPress={() => safePush(`/profil/${owner.id}`)} />
            </View>
            <View style={styles.gap8}>
              {badges.map((b) =>
                b.icon ? (
                  <View key={b.key} style={styles.row6}>
                    <Icon name={b.icon} size={16} color={colors.verified} />
                    <Text style={[text.verified, { color: colors.verified }]}>{b.label}</Text>
                    <Icon name="check" size={14} color={colors.verified} />
                  </View>
                ) : (
                  <VerifiedBadge key={b.key} label={b.label} />
                ),
              )}
            </View>
            {replyMinutes != null ? (
              <View style={styles.reply}>
                <Icon name="zap" size={18} color={colors.limeDeep} />
                <Text style={styles.replyText}>{nb.detail.replyWithin(replyTime(replyMinutes))}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* offers count – a number only, never who */}
        {offerCount && offerCount.count > 0 ? (
          <View style={[styles.px, styles.mt14]}>
            <View style={[styles.card, styles.offers, shadow.card]}>
              <View style={styles.avst} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {Array.from({ length: Math.min(offerCount.count, 3) }, (_, i) => (
                  <View key={i} style={[styles.anon, i > 0 && styles.anonNext]}>
                    <Icon name="user" size={16} color={colors.mute} />
                  </View>
                ))}
              </View>
              <View style={styles.offersText}>
                <Text style={styles.offersTitle}>{nb.detail.offerCount(offerCount.count, offerCount.mine || sent)}</Text>
                <Text style={text.meta}>{nb.detail.offerCountSub}</Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* nobody reports their own oppdrag */}
        {!isOwner ? (
          <View style={[styles.px, styles.reportRow]}>
            <Pressable
              accessibilityRole="link"
              onPress={() => safePush(`/rapporter?listing=${listing.id}`)}
              style={styles.report}
            >
              <Icon name="flag" size={16} color={colors.mute} />
              <Text style={[text.link, { color: colors.mute }]}>{nb.detail.report}</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
      {/* solid behind the status bar: the page scrolled under the clock and icons on Android (2026-11-18) */}
      <View style={[styles.statusStrip, { height: insets.top }]} testID="status-bar-strip" pointerEvents="none" />

      <ShareListingSheet listing={listing} visible={shareOpen} onClose={() => setShareOpen(false)} />
      <StickyFooter>
        <Note style={styles.footNote}>{nb.detail.payNote}</Note>
        {isOwner ? (
          <FooterRow>
            {canEditListing(listing.status) ? (
              <Button
                label={nb.detail.edit}
                icon="edit"
                variant="white"
                onPress={() => safePush(editListingHref(listing.id))}
                block={false}
                style={styles.flex1}
              />
            ) : null}
            <Button label={nb.detail.receivedOffers} iconRight="arrow" onPress={() => safePush(`/tilbud?oppdrag=${listing.id}`)} block={false} style={styles.flex115} />
          </FooterRow>
        ) : sent ? (
          <FadeUp>
            <FooterRow>
              <Button label={nb.detail.seeChat} icon="msg" variant="white" onPress={() => openChat(chatId)} block={false} style={styles.flex1} />
              {mine && canEditProposal(mine.status) ? (
                <Button label={nb.giTilbud.editOffer} icon="edit" onPress={() => setEditOpen(true)} block={false} style={styles.flex115} />
              ) : (
                <View style={styles.sentbtn} accessibilityRole="text" accessibilityState={{ disabled: true }}>
                  <Icon name="checks" size={18} color={colors.mute} />
                  <Text style={styles.sentText}>{nb.detail.offerSent}</Text>
                </View>
              )}
            </FooterRow>
          </FadeUp>
        ) : !isOpenListing(listing.status) ? (
          <View style={styles.taken} accessibilityRole="text">
            <Icon name="hand" size={18} color={colors.mute} />
            <View style={styles.flex1}>
              <Text style={styles.sentText}>{isTakenListing(listing.status) ? nb.detail.taken : nb.detail.unavailable}</Text>
              <Text style={text.meta}>{isTakenListing(listing.status) ? nb.detail.takenSub : nb.detail.unavailableSub}</Text>
            </View>
          </View>
        ) : me.isYouth ? (
          // a youth account can't start a chat: it opens with the tilbud (rule 5)
          <View style={styles.youthFoot}>
            <View style={styles.youthNote}>
              <View style={styles.youthNoteIcon}>
                <Icon name="lock" size={15} color={colors.cyanDeep} />
              </View>
              <Text style={[text.meta, styles.flex1, styles.youthNoteText]}>{nb.youth.msgAfterOffer}</Text>
            </View>
            <Button label={nb.detail.giveOffer} iconRight="arrow" size="lg" onPress={() => setSheet(true)} />
          </View>
        ) : (
          <FooterRow>
            <Button
              label={nb.detail.sendMessage}
              icon="msg"
              variant="white"
              onPress={() => safePush(`/chat/start?listing=${listing.id}`)}
              block={false}
              style={styles.flex1}
            />
            <Button label={nb.detail.giveOffer} iconRight="arrow" onPress={() => setSheet(true)} block={false} style={styles.flex115} />
          </FooterRow>
        )}
      </StickyFooter>

      {!isOwner ? (
        <GiTilbudSheet
          listing={listing}
          visible={sheet}
          onClose={() => setSheet(false)}
          onSent={(id) => setSentConv(id)}
          onOpenChat={openChat}
        />
      ) : null}
      {!isOwner && mine && editOpen ? (
        <GiTilbudSheet
          key={`edit-${mine.id}`}
          listing={listing}
          editing={mine}
          visible={editOpen}
          onClose={() => setEditOpen(false)}
          onSent={() => undefined}
          onOpenChat={openChat}
        />
      ) : null}
    </View>
  );
}

/* ---------- gallery ---------- */

function Gallery({ listing, saved, onSave, onShare }: { listing: Listing; saved: boolean; onSave?: () => void; onShare: () => void }) {
  const { width } = useWindowDimensions();
  const w = width - screenPadding * 2;
  const ref = useRef<ScrollView>(null);
  const [i, setI] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const imgs = listing.images;
  const n = imgs.length;
  const cat = categoryArtId(listing.category.slug);
  // the photo flying in from the tapped card (HeroOverlay): tell it where to land, hide ours till then
  const frame = useRef<View>(null);
  const flight = useHeroFlight();
  const incoming = !!flight && flight.id === listing.id;
  const reportLanding = () => {
    if (!n || !heroTransition.pendingFor(listing.id)) return;
    frame.current?.measureInWindow?.((x, y, width, height) => {
      if (width > 0) heroTransition.land(listing.id, { x, y, width, height, radius: GAL_RADIUS });
    });
  };
  // the card's measurement can finish after our first layout: land as soon as the flight exists
  const waiting = incoming && !flight?.to;
  useEffect(() => {
    if (waiting) reportLanding();
    // reportLanding only reads refs and the store
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  const go = (to: number) => {
    const next = (to + n) % n;
    ref.current?.scrollTo({ x: next * w, animated: true });
    setI(next);
  };
  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => setI(Math.round(e.nativeEvent.contentOffset.x / w));

  return (
    <View
      ref={frame}
      collapsable={false}
      onLayout={reportLanding}
      style={[styles.gal, shadow.medium, { backgroundColor: categoryArtColors(cat).bg }]}
      accessibilityLabel={nb.detail.galleryLabel}
    >
      {n ? (
        <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onEnd} style={incoming ? styles.hidden : undefined}>
          {imgs.map((img, k) => (
            <Pressable key={img.id} accessibilityRole="imagebutton" accessibilityLabel={nb.detail.openImage(k + 1, n)} onPress={() => setViewer(k)}>
              <CategoryArt category={cat} uri={img.url} width={w} height={GAL_H} />
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <CategoryArt category={cat} width={w} height={GAL_H} iconSize={64} />
      )}
      <View style={styles.gtop}>
        {/* no heart on your own oppdrag: you can't save what you posted */}
        {onSave ? (
          <IconButton
            icon="heart"
            iconSize={18}
            variant="glass"
            iconColor={saved ? colors.heart : colors.ink}
            iconFilled={saved}
            accessibilityLabel={saved ? nb.detail.unsave : nb.detail.save}
            onPress={onSave}
            style={saved ? styles.savedBtn : undefined}
          />
        ) : null}
        <IconButton icon="share" iconSize={18} variant="glass" accessibilityLabel={nb.detail.share} onPress={onShare} />
      </View>
      {n > 1 ? (
        <>
          <IconButton icon="left" variant="glass" accessibilityLabel={nb.detail.prevImage} onPress={() => go(i - 1)} style={[styles.gnav, styles.gnavL]} />
          <IconButton icon="right" variant="glass" accessibilityLabel={nb.detail.nextImage} onPress={() => go(i + 1)} style={[styles.gnav, styles.gnavR]} />
          <View style={styles.gdots} pointerEvents="none">
            {imgs.map((img, k) => (
              <View key={img.id} style={[styles.gdot, k === i && styles.gdotOn]} />
            ))}
          </View>
          <View style={styles.gnum}>
            <Text style={styles.gnumText}>{`${i + 1}/${n}`}</Text>
          </View>
        </>
      ) : null}
      <ImageViewer images={viewer === null ? [] : imgs.map((img) => img.url)} index={viewer ?? 0} caption={listing.title} subtitle={listingPlace(listing)} onClose={() => setViewer(null)} />
    </View>
  );
}


const styles = StyleSheet.create({
  youthPill: { alignSelf: 'flex-start', marginTop: 4 },
  youthFoot: { gap: 10 },
  youthNote: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: radius.card, backgroundColor: colors.cyanTint },
  youthNoteIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  youthNoteText: { color: colors.ink2 },
  wrap: { flex: 1, backgroundColor: colors.bg },
  statusStrip: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
  px: { paddingHorizontal: screenPadding },
  // CSS `flex: 1` never shrinks below the label; grow from the content width instead.
  flex1: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  flex115: { flexGrow: 1.15, flexShrink: 1, flexBasis: 'auto' },
  f145: { fontSize: 14.5 },
  f17: { fontSize: 17 },
  gap2: { gap: 2, flex: 1 },
  gap8: { gap: 8 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt24: { marginTop: 24 },
  mt26: { marginTop: 26 },
  row6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  row8: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  row14: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  dbar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  mid: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  logo: { width: 26, height: 26 },
  midText: { fontFamily: text.label.fontFamily, fontSize: 17, color: colors.ink },
  avbtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

  gal: { height: GAL_H, borderRadius: GAL_RADIUS, overflow: 'hidden', marginTop: 4 },
  hidden: { opacity: 0 },
  gtop: { position: 'absolute', top: 12, right: 12, flexDirection: 'row', gap: 8 },
  savedBtn: { backgroundColor: colors.savedBg },
  gnav: { position: 'absolute', top: GAL_H / 2 - 22 },
  gnavL: { left: 12 },
  gnavR: { right: 12 },
  gdots: { position: 'absolute', left: 0, right: 0, bottom: 22, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  gdot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.glassBorder },
  gdotOn: { width: 20, backgroundColor: colors.white },
  gnum: {
    position: 'absolute',
    right: 14,
    bottom: 14,
    height: 30,
    paddingHorizontal: 11,
    borderRadius: radius.pill,
    backgroundColor: colors.glassLight,
    justifyContent: 'center',
  },
  gnumText: { fontFamily: fonts.bodyHeavy, fontSize: 12.5, color: colors.ink },

  titleBlock: { marginTop: 18, gap: 10 },
  budget: { backgroundColor: colors.budgetBg, borderRadius: radius.card, paddingVertical: 16, paddingHorizontal: 18, gap: 4 },
  budgetEyebrow: { color: colors.limeDeep },
  budgetNum: { fontSize: 34, lineHeight: 36 },
  igrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  icell: {
    width: '48.5%',
    flexGrow: 1,
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 14,
    gap: 8,
  },
  ic: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.limeTint, alignItems: 'center', justifyContent: 'center' },
  icellLabel: { fontFamily: text.label.fontFamily, fontSize: 11.5, letterSpacing: 0.7, textTransform: 'uppercase', color: colors.mute },
  icellValue: { fontFamily: text.label.fontFamily, fontSize: 15, lineHeight: 20, color: colors.ink },

  sec: { fontFamily: text.h3.fontFamily, fontSize: 19, lineHeight: 22, letterSpacing: -0.38, color: colors.ink, marginBottom: 12 },
  card: { backgroundColor: colors.white, borderRadius: radius.card },
  mapCard: { padding: 8 },
  alabel: {
    position: 'absolute',
    alignSelf: 'center',
    top: 89 - 15,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    justifyContent: 'center',
  },
  alabelText: { fontFamily: text.label.fontFamily, fontSize: 12.5, color: colors.ink },
  mapNote: { paddingTop: 10, paddingHorizontal: 8, paddingBottom: 6 },
  para: { ...text.body, color: colors.ink2 },
  pcard: { paddingVertical: 4, paddingHorizontal: 16 },
  prow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 11 },
  prowLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
  pi: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  eqRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  eq: {
    height: 36,
    paddingHorizontal: 13,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  eqText: { fontFamily: text.bodySemi.fontFamily, fontSize: 13.5, color: colors.ink },
  ownerCard: { padding: 18, gap: 14 },
  reply: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.m,
    backgroundColor: colors.bg,
  },
  replyText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  offers: { paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avst: { flexDirection: 'row' },
  anon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.track,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  anonNext: { marginLeft: -9 },
  offersText: { flex: 1, gap: 2 },
  offersTitle: { fontFamily: fonts.bodyBold, fontSize: 14.5, lineHeight: 19, color: colors.ink },
  ownerText: { flex: 1, minWidth: 0, gap: 4 },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  starsVal: { fontFamily: text.label.fontFamily, fontSize: 13, color: colors.ink },
  starsMeta: { fontFamily: text.meta.fontFamily, fontSize: 13, color: colors.mute },
  reportRow: { marginTop: 18, alignItems: 'center' },
  report: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  footNote: { marginBottom: 10 },
  invited: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: radius.m, backgroundColor: colors.cyanTint },
  invitedTitle: { fontFamily: text.label.fontFamily, fontSize: 14.5, color: colors.ink },
  taken: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: radius.m,
    backgroundColor: colors.neutralPill,
  },
  sentbtn: {
    flex: 1,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.line2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  sentText: { fontFamily: text.label.fontFamily, fontSize: 16, color: colors.mute },
});

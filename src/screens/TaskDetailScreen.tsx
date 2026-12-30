import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { ModerationBanner } from '@/components/ModerationBanner';
import { FirstRefusalNote, HelperSlotsCard, NoOffersTips } from '@/components/ListingOwnerCards';
import { SharedStreetCard } from '@/components/SharedStreetCard';
import { ShareListingSheet } from '@/components/ShareCards';
import { GiTilbudSheet } from '@/components/GiTilbudSheet';
import { ImageViewer } from '@/components/ImageViewer';
import { Image } from '@/components/ui/Image';
import {
  AreaCard,
  BAR_H,
  BannerActions,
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
  HostRow,
  MapSheet,
  PlainLink,
  ReportSheet,
  SafeCard,
  SafeSheet,
  StateBanner,
  TickList,
  barButton,
  collapseAt,
  ratingValue,
  type FactRow,
  type HeroNav,
  type MenuItem,
} from '@/components/listing/Detail27';
import { useCategoryCatalog } from '@/hooks/useCategories';
import type { Listing } from '@/domain/types';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import nb from '@/i18n/nb';
import { canEditListing, canEditProposal, editListingHref, isOpenListing, isTakenListing } from '@/domain/editing';
import { isUrgent, urgentDayLabel } from '@/domain/urgent';
import { formatProposalPrice } from '@/domain/price';
import {
  useIsSaved,
  useListingOfferCount,
  useListingViewCount,
  useListings,
  useProfile,
  useProposalsForListing,
  useRecordListingView,
  useRespondToProposal,
  useSharedContact,
  useTilbudPause,
} from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { formatTime, postedAgo } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { safePush } from '@/lib/nav';
import { EMPTY_SEARCH, specToQuery } from '@/domain/search';
import { toast, useToastOffset } from '@/lib/toast';
import { colors, radius, screenPadding, text } from '@/theme/theme';
import { listingPrice } from '@/components/OppdragCard';
import { hourlyEstimateKr } from '@/domain/newHelper';
import { Button, ConfirmSheet, Icon, NoteBox, PaymentNote, Sheet, type IconName } from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

const x = nb.xo;
const t = x.task;
const TOAST_BOTTOM = BAR_H + 14;
const SAFE_ICONS: IconName[] = ['home', 'users', 'flag'];
const SIMILAR_MAX = 6;
const SIMILAR_W = 200;
const SIMILAR_PHOTO_H = 140;
const DAY = 86_400_000;
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** «Kari Holm» → «Kari H.» */
const shortName = (name: string) => {
  const [a, b] = name.split(' ');
  return b ? `${a} ${b[0]}.` : a;
};
/** «i dag kl. 09:41», «i går kl. 18:05», «lør 26. des kl. 10:00» */
function sentWhen(iso: string, now: Date) {
  const d = new Date(iso);
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / DAY);
  const day = days === 0 ? 'i dag' : days === 1 ? 'i går' : d.toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
  return `${day} kl. ${formatTime(iso)}`;
}

/**
 * Oppdragsdetaljer (design/final-2027/source/Ny-Oppdrag.html and its boards Mangler, Bilder, Tilbud, Ledig, Sendt,
 * Tatt, Mitt, Ungdom, Pause): the photos full width, the white body over them with the title, one banner for the
 * viewer's situation, the poster, three fact rows, the description, «Dette må gjøres», the approximate area,
 * «Trygt for begge», «Lignende i nærheten», and a fixed bar whose button follows the situation.
 */
export function TaskDetailScreen({ listing, onBack, showTips = false }: { listing: Listing; onBack: () => void; showTips?: boolean }) {
  useCategoryCatalog(); // labels follow the website's settings
  const qc = useQueryClient();
  const me = useCurrentUser();
  const insets = useSafeAreaInsets();
  useToastOffset(TOAST_BOTTOM);
  const [now] = useState(() => new Date());
  const [saved, toggleSaved] = useIsSaved(listing.id);
  const proposals = useProposalsForListing(listing.id);
  const offers = useListingOfferCount(listing.id).data?.count ?? 0;
  // null until 0131 is applied (the count was the owner's only): then the «har sett det» line stays away for helpers
  const viewCount = useListingViewCount(listing.id, true).data;
  const views = viewCount ?? 0;
  const invitedFirst = (useProfile(listing.invitedProfileId ?? '').data?.displayName ?? '').split(' ')[0] || nb.detail.aNeighbour;
  const [sheet, setSheet] = useState<null | 'offer' | 'edit' | 'share' | 'menu' | 'safe' | 'withdraw' | 'pause' | 'map' | 'report'>(null);
  const [viewer, setViewer] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [sentConv, setSentConv] = useState<string | null | undefined>(undefined);
  const [why, setWhy] = useState(false);

  const task = listing.task;
  const owner = listing.owner;
  const first = owner.displayName.split(' ')[0];
  const isOwner = !!me.id && owner.id === me.id;
  // counted once per neighbour who opens it (never the owner)
  useRecordListingView(listing.id, !isOwner && !!me.id);
  // home notes only once you have an avtale with the owner (0057) – never on the public page
  const homeNotes = useSharedContact(!isOwner && me.id ? owner.id : undefined).data?.homeNotes;
  // two no-shows in 90 days: no new tilbud until then (0074)
  const pausedUntil = useTilbudPause(!isOwner && !!me.id).data ?? null;
  const cat = categoryArtId(listing.category.slug);
  const price = listingPrice(listing);
  const place = listing.location.place || listing.location.municipality;
  const placeLong = listing.location.place ? `${listing.location.place}, ${listing.location.municipality}` : listing.location.municipality;
  const open = isOpenListing(listing.status);
  const taken = isTakenListing(listing.status);
  const urgent = isUrgent(listing);
  const photos = listing.images.map((i) => i.url);

  // My own (non-withdrawn) offer on this oppdrag → «Du har gitt tilbud».
  const mine = (proposals.data ?? []).find((p) => p.fromProfileId === me.id && p.status !== 'WITHDRAWN');
  const sent = !isOwner && (sentConv !== undefined || !!mine);
  const chatId = sentConv ?? mine?.conversationId ?? null;
  const withdraw = useRespondToProposal(mine?.conversationId ?? '');
  // «Ledig igjen»: the avtale fell through (0074) and the oppdrag is open again – my tilbud was asked to stand
  const again = open && !isOwner && !!mine?.rescueFrom;
  const paused = !isOwner && !sent && open && !!pausedUntil && Date.parse(pausedUntil) > now.getTime();
  const waitingForMe = isOwner ? (proposals.data ?? []).filter((p) => p.status === 'SENT' || p.status === 'REVISION_PENDING').length || offers : 0;
  const canMsg = !isOwner && !me.isYouth && open;

  // «Lignende i nærheten»: open oppdrag in the same category and kommune
  const similarQ = useListings(
    { type: 'TASK_REQUEST', categorySlug: listing.category.slug, municipalities: [listing.location.municipality] },
    'NEWEST',
    !!listing.location.municipality,
  );
  const similar = (similarQ.data ?? []).filter((l) => l.id !== listing.id && isOpenListing(l.status) && l.owner.id !== me.id).slice(0, SIMILAR_MAX);

  const close = () => setSheet(null);
  const onSave = () => {
    toggleSaved();
    if (saved) toast.info(t.unsaved, { icon: 'x', bottom: TOAST_BOTTOM });
    else toast.success(t.saved, { icon: 'heart', bottom: TOAST_BOTTOM, action: { label: t.seeSaved, onPress: () => safePush('/lagrede') } });
  };
  const openChat = (id: string | null) => {
    setSheet(null);
    safePush(id ? `/chat/${id}` : '/innboks');
  };
  const doWithdraw = async () => {
    if (!mine) return;
    try {
      await withdraw.mutateAsync({ proposalId: mine.id, event: 'WITHDRAW', actor: 'PROPOSER' });
      qc.invalidateQueries({ queryKey: ['proposals'] });
      qc.invalidateQueries({ queryKey: ['offer-count'] });
      setSheet(null);
      setSentConv(undefined);
      toast.info(t.withdrawn, { icon: 'undo', bottom: TOAST_BOTTOM });
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM });
    }
  };
  const findSimilar = () => safePush(`/oppdrag-liste?${specToQuery({ ...EMPTY_SEARCH, cats: [cat] })}`);
  const seeOffers = () => safePush(`/tilbud?oppdrag=${listing.id}`);
  const edit = () => safePush(editListingHref(listing.id));
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const v = e.nativeEvent.contentOffset.y > collapseAt(photos.length > 0);
    if (v !== scrolled) setScrolled(v);
  };

  // ---- prices ----
  const isBudget = price.label === nb.card.budget;
  const noPrice = !price.label && !task?.isDugnad;
  const priceLine = task?.isDugnad ? price.value : isBudget ? `ca. ${price.value}` : noPrice ? t.priceNone : `${price.label} ${price.value}`.toLowerCase();
  const estimate = hourlyEstimateKr(listing);

  // ---- facts ----
  const flexible = (task?.scheduledDays?.length ?? 0) > 1;
  const duration = task?.durationText
    ? upperFirst(task.durationText)
    : listing.estimatedMinutes
      ? t.durHours((Math.round((listing.estimatedMinutes / 60) * 10) / 10).toLocaleString('nb-NO'))
      : null;
  const helpers = (listing.helpersNeeded ?? 1) > 1 ? (isOwner ? t.helpersMine(listing.helpersNeeded!) : t.helpersOther(listing.helpersNeeded!)) : undefined;
  const facts: FactRow[] = [
    task?.scheduledText
      ? { icon: 'cal', title: upperFirst(task.scheduledText), sub: flexible ? (isOwner ? t.flexMine : t.flexOther(first)) : undefined }
      : { icon: 'cal', title: t.whenNone, sub: isOwner ? undefined : t.whenNoneSub },
    duration
      ? { icon: 'clock', title: duration, sub: helpers ?? (estimate ? nb.detail.estimateValue(estimate) : undefined) }
      : { icon: 'clock', title: t.durNone, sub: helpers ?? (isOwner ? undefined : t.durNoneSub(first)) },
    {
      icon: 'tag',
      title: offers === 0 ? t.offersNone : isOwner ? t.offersMine(offers) : t.offersOther(offers),
      sub: task?.isDugnad
        ? price.value
        : noPrice
          ? isOwner
            ? undefined
            : t.budgetNone
          : isOwner
            ? t.budgetMine(priceLine)
            : isBudget
              ? t.budgetOther(priceLine)
              : priceLine,
    },
  ];

  // ---- «Dette må gjøres»: the intake answers, where to meet, what to bring ----
  const checklist = [
    ...(task?.intake ?? []).filter((a) => a.label !== 'Haster').map((a) => `${a.label}: ${a.value}`),
    ...(task?.meetingNote ? [`${nb.detail.meeting}: ${task.meetingNote}`] : []),
    ...(homeNotes ? [`${nb.detail.home}: ${homeNotes}`] : []),
    ...(task?.equipment ?? '')
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((e) => `${nb.detail.equipment}: ${e}`),
  ];

  // ---- the fixed bar ----
  const pauseShort = pausedUntil ? new Date(pausedUntil).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' }).replace(/\.$/, '') : '';
  const pauseLong = pausedUntil ? new Date(pausedUntil).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long' }) : '';
  const barSub = isOwner
    ? t.barMine
    : sent && mine
      ? t.barSent(formatProposalPrice(mine))
      : noPrice
        ? t.barNone(shortName(owner.displayName))
        : isBudget
          ? t.barBudget(shortName(owner.displayName))
          : `${upperFirst(price.label || priceLine)} · ${shortName(owner.displayName)}`;
  const barCta = isOwner ? (
    <Button label={t.seeOffersN(offers)} variant="ink" block={false} onPress={seeOffers} style={barButton} testID="see-offers" />
  ) : sent ? (
    <Button label={t.seeChat} variant="ink" block={false} onPress={() => openChat(chatId)} style={barButton} />
  ) : !open ? (
    <Button label={t.findSimilar} variant="outline" block={false} onPress={findSimilar} style={barButton} />
  ) : paused ? (
    <Button label={t.aboutPause} variant="fill" block={false} onPress={() => setSheet('pause')} style={barButton} testID="about-pause" />
  ) : (
    <Button label={t.give} variant="ink" block={false} onPress={() => setSheet('offer')} style={barButton} testID="give-offer" />
  );

  const nav: HeroNav = {
    onBack,
    shareLabel: t.share,
    onShare: () => setSheet('share'),
    save: isOwner ? undefined : { saved, label: saved ? t.unsave : t.save, onPress: onSave },
    onMore: () => setSheet('menu'),
  };
  const menu: MenuItem[] = [
    { icon: 'share', title: t.menuShare, onPress: () => setSheet('share') },
    { icon: 'shield', title: t.menuSafety, onPress: () => setSheet('safe') },
    ...(isOwner
      ? [
          ...(canEditListing(listing.status) ? [{ icon: 'edit' as const, title: t.menuEdit, onPress: edit }] : []),
          { icon: 'archive' as const, title: t.menuPause, sub: t.menuPauseSub, onPress: () => safePush('/mine') },
        ]
      : [
          // the design has no message button; a nabo can still write before giving a tilbud (adults only, rule 5)
          ...(canMsg ? [{ icon: 'msg' as const, title: nb.oppf.task.msgTo(first), onPress: () => safePush(`/chat/start?listing=${listing.id}`) }] : []),
          // nobody reports their own oppdrag
          { icon: 'flag' as const, title: x.report, danger: true, onPress: () => setSheet('report') },
        ]),
  ];
  const sentAt = mine ? sentWhen(mine.createdAt, now) : sentWhen(now.toISOString(), now);
  const waiting = !mine || mine.status === 'SENT' || mine.status === 'REVISION_PENDING';

  return (
    <View style={styles.wrap}>
      <StatusBar style={photos.length && !scrolled ? 'light' : 'dark'} />
      <ScrollView contentContainerStyle={{ paddingBottom: BAR_H + 24 + insets.bottom }} showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={32}>
        <DetailHero images={photos} icon={cat} nav={nav} onOpen={setViewer} />
        <DetailBody>
          <DetailTitle title={listing.title} />
          <DetailSub
            pills={[
              { label: categoryLabel(cat), icon: cat, tone: 'sand' },
              ...(urgent ? [{ label: nb.oppf.detail.urgent(urgentDayLabel(listing.urgentUntil!)), icon: 'zap' as const, tone: 'warn' as const }] : []),
              ...(task?.isDugnad ? [{ label: nb.card.dugnad, icon: 'users' as const, tone: 'sand' as const }] : []),
              ...(task?.recurrence ? [{ label: nb.detail.repeats[task.recurrence], icon: 'repeat' as const, tone: 'sand' as const }] : []),
            ]}
            line={t.posted(place, postedAgo(listing.createdAt, now, true))}
          />

          {/* one banner for the viewer's situation */}
          {isOwner ? (
            <StateBanner tone="mine" icon="home" title={t.mineTitle} body={t.mineBody(waitingForMe, views)} testID="mine-banner">
              <BannerActions>
                <Button label={t.seeOffers} size="sm" block={false} onPress={seeOffers} />
                {canEditListing(listing.status) ? <Button label={t.editShort} variant="outline" size="sm" block={false} onPress={edit} /> : null}
              </BannerActions>
            </StateBanner>
          ) : null}
          {again ? <StateBanner tone="free" icon="zap" title={t.freeTitle} body={t.freeBody(first, urgent)} testID="free-banner" /> : null}
          {sent ? (
            <StateBanner
              tone="sent"
              icon="check"
              title={mine ? t.sentTitle(formatProposalPrice(mine)) : nb.oppf.task.sentTitle}
              body={waiting ? t.sentBody(sentAt, first) : `${t.sentBodyDone(sentAt)} · ${lowerFirst(nb.mottatte.status[mine!.status])}`}
              testID="sent-card"
            >
              {mine && canEditProposal(mine.status) ? (
                <BannerActions>
                  <Button label={t.edit} variant="outline" size="sm" block={false} onPress={() => setSheet('edit')} />
                  <Button label={t.withdraw} variant="fill" size="sm" block={false} onPress={() => setSheet('withdraw')} />
                </BannerActions>
              ) : null}
              {!me.isYouth ? <PlainLink label={t.allSent} onPress={() => safePush('/tilbud-sendt')} small color={colors.odSentText} style={styles.mt6} testID="all-sent" /> : null}
            </StateBanner>
          ) : !isOwner && !open ? (
            <StateBanner tone="taken" icon="lock" title={taken ? t.takenTitle : t.closedTitle} body={taken ? t.takenBody : t.closedBody} testID="taken-banner" />
          ) : paused ? (
            <StateBanner tone="pause" icon="clock" title={t.pauseTitle(pauseShort)} body={t.pauseBody} testID="pause-banner" />
          ) : !isOwner && me.isYouth ? (
            // a youth account can't start a chat: it opens with the tilbud (rule 5)
            <StateBanner tone="youth" icon="info" title={t.youthTitle} body={t.youthBody} testID="youth-banner" />
          ) : null}

          {/* kept from before the redesign: moderation, first tilbud tips, helper slots, shared street, invitations */}
          {isOwner && (listing.moderation?.hidden || listing.moderation?.pendingReview || offers === 0) ? (
            <View style={styles.extras}>
              <ModerationBanner listing={listing} />
              <NoOffersTips listing={listing} offers={offers} force={showTips} />
            </View>
          ) : null}
          {/* only drawn when one of them can show: an empty box would push the host row 12 pt down */}
          {(listing.helpersNeeded ?? 1) > 1 || listing.sharedStreet || listing.firstToFollowedUntil || listing.invitedProfileId ? (
            <View style={styles.extras}>
              <HelperSlotsCard listing={listing} isOwner={isOwner} />
              <SharedStreetCard listing={listing} isOwner={isOwner} />
              <FirstRefusalNote listing={listing} isOwner={isOwner} ownerFirst={first} />
              {listing.invitedProfileId ? (
                <NoteBox icon="repeat" tone="blue">
                  <Text style={styles.noteB}>{`${isOwner ? nb.detail.invitedOwner(invitedFirst) : nb.detail.invitedYou(first)} `}</Text>
                  {isOwner ? nb.detail.invitedOwnerSub(invitedFirst) : nb.detail.invitedYouSub}
                </NoteBox>
              ) : null}
            </View>
          ) : null}

          {!isOwner ? <HostRow person={owner} rating={ratingValue(owner)} jobs={owner.completedTasks ?? 0} onPress={() => safePush(`/profil/${owner.id}`)} /> : null}
          <FactRows items={facts} />

          {task?.description?.trim() || !isOwner ? (
            <DetailSection title={t.about}>
              {task?.description?.trim() ? (
                <FoldPara testID="task-description">{task.description.trim()}</FoldPara>
              ) : (
                <Text style={[text.odPara, styles.mute]}>{t.aboutNone(first)}</Text>
              )}
            </DetailSection>
          ) : null}
          {checklist.length ? (
            <DetailSection title={t.todo}>
              <TickList items={checklist} allLabel={t.todoAll} lessLabel={x.readLess} />
            </DetailSection>
          ) : null}
          <DetailSection title={t.where}>
            <AreaCard place={placeLong} placeShort={place} sub={listing.location.place ? t.placeSub : t.placeSubNone(first)} onOpen={() => setSheet('map')} />
          </DetailSection>
          <DetailSection line={similar.length > 0}>
            <SafeCard onOpen={() => setSheet('safe')} />
            <PaymentNote style={styles.mt14} />
            {viewCount != null ? (
              <View style={styles.seen}>
                <Icon name="eye" size={16} color={colors.mute} />
                <Text style={text.odSeen}>{t.seen(views, offers)}</Text>
              </View>
            ) : null}
          </DetailSection>
        </DetailBody>

        {similar.length ? (
          <View style={styles.simWrap}>
            <View style={styles.simHead}>
              <Text style={[text.sectionTitle, styles.flex]} {...HEADING_2}>{t.similar}</Text>
              <PlainLink label={t.seeAll} onPress={findSimilar} small />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
              {similar.map((l) => (
                <Pressable key={l.id} accessibilityRole="link" onPress={() => safePush(`/oppdrag/${l.id}`)} style={({ pressed }) => [styles.sim, pressed && styles.dim]}>
                  <View style={styles.simPh}>
                    {l.images[0] ? <Image source={{ uri: l.images[0].url }} style={styles.simImg} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
                  </View>
                  <Text style={[text.odSimB, styles.mt8]} numberOfLines={1}>
                    {l.title}
                  </Text>
                  <Text style={[text.odSimSmall, styles.mt2]} numberOfLines={1}>
                    {[l.location.place || l.location.municipality, simPrice(l)].join(' · ')}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}
        {!isOwner ? <PlainLink label={x.report} onPress={() => setSheet('report')} icon="flag" small color={colors.mute} style={styles.report} testID="report-link" /> : null}
      </ScrollView>

      {scrolled ? <CollapsedTop title={listing.title} nav={nav} /> : null}

      <DetailBar title={priceLine} sub={barSub}>
        {barCta}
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
          !isOwner && open && !sent && !paused
            ? {
                title: priceLine,
                sub: barSub,
                label: t.give,
                onPress: () => {
                  setViewer(null);
                  setSheet('offer');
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
        tips={t.safeTips.map((tip, i) => ({ icon: SAFE_ICONS[i], title: tip, sub: i === 2 ? t.safeTip3Sub : undefined }))}
        onMore={() => {
          close();
          safePush('/sikkerhet');
        }}
      />
      <MapSheet visible={sheet === 'map'} onClose={close} place={placeLong} placeShort={place} />
      {!isOwner ? (
        <ReportSheet visible={sheet === 'report'} onClose={close} listingId={listing.id} ownerFirst={first} reasons={x.rep.reasonsTask} doneBody={x.rep.doneTask} />
      ) : null}
      <ConfirmSheet
        visible={sheet === 'withdraw'}
        onClose={close}
        title={t.withdrawTitle}
        body={t.withdrawBody(first)}
        confirmLabel={t.withdraw}
        confirmVariant="danger"
        cancelLabel={t.keep}
        loading={withdraw.isPending}
        onConfirm={doWithdraw}
      />
      <Sheet visible={sheet === 'pause'} onClose={close} title={t.pauseSheetTitle} hideClose testID="pause-sheet">
        <Text style={text.meta}>{t.pauseSheetBody(pauseLong)}</Text>
        {why ? (
          <Text style={[text.meta, styles.mt10]}>{nb.oppf.gi.whyBody}</Text>
        ) : (
          <Button label={t.why} variant="outline" size="sm" block={false} onPress={() => setWhy(true)} style={styles.whyBtn} />
        )}
        <Button label={x.close} onPress={close} style={styles.mt10} />
      </Sheet>

      {!isOwner && sheet === 'offer' ? (
        <GiTilbudSheet listing={listing} visible onClose={close} onSent={(id) => setSentConv(id)} onOpenChat={openChat} />
      ) : null}
      {!isOwner && mine && sheet === 'edit' ? (
        <GiTilbudSheet key={`edit-${mine.id}`} listing={listing} editing={mine} visible onClose={close} onSent={() => undefined} onOpenChat={openChat} />
      ) : null}
    </View>
  );
}

/** «ca. 500 kr» on a similar card – the same words as the bar. */
function simPrice(l: Listing) {
  const p = listingPrice(l);
  if (p.label === nb.card.budget) return `ca. ${p.value}`;
  return p.label ? `${p.label} ${p.value}`.toLowerCase() : nb.xo.task.priceNone.toLowerCase();
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.8 },
  mute: { color: colors.mute },
  mt2: { marginTop: 2 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt14: { marginTop: 14 },
  extras: { gap: 12, marginTop: 12 },
  noteB: { fontFamily: text.bodySemi.fontFamily, color: colors.ink },
  seen: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 18 },
  simWrap: { marginTop: 22 },
  simHead: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingHorizontal: screenPadding, marginBottom: 14 },
  rail: { gap: 14, paddingHorizontal: screenPadding, paddingBottom: 4 },
  sim: { width: SIMILAR_W },
  simPh: { height: SIMILAR_PHOTO_H, borderRadius: radius.odSim, overflow: 'hidden', backgroundColor: colors.sand },
  simImg: { width: SIMILAR_W, height: SIMILAR_PHOTO_H },
  report: { marginTop: 22, marginHorizontal: screenPadding },
  whyBtn: { alignSelf: 'flex-start', marginTop: 10 },
});

import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { ModerationBanner } from '@/components/ModerationBanner';
import { FirstRefusalNote, HelperSlotsCard, NoOffersTips } from '@/components/ListingOwnerCards';
import { SharedStreetCard } from '@/components/SharedStreetCard';
import { ShareListingSheet } from '@/components/ShareCards';
import { GiTilbudSheet } from '@/components/GiTilbudSheet';
import {
  AreaBlock,
  CheckList,
  DetailGallery,
  DetailNav,
  DetailTitle,
  Facts,
  FoldText,
  MenuSheet,
  OwnerCard,
  PersonRow,
  SafetySheet,
  SecTitle,
  StatusStrip,
  ratingLine,
  type Fact,
} from '@/components/listing/DetailParts';
import { useCategoryCatalog } from '@/hooks/useCategories';
import type { Listing } from '@/domain/types';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import nb from '@/i18n/nb';
import { canEditListing, canEditProposal, editListingHref, isOpenListing, isTakenListing } from '@/domain/editing';
import { isUrgent, urgentDayLabel } from '@/domain/urgent';
import {
  useIsSaved,
  useListingOfferCount,
  useProfile,
  useProposalsForListing,
  useRecordListingView,
  useReplyMinutes,
  useRespondToProposal,
  useSharedContact,
} from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { postedAgo, replyTime, shortDate } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { safePush } from '@/lib/nav';
import { EMPTY_SEARCH, specToQuery } from '@/domain/search';
import { toast } from '@/lib/toast';
import { colors, screenPadding, text } from '@/theme/theme';
import { listingPrice } from '@/components/OppdragCard';
import { hourlyEstimateKr } from '@/domain/newHelper';
import { ActionBar, Button, Card, Dialog, NoteBox, PaymentNote, Pill, ListGroup, ListRow, Tile, formatAmount, type IconName } from '@/components/ui';

const t = nb.oppf.task;
const d = nb.oppf.detail;
const TOAST_BOTTOM = 120;
const SAFE_ICONS: IconName[] = ['users', 'share', 'logout'];
const km = (n: number) => n.toLocaleString('nb-NO', { maximumFractionDigits: 1 });
const kr = (minor: number) => `${formatAmount(String(Math.round(minor / 100)))} kr`;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * Oppdragsdetaljer (design/2027/screens/Oppdragsdetaljer.dc.html): photo grid, a typographic title, four fact
 * tiles, one state card at a time (sent / Ledig igjen / taken / youth / owner), the poster, the description with a
 * checklist, the approximate area and «Trygt for begge». The action bar changes with the state.
 */
export function TaskDetailScreen({ listing, onBack, showTips = false }: { listing: Listing; onBack: () => void; showTips?: boolean }) {
  useCategoryCatalog(); // labels follow the website's settings
  const qc = useQueryClient();
  const me = useCurrentUser();
  const insets = useSafeAreaInsets();
  const [saved, toggleSaved] = useIsSaved(listing.id);
  const proposals = useProposalsForListing(listing.id);
  const offerCount = useListingOfferCount(listing.id).data;
  const replyMinutes = useReplyMinutes(listing.owner.id).data;
  const invitedFirst = (useProfile(listing.invitedProfileId ?? '').data?.displayName ?? '').split(' ')[0] || nb.detail.aNeighbour;
  const [sheet, setSheet] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [safeOpen, setSafeOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [sentConv, setSentConv] = useState<string | null | undefined>(undefined);

  const task = listing.task;
  const owner = listing.owner;
  const first = owner.displayName.split(' ')[0];
  const isOwner = !!me.id && owner.id === me.id;
  // counted once per neighbour who opens it (never the owner)
  useRecordListingView(listing.id, !isOwner && !!me.id);
  // home notes only once you have an avtale with the owner (0057) – never on the public page
  const homeNotes = useSharedContact(!isOwner && me.id ? owner.id : undefined).data?.homeNotes;
  const cat = categoryArtId(listing.category.slug);
  const price = listingPrice(listing);
  const place = listing.location.place || listing.location.municipality;
  const open = isOpenListing(listing.status);
  const urgent = isUrgent(listing);

  // My own (non-withdrawn) offer on this oppdrag → «Du har gitt tilbud».
  const mine = (proposals.data ?? []).find((p) => p.fromProfileId === me.id && p.status !== 'WITHDRAWN');
  const sent = !isOwner && (sentConv !== undefined || !!mine);
  const chatId = sentConv ?? mine?.conversationId ?? null;
  const withdraw = useRespondToProposal(mine?.conversationId ?? '');
  // «Ledig igjen»: the avtale fell through (0074) and the oppdrag is open again – my tilbud was asked to stand
  const again = open && !isOwner && !!mine?.rescueFrom;

  const onSave = () => {
    toggleSaved();
    if (saved) toast.info(d.unsaved, { icon: 'x', bottom: TOAST_BOTTOM });
    else toast.success(d.saved, { icon: 'heart', bottom: TOAST_BOTTOM, action: { label: d.seeSaved, onPress: () => safePush('/lagrede') } });
  };
  const openChat = (id: string | null) => {
    setSheet(false);
    setEditOpen(false);
    safePush(id ? `/chat/${id}` : '/innboks');
  };
  const doWithdraw = async () => {
    if (!mine) return;
    try {
      await withdraw.mutateAsync({ proposalId: mine.id, event: 'WITHDRAW', actor: 'PROPOSER' });
      qc.invalidateQueries({ queryKey: ['proposals'] });
      setWithdrawOpen(false);
      setSentConv(undefined);
      toast.info(t.withdrawn, { icon: 'undo', bottom: TOAST_BOTTOM });
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM });
    }
  };
  const findSimilar = () => safePush(`/oppdrag-liste?${specToQuery({ ...EMPTY_SEARCH, cats: [cat] })}`);

  // ---- facts ----
  const estimate = hourlyEstimateKr(listing);
  const offers = offerCount?.count ?? 0;
  const facts: Fact[] = [
    ...(task?.scheduledText ? [{ icon: 'cal' as const, label: d.when, value: task.scheduledText }] : []),
    ...(task?.durationText
      ? [{ icon: 'hourglass' as const, label: d.duration, value: task.durationText }]
      : estimate
        ? [{ icon: 'tag' as const, label: d.estimate, value: nb.detail.estimateValue(estimate) }]
        : []),
    {
      icon: 'pin',
      label: d.area,
      value: place,
      // your own oppdrag is where you live: «ca. 0 km» said nothing (2026-11-17)
      sub: !isOwner && typeof listing.location.distanceKm === 'number' ? d.away(km(listing.location.distanceKm)) : undefined,
    },
    { icon: 'users', label: d.offers, value: d.offerCount(offers) },
  ];

  // ---- checklist: the intake answers, where to meet, what to bring ----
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

  // ---- the action bar ----
  const isBudget = price.label === nb.card.budget;
  const bar = (() => {
    if (isOwner) return { b: t.ownerB(offers), s: t.ownerS, cta: <Button label={t.seeOffers} variant="ink" block={false} onPress={() => safePush(`/tilbud?oppdrag=${listing.id}`)} /> };
    if (sent)
      return {
        b: mine ? kr(mine.price.amountMinor) : t.sentTitle,
        s: t.sentS,
        cta: <Button label={t.seeChat} variant="ink" block={false} onPress={() => openChat(chatId)} />,
      };
    if (!open) {
      const taken = isTakenListing(listing.status);
      return { b: taken ? t.takenB : t.unavailableB, s: taken ? t.takenS : t.unavailableS, cta: <Button label={t.findSimilar} variant="white" block={false} onPress={findSimilar} /> };
    }
    return {
      b: isBudget ? `ca. ${price.value}` : price.value,
      s: isBudget ? t.budgetOf(first) : price.label,
      cta: <Button label={t.giveOffer} variant="ink" block={false} onPress={() => setSheet(true)} testID="give-offer" />,
    };
  })();

  const sentDay = mine ? (new Date(mine.createdAt).toDateString() === new Date().toDateString() ? t.today : lower(shortDate(mine.createdAt))) : t.today;
  const waiting = !mine || mine.status === 'SENT' || mine.status === 'REVISION_PENDING';
  const canMsg = !isOwner && !me.isYouth && open;
  const posterLines = [ratingLine(owner), ...(replyMinutes != null ? [nb.detail.replyWithin(replyTime(replyMinutes))] : [])];

  return (
    <View style={styles.wrap}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 + insets.bottom }} showsVerticalScrollIndicator={false}>
        <DetailNav
          onBack={onBack}
          shareLabel={d.shareTask}
          onShare={() => setShareOpen(true)}
          save={isOwner ? undefined : { saved, label: saved ? d.unsave : d.saveTask, onPress: onSave }}
          onMore={() => setMenuOpen(true)}
        />
        <DetailGallery listing={listing} label={d.galleryTask} />
        <DetailTitle
          title={listing.title}
          photos={listing.images.length > 0}
          tag={urgent ? { label: d.urgent(urgentDayLabel(listing.urgentUntil!)), tone: 'urgent' } : { label: d.need, tone: 'need' }}
          meta={`${categoryLabel(cat)} · ${postedAgo(listing.createdAt, new Date(), true)}`}
        >
          {task?.isDugnad ? <Pill label={nb.card.dugnad} tone="neutral" icon="users" size="sm" /> : null}
          {task?.recurrence ? <Pill label={nb.detail.repeats[task.recurrence]} tone="neutral" icon="repeat" size="sm" /> : null}
        </DetailTitle>

        <Facts items={facts} style={styles.mt24} />

        {/* one state at a time */}
        {again ? (
          <View style={[styles.px, styles.mt16]}>
            <NoteBox icon="refresh" tone="lime">
              <Text style={styles.noteB}>{`${t.againTitle} `}</Text>
              {urgent ? t.againToday(first) : t.againBody(first)}
            </NoteBox>
          </View>
        ) : null}
        {sent ? (
          <View style={[styles.px, styles.mt16]}>
            <Card pad testID="sent-card">
              <View style={styles.row12}>
                <Tile icon="check" size={40} tone="lime" />
                <View style={styles.flex}>
                  <Text style={text.title}>{t.sentTitle}</Text>
                  <Text style={styles.mute}>{mine ? t.sentLine(kr(mine.price.amountMinor), sentDay) : t.sentLine('', sentDay).replace(/^ · /, '')}</Text>
                </View>
                <Pill
                  label={waiting ? nb.giTilbud.waiting : nb.mottatte.status[mine!.status]}
                  tone={waiting ? 'warn' : mine?.status === 'ACCEPTED' ? 'ok' : 'neutral'}
                />
              </View>
              {mine && canEditProposal(mine.status) ? (
                <View style={styles.two}>
                  <Button label={t.edit} variant="fill" size="sm" onPress={() => setEditOpen(true)} style={styles.flex} />
                  <Button label={t.withdraw} variant="dline" size="sm" onPress={() => setWithdrawOpen(true)} style={styles.flex} />
                </View>
              ) : null}
            </Card>
          </View>
        ) : !isOwner && !open ? (
          <View style={[styles.px, styles.mt16]}>
            <NoteBox icon="hand">
              <Text style={styles.noteB}>{`${isTakenListing(listing.status) ? t.takenTitle : t.unavailableTitle} `}</Text>
              {isTakenListing(listing.status) ? t.takenBody : t.unavailableBody}
            </NoteBox>
          </View>
        ) : !isOwner && me.isYouth ? (
          // a youth account can't start a chat: it opens with the tilbud (rule 5)
          <View style={[styles.px, styles.mt16]}>
            <NoteBox icon="lock">{t.youthNote}</NoteBox>
          </View>
        ) : null}
        {isOwner ? (
          <View style={[styles.px, styles.mt16, styles.gap12]}>
            <OwnerCard
              listingId={listing.id}
              sub={t.ownerSub}
              editLabel={t.ownerEdit}
              onEdit={canEditListing(listing.status) ? () => safePush(editListingHref(listing.id)) : undefined}
            />
            <ModerationBanner listing={listing} />
            <NoOffersTips listing={listing} offers={offers} force={showTips} />
          </View>
        ) : null}
        <View style={[styles.px, styles.gap12, styles.mt12]}>
          <HelperSlotsCard listing={listing} isOwner={isOwner} />
          <SharedStreetCard listing={listing} isOwner={isOwner} />
          <FirstRefusalNote listing={listing} isOwner={isOwner} ownerFirst={first} />
          {/* "Be om hjelp igjen": only the invited helper and the owner get here */}
          {listing.invitedProfileId ? (
            <NoteBox icon="repeat" tone="blue">
              <Text style={styles.noteB}>{`${isOwner ? nb.detail.invitedOwner(invitedFirst) : nb.detail.invitedYou(first)} `}</Text>
              {isOwner ? nb.detail.invitedOwnerSub(invitedFirst) : nb.detail.invitedYouSub}
            </NoteBox>
          ) : null}
        </View>

        {/* poster */}
        {!isOwner ? (
          <View style={[styles.px, styles.mt18]} accessibilityLabel={t.postedBy}>
            <PersonRow
              person={owner}
              lines={posterLines}
              onOpen={() => safePush(`/profil/${owner.id}`)}
              msg={canMsg ? { label: t.msgTo(first), onPress: () => safePush(`/chat/start?listing=${listing.id}`) } : undefined}
            />
          </View>
        ) : null}

        {/* description + checklist */}
        {task?.description || checklist.length ? (
          <View style={styles.mt30}>
            <SecTitle title={t.about} />
            <View style={[styles.px, styles.gap8]}>
              {task?.description ? <FoldText testID="task-description">{task.description.trim()}</FoldText> : null}
              <CheckList items={checklist} allLabel={t.allPoints} />
            </View>
          </View>
        ) : null}

        {/* area */}
        <View style={styles.mt30}>
          <SecTitle title={t.area} />
          <AreaBlock municipality={listing.location.municipality} place={place} />
        </View>

        {/* safety + payment */}
        <View style={[styles.px, styles.mt30]}>
          <ListGroup>
            <ListRow icon="shield" title={d.safeTitle} subtitle={d.safeSub} onPress={() => setSafeOpen(true)} />
          </ListGroup>
          <PaymentNote style={styles.mt18} />
        </View>
      </ScrollView>
      <StatusStrip />

      <ActionBar title={bar.b} sub={bar.s}>
        {bar.cta}
      </ActionBar>

      <ShareListingSheet listing={listing} visible={shareOpen} onClose={() => setShareOpen(false)} />
      <MenuSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        testID="detail-menu"
        rows={[
          { icon: 'shield', title: d.menuSafety, chevron: true, onPress: () => safePush('/sikkerhet') },
          // nobody reports their own oppdrag
          ...(isOwner ? [] : [{ icon: 'flag' as const, title: d.report, danger: true, onPress: () => safePush(`/rapporter?listing=${listing.id}`) }]),
        ]}
      />
      <SafetySheet
        visible={safeOpen}
        onClose={() => setSafeOpen(false)}
        tips={t.safeTips.map((tip, i) => ({ icon: SAFE_ICONS[i], text: tip }))}
        onMore={() => {
          setSafeOpen(false);
          safePush('/sikkerhet');
        }}
      />
      <Dialog
        visible={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        title={t.withdrawTitle}
        body={t.withdrawBody(first)}
        confirmLabel={t.withdrawConfirm}
        confirmVariant="danger"
        cancelLabel={t.keep}
        loading={withdraw.isPending}
        onConfirm={doWithdraw}
      />

      {!isOwner ? (
        <GiTilbudSheet listing={listing} visible={sheet} onClose={() => setSheet(false)} onSent={(id) => setSentConv(id)} onOpenChat={openChat} />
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

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  px: { paddingHorizontal: screenPadding },
  flex: { flex: 1, minWidth: 0 },
  gap8: { gap: 8 },
  gap12: { gap: 12 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mt24: { marginTop: 24 },
  mt30: { marginTop: 30 },
  row12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  two: { flexDirection: 'row', gap: 8, marginTop: 14 },
  mute: { ...text.tSmall, color: colors.mute },
  noteB: { fontFamily: text.bodySemi.fontFamily, color: colors.ink },
});


import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ProposalStatus } from '@/domain/types';
import { formatPrice } from '@/domain/price';
import { isOpenListing, isTakenListing } from '@/domain/editing';
import { serverMessage } from '@/lib/errors';
import { StillAvailableCard } from '@/components/rescue/StillAvailableCard';
import nb from '@/i18n/nb';
import { budgetKr as listingBudgetKr, isNewHelper } from '@/domain/newHelper';
import { GiTilbudSheet } from '@/components/GiTilbudSheet';
import { apiClient } from '@/api/client';
import { useListing, useProfile, useProposal, useProposalsForListing, useRespondToProposal, useReviseProposal } from '@/api/queries';
import { useQueryClient } from '@tanstack/react-query';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { dayMonth, formatTime, shortDate } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, motion, radius, screenPadding, shadow, sizes, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import { AcceptedOverlay, AvslaSheet, EndringSheet, GodtaSheet, type AgreementSummary } from '@/components/TilbudSheets';
import {
  ActionBar,
  Avatar,
  Button,
  Dialog,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  NoteBox,
  type NoteTone,
  PaymentNote,
  Pill,
  ScaleIn,
  Sheet,
  SubHeader,
  type IconKey,
  pullRefreshControl,
  usePullRefresh,
} from '@/components/ui';

const kr = (n: number) => formatPrice({ amountMinor: n * 100, currency: 'NOK' });
const stamp = (iso: string) => nb.tb27.td.stamp(dayMonth(iso), formatTime(iso));

type SheetKind = 'godta' | 'avsla' | 'endring' | 'menu' | 'hist' | null;

/**
 * Tilbud (design/2027/screens/TilbudDetaljer.dc.html) – the recipient's and the sender's view.
 * The price leads; the helper, the message and «Når og hvor» follow. Be om endring, Sammenlign and
 * Historikk sit in the «…» menu. `answerYes`: «Ja, jeg kan i dag» tapped on the «Oppdraget er ledig igjen» push (0074).
 */
export function TilbudDetaljScreen({ proposalId, answerYes }: { proposalId: string; answerYes?: boolean }) {
  const pull = usePullRefresh();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const { data: proposal, isLoading, isError, refetch } = useProposal(proposalId);
  const { data: listing } = useListing(proposal?.listingId ?? '');
  const siblings = useProposalsForListing(proposal?.listingId ?? '');
  const isSender = !!proposal && proposal.fromProfileId === me.id;
  const otherId = proposal ? (isSender ? proposal.toProfileId : proposal.fromProfileId) : '';
  const { data: other } = useProfile(otherId);
  const { data: helper } = useProfile(proposal?.fromProfileId ?? '');
  const respond = useRespondToProposal(proposal?.conversationId ?? '');
  const revise = useReviseProposal();
  const qc = useQueryClient();

  // Opening a tilbud I received marks it as seen ("Sett av …" for both sides).
  const unseenId = proposal && !isSender && !proposal.seenAt ? proposal.id : null;
  useEffect(() => {
    if (!unseenId) return;
    apiClient
      .markProposalSeen(unseenId)
      .then(() => qc.invalidateQueries({ queryKey: ['proposal', unseenId] }))
      .catch(() => undefined);
  }, [unseenId, qc]);

  const [sheet, setSheet] = useState<SheetKind>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const [editOpen, setEditOpen] = useState(false);
  const [success, setSuccess] = useState(false);
  // A decline is held for the toast's "Angre" window before it is sent (DECLINED is final).
  const [pendingDecline, setPendingDecline] = useState<string[] | null>(null);
  const declineTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const commitDecline = useRef<() => void>(() => undefined);

  useEffect(
    () => () => {
      if (declineTimer.current) {
        clearTimeout(declineTimer.current);
        commitDecline.current();
      }
    },
    [],
  );

  if (!proposal) {
    return (
      <FallbackScreen
        status={isError ? 'error' : isLoading ? 'loading' : 'empty'}
        onRetry={() => refetch()}
        emptyText={nb.tilbudDetalj.notFound}
        title={nb.tilbud.detailTitle}
      />
    );
  }

  const t = nb.tb27.td;
  const status: ProposalStatus = pendingDecline ? 'DECLINED' : proposal.status;
  const first = (other?.displayName ?? '').split(' ')[0];
  const helperName = helper?.displayName ?? '';
  const helperFirst = helperName.split(' ')[0];
  const budgetValue = listing ? listingBudgetKr(listing) : null;
  const duration = proposal.durationText ?? listing?.task?.durationText;
  const place = listing?.location.place || listing?.location.municipality;
  const open = status === 'SENT' || status === 'REVISION_PENDING';
  const openOthers = (siblings.data ?? []).filter((p) => p.id !== proposal.id && (p.status === 'SENT' || p.status === 'REVISION_PENDING'));
  // an expired tilbud can't be accepted (the database refuses it too)
  const expired = !!proposal.expiresAt && Date.parse(proposal.expiresAt) < openedAt;
  // another tilbud on this oppdrag is accepted → this one waits (it counts again if that avtale is called off)
  const onHold = !!listing && isTakenListing(listing.status) && open;
  const canRespond = !isSender && !expired && !onHold && open;
  const when = proposal.scheduledText ?? (proposal.scheduledAt ? `${shortDate(proposal.scheduledAt)} kl. ${formatTime(proposal.scheduledAt)}` : undefined);

  const summary: AgreementSummary = {
    task: listing?.title ?? '',
    helper: helperName,
    price: formatPrice(proposal.price),
    when,
    duration,
    place,
    caveats: proposal.caveats,
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/tilbud'));
  const openChat = () => safePush(`/chat/${proposal.conversationId}`);
  const toOffers = () => router.replace(isSender ? '/' : `/tilbud?oppdrag=${proposal.listingId}`);

  const accept = async () => {
    try {
      await respond.mutateAsync({ proposalId, event: 'ACCEPT', actor: 'RECIPIENT' });
      haptics.success();
      setSheet(null);
      setSuccess(true);
      return true;
    } catch (e) {
      // the database's own reason (a review owed, the oppdrag already taken …), not a generic error
      toast.error(serverMessage(e, nb.toast.genericError));
      return false;
    }
  };

  const decline = (reasons: string[]) => {
    setSheet(null);
    setPendingDecline(reasons);
    commitDecline.current = () => {
      declineTimer.current = undefined;
      respond.mutate(
        { proposalId, event: 'DECLINE', actor: 'RECIPIENT' },
        {
          onSuccess: () => {
            setPendingDecline(null);
            if (reasons.length) void apiClient.sendMessage(proposal.conversationId, `${reasons.join('. ')}.`).catch(() => undefined);
          },
          onError: () => {
            setPendingDecline(null);
            toast.error(nb.toast.genericError);
          },
        },
      );
    };
    declineTimer.current = setTimeout(() => commitDecline.current(), motion.durations.toastVisible + 400);
    toast.info(t.declinedToast, {
      icon: 'x',
      bottom: 112,
      action: {
        label: nb.tilbudDetalj.undo,
        onPress: () => {
          clearTimeout(declineTimer.current);
          declineTimer.current = undefined;
          setPendingDecline(null);
        },
      },
    });
  };

  const requestChange = (concerns: string[], message: string) => {
    const body = [nb.tilbudDetalj.changeConcerns(concerns.join(', ').toLowerCase()), message].filter(Boolean).join(' ');
    revise.mutate(
      { proposalId, patch: { message: body } },
      {
        onSuccess: () => {
          setSheet(null);
          toast.success(t.changeSentToast(first), { icon: 'send', bottom: 112 });
        },
        onError: () => toast.error(nb.toast.genericError),
      },
    );
  };

  const withdraw = async () => {
    try {
      await respond.mutateAsync({ proposalId, event: 'WITHDRAW', actor: 'PROPOSER' });
      setWithdrawOpen(false);
      toast.info(t.withdrawnToast, { icon: 'undo', bottom: 112 });
    } catch {
      toast.error(nb.toast.genericError);
    }
  };

  // status banner (`.note`)
  const banner: { tone: NoteTone; icon: IconKey; text: string } | null = onHold
    ? { tone: 'fill', icon: 'hourglass', text: t.banner.onHold }
    : expired && open
      ? { tone: 'fill', icon: 'hourglass', text: t.banner.expired }
      : status === 'REVISION_PENDING'
        ? { tone: 'warn', icon: 'edit', text: isSender ? t.banner.changeThem(first) : t.banner.changeMe(first) }
        : status === 'ACCEPTED'
          ? { tone: 'ok', icon: 'check', text: t.banner.accepted }
          : status === 'DECLINED'
            ? { tone: 'fill', icon: 'x', text: isSender ? t.banner.declinedThem(first) : t.banner.declinedMe(first) }
            : status === 'WITHDRAWN'
              ? { tone: 'fill', icon: 'undo', text: isSender ? t.banner.withdrawnMe : t.banner.withdrawnThem(first) }
              : null;

  // Historikk
  const steps: { title: string; sub?: string; icon: IconKey; on?: boolean }[] = [{ title: t.hist.sent, sub: stamp(proposal.createdAt), icon: 'send' }];
  if (proposal.seenAt) steps.push({ title: isSender ? t.hist.seenThem(first) : t.hist.seenMe, sub: stamp(proposal.seenAt), icon: 'eye' });
  if (status === 'SENT')
    steps.push({
      title: expired ? t.hist.expired : isSender ? t.hist.waitingThem : t.hist.waitingMe,
      sub: !expired && proposal.expiresAt ? t.validTo(shortDate(proposal.expiresAt)) : undefined,
      icon: 'hourglass',
      on: true,
    });
  if (status === 'REVISION_PENDING') steps.push({ title: t.hist.change, icon: 'edit', on: true });
  if (status === 'ACCEPTED') steps.push({ title: t.hist.accepted, sub: proposal.respondedAt ? stamp(proposal.respondedAt) : undefined, icon: 'check', on: true });
  if (status === 'DECLINED') steps.push({ title: t.hist.declined, sub: proposal.respondedAt ? dayMonth(proposal.respondedAt) : undefined, icon: 'x', on: true });
  if (status === 'WITHDRAWN') steps.push({ title: t.hist.withdrawn, sub: proposal.respondedAt ? dayMonth(proposal.respondedAt) : undefined, icon: 'undo', on: true });

  // which bar sits at the bottom (mirrors footAccepted / footClosed / footSender in the design)
  const footAccepted = !isSender && status === 'ACCEPTED';
  const footClosed = !canRespond && !footAccepted && (status === 'DECLINED' || status === 'WITHDRAWN' || (isSender && status === 'ACCEPTED') || (!isSender && (expired || onHold)));
  const footSender = isSender && !footClosed;
  const closed =
    status === 'DECLINED'
      ? { title: isSender ? t.closed.declinedThem(first) : t.closed.declinedMe, sub: t.closed.closedSub, cta: t.toOffers, go: toOffers }
      : status === 'WITHDRAWN'
        ? { title: isSender ? t.closed.withdrawnMe : t.closed.withdrawnThem, sub: t.closed.withdrawnSub, cta: t.toOffers, go: toOffers }
        : status === 'ACCEPTED'
          ? { title: t.closed.acceptedThem(first), sub: t.closed.acceptedSub, cta: t.seeAgreement, go: () => safePush(`/avtale/${proposalId}`) }
          : onHold
            ? { title: t.closed.onHold, sub: t.closed.onHoldSub, cta: t.toOffers, go: toOffers }
            : { title: t.closed.expired, sub: t.closed.expiredSub, cta: t.openChat, go: openChat };

  const ratingLine = [
    other?.rating?.count ? t.rating(other.rating.average.toFixed(1).replace('.', ','), other.rating.count) : null,
    other?.completedTasks ? t.jobs(other.completedTasks) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const otherPlace = other?.location.place || other?.location.municipality;
  const closeSheet = () => setSheet(null);
  const fromMenu = (go: () => void) => () => {
    setSheet(null);
    go();
  };

  return (
    <View style={styles.wrap}>
      <SubHeader
        title={isSender ? t.titleMine : t.titleFrom(first)}
        onBack={back}
        right={<IconButton icon="more" variant="ghost" accessibilityLabel={nb.tilbudDetalj.more} onPress={() => setSheet('menu')} />}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: sizes.spacerFoot + insets.bottom }} showsVerticalScrollIndicator={false} refreshControl={pullRefreshControl(pull)}>
        {/* price */}
        <View style={[styles.px, styles.mt4]} accessibilityLabel={t.kvPrice}>
          {listing ? (
            <Pressable accessibilityRole="link" onPress={() => safePush(`/oppdrag/${listing.id}`)} style={styles.job}>
              <Text style={text.more} numberOfLines={1}>
                {isSender && first ? t.jobAt(listing.title, first) : listing.title}
              </Text>
              <Icon name="right" size={16} color={colors.mute} />
            </Pressable>
          ) : null}
          <Text style={styles.price}>{formatPrice(proposal.price)}</Text>
          <Text style={[text.tSmall, styles.mt8]}>
            {[t.wholeJob, budgetValue != null ? (isSender && first ? t.budgetOf(first, kr(budgetValue)) : t.budget(kr(budgetValue))) : null].filter(Boolean).join(' · ')}
          </Text>
          <PaymentNote style={styles.mt14} />
        </View>

        {banner ? (
          <ScaleIn style={[styles.px, styles.mt18]}>
            <NoteBox tone={banner.tone} icon={banner.icon}>
              {banner.text}
            </NoteBox>
          </ScaleIn>
        ) : null}

        {/* the helper the owner picked didn't come: does my tilbud still stand today? */}
        {isSender && proposal.rescueFrom && listing && isOpenListing(listing.status) && open ? (
          <View style={[styles.px, styles.mt18]}>
            <StillAvailableCard proposal={proposal} ownerFirst={first} answerYes={answerYes} />
          </View>
        ) : null}
        {!isSender && proposal.availableTodayAt && canRespond ? (
          <ScaleIn style={[styles.px, styles.mt18]}>
            <Pill label={`${helperFirst} – ${nb.rescue.canToday.toLowerCase()}`} icon="check" tone="ok" size="lg" />
          </ScaleIn>
        ) : null}

        {/* the other party */}
        <View style={[styles.px, styles.mt26]}>
          <ListGroup>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t.profileAria(other?.displayName ?? '')}
              onPress={() => safePush(`/profil/${otherId}`)}
              style={({ pressed }) => [styles.li, pressed && styles.pressed]}
            >
              <Avatar initials={other?.initials ?? '·'} uri={other?.avatarUrl} seed={otherId} size={56} verified />
              <View style={styles.lb}>
                <Text style={styles.lt} numberOfLines={1}>
                  {other?.displayName ?? ' '}
                </Text>
                {ratingLine ? (
                  <View style={styles.meta}>
                    {other?.rating?.count ? <Icon name="star" size={13} color={colors.ink} filled /> : null}
                    <Text style={styles.lm}>{ratingLine}</Text>
                  </View>
                ) : null}
                <Text style={styles.lm}>{[t.vipps, otherPlace].filter(Boolean).join(' · ')}</Text>
                {other?.youthAge != null ? <Text style={styles.youth}>{nb.youth.marker(other.youthAge)}</Text> : null}
                {other && isNewHelper(other, new Date()) ? <Text style={styles.youth}>{nb.card.newHelper}</Text> : null}
              </View>
              <Icon name="right" size={18} color={colors.mute} />
            </Pressable>
          </ListGroup>
        </View>

        {/* message */}
        <View style={styles.mt30}>
          <View style={styles.sec}>
            <Text style={text.sectionTitle} accessibilityRole="header">
              {t.message}
            </Text>
            <Pressable accessibilityRole="link" onPress={openChat} style={styles.secLink}>
              <Text style={text.more}>{isSender ? t.openChat : t.ask}</Text>
              <Icon name="right" size={16} color={colors.mute} />
            </Pressable>
          </View>
          {proposal.message ? (
            <View style={[styles.px]}>
              <View style={[styles.card, shadow.sh1]}>
                <Text style={styles.msg}>{proposal.message}</Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* when and where */}
        <View style={styles.mt30}>
          <View style={styles.sec}>
            <Text style={text.sectionTitle} accessibilityRole="header">
              {t.whenWhere}
            </Text>
          </View>
          <View style={styles.px}>
            <ListGroup>
              {when ? <ListRow icon="cal" title={when} subtitle={expired ? t.expired : proposal.expiresAt ? t.validTo(shortDate(proposal.expiresAt)) : undefined} /> : null}
              {duration ? (
                <ListRow icon="clock" title={duration} subtitle={proposal.durationText ? (isSender ? t.estimateMine : t.estimateOf(helperFirst)) : undefined} />
              ) : null}
              {place ? <ListRow icon="pin" title={place} subtitle={t.addressInChat} /> : null}
              <ListRow icon="info" title={proposal.caveats || t.noCaveats} subtitle={t.caveats} />
            </ListGroup>
          </View>
        </View>
      </ScrollView>

      {/* bottom bars */}
      {canRespond ? (
        <ActionBar>
          <Button label={t.decline} variant="white" block={false} onPress={() => setSheet('avsla')} />
          <Button label={t.accept} block={false} onPress={() => setSheet('godta')} style={styles.flex} />
        </ActionBar>
      ) : footAccepted ? (
        <ActionBar>
          <Button label={t.chat} icon="msg" variant="white" block={false} onPress={openChat} accessibilityLabel={t.chatAria} />
          <Button label={t.seeAgreement} block={false} onPress={() => safePush(`/avtale/${proposalId}`)} style={styles.flex} />
        </ActionBar>
      ) : footClosed ? (
        <ActionBar title={closed.title} sub={closed.sub}>
          <Button label={closed.cta} block={false} onPress={closed.go} />
        </ActionBar>
      ) : footSender ? (
        <ActionBar>
          <Button label={t.withdraw} variant="dline" block={false} onPress={() => setWithdrawOpen(true)} />
          {listing ? <Button label={t.editOffer} block={false} onPress={() => setEditOpen(true)} style={styles.flex} /> : null}
        </ActionBar>
      ) : null}

      {isSender && listing && editOpen ? (
        <GiTilbudSheet
          key={`edit-${proposal.id}`}
          listing={listing}
          editing={proposal}
          visible={editOpen}
          onClose={() => setEditOpen(false)}
          onSent={() => void refetch()}
          onOpenChat={() => {
            setEditOpen(false);
            openChat();
          }}
        />
      ) : null}

      {!isSender ? (
        <>
          <GodtaSheet visible={sheet === 'godta'} onClose={closeSheet} first={helperFirst} summary={summary} onConfirm={accept} />
          <AvslaSheet visible={sheet === 'avsla'} onClose={closeSheet} first={helperFirst} onConfirm={decline} />
          <EndringSheet visible={sheet === 'endring'} onClose={closeSheet} first={helperFirst} onSend={requestChange} sending={revise.isPending} />
        </>
      ) : null}

      <Sheet visible={sheet === 'menu'} onClose={closeSheet}>
        <View style={styles.bleed}>
          <ListRow icon="msg" title={t.menuChat(first)} onPress={fromMenu(openChat)} />
          <View style={styles.line} />
          <ListRow icon="star" title={t.reviews} onPress={fromMenu(() => safePush(`/profil/${otherId}`))} />
          {!isSender && open && openOthers.length ? (
            <>
              <View style={styles.line} />
              <ListRow icon="chart" title={t.compare} onPress={fromMenu(() => safePush(`/tilbud/sammenlign/${proposal.listingId}`))} />
            </>
          ) : null}
          {canRespond ? (
            <>
              <View style={styles.line} />
              <ListRow icon="edit" title={t.requestChange} onPress={() => setSheet('endring')} />
            </>
          ) : null}
          <View style={styles.line} />
          <ListRow icon="clock" title={t.history} onPress={() => setSheet('hist')} />
          <View style={styles.line} />
          <ListRow icon="flag" title={t.report} danger chevron={false} onPress={fromMenu(() => safePush(`/rapporter?tilbud=${proposalId}&profil=${otherId}`))} />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'hist'} onClose={closeSheet} title={t.history} hideClose>
        <View style={styles.steps}>
          {steps.map((s, i) => (
            <View key={`${s.title}-${i}`} style={styles.step}>
              <View style={[styles.dot, s.on && styles.dotOn]}>
                <Icon name={s.icon} size={13} color={s.on ? colors.white : colors.ink} />
              </View>
              <View style={styles.flex}>
                <Text style={[text.title, styles.f15]}>{s.title}</Text>
                {s.sub ? <Text style={text.cap}>{s.sub}</Text> : null}
              </View>
            </View>
          ))}
        </View>
        <Button label={t.close} variant="fill" onPress={closeSheet} style={styles.mt24} />
      </Sheet>

      <Dialog
        visible={withdrawOpen}
        onClose={() => !respond.isPending && setWithdrawOpen(false)}
        title={t.withdrawTitle}
        body={t.withdrawBody(first)}
        confirmLabel={respond.isPending ? t.withdrawing : t.withdraw}
        confirmVariant="danger"
        cancelLabel={t.cancel}
        onConfirm={withdraw}
        loading={respond.isPending}
      />

      {success ? (
        <AcceptedOverlay
          meInitials={me.initials}
          meAvatar={me.avatarUrl}
          them={{ initials: helper?.initials ?? '·', avatarUrl: helper?.avatarUrl, id: proposal.fromProfileId }}
          summary={summary}
          onClose={() => setSuccess(false)}
          onAgreement={() => router.replace(`/avtale/${proposalId}`)}
          onChat={openChat}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  f15: { fontSize: 15 },
  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  mt14: { marginTop: 14 },
  mt18: { marginTop: 18 },
  mt24: { marginTop: 24 },
  mt26: { marginTop: 26 },
  mt30: { marginTop: 30 },
  job: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32, alignSelf: 'flex-start' },
  price: { fontFamily: fonts.display, fontSize: 44, lineHeight: 46, letterSpacing: -1.54, color: colors.ink, marginTop: 6 },
  li: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, backgroundColor: colors.white },
  pressed: { backgroundColor: colors.fill },
  lb: { flex: 1, minWidth: 0, gap: 4 },
  lt: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20.8, letterSpacing: -0.16, color: colors.ink },
  lm: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18.9, color: colors.mute },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  youth: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 17, color: colors.ink },
  sec: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: screenPadding, marginBottom: 12 },
  secLink: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: sizes.minTouch, marginVertical: -14 },
  card: { backgroundColor: colors.white, borderRadius: radius.card, padding: 18 },
  msg: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 23.25, color: colors.ink },
  bleed: { marginHorizontal: -18 },
  line: { height: 1, backgroundColor: colors.line2 },
  steps: { gap: 18 },
  step: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  dot: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: colors.ink },
});

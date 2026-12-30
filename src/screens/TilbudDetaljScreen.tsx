import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import type { ProposalStatus } from '@/domain/types';
import { formatPrice, formatProposalPrice } from '@/domain/price';
import { isOpenListing, isTakenListing } from '@/domain/editing';
import { categoryArtId } from '@/domain/categories';
import { budgetKr as listingBudgetKr, isNewHelper } from '@/domain/newHelper';
import { serverMessage } from '@/lib/errors';
import { StillAvailableCard } from '@/components/rescue/StillAvailableCard';
import nb from '@/i18n/nb';
import { GiTilbudSheet } from '@/components/GiTilbudSheet';
import { apiClient } from '@/api/client';
import { useListing, useProfile, useProposal, useProposalsForListing, useRespondToProposal, useReviseProposal } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { shortDate } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast, useToastOffset } from '@/lib/toast';
import { colors, motion, radius, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import { AvslaSheet, EndringSheet, GodtaSheet } from '@/components/TilbudSheets';
import { BAR_SPACE, BottomBar, Facts, Row, Sec, dayAt, dayStamp, firstName, ratingText, type Fact } from '@/components/avtale/Xa';
import {
  Avatar,
  Button,
  Dialog,
  Icon,
  IconButton,
  OptionRow,
  PaymentNote,
  Pill,
  type PillTone,
  ScaleIn,
  Sheet,
  SubHeader,
  type IconName,
  pullRefreshControl,
  usePullRefresh,
} from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

const kr = (n: number) => formatPrice({ amountMinor: n * 100, currency: 'NOK' });

type SheetKind = 'godta' | 'avsla' | 'endring' | 'menu' | 'hist' | null;

/**
 * Tilbud (design/final-2027/source/Ny-TilbudDetaljer.html) – the recipient's view, and the sender's own tilbud.
 * Status pill, the price, the helper card, the message, «Når og hvor» facts, Forbehold and Historikk.
 * `answerYes`: «Ja, jeg kan i dag» tapped on the «Oppdraget er ledig igjen» push (0074).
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
  const respond = useRespondToProposal(proposal?.conversationId ?? '');
  const revise = useReviseProposal();
  const qc = useQueryClient();
  useToastOffset(BAR_SPACE);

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
  // a change asked in this visit shows at once («Endring forespurt»), before the server says so
  const [askedChange, setAskedChange] = useState<string | null>(null);
  // A decline is held for the toast's "Angre" window before it is sent (DECLINED is final).
  const [pendingDecline, setPendingDecline] = useState<string | null | undefined>(undefined);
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

  const t = nb.xa.td;
  const declining = pendingDecline !== undefined;
  const status: ProposalStatus = declining ? 'DECLINED' : proposal.status;
  const first = firstName(other?.displayName);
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
  const changeAsked = status === 'REVISION_PENDING' || (!!askedChange && open);
  const price = formatProposalPrice(proposal);
  const when = proposal.scheduledAt ? dayAt(proposal.scheduledAt) : proposal.scheduledText;

  const back = () => (router.canGoBack() ? router.back() : router.replace(isSender ? '/tilbud-sendt' : `/tilbud?oppdrag=${proposal.listingId}`));
  const openChat = () => safePush(`/chat/${proposal.conversationId}`);
  const toOffers = () => router.replace(isSender ? '/tilbud-sendt' : `/tilbud?oppdrag=${proposal.listingId}`);
  const toAgreement = () => router.replace(`/avtale/${proposalId}`);

  const accept = async () => {
    try {
      await respond.mutateAsync({ proposalId, event: 'ACCEPT', actor: 'RECIPIENT' });
      haptics.success();
      return true;
    } catch (e) {
      // the database's own reason (a review owed, the oppdrag already taken …), not a generic error
      toast.error(serverMessage(e, nb.toast.genericError));
      return false;
    }
  };

  const decline = (reason: string | null) => {
    setSheet(null);
    setPendingDecline(reason);
    commitDecline.current = () => {
      declineTimer.current = undefined;
      respond.mutate(
        { proposalId, event: 'DECLINE', actor: 'RECIPIENT' },
        {
          onSuccess: () => {
            setPendingDecline(undefined);
            // the reason is optional and only reaches the helper as a chat message
            if (reason) void apiClient.sendMessage(proposal.conversationId, `${reason}.`).catch(() => undefined);
          },
          onError: () => {
            setPendingDecline(undefined);
            toast.error(nb.toast.genericError);
          },
        },
      );
    };
    declineTimer.current = setTimeout(() => commitDecline.current(), motion.durations.toastVisible + 400);
    toast.info(t.declinedToast(first), {
      icon: 'check',
      action: {
        label: nb.tilbudDetalj.undo,
        onPress: () => {
          clearTimeout(declineTimer.current);
          declineTimer.current = undefined;
          setPendingDecline(undefined);
        },
      },
    });
  };

  const requestChange = (concerns: string[], message: string) => {
    const body = [concerns.length ? nb.tilbudDetalj.changeConcerns(concerns.join(', ').toLowerCase()) : null, message].filter(Boolean).join(' ');
    revise.mutate(
      { proposalId, patch: { message: body } },
      {
        onSuccess: () => {
          setSheet(null);
          setAskedChange(new Date().toISOString());
          toast.success(t.chgToast(first), { icon: 'check' });
        },
        onError: () => toast.error(nb.toast.genericError),
      },
    );
  };

  const withdraw = async () => {
    try {
      await respond.mutateAsync({ proposalId, event: 'WITHDRAW', actor: 'PROPOSER' });
      setWithdrawOpen(false);
      toast.info(nb.tb27.td.withdrawnToast, { icon: 'undo' });
    } catch {
      toast.error(nb.toast.genericError);
    }
  };

  // status pill (`ST` in the design: wait lime, acc green, dec sand, chg warn)
  const pill: { tone: PillTone; icon: IconName; label: string } =
    status === 'ACCEPTED'
      ? { tone: 'green', icon: 'check', label: t.status.acc }
      : status === 'DECLINED'
        ? { tone: 'sand', icon: 'x', label: isSender ? t.status.decThem(first) : t.status.dec }
        : status === 'WITHDRAWN'
          ? { tone: 'sand', icon: 'undo', label: isSender ? t.status.wdMe : t.status.wdThem(first) }
          : onHold
            ? { tone: 'sand', icon: 'hourglass', label: t.status.onHold }
            : expired
              ? { tone: 'sand', icon: 'hourglass', label: t.status.expired }
              : changeAsked
                ? { tone: 'warn', icon: 'edit', label: t.status.chg }
                : { tone: 'lime', icon: 'hourglass', label: isSender ? t.status.waitThem(first) : t.status.wait };

  // Historikk – the sender, the first opening, then what happened last
  const now = new Date();
  const hist: { icon: IconName; title: string; when?: string }[] = [
    { icon: 'send', title: isSender ? t.hist.sentMe : t.hist.sent(first), when: dayStamp(proposal.createdAt, now) },
  ];
  if (proposal.seenAt) hist.push({ icon: 'eye', title: isSender ? t.hist.seenThem(first) : t.hist.seenMe, when: dayStamp(proposal.seenAt, now) });
  const at = proposal.respondedAt ? dayStamp(proposal.respondedAt, now) : undefined;
  if (changeAsked) hist.push({ icon: 'edit', title: isSender ? t.hist.chgThem(first) : t.hist.chg, when: askedChange ? nb.xa.justNow : undefined });
  if (status === 'ACCEPTED') hist.push({ icon: 'check', title: isSender ? t.hist.accThem(first) : t.hist.acc, when: at });
  if (status === 'DECLINED') hist.push({ icon: 'x', title: isSender ? t.hist.decThem(first) : t.hist.dec, when: declining ? nb.xa.justNow : at });
  if (status === 'WITHDRAWN') hist.push({ icon: 'undo', title: t.hist.wd, when: at });
  if (open && expired) hist.push({ icon: 'hourglass', title: t.hist.expired, when: proposal.expiresAt ? dayStamp(proposal.expiresAt, now) : undefined });
  const histSub = t.histSub(
    dayStamp(proposal.createdAt, now, true),
    proposal.seenAt ? (isSender ? t.seenBy(first) : t.seenByYou) : null,
  );

  const facts: Fact[] = [];
  if (when)
    facts.push({
      icon: 'cal',
      title: when,
      sub: expired ? t.expiredSub : proposal.expiresAt ? t.validTo(shortDate(proposal.expiresAt).toLowerCase()) : undefined,
    });
  if (duration) facts.push({ icon: 'clock', title: duration, sub: proposal.durationText ? (isSender ? nb.xa.estimateMine : nb.xa.estimateOf(first)) : undefined });
  if (place) facts.push({ icon: 'mappin', title: place, sub: t.addressInChat });

  const ratingLine = [
    other?.rating?.count ? t.whoRating(ratingText(other.rating.average), other.rating.count) : null,
    other?.completedTasks ? t.jobs(other.completedTasks) : null,
    other && isNewHelper(other, now) ? t.newHere : null,
    other?.youthAge != null ? nb.youth.marker(other.youthAge) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const otherPlace = other?.location.place || other?.location.municipality;
  const budgetLine = [
    t.wholeJob,
    budgetValue != null ? (isSender ? t.budgetOf(first, `ca. ${kr(budgetValue)}`) : t.budgetMine(`ca. ${kr(budgetValue)}`)) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const closeSheet = () => setSheet(null);
  const fromMenu = (go: () => void) => () => {
    setSheet(null);
    go();
  };

  // which bar sits at the bottom (waiting / accepted / closed in the design; the sender keeps Trekk + Endre)
  const barAccepted = !isSender && status === 'ACCEPTED';
  const barSender = isSender && open;
  const barClosed = !canRespond && !barAccepted && !barSender;

  return (
    <View style={styles.wrap}>
      <SubHeader
        title={isSender ? nb.tb27.td.titleMine : nb.tb27.td.titleFrom(first)}
        onBack={back}
        right={<IconButton icon="more" variant="flat" accessibilityLabel={nb.xa.more} onPress={() => setSheet('menu')} />}
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: BAR_SPACE + insets.bottom }}
        showsVerticalScrollIndicator={false}
        refreshControl={pullRefreshControl(pull)}
      >
        {/* `.td-hero` */}
        <View style={styles.hero}>
          <ScaleIn key={pill.label} style={styles.start}>
            <Pill label={pill.label} tone={pill.tone} icon={pill.icon} testID="td-status" />
          </ScaleIn>
          <Text style={[text.xaPrice, styles.mt12]} {...HEADING_2}>{price}</Text>
          <Text style={[text.xaHeroSmall, styles.mt8]}>{budgetLine}</Text>
          {listing ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={isSender && first ? nb.tb27.td.jobAt(listing.title, first) : listing.title}
              onPress={() => safePush(`/oppdrag/${listing.id}`)}
              style={styles.job}
              hitSlop={6}
            >
              <Icon name={categoryArtId(listing.category.slug)} size={18} color={colors.ink} />
              <Text style={[text.xaJob, styles.shrink]} numberOfLines={1}>
                {isSender && first ? nb.tb27.td.jobAt(listing.title, first) : listing.title}
              </Text>
              <Icon name="right" size={14} color={colors.mute} />
            </Pressable>
          ) : null}
        </View>

        {/* the helper the owner picked didn't come: does my tilbud still stand today? */}
        {isSender && proposal.rescueFrom && listing && isOpenListing(listing.status) && open ? (
          <View style={styles.mx}>
            <StillAvailableCard proposal={proposal} ownerFirst={first} answerYes={answerYes} />
          </View>
        ) : null}
        {!isSender && proposal.availableTodayAt && canRespond ? (
          <ScaleIn style={[styles.mx, styles.start]}>
            <Pill label={`${first} – ${nb.rescue.canToday.toLowerCase()}`} icon="check" tone="green" size="lg" />
          </ScaleIn>
        ) : null}

        {/* `.td-who` */}
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={nb.tb27.td.profileAria(other?.displayName ?? '')}
          onPress={() => safePush(`/profil/${otherId}`)}
          style={({ pressed }) => [styles.who, pressed && styles.dim]}
          testID="td-who"
        >
          <Avatar initials={other?.initials ?? '·'} uri={other?.avatarUrl} seed={otherId} size={56} />
          <View style={styles.flex}>
            <Text style={text.xaWhoB} numberOfLines={1}>
              {other?.displayName ?? ' '}
            </Text>
            {ratingLine ? <Text style={[text.xaWhoSmall, styles.mt3]}>{ratingLine}</Text> : null}
            <View style={[styles.vipps, styles.mt3]}>
              <Icon name="verified" size={13} color={colors.ok} />
              <Text style={[text.xaWhoSmall, styles.shrink]}>{[nb.xa.vipps, otherPlace].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
          <Icon name="right" size={18} color={colors.mute} />
        </Pressable>

        {/* `.td-msg` – a chat bubble from them */}
        {proposal.message ? (
          <View style={styles.msg}>
            <Text style={text.xaMsg}>{proposal.message}</Text>
          </View>
        ) : null}
        <View style={styles.acts}>
          <Button label={t.message} icon="msg" variant="fill" size="sm" block={false} onPress={openChat} />
          {!isSender ? <Button label={t.ask} icon="comment" variant="fill" size="sm" block={false} onPress={openChat} /> : null}
        </View>

        <View style={styles.px}>
          <Facts items={facts} style={styles.mt10} />
          {proposal.caveats ? (
            <Sec title={t.caveats}>
              <Text style={text.odPara}>{proposal.caveats}</Text>
            </Sec>
          ) : null}
          <Sec line={false}>
            <Row icon="clock" title={t.history} sub={histSub} onPress={() => setSheet('hist')} line={false} padded={false} testID="td-hist" />
          </Sec>
        </View>
        <PaymentNote divider />
      </ScrollView>

      {/* bottom bars */}
      {canRespond ? (
        <BottomBar>
          <Button label={t.decline} variant="outline" block={false} onPress={() => setSheet('avsla')} style={styles.flex} />
          <Button label={t.accept} block={false} onPress={() => setSheet('godta')} style={styles.flex2} />
        </BottomBar>
      ) : barAccepted ? (
        <BottomBar>
          <Button label={nb.xa.openChat} variant="outline" block={false} onPress={openChat} style={styles.flex} />
          <Button label={nb.xa.seeAgreement} block={false} onPress={() => safePush(`/avtale/${proposalId}`)} style={styles.flex} />
        </BottomBar>
      ) : barSender ? (
        <BottomBar>
          <Button label={t.withdraw} variant="dline" block={false} onPress={() => setWithdrawOpen(true)} style={styles.flex} />
          {listing ? <Button label={t.editOffer} block={false} onPress={() => setEditOpen(true)} style={styles.flex2} /> : null}
        </BottomBar>
      ) : barClosed ? (
        <BottomBar>
          {isSender && status === 'ACCEPTED' ? (
            <Button label={nb.xa.seeAgreement} block={false} onPress={() => safePush(`/avtale/${proposalId}`)} style={styles.flex} />
          ) : (
            <Button label={t.toOffers} variant="outline" block={false} onPress={toOffers} style={styles.flex} />
          )}
        </BottomBar>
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
          <GodtaSheet
            visible={sheet === 'godta'}
            onClose={closeSheet}
            first={first}
            context={{
              line: nb.xa.td.godtaCtx(price, proposal.scheduledAt ? dayAt(proposal.scheduledAt, true) : (proposal.scheduledText ?? '')),
              sub: t.godtaCtxSub(listing?.title ?? '', other?.displayName ?? ''),
              helper: { id: otherId, initials: other?.initials ?? '·', avatarUrl: other?.avatarUrl },
            }}
            onConfirm={accept}
            onChat={() => {
              setSheet(null);
              openChat();
            }}
            onAgreement={toAgreement}
          />
          <AvslaSheet visible={sheet === 'avsla'} onClose={closeSheet} first={first} onConfirm={decline} />
          <EndringSheet visible={sheet === 'endring'} onClose={closeSheet} first={first} onSend={requestChange} sending={revise.isPending} />
        </>
      ) : null}

      <Sheet visible={sheet === 'menu'} onClose={closeSheet} kind="menu" testID="td-menu">
        {canRespond ? <OptionRow icon="edit" title={t.menuChange} sub={t.menuChangeSub} onPress={() => setSheet('endring')} /> : null}
        {!isSender && open && openOthers.length ? (
          <OptionRow icon="checks" title={t.menuCompare} onPress={fromMenu(() => safePush(`/tilbud/sammenlign/${proposal.listingId}`))} />
        ) : null}
        {isSender ? <OptionRow icon="msg" title={t.menuChat(first)} onPress={fromMenu(openChat)} /> : null}
        <OptionRow icon="user" title={t.menuProfile(first)} onPress={fromMenu(() => safePush(`/profil/${otherId}`))} />
        <OptionRow
          icon="flag"
          title={t.menuReport}
          danger
          last
          onPress={fromMenu(() => safePush(`/rapporter?tilbud=${proposalId}&profil=${otherId}`))}
        />
      </Sheet>

      <Sheet visible={sheet === 'hist'} onClose={closeSheet} title={t.history} testID="td-hist-sheet">
        <View style={styles.hist}>
          {hist.map((h, i) => (
            <View key={`${h.title}-${i}`} style={styles.histRow}>
              <Icon name={h.icon} size={18} color={colors.mute} />
              <View style={styles.flex}>
                <Text style={text.xaHist}>{h.title}</Text>
                {h.when ? <Text style={[text.xaHistSmall, styles.mt2]}>{h.when}</Text> : null}
              </View>
            </View>
          ))}
        </View>
      </Sheet>

      <Dialog
        visible={withdrawOpen}
        onClose={() => !respond.isPending && setWithdrawOpen(false)}
        title={nb.tb27.td.withdrawTitle}
        body={nb.tb27.td.withdrawBody(first)}
        confirmLabel={respond.isPending ? nb.tb27.td.withdrawing : t.withdraw}
        confirmVariant="danger"
        cancelLabel={nb.tb27.td.cancel}
        onConfirm={withdraw}
        loading={respond.isPending}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.white },
  flex: { flex: 1, minWidth: 0 },
  flex2: { flex: 2, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  start: { alignSelf: 'flex-start' },
  dim: { opacity: 0.7 },
  px: { paddingHorizontal: 20 },
  mx: { marginHorizontal: 20, marginTop: 16 },
  mt2: { marginTop: 2 },
  mt3: { marginTop: 3 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  // `.td-hero`: padding 6 20 0; `.job` gap 8, margin-top 6
  hero: { paddingTop: 6, paddingHorizontal: 20 },
  job: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, minHeight: 32, alignSelf: 'flex-start', maxWidth: '100%' },
  // `.td-who`: gap 14, margin 20 20 0, padding 16, radius 20, #E3E3E7 ring
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 20,
    marginHorizontal: 20,
    padding: 16,
    borderRadius: radius.l,
    borderWidth: 1,
    borderColor: colors.ringCard,
  },
  vipps: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  // `.td-msg`: margin 14 20 0, padding 14 16, radius 6 20 20 20, line2
  msg: {
    marginTop: 14,
    marginHorizontal: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: radius.l,
    borderTopLeftRadius: radius.xaMsgTail,
    backgroundColor: colors.line2,
  },
  // `.td-acts`: gap 8, margin 12 20 0
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12, marginHorizontal: 20 },
  // `.td-hist`: gap 14, margin-top 6; a row gap 12
  hist: { gap: 14, marginTop: 6 },
  histRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
});

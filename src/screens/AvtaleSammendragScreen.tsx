import { categoryArtId } from '@/domain/categories';
import { WeatherNote } from '@/components/WeatherNote';
import { useEffect, useRef, useState } from 'react';
import { serverMessage } from '@/lib/errors';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import { formatPrice } from '@/domain/price';
import {
  useAgreementByProposal,
  useAgreementTimeProposal,
  useAgreementVisits,
  useCancelAgreement,
  useConfirmAttendance,
  useEndAgreementRepeat,
  useMarkAgreementVisit,
  useProposalsForListing,
  useConversation,
  useListing,
  useProfile,
  useProposal,
  useProposeAgreementTime,
  useRequestHelpAgain,
  useRespondAgreementTime,
} from '@/api/queries';
import { TimeSheet } from '@/components/chat/ChatSheets';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { dayMonth, dayMonthYear, formatTime, longDate, monthYear, weekdayLong } from '@/lib/datetime';
import {
  addAgreementToCalendar,
  daysUntil,
  deviceCalendarSupported,
  agreedDate,
  parseDurationHours,
  removeCalendarEvent,
} from '@/lib/deviceCalendar';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { useTrustedContacts } from '@/lib/trustedContacts';
import { colors, fonts, screenPadding, shadow, sizes, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import { AttendanceCard, showAttendance } from '@/components/rescue/AttendanceCard';
import { NoShowSheet } from '@/components/rescue/NoShowSheet';
import { NoShowEntryCard } from '@/components/rescue/NoShowEntryCard';
import { SafetyTip } from '@/components/SafetyTip';
import { RescuePanel } from '@/components/rescue/RescuePanel';
import { attendanceOf, canReportNoShow } from '@/domain/noShow';
import { currentVisit, isRepeating, nextVisit } from '@/domain/repeat';
import { RepeatSheet } from '@/components/avtale/RepeatCard';
import { BeforeAfterCard } from '@/components/avtale/BeforeAfterCard';
import { agreementPdfHtml } from '@/lib/agreementPdf';
import { sharePdf } from '@/lib/pdf';
import { isOpenListing } from '@/domain/editing';
import {
  ActionBar,
  Avatar,
  Button,
  Checkbox,
  Chip,
  Dialog,
  Field,
  Icon,
  IconButton,
  Input,
  ListGroup,
  ListRow,
  OptionCard,
  PaymentNote,
  Screen,
  Sheet,
  Skeleton,
  StatusTag,
  SubHeader,
  TextLink,
  Tile,
  type IconName,
  pullRefreshControl,
  usePullRefresh,
} from '@/components/ui';

type SheetKind = 'more' | 'safe' | 'time' | 'repeat' | 'again' | null;

/**
 * Avtale (design/2027/screens/Avtale.dc.html): a calm confirmation, one summary card,
 * three quick actions and «Åpne chat». Everything else sits in the «Mer» sheet.
 *
 * `answerYes`: «Jeg kommer» tapped on the push (PushBridge) – confirm straight away.
 * `afterJob`: opened from «Alt i orden etter jobben?» (0087).
 */
export function AvtaleSammendragScreen({ proposalId, answerYes, afterJob }: { proposalId: string; answerYes?: boolean; afterJob?: boolean }) {
  const t = nb.tb27.ag;
  const pull = usePullRefresh();
  const router = useRouter();
  const me = useCurrentUser();
  const { data: proposal, isLoading, isError, refetch } = useProposal(proposalId);
  const { data: agreement } = useAgreementByProposal(proposalId);
  const { data: listing } = useListing(proposal?.listingId ?? '');
  // a closed oppdrag may no longer load: the chat keeps its title, so the avtale always says what the job is
  const { data: conv } = useConversation(proposal?.conversationId ?? '');
  const jobTitle = listing?.title ?? conv?.listing.title ?? '';
  const helperId = proposal?.fromProfileId ?? '';
  const clientId = proposal?.toProfileId ?? '';
  const { data: helper } = useProfile(helperId);
  const { data: client } = useProfile(clientId);
  const cancel = useCancelAgreement(proposalId, proposal?.conversationId ?? '');
  const confirmAttendance = useConfirmAttendance(proposalId);
  const offers = useProposalsForListing(proposal?.listingId ?? '');
  const visits = useAgreementVisits(proposalId, !!agreement?.repeatEveryDays);
  const markVisit = useMarkAgreementVisit(proposalId);
  const endRepeat = useEndAgreementRepeat(proposalId);
  const { contacts } = useTrustedContacts();
  const [noShowOpen, setNoShowOpen] = useState(false);
  // captured once: render stays pure, and minutes don't matter for «within 24 hours»
  const [openedAt] = useState(() => Date.now());
  // «Jeg kommer» from the push: once, and only for the helper of an open avtale
  const answered = useRef(false);
  useEffect(() => {
    if (!answerYes || answered.current || !proposal || !agreement || agreement.cancelledAt) return;
    if (proposal.fromProfileId !== me.id || attendanceOf(agreement) !== 'none') return;
    answered.current = true;
    confirmAttendance.mutate(undefined, {
      onSuccess: () => toast.success(nb.rescue.confirmed, { icon: 'check', bottom: 150 }),
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: 150 }),
    });
  }, [answerYes, proposal, agreement, me.id, confirmAttendance]);
  const { data: timeProposal } = useAgreementTimeProposal(proposalId);
  const proposeTime = useProposeAgreementTime(proposalId, proposal?.conversationId ?? '');
  const respondTime = useRespondAgreementTime(proposalId, proposal?.conversationId ?? '');
  const helpAgain = useRequestHelpAgain(proposalId);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [againWhen, setAgainWhen] = useState('');
  const [againNote, setAgainNote] = useState('');
  // trusted contacts picked in «Del med trygg kontakt»; null = the first one, as the design starts
  const [picked, setPicked] = useState<string[] | null>(null);

  const [dialog, setDialog] = useState<'cancel' | 'end' | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [eventId, setEventId] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  if (!proposal) {
    if (isLoading) return <AvtaleSkeleton />;
    return <FallbackScreen status={isError ? 'error' : 'empty'} onRetry={() => refetch()} title={t.title} />;
  }

  const cancelled = proposal.status === 'CANCELLED' || !!agreement?.cancelledAt;
  const iAmHelper = me.id === helperId;
  const other = iAmHelper ? client : helper;
  const first = (other?.displayName ?? '').split(' ')[0];
  const price = agreement?.price ?? proposal.price;
  const when = agreement?.scheduledText ?? proposal.scheduledText;
  const duration = agreement?.durationText ?? proposal.durationText ?? listing?.task?.durationText;
  const description = agreement?.description || listing?.task?.description || '';
  const caveats = agreement?.caveats ?? proposal.caveats;
  const place = listing?.location.place || listing?.location.municipality;
  const repeating = isRepeating(agreement);
  const start = (repeating ? nextVisit(agreement, openedAt) : null) ?? agreedDate({ scheduledAt: agreement?.scheduledAt ?? proposal.scheduledAt, scheduledText: when });
  const days = start ? daysUntil(start) : null;
  const soon = days == null || days < 0 ? null : days === 0 ? t.today : days === 1 ? t.tomorrow : t.inDays(days);
  const agreedAt = agreement?.agreedAt ?? proposal.createdAt;

  const ls = listing?.status;
  const finished = ls === 'COMPLETED' || ls === 'REVIEWED';
  // the time can be moved until the job is done
  const canMoveTime = !cancelled && !finished && ls !== 'COMPLETION_SENT';
  const pendingTime = canMoveTime && timeProposal?.status === 'PENDING' ? timeProposal : null;
  const errorText = (e: unknown) => serverMessage(e, nb.toast.genericError);
  // the job day: owner can call in «Hjelperen kom ikke»; after a cancel the rescue panel helps on
  const canNoShow = canReportNoShow(proposal, agreement, me.id, finished || ls === 'COMPLETION_SENT');
  const offerPost = listing?.type === 'SERVICE_OFFER';
  // on a «Tilbyr hjelp» post the other tilbud are the helper's own, to other people (0076)
  const otherOffers = offerPost ? 0 : (offers.data ?? []).filter((p) => p.id !== proposalId && (p.status === 'SENT' || p.status === 'REVISION_PENDING')).length;
  const showRescue = cancelled && !iAmHelper && !!listing && !offerPost && isOpenListing(listing.status);
  const showDay = !cancelled && !finished && !!agreement && showAttendance(agreement);
  // the helper cancelling within 24 hours of the job counts half (0074)
  const lateCancel = iAmHelper && !!start && start.getTime() - openedAt < 24 * 60 * 60 * 1000;

  // «Fast avtale» (0101): offered, active or ended by one of them / the season
  const repeatEnded = !cancelled && !finished && !!agreement?.repeatEveryDays && !!agreement.repeatEndedAt;
  const everyShort = nb.fast.everyShort[agreement?.repeatEveryDays ?? 7];
  const untilText = agreement?.repeatUntil ? t.until(monthYear(`${agreement.repeatUntil}T12:00:00`).split(' ')[0]) : t.noEnd;
  const canRepeat = !cancelled && !finished && ls !== 'COMPLETION_SENT' && !!agreement?.scheduledAt && !agreement.repeatEveryDays;
  const visit = repeating ? currentVisit(agreement, openedAt) : null;
  const visitDone = !!visit && (visits.data ?? []).some((v) => Math.abs(Date.parse(v) - visit.getTime()) < 60_000);

  const scheduledIso = agreement?.scheduledAt ?? proposal.scheduledAt;
  const whenLong = start ? `${weekdayLong(start.toISOString())} kl. ${formatTime(start.toISOString())}` : (when ?? '');
  const whenSoon = whenLong && soon ? t.whenSoon(whenLong, soon) : whenLong;
  const doneDate = scheduledIso ? dayMonth(scheduledIso) : dayMonth(agreedAt);
  const subline = cancelled
    ? t.toldFirst(first)
    : finished
      ? iAmHelper
        ? t.youHelped(first, doneDate)
        : t.helpedYou(first, doneDate)
      : repeating
        ? t.repeating(everyShort)
        : iAmHelper
          ? t.youHelp(first, whenSoon)
          : t.helpsYou(first, whenSoon);
  const cancelledAt = agreement?.cancelledAt ?? agreedAt;

  const sendTime = (whenText: string, iso: string) => {
    proposeTime.mutate(
      { scheduledAt: iso, scheduledText: whenText },
      {
        onSuccess: () => {
          haptics.success();
          setSheet(null);
          toast.success(t.timeSent, { icon: 'cal', bottom: 150 });
        },
        onError: (e) => toast.error(errorText(e), { bottom: 150 }),
      },
    );
  };
  const answerTime = (answer: 'ACCEPT' | 'DECLINE' | 'WITHDRAW') => {
    if (!pendingTime || respondTime.isPending) return;
    respondTime.mutate(
      { id: pendingTime.id, answer },
      {
        onSuccess: (r) => {
          if (answer === 'ACCEPT') haptics.success();
          if (answer === 'ACCEPT') toast.success(nb.avtaleSum.timeAccepted(r.scheduledText), { icon: 'cal', bottom: 150 });
          else toast.info(answer === 'DECLINE' ? nb.avtaleSum.timeDeclined : nb.avtaleSum.timeWithdrawn, { icon: 'x', bottom: 150 });
        },
        onError: (e) => toast.error(errorText(e), { bottom: 150 }),
      },
    );
  };
  const sendAgain = () => {
    if (helpAgain.isPending) return;
    helpAgain.mutate(
      { when: againWhen.trim() || undefined, note: againNote.trim() || undefined },
      {
        onSuccess: (newId) => {
          haptics.success();
          setSheet(null);
          setAgainWhen('');
          setAgainNote('');
          toast.success(t.againSent(first), { icon: 'send', bottom: 150 });
          safePush(`/oppdrag/${newId}`);
        },
        onError: (e) => toast.error(errorText(e), { bottom: 150 }),
      },
    );
  };

  const toggleCalendar = async () => {
    if (eventId) {
      await removeCalendarEvent(eventId);
      setEventId(null);
      toast.info(nb.avtaleSum.calRemoved, { icon: 'x', bottom: 150 });
      return;
    }
    if (!start) return;
    const res = await addAgreementToCalendar({
      title: jobTitle || t.title,
      start,
      hours: parseDurationHours(duration),
      location: place,
      notes: `${t.price}: ${formatPrice(price)}\n${nb.giTilbud.payNote}`,
    });
    if (res.ok) {
      setEventId(res.eventId);
      toast.success(nb.avtaleSum.calToast(when ?? ''), {
        icon: 'cal',
        bottom: 150,
        action: {
          label: nb.avtaleSum.undo,
          onPress: () => {
            void removeCalendarEvent(res.eventId);
            setEventId(null);
          },
        },
      });
    } else {
      toast.error(res.reason === 'denied' ? nb.avtaleSum.calDenied : nb.avtaleSum.calFailed, { bottom: 150 });
    }
  };

  const confirmCancel = async () => {
    try {
      await cancel.mutateAsync(reason ?? undefined);
      haptics.warning();
      setDialog(null);
      toast.info(nb.avtaleSum.cancelledToast(first), { icon: 'ban', bottom: 150 });
    } catch {
      toast.error(nb.toast.genericError);
    }
  };
  const confirmEnd = () => {
    endRepeat.mutate(undefined, {
      onSuccess: () => {
        haptics.warning();
        setDialog(null);
        toast.info(nb.fast.endedToast, { icon: 'repeat', bottom: 150 });
      },
      onError: (e) => toast.error(errorText(e), { bottom: 150 }),
    });
  };
  const doMarkVisit = () => {
    if (!visit || markVisit.isPending) return;
    markVisit.mutate(visit.toISOString(), {
      onSuccess: () => {
        haptics.success();
        toast.success(nb.fast.markedToast, { icon: 'check', bottom: 150 });
      },
      onError: (e) => toast.error(errorText(e), { bottom: 150 }),
    });
  };

  const openChat = () => safePush(`/chat/${proposal.conversationId}`);
  const openCancel = () => {
    setSheet(null);
    setReason(null);
    setDialog('cancel');
  };

  const savePdf = async () => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      const repeatText = agreement?.repeatEveryDays && !agreement.repeatEndedAt
        ? [nb.fast.activeTitle(nb.fast.everyShort[agreement.repeatEveryDays]), agreement.repeatUntil ? nb.fast.until(dayMonthYear(`${agreement.repeatUntil}T12:00:00`)) : null].filter(Boolean).join(' · ')
        : undefined;
      const html = agreementPdfHtml({
        title: jobTitle || t.title,
        clientName: client?.displayName ?? '',
        helperName: helper?.displayName ?? '',
        price: formatPrice(price),
        when,
        duration,
        place,
        description,
        caveats,
        repeat: repeatText,
        agreedAt: longDate(agreedAt),
        madeAt: longDate(new Date().toISOString()),
        cancelled,
      });
      await sharePdf(html, nb.avtalePdf.filename(jobTitle || t.title));
      setSheet(null);
    } catch {
      toast.error(nb.avtalePdf.failed, { bottom: 150 });
    } finally {
      setPdfBusy(false);
    }
  };

  // «Del med trygg kontakt»: who, when and the approximate area, through the phone's SMS app
  const chosen = picked ?? contacts.slice(0, 1).map((c) => c.id);
  const togglePick = (id: string) => setPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  const shareSafe = async () => {
    const to = contacts.filter((c) => chosen.includes(c.id));
    if (!to.length) return;
    const body = t.smsBody(jobTitle || t.title, other?.displayName ?? '', when ?? '', place ?? '');
    const sep = Platform.OS === 'ios' ? '&' : '?';
    try {
      await Linking.openURL(`sms:${to.map((c) => c.phone.replace(/\s/g, '')).join(',')}${sep}body=${encodeURIComponent(body)}`);
    } catch {
      /* no SMS app (web/simulator): the summary is still there to read out */
    }
    setSheet(null);
    toast.success(t.shared(to.length), { icon: 'shield', bottom: 150 });
  };

  const upcoming = !cancelled && !finished;
  const canReview = ls === 'COMPLETED';
  const showCal = deviceCalendarSupported && !!start;

  return (
    <View style={styles.flex}>
      <Screen
        scroll
        spacer="foot"
        scrollProps={{ refreshControl: pullRefreshControl(pull) }}
        header={
          <SubHeader
            title={t.title}
            onBack={() => (router.canGoBack() ? router.back() : router.replace('/avtaler'))}
            right={<IconButton icon="more" variant="ghost" accessibilityLabel={t.more} onPress={() => setSheet('more')} />}
          />
        }
        footer={
          <ActionBar>
            {upcoming ? <Button label={t.openChat} icon="msg" onPress={openChat} style={styles.flex} /> : null}
            {finished ? (
              <>
                <Button label={t.chat} icon="msg" variant="white" block={false} accessibilityLabel={t.openChat} onPress={openChat} />
                {canReview ? (
                  <Button label={t.review} onPress={() => safePush(`/vurder/${proposalId}`)} style={styles.flex} />
                ) : null}
              </>
            ) : null}
            {cancelled ? (
              <Button
                label={iAmHelper ? t.toOppdrag : t.otherOffers}
                onPress={() => router.replace(iAmHelper ? '/' : `/tilbud?oppdrag=${proposal.listingId}`)}
                style={styles.flex}
              />
            ) : null}
          </ActionBar>
        }
      >
        {/* calm confirmation */}
        <View style={styles.hero}>
          <View style={[styles.heroIc, cancelled ? styles.heroIcX : styles.heroIcOk]}>
            <Icon name={cancelled ? 'ban' : 'check'} size={24} color={cancelled ? colors.danger : colors.ink} />
          </View>
          <Text style={[text.h1, styles.center]} accessibilityRole="header">
            {cancelled ? t.cancelled : finished ? t.done : t.ready}
          </Text>
          <Text style={[text.body, styles.heroSub]}>{subline}</Text>
        </View>

        {/* a proposed new time waits for the other person */}
        {pendingTime ? (
          <View style={[styles.px, styles.mt24]}>
            <View style={styles.timeNote}>
              <View style={styles.row10}>
                <Icon name="cal" size={19} color={colors.ink} />
                <Text style={[text.bodySemi, styles.flex]}>
                  {pendingTime.proposedBy === me.id ? t.youProposed(pendingTime.scheduledText.toLowerCase()) : t.theyPropose(first, pendingTime.scheduledText)}
                </Text>
              </View>
              {pendingTime.proposedBy === me.id ? (
                <View style={styles.timeMine}>
                  <Text style={text.tSmall}>{t.waiting}</Text>
                  <TextLink label={t.withdraw} icon="x" onPress={() => answerTime('WITHDRAW')} />
                </View>
              ) : (
                <View style={styles.timeBtns}>
                  <Button label={t.decline} variant="white" size="sm" block={false} disabled={respondTime.isPending} onPress={() => answerTime('DECLINE')} style={styles.flex} />
                  <Button label={t.accept} variant="ink" size="sm" block={false} loading={respondTime.isPending} onPress={() => answerTime('ACCEPT')} style={styles.flex} />
                </View>
              )}
            </View>
          </View>
        ) : null}

        {/* the helper didn't come / cancelled: find someone else today */}
        {showRescue && listing ? (
          <View style={[styles.px, styles.mt24]}>
            <RescuePanel cancelledId={proposalId} listing={listing} />
          </View>
        ) : null}

        {/* job day: confirm, on the way, arrived */}
        {showDay && agreement ? (
          <View style={[styles.px, styles.mt24]}>
            <AttendanceCard
              proposalId={proposalId}
              agreement={agreement}
              iAmHelper={iAmHelper}
              otherFirst={first}
              onWrite={openChat}
              onFindOther={canNoShow ? () => setNoShowOpen(true) : undefined}
              onCantCome={() => {
                setReason(null);
                setDialog('cancel');
              }}
            />
          </View>
        ) : null}

        {/* summary */}
        <View style={[styles.px, styles.mt28]}>
          <View style={[styles.sum, cancelled ? styles.sumOff : shadow.sh1]} accessibilityLabel={t.title}>
            <View style={styles.sumHead}>
              <Tile icon={categoryArtId(listing?.category.slug ?? 'annet')} tone={cancelled ? 'white' : 'fill'} />
              <View style={styles.grow}>
                <Text style={text.title} numberOfLines={1}>
                  {jobTitle || t.title}
                </Text>
                <Text style={text.tSmall}>{cancelled ? t.cancelledOn(dayMonth(cancelledAt), agreement?.cancelReason) : t.locked(dayMonth(agreedAt))}</Text>
              </View>
              {cancelled ? <StatusTag label={t.cancelledTag} tone="urgent" /> : null}
            </View>
            {when ? <SumRow icon="cal" label={when} value={duration} /> : null}
            {place ? <SumRow icon="pin" label={place} value={t.addressInChat} /> : null}
            {other ? (
              <SumRow
                leading={<Avatar initials={other.initials} uri={other.avatarUrl} seed={other.id} size={24} />}
                label={other.displayName}
                value={iAmHelper ? t.roleClient : t.roleHelper}
                onPress={() => safePush(`/profil/${other.id}`)}
              />
            ) : null}
            {repeating ? <SumRow icon="repeat" label={t.repeatEvery(everyShort)} value={untilText} /> : null}
            {repeatEnded ? <SumRow icon="repeat" label={t.repeatEnded} value={t.lastTime} /> : null}
            <SumRow icon="tag" label={t.price} value={formatPrice(price)} strong />
          </View>
          <PaymentNote style={styles.mt14} />
        </View>

        {/* quick actions */}
        {upcoming ? (
          <>
            <View style={[styles.qa, styles.mt28]}>
              {showCal ? (
                <QuickAction icon={eventId ? 'check' : 'cal'} label={eventId ? t.calAdded : t.calendar} selected={!!eventId} onPress={() => void toggleCalendar()} />
              ) : null}
              <QuickAction icon="shield" label={t.safe} onPress={() => setSheet('safe')} />
              <QuickAction icon="more" label={t.moreShort} onPress={() => setSheet('more')} />
            </View>
            <View style={[styles.px, styles.mt28]}>
              <ListGroup>
                {visit && !visitDone ? (
                  <ListRow icon="check" title={nb.fast.markDone} onPress={doMarkVisit} />
                ) : null}
                <ListRow icon="clip" title={t.jobDay} subtitle={t.jobDaySub} onPress={() => safePush(`/jobbdag/${proposalId}`)} />
              </ListGroup>
            </View>
          </>
        ) : null}
        {finished ? (
          <View style={[styles.qa, styles.mt28]}>
            {!iAmHelper ? <QuickAction icon="repeat" label={t.again} onPress={() => setSheet('again')} /> : null}
            <QuickAction icon="image" label={t.photos} onPress={() => safePush(`/jobbdag/${proposalId}`)} />
            <QuickAction icon="more" label={t.moreShort} onPress={() => setSheet('more')} />
          </View>
        ) : null}
        {repeatEnded ? (
          <View style={[styles.px, styles.mt16]}>
            <ListGroup>
              <ListRow icon="checks" title={t.finish} subtitle={t.finishSub} onPress={() => safePush(`/fullfor/${proposalId}`)} />
            </ListGroup>
          </View>
        ) : null}

        {/* the owner, on the job day: the way out when the helper doesn't come */}
        {canNoShow && !iAmHelper && attendanceOf(agreement) !== 'arrived' ? (
          <View style={[styles.px, styles.mt16]}>
            <NoShowEntryCard
              helperFirst={first}
              timeText={agreement?.scheduledAt ? `kl. ${formatTime(agreement.scheduledAt)}` : undefined}
              attendance={attendanceOf(agreement)}
              onWrite={openChat}
              onReport={() => setNoShowOpen(true)}
            />
          </View>
        ) : null}

        {/* «Alt i orden etter jobben?» (0087): damage often shows up a few days later */}
        {afterJob && other ? (
          <View style={[styles.px, styles.mt16]}>
            <View style={[styles.afterJob, shadow.sh1]}>
              <Text style={text.title}>{nb.avtaleSum.afterTitle}</Text>
              <Text style={text.tSmall}>{nb.avtaleSum.afterBody(first)}</Text>
              <View style={styles.afterBtns}>
                <Button label={nb.avtaleSum.afterChat(first)} icon="msg" variant="ink" size="sm" onPress={openChat} />
                <Button label={nb.avtaleSum.afterReport} icon="flag" variant="white" size="sm" onPress={() => safePush(`/rapporter?profil=${other.id}`)} />
              </View>
            </View>
          </View>
        ) : null}

        {/* kept from before 2027: weather on the day, first-job tip, «Før og etter» photos */}
        {upcoming ? (
          <WeatherNote
            category={categoryArtId(listing?.category.slug ?? 'annet')}
            dateISO={scheduledIso}
            municipality={listing?.location.municipality}
            style={[styles.px, styles.mt16]}
          />
        ) : null}
        {upcoming && other ? (
          <View style={[styles.px, styles.mt16]}>
            <SafetyTip proposalId={proposalId} counterpartId={other.id} first={first} iAmHelper={iAmHelper} />
          </View>
        ) : null}
        {!cancelled ? <BeforeAfterCard proposalId={proposalId} style={[styles.px, styles.mt16]} /> : null}
      </Screen>

      {/* more */}
      <Sheet visible={sheet === 'more'} onClose={() => setSheet(null)}>
        <View style={styles.bleed}>
          {[
            canMoveTime ? <ListRow key="time" icon="clock" title={t.newTime} onPress={() => setSheet('time')} /> : null,
            canRepeat ? <ListRow key="rep" icon="repeat" title={t.makeRepeat} subtitle={t.makeRepeatSub} onPress={() => setSheet('repeat')} /> : null,
            repeating ? <ListRow key="chg" icon="repeat" title={t.changeRepeat} onPress={() => setSheet('repeat')} /> : null,
            repeating ? (
              <ListRow
                key="end"
                icon="x"
                title={t.endRepeat}
                chevron={false}
                onPress={() => {
                  setSheet(null);
                  setDialog('end');
                }}
              />
            ) : null,
            <ListRow key="pdf" icon="download" title={pdfBusy ? nb.avtalePdf.working : nb.avtalePdf.action} chevron={false} onPress={() => void savePdf()} />,
            <ListRow
              key="help"
              icon="info"
              title={t.help}
              onPress={() => {
                setSheet(null);
                safePush('/hjelp');
              }}
            />,
            upcoming ? <ListRow key="cancel" icon="ban" title={t.cancel} danger chevron={false} onPress={openCancel} /> : null,
          ]
            .filter(Boolean)
            .map((row, i) => (
              <View key={i}>
                {i > 0 ? <View style={styles.line} /> : null}
                {row}
              </View>
            ))}
        </View>
        <Text style={[text.cap, styles.mt12]}>{t.changesNote}</Text>
      </Sheet>

      {/* safe contact */}
      <Sheet visible={sheet === 'safe'} onClose={() => setSheet(null)} title={t.safeTitle}>
        <Text style={text.tSmall}>{t.safeSub}</Text>
        <View style={styles.contacts}>
          {contacts.length ? (
            contacts.map((c) => {
              const on = chosen.includes(c.id);
              return (
                <OptionCard key={c.id} role="checkbox" selected={on} accessibilityLabel={c.name} onPress={() => togglePick(c.id)}>
                  <Avatar initials={initialsOf(c.name)} seed={c.id} size={40} />
                  <Text style={[text.optionName, styles.flex]}>{c.name}</Text>
                  <Checkbox checked={on} />
                </OptionCard>
              );
            })
          ) : (
            <Text style={text.tSmall}>{t.safeNone}</Text>
          )}
        </View>
        <Text style={[text.tSmall, styles.mt14]}>{iAmHelper ? t.safeTipHelper(first) : t.safeTipClient(first)}</Text>
        <Button label={t.share} disabled={!chosen.length || !contacts.length} onPress={() => void shareSafe()} style={styles.mt18} />
        <TextLink
          label={t.manage}
          icon="right"
          onPress={() => {
            setSheet(null);
            safePush('/trygge-kontakter');
          }}
          style={styles.manage}
        />
      </Sheet>

      <TimeSheet
        visible={sheet === 'time'}
        onClose={() => !proposeTime.isPending && setSheet(null)}
        first={first}
        title={t.timeTitle}
        subtitle={t.timeSub(first)}
        cta={nb.avtaleSum.newTimeSend}
        busy={proposeTime.isPending}
        onSend={sendTime}
        current={scheduledIso}
      />
      {agreement ? <RepeatSheet visible={sheet === 'repeat'} onClose={() => setSheet(null)} proposalId={proposalId} agreement={agreement} /> : null}

      {/* again */}
      <Sheet visible={sheet === 'again'} onClose={() => !helpAgain.isPending && setSheet(null)} title={t.againTitle(first)}>
        <Text style={text.tSmall}>{t.againSub(first)}</Text>
        <View style={styles.againFields}>
          <Field label={t.againWhen}>
            <Input value={againWhen} onChangeText={setAgainWhen} placeholder={t.againWhenPh} maxLength={80} accessibilityLabel={t.againWhen} />
          </Field>
          <Field label={t.againNote}>
            <Input value={againNote} onChangeText={setAgainNote} placeholder={t.againNotePh} maxLength={500} accessibilityLabel={t.againNote} />
          </Field>
        </View>
        <Button label={t.againSend(first)} size="lg" loading={helpAgain.isPending} loadingLabel={t.againSending} onPress={sendAgain} style={styles.mt20} />
      </Sheet>

      <NoShowSheet
        visible={noShowOpen}
        onClose={() => setNoShowOpen(false)}
        proposalId={proposalId}
        helperFirst={first}
        otherOffers={otherOffers}
        offerPost={offerPost}
        initialReason={agreement?.ownerWarnedAt && attendanceOf(agreement) === 'none' ? 'NO_REPLY' : undefined}
        onDone={() => void refetch()}
      />
      <Dialog
        visible={dialog === 'cancel'}
        onClose={() => !cancel.isPending && setDialog(null)}
        title={t.cancelTitle}
        body={t.cancelBody(first)}
        cancelLabel={t.keep}
        confirmLabel={cancel.isPending ? t.cancelling : t.cancelCta}
        onConfirm={confirmCancel}
        loading={cancel.isPending}
      >
        <View style={styles.reasons}>
          {nb.avtaleSum.reasons.map((r) => (
            <Chip key={r} label={r} size="sm" selected={reason === r} onPress={() => setReason(reason === r ? null : r)} />
          ))}
        </View>
        {lateCancel ? (
          <View style={styles.lateNote}>
            <Icon name="alert" size={16} color={colors.warnDark} />
            <Text style={styles.lateNoteText}>{nb.rescue.lateCancelNote}</Text>
          </View>
        ) : null}
      </Dialog>
      <Dialog
        visible={dialog === 'end'}
        onClose={() => !endRepeat.isPending && setDialog(null)}
        title={t.endTitle}
        body={t.endBody}
        cancelLabel={t.keep}
        confirmLabel={t.endCta}
        confirmVariant="ink"
        onConfirm={confirmEnd}
        loading={endRepeat.isPending}
      />
    </View>
  );
}

const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

/** `.ag-r` – icon, label, muted (or bold) value; a line above every row. */
function SumRow({
  icon,
  leading,
  label,
  value,
  strong,
  onPress,
}: {
  icon?: IconName;
  leading?: React.ReactNode;
  label: string;
  value?: string;
  strong?: boolean;
  onPress?: () => void;
}) {
  const body = (
    <>
      {leading ?? (icon ? <Icon name={icon} size={20} color={colors.ink} /> : null)}
      <Text style={[styles.sumLabel, styles.grow]} numberOfLines={2}>
        {label}
      </Text>
      {value ? <Text style={strong ? styles.sumStrong : styles.sumValue}>{value}</Text> : null}
    </>
  );
  if (!onPress) return <View style={styles.sumRow}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label} onPress={onPress} style={({ pressed }) => [styles.sumRow, pressed && styles.pressed]}>
      {body}
    </Pressable>
  );
}

/** `.ag-qa` – a 56 px white circle with the label under it. */
function QuickAction({ icon, label, onPress, selected }: { icon: IconName; label: string; onPress: () => void; selected?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected != null ? { selected } : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.qaItem, pressed && styles.pressed]}
    >
      <View style={[styles.qaC, shadow.sh1]}>
        <Icon name={icon} size={22} color={colors.ink} />
      </View>
      <Text style={styles.qaText}>{label}</Text>
    </Pressable>
  );
}

/** Loading: the hero and the summary card as grey shapes. */
function AvtaleSkeleton() {
  return (
    <Screen header={<SubHeader title={nb.tb27.ag.title} />}>
      <View style={styles.hero}>
        <Skeleton width={56} height={56} radius={28} />
        <Skeleton width={220} height={32} radius={10} style={styles.mt12} />
        <Skeleton width={260} height={18} radius={8} style={styles.mt12} />
      </View>
      <View style={[styles.px, styles.mt28]}>
        <Skeleton width="100%" height={300} radius={22} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  px: { paddingHorizontal: screenPadding },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mt20: { marginTop: 20 },
  mt24: { marginTop: 24 },
  mt28: { marginTop: 28 },
  row10: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pressed: { opacity: 0.7 },
  hero: { alignItems: 'center', paddingTop: 12, paddingHorizontal: 28 },
  heroIc: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  heroIcOk: { backgroundColor: colors.lime },
  heroIcX: { backgroundColor: colors.dangerT },
  heroSub: { marginTop: 8, color: colors.mute, textAlign: 'center' },
  timeNote: { borderRadius: 18, backgroundColor: colors.blueT, padding: 16, gap: 10 },
  timeMine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  timeBtns: { flexDirection: 'row', gap: 8 },
  sum: { backgroundColor: colors.white, borderRadius: 22, paddingVertical: 6, paddingHorizontal: 18 },
  sumOff: { backgroundColor: colors.fill },
  sumHead: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 12, paddingBottom: 14 },
  sumRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line2 },
  sumLabel: { fontFamily: fonts.bodyMedium, fontSize: 15.5, lineHeight: 20, color: colors.ink },
  sumValue: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18, color: colors.mute },
  sumStrong: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 21, color: colors.ink },
  qa: { flexDirection: 'row', gap: 10, paddingHorizontal: 20 },
  qaItem: { flex: 1, alignItems: 'center', gap: 8, paddingVertical: 4, minHeight: sizes.minTouch },
  qaC: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  qaText: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 16, color: colors.ink, textAlign: 'center' },
  afterJob: { backgroundColor: colors.white, borderRadius: 22, padding: 16, gap: 8 },
  afterBtns: { gap: 8, marginTop: 6 },
  bleed: { marginHorizontal: -18 },
  line: { height: 1, marginHorizontal: 18, backgroundColor: colors.line2 },
  contacts: { gap: 8, marginTop: 16 },
  manage: { alignSelf: 'center', marginTop: 6 },
  againFields: { gap: 14, marginTop: 16 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lateNote: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: 18, backgroundColor: colors.warnTint, marginTop: 12 },
  lateNoteText: { ...text.meta, flex: 1, color: colors.warnDark },
});

import { categoryArtId } from '@/domain/categories';
import { WeatherNote } from '@/components/WeatherNote';
import { useEffect, useRef, useState } from 'react';
import { serverMessage } from '@/lib/errors';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { formatPrice, formatProposalPrice } from '@/domain/price';
import {
  useAgreementByProposal,
  useAgreementTimeProposal,
  useAgreementVisits,
  useCancelAgreement,
  useConfirmAttendance,
  useEndAgreementRepeat,
  useMarkAgreementVisit,
  useConversation,
  useListing,
  useProfile,
  useProposal,
  useProposeAgreementTime,
  useRequestHelpAgain,
  useRespondAgreementTime,
} from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { dayMonth, dayMonthYear, formatTime, longDate, monthYear, weekdayLong } from '@/lib/datetime';
import { midLine } from '@/lib/midLine';
import { addAgreementToCalendar, daysUntil, agreedDate, parseDurationHours, removeCalendarEvent } from '@/lib/deviceCalendar';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast, useToastOffset } from '@/lib/toast';
import { useTrustedContacts } from '@/lib/trustedContacts';
import { colors, radius, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import { AttendanceCard, showAttendance } from '@/components/rescue/AttendanceCard';
import { NoShowEntryCard } from '@/components/rescue/NoShowEntryCard';
import { SafetyTip } from '@/components/SafetyTip';
import { RescuePanel } from '@/components/rescue/RescuePanel';
import { attendanceOf, canReportNoShow } from '@/domain/noShow';
import { currentVisit, isRepeating, nextVisit } from '@/domain/repeat';
import { RepeatSheet } from '@/components/avtale/RepeatCard';
import { MoveSheet, ShareSheet } from '@/components/avtale/AvtaleSheets';
import { BeforeAfterCard } from '@/components/avtale/BeforeAfterCard';
import { BAR_SPACE, BottomBar, Facts, Row, dayAt, firstName, ratingText, type Fact } from '@/components/avtale/Xa';
import { agreementPdfHtml } from '@/lib/agreementPdf';
import { sharePdf } from '@/lib/pdf';
import { isOpenListing } from '@/domain/editing';
import {
  Avatar,
  Button,
  Dialog,
  ErrorText,
  Field,
  Icon,
  IconButton,
  Input,
  OptionRow,
  PaymentNote,
  PhotoSlot,
  Sheet,
  Skeleton,
  SubHeader,
  TextLink,
  type IconName,
  pullRefreshControl,
  usePullRefresh,
} from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

type SheetKind = 'more' | 'share' | 'move' | 'repeat' | 'again' | 'cancel' | null;

/**
 * Avtale (design/final-2027/source/Ny-Avtale.html): an ink hero («Jonas hjelper deg søndag kl. 09:00»), four tiles
 * (Kalender, Del trygt, Ny tid, Gjør fast), the Jobbdagen row, the job, the facts, the other person with «Chat»
 * and «Første gang med …?». PDF, the tilbud and «Avlys avtalen» sit in «…».
 *
 * `answerYes`: «Jeg kommer» tapped on the push (PushBridge) – confirm straight away.
 * `afterJob`: opened from «Alt i orden etter jobben?» (0087).
 */
export function AvtaleSammendragScreen({
  proposalId,
  answerYes,
  afterJob,
  openCancel: cancelOnOpen,
}: {
  proposalId: string;
  answerYes?: boolean;
  afterJob?: boolean;
  /** `?avlys=1`: «Avlys uten å melde fra» on Uteblitt – the ordinary cancel sheet opens at once */
  openCancel?: boolean;
}) {
  const t = nb.xa.ag;
  const old = nb.tb27.ag;
  const pull = usePullRefresh();
  const router = useRouter();
  const insets = useSafeAreaInsets();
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
  const visits = useAgreementVisits(proposalId, !!agreement?.repeatEveryDays);
  const markVisit = useMarkAgreementVisit(proposalId);
  const endRepeat = useEndAgreementRepeat(proposalId);
  const { contacts } = useTrustedContacts();
  // captured once: render stays pure, and minutes don't matter for «within 24 hours»
  const [openedAt] = useState(() => Date.now());
  // «Jeg kommer» from the push: once, and only for the helper of an open avtale
  const answered = useRef(false);
  useEffect(() => {
    if (!answerYes || answered.current || !proposal || !agreement || agreement.cancelledAt) return;
    if (proposal.fromProfileId !== me.id || attendanceOf(agreement) !== 'none') return;
    answered.current = true;
    confirmAttendance.mutate(undefined, {
      onSuccess: () => toast.success(nb.rescue.confirmed, { icon: 'check' }),
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  }, [answerYes, proposal, agreement, me.id, confirmAttendance]);
  const { data: timeProposal } = useAgreementTimeProposal(proposalId);
  const proposeTime = useProposeAgreementTime(proposalId, proposal?.conversationId ?? '');
  const respondTime = useRespondAgreementTime(proposalId, proposal?.conversationId ?? '');
  const helpAgain = useRequestHelpAgain(proposalId);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [againWhen, setAgainWhen] = useState('');
  const [againNote, setAgainNote] = useState('');
  // trusted contacts this avtale was shared with in this visit («Delt» on the tile)
  const [shared, setShared] = useState<string[]>([]);
  // the move sheet starts fresh every time it opens
  const [moveKey, setMoveKey] = useState(0);
  const [endOpen, setEndOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [reasonTried, setReasonTried] = useState(false);
  const [cancelAsked, setCancelAsked] = useState(false);
  const [eventId, setEventId] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  // a finished or cancelled avtale has a bar at the bottom: toasts sit above it
  const barShown =
    !!proposal && (proposal.status === 'CANCELLED' || !!agreement?.cancelledAt || listing?.status === 'COMPLETED' || listing?.status === 'REVIEWED');
  useToastOffset(barShown ? BAR_SPACE : null);

  if (!proposal) {
    if (isLoading) return <AvtaleSkeleton />;
    return <FallbackScreen status={isError ? 'error' : 'empty'} onRetry={() => refetch()} title={old.title} />;
  }

  const cancelled = proposal.status === 'CANCELLED' || !!agreement?.cancelledAt;
  const iAmHelper = me.id === helperId;
  const other = iAmHelper ? client : helper;
  const first = firstName(other?.displayName);
  const helperFirst = firstName(helper?.displayName);
  const price = agreement?.price ?? proposal.price;
  const priceText = formatProposalPrice({ price, priceKind: proposal.priceKind });
  const when = agreement?.scheduledText ?? proposal.scheduledText;
  const duration = agreement?.durationText ?? proposal.durationText ?? listing?.task?.durationText;
  const description = agreement?.description || listing?.task?.description || '';
  const caveats = agreement?.caveats ?? proposal.caveats;
  const place = listing?.location.place || listing?.location.municipality;
  const repeating = isRepeating(agreement);
  const start = (repeating ? nextVisit(agreement, openedAt) : null) ?? agreedDate({ scheduledAt: agreement?.scheduledAt ?? proposal.scheduledAt, scheduledText: when });
  const days = start ? daysUntil(start) : null;
  const agreedAt = agreement?.agreedAt ?? proposal.createdAt;

  const ls = listing?.status;
  const finished = ls === 'COMPLETED' || ls === 'REVIEWED';
  // the time can be moved until the job is done
  const canMoveTime = !cancelled && !finished && ls !== 'COMPLETION_SENT';
  const pendingTime = canMoveTime && timeProposal?.status === 'PENDING' ? timeProposal : null;
  const pendingMine = !!pendingTime && pendingTime.proposedBy === me.id;
  const errorText = (e: unknown) => serverMessage(e, nb.toast.genericError);
  // the job day: owner can call in «Hjelperen kom ikke»; after a cancel the rescue panel helps on
  const canNoShow = canReportNoShow(proposal, agreement, me.id, finished || ls === 'COMPLETION_SENT');
  const offerPost = listing?.type === 'SERVICE_OFFER';
  const showRescue = cancelled && !iAmHelper && !!listing && !offerPost && isOpenListing(listing.status);
  const showDay = !cancelled && !finished && !!agreement && showAttendance(agreement);
  // the helper cancelling within 24 hours of the job counts half (0074)
  const lateCancel = iAmHelper && !!start && start.getTime() - openedAt < 24 * 60 * 60 * 1000;

  // «Fast avtale» (0101): offered, active or ended by one of them / the season
  const repeatEnded = !cancelled && !finished && !!agreement?.repeatEveryDays && !!agreement.repeatEndedAt;
  const everyShort = nb.fast.everyShort[agreement?.repeatEveryDays ?? 7];
  const untilText = agreement?.repeatUntil ? old.until(monthYear(`${agreement.repeatUntil}T12:00:00`).split(' ')[0]) : old.noEnd;
  const canRepeat = !cancelled && !finished && ls !== 'COMPLETION_SENT' && !!agreement?.scheduledAt && !agreement.repeatEveryDays;
  const visit = repeating ? currentVisit(agreement, openedAt) : null;
  const visitDone = !!visit && (visits.data ?? []).some((v) => Math.abs(Date.parse(v) - visit.getTime()) < 60_000);

  const scheduledIso = agreement?.scheduledAt ?? proposal.scheduledAt;
  const startIso = start?.toISOString();
  // «søndag kl. 09:00» in the hero, «Søn 27. des kl. 09:00» in the facts
  const whenHero = startIso ? `${weekdayLong(startIso)} kl. ${formatTime(startIso)}` : (when ?? '');
  const whenFact = startIso ? dayAt(startIso) : (when ?? '');
  const doneDate = scheduledIso ? dayMonth(scheduledIso) : dayMonth(agreedAt);
  const cancelledAt = agreement?.cancelledAt ?? agreedAt;
  const upcoming = !cancelled && !finished;
  // from «Avlys uten å melde fra»: open the cancel sheet once (set while rendering, so it shows on the first frame)
  if (cancelOnOpen && !cancelAsked && upcoming) {
    setCancelAsked(true);
    setReason(null);
    setReasonTried(false);
    setSheet('cancel');
  }
  const canReview = ls === 'COMPLETED';
  // the Jobbdag view is live on the job day (and whenever attendance has started); before that it is only a promise
  const jobDayLive = !start || (days != null && days <= 0) || showDay;

  // ------------------------------------------------------------------
  // hero (`.av-hero`)
  // ------------------------------------------------------------------
  const pill: { label: string; icon: IconName } = cancelled
    ? { label: t.pill.off, icon: 'x' }
    : finished
      ? { label: t.pill.done, icon: 'check' }
      : pendingMine
        ? { label: t.pill.moved, icon: 'clock' }
        : { label: t.pill.ok, icon: 'check' };
  const heroTitle = cancelled
    ? t.cancelledOn(dayMonth(cancelledAt))
    : finished
      ? (iAmHelper ? old.youHelped(first, doneDate) : old.helpedYou(first, doneDate)).replace(/\.$/, '')
      : iAmHelper
        ? t.youHelp(first, whenHero)
        : t.helpsYou(first, whenHero);
  const heroSub = cancelled
    ? iAmHelper
      ? t.offSubHelper(first)
      : t.offSub(first)
    : finished
      ? null
      : pendingMine && pendingTime
        ? t.movedSub(pendingTime.scheduledText.toLowerCase(), first)
        : repeating
          ? old.repeating(everyShort)
          : days === 0
            ? t.todaySub
            : days != null && days > 0
              ? t.soonSub(t.inDays(days))
              : null;

  const sendTime = (whenText: string, iso: string) => {
    proposeTime.mutate(
      { scheduledAt: iso, scheduledText: whenText },
      {
        onSuccess: () => {
          haptics.success();
          setSheet(null);
          toast.success(t.moveToast, { icon: 'check' });
        },
        onError: (e) => toast.error(errorText(e)),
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
          if (answer === 'ACCEPT') toast.success(nb.avtaleSum.timeAccepted(r.scheduledText), { icon: 'cal' });
          else toast.info(answer === 'DECLINE' ? nb.avtaleSum.timeDeclined : nb.avtaleSum.timeWithdrawn, { icon: 'x' });
        },
        onError: (e) => toast.error(errorText(e)),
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
          toast.success(old.againSent(first), { icon: 'send' });
          safePush(`/oppdrag/${newId}`);
        },
        onError: (e) => toast.error(errorText(e)),
      },
    );
  };

  const toggleCalendar = async () => {
    if (eventId) {
      await removeCalendarEvent(eventId);
      setEventId(null);
      toast.info(nb.avtaleSum.calRemoved, { icon: 'x' });
      return;
    }
    if (!start) return;
    const res = await addAgreementToCalendar({
      title: jobTitle || old.title,
      start,
      hours: parseDurationHours(duration),
      location: place,
      notes: `${old.price}: ${formatPrice(price)}\n${nb.giTilbud.payNote}`,
    });
    if (res.ok) {
      setEventId(res.eventId);
      toast.success(nb.avtaleSum.calToast(when ?? ''), {
        icon: 'cal',
        action: {
          label: nb.avtaleSum.undo,
          onPress: () => {
            void removeCalendarEvent(res.eventId);
            setEventId(null);
          },
        },
      });
    } else {
      toast.error(res.reason === 'denied' ? nb.avtaleSum.calDenied : nb.avtaleSum.calFailed);
    }
  };

  const confirmCancel = async () => {
    if (!reason) {
      setReasonTried(true);
      return;
    }
    try {
      await cancel.mutateAsync(reason);
      haptics.warning();
      setSheet(null);
      toast.info(t.cancelledToast, { icon: 'check' });
    } catch {
      toast.error(nb.toast.genericError);
    }
  };
  const confirmEnd = () => {
    endRepeat.mutate(undefined, {
      onSuccess: () => {
        haptics.warning();
        setEndOpen(false);
        toast.info(nb.fast.endedToast, { icon: 'repeat' });
      },
      onError: (e) => toast.error(errorText(e)),
    });
  };
  const doMarkVisit = () => {
    if (!visit || markVisit.isPending) return;
    markVisit.mutate(visit.toISOString(), {
      onSuccess: () => {
        haptics.success();
        toast.success(nb.fast.markedToast, { icon: 'check' });
      },
      onError: (e) => toast.error(errorText(e)),
    });
  };

  const openChat = () => safePush(`/chat/${proposal.conversationId}`);
  const openCancel = () => {
    setReason(null);
    setReasonTried(false);
    setSheet('cancel');
  };

  const savePdf = async () => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      const repeatText =
        agreement?.repeatEveryDays && !agreement.repeatEndedAt
          ? [nb.fast.activeTitle(nb.fast.everyShort[agreement.repeatEveryDays]), agreement.repeatUntil ? midLine(nb.fast.until(dayMonthYear(`${agreement.repeatUntil}T12:00:00`))) : null]
              .filter(Boolean)
              .join(' · ')
          : undefined;
      const html = agreementPdfHtml({
        title: jobTitle || old.title,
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
      await sharePdf(html, nb.avtalePdf.filename(jobTitle || old.title));
      setSheet(null);
    } catch {
      toast.error(nb.avtalePdf.failed);
    } finally {
      setPdfBusy(false);
    }
  };

  // «Del trygt»: who, when and the approximate area, through the phone's SMS app (never the chat)
  const shareSafe = async (ids: string[]) => {
    setSheet(null);
    setShared(ids);
    const to = contacts.filter((c) => ids.includes(c.id));
    if (!to.length) {
      toast.info(t.sharedToast(0), { icon: 'check' });
      return;
    }
    const body = old.smsBody(jobTitle || old.title, other?.displayName ?? '', when ?? '', place ?? '');
    const sep = Platform.OS === 'ios' ? '&' : '?';
    try {
      await Linking.openURL(`sms:${to.map((c) => c.phone.replace(/\s/g, '')).join(',')}${sep}body=${encodeURIComponent(body)}`);
    } catch {
      /* no SMS app (web/simulator): the summary is still there to read out */
    }
    toast.success(t.sharedToast(to.length), { icon: 'check' });
  };

  // facts (`.xd-facts`)
  const facts: Fact[] = [];
  if (whenFact)
    facts.push({
      icon: 'cal',
      title: whenFact,
      sub: repeating ? t.fixed(everyShort, untilText.toLowerCase()) : repeatEnded ? `${old.repeatEnded} · ${old.lastTime.toLowerCase()}` : t.once,
    });
  if (duration) facts.push({ icon: 'clock', title: duration, sub: iAmHelper ? nb.xa.estimateMine : nb.xa.estimateOf(helperFirst) });
  if (place) facts.push({ icon: 'mappin', title: place, sub: t.addressInChat });
  facts.push({ icon: 'tag', title: priceText, sub: iAmHelper ? t.payFrom(first) : t.payTo(first) });

  const tiles: { key: string; icon: IconName; label: string; on?: boolean; onPress: () => void }[] = upcoming
    ? [
        { key: 'cal', icon: 'cal', label: eventId ? t.calOn : t.cal, on: !!eventId, onPress: () => void toggleCalendar() },
        { key: 'share', icon: 'shield', label: shared.length ? t.shareOn : t.share, on: !!shared.length, onPress: () => setSheet('share') },
        ...(canMoveTime
          ? [
              {
                key: 'move',
                icon: 'clock' as IconName,
                label: t.move,
                onPress: () => {
                  setMoveKey((k) => k + 1);
                  setSheet('move');
                },
              },
            ]
          : []),
        ...(canRepeat || repeating ? [{ key: 'fix', icon: 'repeat' as IconName, label: repeating ? t.fixOn : t.fix, on: repeating, onPress: () => setSheet('repeat') }] : []),
      ]
    : [];

  const otherRating = other?.rating?.count ? ratingText(other.rating.average) : '';
  const hasBar = finished || cancelled;

  return (
    <View style={styles.wrap}>
      <SubHeader
        title={old.title}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/avtaler'))}
        right={<IconButton icon="more" variant="flat" accessibilityLabel={nb.xa.more} onPress={() => setSheet('more')} />}
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: (hasBar ? BAR_SPACE : 30) + insets.bottom }}
        showsVerticalScrollIndicator={false}
        refreshControl={pullRefreshControl(pull)}
      >
        {/* `.av-hero` – ink; grey when called off */}
        <View style={[styles.hero, cancelled && styles.heroOff]} testID="av-hero">
          <View style={[styles.st, cancelled && styles.stOff]}>
            <Icon name={pill.icon} size={13} color={cancelled ? colors.danger : colors.ink} />
            <Text style={[text.xaHeroPill, cancelled && styles.stOffText]}>{pill.label}</Text>
          </View>
          <Text style={[text.xaHeroTitle, styles.mt12, cancelled && styles.inkText]} {...HEADING_2}>{heroTitle}</Text>
          {heroSub ? <Text style={[text.xaHeroP, styles.mt6, cancelled && styles.ink2Text]}>{heroSub}</Text> : null}
        </View>

        {/* a proposed new time: mine waits (withdraw), theirs needs an answer */}
        {pendingTime ? (
          <View style={styles.timeNote}>
            {pendingMine ? (
              <TextLink label={old.withdraw} icon="x" onPress={() => answerTime('WITHDRAW')} />
            ) : (
              <>
                <View style={styles.row10}>
                  <Icon name="cal" size={19} color={colors.ink} />
                  <Text style={[text.xaDayB, styles.flex]}>{old.theyPropose(first, pendingTime.scheduledText)}</Text>
                </View>
                <View style={styles.timeBtns}>
                  <Button label={old.decline} variant="outline" size="sm" block={false} disabled={respondTime.isPending} onPress={() => answerTime('DECLINE')} style={styles.flex} />
                  <Button label={old.accept} size="sm" block={false} loading={respondTime.isPending} onPress={() => answerTime('ACCEPT')} style={styles.flex} />
                </View>
              </>
            )}
          </View>
        ) : null}

        {/* the helper didn't come / cancelled: find someone else today */}
        {showRescue && listing ? (
          <View style={styles.mx}>
            <RescuePanel cancelledId={proposalId} listing={listing} />
          </View>
        ) : null}

        {/* `.av-qa` */}
        {tiles.length ? (
          <View style={styles.qa}>
            {tiles.map((q) => (
              <Pressable
                key={q.key}
                accessibilityRole="button"
                accessibilityLabel={q.label}
                accessibilityState={q.on != null ? { selected: q.on } : undefined}
                onPress={q.onPress}
                style={({ pressed }) => [styles.qaItem, pressed && styles.dim]}
                testID={`av-tile-${q.key}`}
              >
                <View style={[styles.qaC, q.on && styles.qaCOn]}>
                  <Icon name={q.icon} size={20} color={q.on ? colors.lime : colors.ink} />
                </View>
                <Text style={text.xaQa} numberOfLines={1}>
                  {q.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* `.av-day` – a promise before the job day, the live view on it */}
        {upcoming ? (
          jobDayLive ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${t.jobDay}, ${iAmHelper ? t.jobDayLiveHelper(first) : t.jobDayLive(first)}`}
              onPress={() => safePush(`/jobbdag/${proposalId}`)}
              style={({ pressed }) => [styles.day, pressed && styles.dim]}
              testID="av-jobday"
            >
              <Icon name="zap" size={24} color={colors.ink} />
              <View style={styles.flex}>
                <Text style={text.xaDayB}>{t.jobDay}</Text>
                <Text style={[text.xaDaySmall, styles.mt2]}>{iAmHelper ? t.jobDayLiveHelper(first) : t.jobDayLive(first)}</Text>
              </View>
              <Icon name="right" size={18} color={colors.ink} />
            </Pressable>
          ) : (
            <View style={styles.day} accessible accessibilityLabel={t.jobDay} testID="av-jobday-soon">
              <Icon name="zap" size={24} color={colors.ink} />
              <View style={styles.flex}>
                <Text style={text.xaDayB}>{t.jobDay}</Text>
                <Text style={[text.xaDaySmall, styles.mt2]}>
                  {iAmHelper ? t.jobDaySoonHelper(weekdayLong(startIso!), first) : t.jobDaySoon(weekdayLong(startIso!), first)}
                </Text>
              </View>
            </View>
          )
        ) : null}

        {/* job day: confirm, on the way, arrived */}
        {showDay && agreement ? (
          <View style={styles.mx}>
            <AttendanceCard
              proposalId={proposalId}
              agreement={agreement}
              iAmHelper={iAmHelper}
              otherFirst={first}
              onWrite={openChat}
              onFindOther={canNoShow ? () => safePush(`/uteblitt/ny?avtale=${proposalId}`) : undefined}
              onCantCome={openCancel}
            />
          </View>
        ) : null}

        {/* the owner, on the job day: the way out when the helper doesn't come */}
        {canNoShow && !iAmHelper && attendanceOf(agreement) !== 'arrived' ? (
          <View style={styles.mx}>
            <NoShowEntryCard
              helperFirst={first}
              timeText={agreement?.scheduledAt ? `kl. ${formatTime(agreement.scheduledAt)}` : undefined}
              attendance={attendanceOf(agreement)}
              onWrite={openChat}
              onReport={() => safePush(`/uteblitt/ny?avtale=${proposalId}`)}
            />
          </View>
        ) : null}

        {/* `.av-job` */}
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={jobTitle || old.title}
          onPress={() => safePush(`/oppdrag/${proposal.listingId}`)}
          style={({ pressed }) => [styles.job, pressed && styles.dim]}
        >
          <PhotoSlot uri={listing?.images[0]?.url} icon={categoryArtId(listing?.category.slug ?? 'annet')} width={56} height={56} rounded={radius.tile} />
          <View style={styles.flex}>
            <Text style={text.xaDayB} numberOfLines={1}>
              {jobTitle || old.title}
            </Text>
            <Text style={[text.xaOfMeta, styles.mt3]}>{cancelled ? old.cancelledOn(dayMonth(cancelledAt), agreement?.cancelReason) : t.locked(dayMonth(agreedAt))}</Text>
          </View>
        </Pressable>

        <View style={styles.px}>
          <Facts items={facts} />
          {/* `.xd-host` with «Chat» on the right (no line under it) */}
          {other ? (
            <View style={styles.host}>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={nb.tb27.td.profileAria(other.displayName)}
                onPress={() => safePush(`/profil/${other.id}`)}
                style={({ pressed }) => [styles.who, pressed && styles.dim]}
              >
                <Avatar initials={other.initials} uri={other.avatarUrl} seed={other.id} size={56} />
                <View style={styles.flex}>
                  <Text style={text.odHostName} numberOfLines={1}>
                    {other.displayName}
                  </Text>
                  <Text style={[text.odHostSmall, styles.mt4]}>{t.hostLine(otherRating)}</Text>
                </View>
              </Pressable>
              <Button label={nb.xa.chat} icon="msg" variant="fill" size="sm" block={false} onPress={openChat} accessibilityLabel={nb.xa.openChat} />
            </View>
          ) : null}
          {upcoming && other ? <SafetyTip proposalId={proposalId} counterpartId={other.id} first={first} /> : null}

          {visit && !visitDone ? <Row icon="check" title={nb.fast.markDone} onPress={doMarkVisit} /> : null}
          {repeatEnded ? <Row icon="checks" title={old.finish} sub={old.finishSub} onPress={() => safePush(`/fullfor/${proposalId}`)} /> : null}
          {finished ? (
            <View style={styles.mt10}>
              {!iAmHelper ? <Row icon="repeat" title={old.again} onPress={() => setSheet('again')} /> : null}
              <Row icon="image" title={old.photos} onPress={() => safePush(`/jobbdag/${proposalId}`)} line={false} />
            </View>
          ) : null}
        </View>

        {/* «Alt i orden etter jobben?» (0087): damage often shows up a few days later */}
        {afterJob && other ? (
          <View style={[styles.mx, styles.afterJob]}>
            <Text style={text.xaDayB}>{nb.avtaleSum.afterTitle}</Text>
            <Text style={text.meta}>{nb.avtaleSum.afterBody(first)}</Text>
            <View style={styles.afterBtns}>
              <Button label={nb.avtaleSum.afterChat(first)} icon="msg" size="sm" onPress={openChat} />
              <Button label={nb.avtaleSum.afterReport} icon="flag" variant="outline" size="sm" onPress={() => safePush(`/rapporter?profil=${other.id}`)} />
            </View>
          </View>
        ) : null}

        {/* kept from before 2027: weather on the day, «Før og etter» photos */}
        {upcoming ? (
          <WeatherNote category={categoryArtId(listing?.category.slug ?? 'annet')} dateISO={scheduledIso} municipality={listing?.location.municipality} style={styles.mx} />
        ) : null}
        {!cancelled ? <BeforeAfterCard proposalId={proposalId} style={styles.mx} /> : null}
        <PaymentNote divider />
      </ScrollView>

      {finished ? (
        <BottomBar>
          <Button label={nb.xa.chat} icon="msg" variant="outline" block={false} accessibilityLabel={nb.xa.openChat} onPress={openChat} style={styles.flex} />
          {canReview ? <Button label={old.review} block={false} onPress={() => safePush(`/vurder/${proposalId}`)} style={styles.flex2} /> : null}
        </BottomBar>
      ) : cancelled ? (
        <BottomBar>
          <Button
            label={iAmHelper ? old.toOppdrag : old.otherOffers}
            block={false}
            onPress={() => router.replace(iAmHelper ? '/' : `/tilbud?oppdrag=${proposal.listingId}`)}
            style={styles.flex}
          />
        </BottomBar>
      ) : null}

      {/* ⋯ – a menu: no title, no ✕ */}
      <Sheet visible={sheet === 'more'} onClose={() => setSheet(null)} kind="menu" testID="av-menu">
        <OptionRow icon="download" title={pdfBusy ? nb.avtalePdf.working : t.pdf} onPress={() => void savePdf()} />
        <OptionRow
          icon="tag"
          title={t.seeOffer(helperFirst)}
          onPress={() => {
            setSheet(null);
            safePush(`/tilbud/${proposalId}`);
          }}
          last={!repeating && !upcoming}
        />
        {repeating ? (
          <OptionRow
            icon="repeat"
            title={old.endRepeat}
            onPress={() => {
              setSheet(null);
              setEndOpen(true);
            }}
            last={!upcoming}
          />
        ) : null}
        {upcoming ? <OptionRow icon="x" title={t.cancel} sub={t.cancelSub(first)} danger onPress={openCancel} last /> : null}
      </Sheet>

      <ShareSheet
        key={`share-${sheet === 'share'}`}
        visible={sheet === 'share'}
        onClose={() => setSheet(null)}
        contacts={contacts}
        shared={shared}
        onShare={(ids) => void shareSafe(ids)}
        onAddContact={() => {
          setSheet(null);
          safePush('/trygge-kontakter');
        }}
      />
      <MoveSheet
        key={`move-${moveKey}`}
        visible={sheet === 'move'}
        onClose={() => setSheet(null)}
        first={first}
        current={scheduledIso}
        busy={proposeTime.isPending}
        onSend={sendTime}
      />
      {agreement ? <RepeatSheet visible={sheet === 'repeat'} onClose={() => setSheet(null)} proposalId={proposalId} agreement={agreement} first={first} /> : null}

      {/* Avlys – a confirm sheet: a reason is needed, no ✕ */}
      <Sheet visible={sheet === 'cancel'} onClose={() => !cancel.isPending && setSheet(null)} title={t.cancelTitle} kind="menu" testID="cancel-sheet">
        <Text style={[text.meta, styles.mb6]}>{t.cancelBody}</Text>
        <View accessibilityRole="radiogroup">
          {t.cancelReasons.map((r, i) => (
            <OptionRow key={r} title={r} selected={reason === r} onPress={() => setReason(r)} last={i === t.cancelReasons.length - 1} />
          ))}
        </View>
        {reasonTried && !reason ? <ErrorText>{t.cancelErr}</ErrorText> : null}
        {lateCancel ? (
          <View style={styles.lateNote}>
            <Icon name="alert" size={16} color={colors.warnDark} />
            <Text style={[text.meta, styles.lateNoteText]}>{nb.rescue.lateCancelNote}</Text>
          </View>
        ) : null}
        <View style={styles.cancelBtns}>
          <Button label={t.keep} variant="outline" block={false} onPress={() => setSheet(null)} disabled={cancel.isPending} style={styles.flex} />
          <Button label={t.cancelCta} variant="danger" block={false} loading={cancel.isPending} onPress={() => void confirmCancel()} style={styles.flex} testID="cancel-go" />
        </View>
      </Sheet>

      {/* again */}
      <Sheet visible={sheet === 'again'} onClose={() => !helpAgain.isPending && setSheet(null)} title={old.againTitle(first)}>
        <Text style={text.meta}>{old.againSub(first)}</Text>
        <View style={styles.againFields}>
          <Field label={old.againWhen}>
            <Input value={againWhen} onChangeText={setAgainWhen} placeholder={old.againWhenPh} maxLength={80} accessibilityLabel={old.againWhen} />
          </Field>
          <Field label={old.againNote}>
            <Input value={againNote} onChangeText={setAgainNote} placeholder={old.againNotePh} maxLength={500} accessibilityLabel={old.againNote} />
          </Field>
        </View>
        <Button label={old.againSend(first)} loading={helpAgain.isPending} loadingLabel={old.againSending} onPress={sendAgain} style={styles.mt18} />
      </Sheet>

      <Dialog
        visible={endOpen}
        onClose={() => !endRepeat.isPending && setEndOpen(false)}
        title={old.endTitle}
        body={old.endBody}
        cancelLabel={old.keep}
        confirmLabel={old.endCta}
        confirmVariant="ink"
        onConfirm={confirmEnd}
        loading={endRepeat.isPending}
      />
    </View>
  );
}

/** Loading: the hero, the tiles and the job card as grey shapes. */
function AvtaleSkeleton() {
  return (
    <View style={styles.wrap}>
      <SubHeader title={nb.tb27.ag.title} />
      <View style={styles.skel} accessibilityLabel={nb.ui.loading}>
        <Skeleton height={130} radius={radius.l} />
        <Skeleton height={86} radius={radius.m} />
        <Skeleton height={80} radius={radius.l} />
        <Skeleton height={220} radius={radius.l} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.white },
  flex: { flex: 1, minWidth: 0 },
  flex2: { flex: 2, minWidth: 0 },
  dim: { opacity: 0.7 },
  px: { paddingHorizontal: 20 },
  mx: { marginHorizontal: 20, marginTop: 16 },
  mt2: { marginTop: 2 },
  mt3: { marginTop: 3 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt18: { marginTop: 18 },
  mb6: { marginBottom: 6 },
  row10: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  skel: { gap: 16, padding: 20 },
  // `.av-hero`: margin 4 20 0, padding 20, radius 24, ink; `.off` line2
  hero: { marginTop: 4, marginHorizontal: 20, padding: 20, borderRadius: radius.hero, backgroundColor: colors.ink },
  heroOff: { backgroundColor: colors.line2 },
  // `.st`: 26 high, radius 13, lime; off = danger tint
  st: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, minHeight: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: colors.lime },
  stOff: { backgroundColor: colors.dangerT },
  stOffText: { color: colors.danger },
  inkText: { color: colors.ink },
  ink2Text: { color: colors.ink2 },
  timeNote: { marginTop: 16, marginHorizontal: 20, borderRadius: radius.m, backgroundColor: colors.blueT, padding: 16, gap: 10 },
  timeBtns: { flexDirection: 'row', gap: 8 },
  // `.av-qa`: four in a row, gap 8, margin 16 20 0; a tile: warm + sand ring, radius 16, padding 12 6
  qa: { flexDirection: 'row', gap: 8, marginTop: 16, marginHorizontal: 20 },
  qaItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: radius.m,
    backgroundColor: colors.warm,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  qaC: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  qaCOn: { backgroundColor: colors.ink },
  // `.av-day`: gap 14, margin 16 20 0, padding 16, radius 20, lime tint
  day: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, marginHorizontal: 20, padding: 16, borderRadius: radius.l, backgroundColor: colors.limeTint },
  // `.av-job`: gap 12, margin 16 20 0, padding 12, radius 20, #E3E3E7 ring
  job: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    marginHorizontal: 20,
    padding: 12,
    borderRadius: radius.l,
    borderWidth: 1,
    borderColor: colors.ringCard,
  },
  // `.xd-host`: gap 14, padding 20 0 (no line under it on Avtale)
  host: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 20 },
  who: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14 },
  afterJob: { borderRadius: radius.l, borderWidth: 1, borderColor: colors.ringCard, padding: 16, gap: 8 },
  afterBtns: { gap: 8, marginTop: 6 },
  againFields: { gap: 14, marginTop: 16 },
  cancelBtns: { flexDirection: 'row', gap: 8, marginTop: 16 },
  lateNote: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: radius.m, backgroundColor: colors.warnTint, marginTop: 12 },
  lateNoteText: { flex: 1, color: colors.warnDark },
});

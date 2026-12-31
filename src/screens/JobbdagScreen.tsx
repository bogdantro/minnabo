import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { categoryArtId } from '@/domain/categories';
import { groupThousands } from '@/domain/price';
import nb from '@/i18n/nb';
import { clearLive, showLive } from '@/lib/appServices';
import {
  useAgreementByProposal,
  useConfirmAttendance,
  useJobWorkspace,
  useListing,
  useProfile,
  useProposal,
  useSendMessage,
  useSetHelperStatus,
  useUpdateJobWorkspace,
  useSharedContact,
} from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { formatTime, shortDate } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safeNavigate, safePush } from '@/lib/nav';
import { WeatherNote } from '@/components/WeatherNote';
import { toast, useToastOffset } from '@/lib/toast';
import { pickAndUploadMany } from '@/lib/uploads';
import { colors, radius, screenPadding, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import { TryggTurRow, TryggTurSheet } from '@/components/jobbdag/TryggTurSheet';
import { ArrivedSheet } from '@/components/rescue/ArrivedSheet';
import { attendanceOf, canReportNoShow, type Attendance } from '@/domain/noShow';
import { isRepeating } from '@/domain/repeat';
import { serverMessage } from '@/lib/errors';
import { BeforeAfter } from '@/components/BeforeAfter';
import { checklistSuggestions } from '@/domain/checklist';
import { BAR_SPACE, BottomBar, Row, Sec, dayOffset, firstName, ratingText } from '@/components/avtale/Xa';
import {
  AmountInput,
  Avatar,
  Button,
  CategoryArt,
  Chip,
  ErrorText,
  Field,
  Icon,
  IconButton,
  Input,
  OptionRow,
  PaymentNote,
  PhotoAddTile,
  Segmented,
  Sheet,
  Skeleton,
  SubHeader,
  TextLink,
} from '@/components/ui';
import type { ChecklistItem, JobParty, JobPhotoPhase, MaterialPayer } from '@/domain/types';
import { HEADING_2 } from '@/lib/a11yLevel';

const pad = (n: number) => String(n).padStart(2, '0');
/** Where the day stands, as the step that is «nå» in the timeline: Avtalt, På vei, Framme, Ferdig. */
const STEP: Record<Attendance, number> = { none: 0, confirmed: 0, onTheWay: 1, arrived: 2 };
/** The quick chips and the next button must stay above the bar: toasts sit over it. */
const TOAST_ABOVE_BAR = BAR_SPACE - 20;

/** On the lock screen while the clock runs, so it isn't forgotten with the phone in a pocket. */
function LiveTimer({ running, startedAt, title, proposalId }: { running: boolean; startedAt?: number | null; title: string; proposalId: string }) {
  useEffect(() => {
    if (running && startedAt) {
      void showLive('job', nb.live.jobTitle(title), nb.live.jobBody(formatTime(new Date(startedAt).toISOString())), `/jobbdag/${proposalId}`);
    } else {
      void clearLive('job');
    }
  }, [running, startedAt, title, proposalId]);
  return null;
}

/**
 * Jobbdag (design/final-2027/source/Ny-Jobbdag.html): the live view of today's job. The ink hero says where
 * things stand (Avtalt → På vei → Framme → Ferdig), the other person is one tap away, the checklist is open,
 * and Trygg tur and Verktøy (tid, materialer, bilder) are sheets. The helper (Ny-Jobbdag-Hjelper) moves the
 * day on with the button at the bottom; the owner marks the job done.
 */
export function JobbdagScreen({ proposalId }: { proposalId: string }) {
  const t = nb.xa.jd;
  const old = nb.tb27.jd;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const { data: proposal, isLoading, isError, refetch } = useProposal(proposalId);
  const { data: agreement } = useAgreementByProposal(proposalId);
  // back to the chat if it is already open under Jobbdag; never /chat/undefined
  const openChat = () => {
    if (proposal?.conversationId) safeNavigate(`/chat/${proposal.conversationId}`);
  };
  const { data: listing } = useListing(proposal?.listingId ?? '');
  const otherId = proposal ? (proposal.fromProfileId === me.id ? proposal.toProfileId : proposal.fromProfileId) : '';
  const { data: other } = useProfile(otherId);
  // the number from Vipps, shared because you have an avtale (0057)
  const contact = useSharedContact(otherId || undefined).data;
  const { data: ws } = useJobWorkspace(proposalId);
  const update = useUpdateJobWorkspace(proposalId);
  const helperStatus = useSetHelperStatus(proposalId);
  const confirm = useConfirmAttendance(proposalId);
  const send = useSendMessage(proposal?.conversationId ?? '', me.id);

  const [sheet, setSheet] = useState<'trip' | 'tools' | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [newItem, setNewItem] = useState('');
  const [adding, setAdding] = useState(false);
  const [arrivedOpen, setArrivedOpen] = useState(false);
  const [matForm, setMatForm] = useState(false);
  const [photoPick, setPhotoPick] = useState(false);
  const [uploading, setUploading] = useState(false);
  // long press on a task: who does it, or take it off the list
  const [taskMenu, setTaskMenu] = useState<ChecklistItem | null>(null);

  const running = ws?.timerStartedAt != null;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  // the bar is always there: toasts go above it
  useToastOffset(TOAST_ABOVE_BAR);

  if (!proposal) {
    if (isLoading) return <JobbdagSkeleton />;
    return <FallbackScreen status={isError ? 'error' : 'empty'} onRetry={() => refetch()} title={old.title} />;
  }

  const first = firstName(other?.displayName);
  // CLIENT posted the oppdrag (received the tilbud), HELPER sent it.
  const iAmHelper = proposal.fromProfileId === me.id;
  const myFirst = firstName(me.displayName);
  const party: Record<JobParty, string> = { CLIENT: iAmHelper ? first : myFirst, HELPER: iAmHelper ? myFirst : first };
  const tracked = ws ? ws.timerAccumMs + (ws.timerStartedAt ? Math.max(0, now - ws.timerStartedAt) : 0) : 0;
  const secs = Math.floor(tracked / 1000);
  const hh = Math.floor(secs / 3600);
  const clock = hh ? `${hh}:${pad(Math.floor((secs % 3600) / 60))}:${pad(secs % 60)}` : `${pad(Math.floor(secs / 60))}:${pad(secs % 60)}`;
  const items = ws?.checklist ?? [];
  const done = items.filter((x) => x.done).length;
  const suggested = checklistSuggestions(listing, items.map((x) => x.text));
  const mats = ws?.materials ?? [];
  const photos = ws?.photos ?? [];
  const befores = photos.filter((p) => p.phase === 'BEFORE');
  const afters = photos.filter((p) => p.phase === 'AFTER');
  const pairs = Math.min(befores.length, afters.length);
  const phaseLabel: Record<JobPhotoPhase, string> = { BEFORE: old.before, AFTER: old.after, DURING: old.during };
  const cat = categoryArtId(listing?.category.slug ?? 'annet');
  const scheduledAt = agreement?.scheduledAt ?? proposal.scheduledAt;
  // mid-line a weekday is lowercase («Hjelp med flytting · lørdag kl. 10:00», copy standard)
  const freeText = agreement?.scheduledText ?? proposal.scheduledText ?? '';
  const timeText = scheduledAt ? `kl. ${formatTime(scheduledAt)}` : freeText.charAt(0).toLowerCase() + freeText.slice(1);
  const jobTitle = listing?.title ?? '';
  const place = listing ? listing.location.place || listing.location.municipality : undefined;
  // «Jobbdag · i dag» on the day; another day says which («Jobbdag · søn 27. des»)
  const title = !scheduledAt ? old.title : dayOffset(scheduledAt) === 0 ? t.titleToday : t.titleOn(shortDate(scheduledAt).toLowerCase());

  // ---- where things stand (0074: confirmed, on the way, arrived; then the job is done)
  const att = attendanceOf(agreement);
  // «Ferdig» once the helper has said the job is done (the owner then confirms it on Fullfør)
  const ls = listing?.status;
  const finished = ls === 'COMPLETION_SENT' || ls === 'COMPLETED' || ls === 'REVIEWED';
  const step = finished ? 3 : STEP[att];
  const warned = !iAmHelper && att === 'none' && !!agreement?.ownerWarnedAt;
  const at = (iso?: string | null) => (iso ? formatTime(iso) : '');
  const confirmedAt = at(agreement?.helperConfirmedAt ?? agreement?.agreedAt);
  // only the latest status has a time on the server, so an earlier step keeps its label without one
  const stepTimes = [confirmedAt, att === 'onTheWay' ? at(agreement?.helperStatusAt) : '', att === 'arrived' ? at(agreement?.helperStatusAt) : '', ''];
  const hero: [string, string] = iAmHelper
    ? finished
      ? [t.hDone, t.hDoneSub(first)]
      : {
          none: [t.hConfirm(first), t.hConfirmSub] as [string, string],
          confirmed: [t.hReady, t.hReadySub(first)] as [string, string],
          onTheWay: [t.hWay, t.hWaySub(first)] as [string, string],
          arrived: [t.hThere, t.hThereSub(first)] as [string, string],
        }[att]
    : finished
      ? [t.cDone, t.cDoneSub]
      : {
          none: [t.cWait(first), t.cWaitSub] as [string, string],
          confirmed: [t.cComing(first), t.cComingSub(stepTimes[0])] as [string, string],
          onTheWay: [t.cWay(first), t.cWaySub(timeText)] as [string, string],
          arrived: [t.cThere(first), t.cThereSub(at(agreement?.helperStatusAt))] as [string, string],
        }[att];

  // ---- the helper's button: Jeg kommer → Jeg er på vei → Jeg er framme → Jobben er ferdig
  const repeating = isRepeating(agreement);
  const nextLabel = att === 'none' ? t.next.confirm : att === 'confirmed' ? t.next.way : att === 'onTheWay' ? t.next.there : t.next.done;
  const busy = confirm.isPending || helperStatus.isPending;
  const nextStep = () => {
    if (busy) return;
    if (att === 'arrived') {
      // a fast avtale is finished once, when the season is over (0101)
      safePush(repeating ? `/avtale/${proposalId}` : `/fullfor/${proposalId}`);
      return;
    }
    // «framme» asks first whether to share roughly where the helper is (ArrivedSheet, 0078)
    if (att === 'onTheWay') {
      setArrivedOpen(true);
      return;
    }
    const onError = (e: unknown) => toast.error(serverMessage(e, nb.toast.genericError));
    if (att === 'none') {
      confirm.mutate(undefined, {
        onSuccess: () => {
          haptics.success();
          toast.success(t.toldConfirm(first), { icon: 'check' });
        },
        onError,
      });
      return;
    }
    helperStatus.mutate('ON_THE_WAY', {
      onSuccess: () => {
        haptics.success();
        toast.success(t.toldWay(first), { icon: 'check' });
      },
      onError,
    });
  };

  const canNoShow = canReportNoShow(proposal, agreement, me.id, false);
  const phone = contact?.phone?.replace(/\s/g, '');
  const otherRating = other?.rating?.count ? ratingText(other.rating.average) : '';
  // the helper who can't come cancels on the avtale (late cancels count half, 0074); the owner reports
  const wrong = iAmHelper ? () => safePush(`/avtale/${proposalId}`) : canNoShow ? () => safePush(`/uteblitt/ny?avtale=${proposalId}`) : undefined;

  // «Jeg tar med strøsand» only makes sense on a snow job
  const helperQuick = listing?.category.slug === 'snomaking' ? t.quickHelper : t.quickHelper.slice(0, 2);
  const quickSend = (msg: string) => {
    if (!proposal.conversationId) return;
    send.mutate(msg, {
      onSuccess: () => toast.success(old.sent(msg), { icon: 'send' }),
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };

  // «Start» / «Stopp»: a stop is a pause – Start carries on from the same time, as in the design
  const toggleTimer = () => {
    haptics.light();
    update.mutate({ kind: 'toggleTimer' });
    toast.info(running ? nb.jobWorkspace.pausedToast : tracked > 0 ? nb.jobWorkspace.resumedToast : nb.jobWorkspace.startedToast, { icon: running ? 'pause' : 'play' });
  };
  const toggleItem = (id: string) => {
    const it = items.find((x) => x.id === id);
    haptics.light();
    update.mutate({ kind: 'toggleChecklist', itemId: id });
    if (it && !it.done && items.every((x) => x.id === id || x.done)) toast.success(t.allDone, { icon: 'check' });
  };
  // «Fra oppdraget»: what the owner ticked when posting (Plen, Hekk …) becomes the list in one tap.
  // One after another: each answer replaces the cached list, so parallel calls could land out of order.
  const addSuggested = async (texts: string[]) => {
    if (adding) return;
    setAdding(true);
    haptics.light();
    try {
      for (const s of texts) await update.mutateAsync({ kind: 'addChecklist', text: s });
      toast.success(texts.length > 1 ? nb.jobWorkspace.suggestAddedMany(texts.length) : t.added, { icon: 'plus' });
    } catch (e) {
      toast.error(serverMessage(e, nb.jobWorkspace.suggestFailed));
    } finally {
      setAdding(false);
    }
  };
  // the design's button is off until there are two letters
  const canAdd = newItem.trim().length >= 2;
  const addItem = () => {
    if (!canAdd) return;
    update.mutate({ kind: 'addChecklist', text: newItem.trim() });
    setNewItem('');
    toast.success(t.added, { icon: 'plus' });
  };
  const setWho = (it: ChecklistItem, who: JobParty | undefined) => {
    setTaskMenu(null);
    haptics.light();
    update.mutate({ kind: 'setChecklistWho', itemId: it.id, who });
  };
  const removeItem = (it: ChecklistItem) => {
    setTaskMenu(null);
    update.mutate({ kind: 'removeChecklist', itemId: it.id });
    toast.info(t.removed, { icon: 'x' });
  };
  const addPhoto = async (phase: JobPhotoPhase) => {
    if (uploading) return;
    setUploading(true);
    try {
      const res = await pickAndUploadMany({ bucket: 'listing-images', folder: me.id, max: 10, video: true });
      for (const r of res) update.mutate({ kind: 'addPhoto', url: r.publicUrl, phase });
      if (res.length) {
        setPhotoPick(false);
        setSheet(null);
        toast.success(t.photoShared, { icon: 'image' });
      }
    } catch (e) {
      toast.error((e as Error).message || nb.jobWorkspace.uploadFailed);
    } finally {
      setUploading(false);
    }
  };
  // «Mari kjøper», «Jonas tar med», «Jonas legger ut»
  const payerLabel = (payer: MaterialPayer) =>
    payer === 'CLIENT' ? t.buys(party.CLIENT) : payer === 'HELPER' ? t.brings(party.HELPER) : t.outlay(party.HELPER);
  const whoOf = (it: ChecklistItem) => (it.who ? party[it.who] : '');

  return (
    <View style={styles.wrap}>
      <LiveTimer running={running} startedAt={ws?.timerStartedAt} title={jobTitle} proposalId={proposalId} />
      <SubHeader
        title={title}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/avtaler'))}
        right={<IconButton icon="more" variant="flat" accessibilityLabel={t.toolsAria} onPress={() => setSheet('tools')} />}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: BAR_SPACE + insets.bottom }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* `.jd-hero` */}
        <View style={styles.hero} testID="jd-hero">
          <Text style={text.xaJdSmall}>{iAmHelper ? t.jobLineHelper(jobTitle, first, timeText) : t.jobLine(jobTitle, timeText)}</Text>
          <Text style={[text.xaHeroTitle, styles.mt8]} {...HEADING_2}>{hero[0]}</Text>
          <Text style={[text.xaHeroP, styles.heroP, styles.mt6]}>{hero[1]}</Text>
          {/* `.jd-tl` – four steps with a line behind them */}
          <View style={styles.tl} accessibilityRole="list" accessibilityLabel={t.stepsAria}>
            <View style={styles.tlLine} />
            {old.steps.map((label, i) => {
              const isDone = i < step;
              const isNow = i === step;
              const time = i <= step ? stepTimes[i] : '';
              return (
                <View
                  key={label}
                  style={styles.st}
                  accessible
                  accessibilityLabel={t.stepAria(label, isDone ? t.stepDone : isNow ? t.stepNow : '', time)}
                  testID={`jd-step-${i}`}
                >
                  {/* a 3 px ink ring stops the line short of the dot; «nå» also gets the lime halo */}
                  <View style={styles.slot}>
                    {isNow ? <View style={styles.halo} /> : null}
                    <View style={styles.ring} />
                    <View style={[styles.dot, isDone && styles.dotDone, isNow && styles.dotNow]}>
                      {isDone ? <Icon name="check" size={13} color={colors.ink} /> : isNow ? null : <Icon name="clock" size={13} color={colors.xaStepTodo} />}
                    </View>
                  </View>
                  <Text style={[text.xaStep, !isDone && !isNow && styles.todo]}>{label}</Text>
                  <Text style={text.xaStepTime}>{time}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {warned ? (
          <View style={styles.warn} accessibilityRole="alert">
            <View style={styles.row10}>
              <Icon name="alert" size={19} color={colors.ink} />
              <Text style={text.bodySemi}>{old.warnedTitle}</Text>
            </View>
            <Text style={text.tSmall}>{old.warnedBody}</Text>
            <View style={styles.row8}>
              <Button label={old.write} variant="white" size="sm" block={false} onPress={openChat} style={styles.flex} />
              {canNoShow ? <Button label={old.findOther} variant="ink" size="sm" block={false} onPress={() => safePush(`/uteblitt/ny?avtale=${proposalId}`)} style={styles.flex} /> : null}
            </View>
          </View>
        ) : null}

        {/* `.jd-who` – the other person, Chat on the right */}
        <View style={styles.who} testID="jd-who">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={other?.displayName ?? first}
            onPress={() => otherId && safePush(`/profil/${otherId}`)}
            style={({ pressed }) => [styles.whoMain, pressed && styles.dim]}
          >
            <Avatar initials={other?.initials ?? '·'} uri={other?.avatarUrl} seed={otherId} size={48} />
            <View style={styles.flex}>
              <Text style={text.xaWhoB} numberOfLines={1}>
                {other?.displayName ?? ''}
              </Text>
              <Text style={[text.xaWhoSmall, styles.mt2]}>{iAmHelper ? t.roleClient(place ?? '') : t.roleHelper(otherRating)}</Text>
            </View>
          </Pressable>
          {phone ? <IconButton icon="phone" variant="flat" accessibilityLabel={old.callTo(first)} onPress={() => void Linking.openURL(`tel:${phone}`)} /> : null}
          <Button label={nb.xa.chat} icon="msg" variant="fill" size="sm" block={false} accessibilityLabel={old.writeTo(first)} onPress={openChat} />
        </View>

        {/* `.jd-qr` – quick replies, sent straight into the chat */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.qr} accessibilityLabel={t.quickAria}>
          {(iAmHelper ? helperQuick : old.quickClient).map((q) => (
            <Chip key={q} label={q} onPress={() => quickSend(q)} />
          ))}
        </ScrollView>

        {/* `.jd-wx` – the real forecast for the job, from MET */}
        {!warned ? <WeatherNote category={cat} dateISO={scheduledAt} municipality={listing?.location.municipality} style={styles.wx} /> : null}

        <View style={styles.px}>
          {/* `.xd-sec` Sjekkliste – always open */}
          <Sec title={t.checklist} right={<Text style={text.xaRowSmall}>{t.countOf(done, items.length)}</Text>} line={false} style={styles.ckSec}>
            {items.map((it) => {
              const who = whoOf(it);
              return (
                <Pressable
                  key={it.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: it.done }}
                  accessibilityLabel={who ? `${it.text}, ${t.whoIs(who)}` : it.text}
                  accessibilityHint={t.moreHint}
                  onPress={() => toggleItem(it.id)}
                  onLongPress={() => setTaskMenu(it)}
                  style={({ pressed }) => [styles.ck, pressed && styles.dim]}
                  testID="jd-ck"
                >
                  <View style={[styles.ckBox, it.done && styles.ckOn]}>{it.done ? <Icon name="check" size={14} color={colors.white} /> : null}</View>
                  <Text style={[text.xaCk, styles.flex, it.done && styles.ckDone]}>{it.text}</Text>
                  {who ? <Text style={text.xaRowSmall}>{who}</Text> : null}
                </Pressable>
              );
            })}
            {suggested.length ? (
              <View testID="checklist-suggest" style={styles.sugWrap}>
                <View style={styles.sugHead}>
                  <Text style={[text.cap, styles.flex]}>{old.fromListing}</Text>
                  {suggested.length > 1 ? <TextLink label={old.addAll} icon={null} onPress={() => void addSuggested(suggested)} /> : null}
                </View>
                <View style={styles.sug}>
                  {suggested.map((s) => (
                    <Chip key={s} label={s} icon="plus" size="sm" accessibilityLabel={old.addTaskAria(s)} onPress={adding ? undefined : () => void addSuggested([s])} />
                  ))}
                </View>
              </View>
            ) : null}
            {/* `.jd-add` */}
            <View style={styles.add}>
              <TextInput
                value={newItem}
                onChangeText={setNewItem}
                onSubmitEditing={addItem}
                returnKeyType="done"
                placeholder={t.addPh}
                placeholderTextColor={colors.placeholder}
                accessibilityLabel={t.newAria}
                maxLength={120}
                style={styles.addInput}
              />
              <Button label={t.add} variant="fill" size="sm" block={false} disabled={!canAdd} onPress={addItem} style={styles.addBtn} />
            </View>
          </Sec>

          <TryggTurRow onPress={() => setSheet('trip')} />
          <Row icon="montering" title={t.tools} sub={t.toolsSub} onPress={() => setSheet('tools')} line={false} testID="jd-tools" />
        </View>
      </ScrollView>

      {/* `.jd-bar` */}
      <BottomBar testID="jd-bar">
        {iAmHelper ? (
          finished ? (
            <Button label={old.toAvtale} variant="outline" onPress={() => safePush(`/avtale/${proposalId}`)} style={styles.flex} />
          ) : (
            <Button label={nextLabel} loading={busy} loadingLabel={old.sending} onPress={nextStep} style={styles.flex} testID="jd-next" />
          )
        ) : repeating ? (
          <Button label={old.toAvtale} icon="repeat" variant="outline" onPress={() => safePush(`/avtale/${proposalId}`)} style={styles.flex} />
        ) : (
          // outlined until the helper is there, then the main thing to do
          <Button label={old.finish} variant={step < 2 ? 'outline' : 'ink'} onPress={() => safePush(`/fullfor/${proposalId}`)} style={styles.flex} testID="jd-finish" />
        )}
      </BottomBar>

      <TryggTurSheet
        visible={sheet === 'trip'}
        onClose={() => setSheet(null)}
        context={{ proposalId, title: jobTitle, who: other?.displayName, place }}
        iAmHelper={iAmHelper}
        onWrong={wrong}
      />

      {/* Verktøy – an info sheet with ✕ */}
      <Sheet visible={sheet === 'tools'} onClose={() => setSheet(null)} title={t.tools} scroll testID="jd-tools-sheet">
        {/* `.jd-tm` */}
        <View style={styles.tm}>
          <View style={styles.flex}>
            <Text style={text.xaRowSmall}>{t.workTime}</Text>
            <Text style={[text.xaTimer, styles.mt4]} accessibilityRole="timer" accessibilityLabel={nb.jobWorkspace.timerA11y(hh, Math.floor((secs % 3600) / 60))}>
              {clock}
            </Text>
          </View>
          <Button label={running ? t.stop : t.start} size="sm" block={false} onPress={toggleTimer} testID="jd-timer" />
        </View>

        <Text style={[text.label, styles.lab]}>{t.materials}</Text>
        {matForm ? (
          <MaterialForm
            payerLabel={payerLabel}
            onCancel={() => setMatForm(false)}
            onAdd={(label, amountKr, payer) => {
              update.mutate({ kind: 'addMaterial', label, amountKr, payer });
              setMatForm(false);
              toast.success(nb.jobWorkspace.matAdded(label), { icon: 'plus' });
            }}
          />
        ) : (
          <>
            {mats.length === 0 ? <Text style={[text.xaRowSmall, styles.emptyMat]}>{old.noMaterials}</Text> : null}
            {/* `.xd-price` – the thing on the left, who sorts it out on the right */}
            {mats.map((m) => (
              <Pressable
                key={m.id}
                accessibilityRole="button"
                accessibilityLabel={`${m.label}, ${m.amountKr ? `ca. ${groupThousands(m.amountKr)} kr` : t.ownGear}, ${payerLabel(m.payer ?? 'CLIENT')}`}
                accessibilityHint={old.removeHint}
                onLongPress={() => update.mutate({ kind: 'removeMaterial', itemId: m.id })}
                style={styles.price}
              >
                <View style={styles.priceL}>
                  <Text style={text.xaPriceL}>{m.label}</Text>
                  <Text style={text.xaRowSmall}>{m.amountKr ? `ca. ${groupThousands(m.amountKr)} kr` : t.ownGear}</Text>
                </View>
                <Text style={[text.xaPriceB, styles.priceR]}>{payerLabel(m.payer ?? 'CLIENT')}</Text>
              </Pressable>
            ))}
            {mats.some((m) => m.amountKr > 0) ? <PaymentNote style={styles.mt6} /> : null}
            <TextLink label={t.addMaterial} icon="plus" onPress={() => setMatForm(true)} style={styles.mt10} />
          </>
        )}

        {/* the photos shared so far, before/after pairs first */}
        {photos.length ? (
          <View style={styles.mt16}>
            {Array.from({ length: pairs }, (_, i) => (
              <View key={befores[i].id} style={styles.pair}>
                <BeforeAfter before={befores[i].url} after={afters[i].url} accessibilityLabel={old.compare(i + 1)} />
              </View>
            ))}
            <View style={styles.pgrid}>
              {photos.map((p) => (
                <View key={p.id} style={styles.ph} accessible accessibilityRole="image" accessibilityLabel={p.caption ?? phaseLabel[p.phase]}>
                  <CategoryArt category={cat} uri={p.url} width="100%" height="100%" radius={radius.thumb} />
                  <Text style={styles.phTag} numberOfLines={1}>
                    {p.caption ?? (p.at ? `${phaseLabel[p.phase]} · ${formatTime(p.at)}` : phaseLabel[p.phase])}
                  </Text>
                </View>
              ))}
              <View style={styles.ph}>
                <PhotoAddTile onPress={() => setPhotoPick(true)} label={old.add} />
              </View>
            </View>
          </View>
        ) : null}

        {/* `.xopt` Del et bilde → when it was taken → the picker */}
        <View style={styles.mt6}>
          <OptionRow icon="camera" title={t.photo} sub={t.photoSub} onPress={() => setPhotoPick((o) => !o)} last testID="jd-photo" />
        </View>
        {photoPick ? (
          <View>
            <Text style={[text.xaRowSmall, styles.mt6]}>{t.photoWhich}</Text>
            <View style={[styles.row8, styles.mt10]}>
              <Button label={old.before} variant="fill" size="sm" block={false} disabled={uploading} onPress={() => void addPhoto('BEFORE')} style={styles.flex} />
              <Button label={old.during} variant="fill" size="sm" block={false} disabled={uploading} onPress={() => void addPhoto('DURING')} style={styles.flex} />
              <Button label={uploading ? old.uploading : old.after} size="sm" block={false} disabled={uploading} onPress={() => void addPhoto('AFTER')} style={styles.flex} />
            </View>
            <Text style={[text.cap, styles.mt10]}>{old.sharedWith(first)}</Text>
          </View>
        ) : null}
      </Sheet>

      {/* long press on a task – a menu: no title, no ✕ */}
      <Sheet visible={!!taskMenu} onClose={() => setTaskMenu(null)} kind="menu" testID="jd-task-menu">
        {taskMenu ? (
          <>
            <OptionRow title={t.shared} selected={!taskMenu.who} onPress={() => setWho(taskMenu, undefined)} />
            <OptionRow title={t.whoIs(party.CLIENT)} selected={taskMenu.who === 'CLIENT'} onPress={() => setWho(taskMenu, 'CLIENT')} />
            <OptionRow title={t.whoIs(party.HELPER)} selected={taskMenu.who === 'HELPER'} onPress={() => setWho(taskMenu, 'HELPER')} />
            <OptionRow icon="trash" title={t.remove} danger last onPress={() => removeItem(taskMenu)} />
          </>
        ) : null}
      </Sheet>

      {iAmHelper ? <ArrivedSheet visible={arrivedOpen} onClose={() => setArrivedOpen(false)} proposalId={proposalId} otherFirst={first} /> : null}
    </View>
  );
}

/** «Legg til materialer» in Verktøy: what, about how much, and who sorts it out. */
function MaterialForm({ onAdd, onCancel, payerLabel }: { onAdd: (label: string, kr: number, payer: MaterialPayer) => void; onCancel: () => void; payerLabel: (p: MaterialPayer) => string }) {
  const t = nb.tb27.jd;
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [payer, setPayer] = useState<MaterialPayer>('CLIENT');
  const [err, setErr] = useState(0);
  const save = () => {
    const n = name.trim();
    if (!n) {
      setErr((e) => e + 1);
      return;
    }
    onAdd(n, Number(amount) || 0, payer);
  };
  return (
    <View>
      <Field label={t.what}>
        <Input
          value={name}
          onChangeText={(v) => {
            setName(v);
            setErr(0);
          }}
          placeholder={t.whatPh}
          error={err > 0}
          maxLength={60}
          accessibilityLabel={t.what}
        />
        {err > 0 ? <ErrorText shakeKey={err}>{t.whatErr}</ErrorText> : null}
      </Field>
      <Field label={t.amount} style={styles.mt14}>
        <AmountInput value={amount} onChangeText={setAmount} accessibilityLabel={t.amount} />
      </Field>
      <PaymentNote style={styles.mt6} />
      <Text style={[text.label, styles.whoLabel]}>{t.whoSorts}</Text>
      <Segmented
        accessibilityLabel={t.whoSorts}
        value={payer}
        onChange={setPayer}
        options={(['CLIENT', 'HELPER', 'HELPER_OUTLAY'] as MaterialPayer[]).map((v) => ({ value: v, label: payerLabel(v) }))}
      />
      <View style={[styles.row8, styles.mt18]}>
        <Button label={t.cancel} variant="fill" block={false} onPress={onCancel} style={styles.flex} />
        <Button label={t.add} block={false} onPress={save} style={styles.flex} />
      </View>
    </View>
  );
}

/** Loading: the hero, the person and the checklist as grey shapes. */
function JobbdagSkeleton() {
  return (
    <View style={styles.wrap}>
      <SubHeader title={nb.tb27.jd.title} />
      <View style={[styles.px, styles.gap14, styles.mt4]}>
        <Skeleton width="100%" height={200} radius={radius.hero} />
        <Skeleton width="100%" height={56} radius={radius.m} />
        <Skeleton width="100%" height={60} radius={radius.m} />
        <Skeleton width="100%" height={240} radius={radius.m} />
      </View>
    </View>
  );
}

// Avatar 48 + gap + room for «Oppdragsgiver · Follebu»: on a 390 or 360 pt screen the buttons still fit beside it.
const WHO_MIN = 150;

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.white },
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  gap14: { gap: 14 },
  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  row8: { flexDirection: 'row', gap: 8 },
  row10: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dim: { opacity: 0.7 },
  // `.jd-hero`: margin 4 20 0, padding 18, radius 24, ink
  hero: { marginTop: 4, marginHorizontal: screenPadding, padding: 18, borderRadius: radius.hero, backgroundColor: colors.ink },
  heroP: { color: colors.xaHeroSub },
  // `.jd-tl`: four equal columns, margin-top 18, the line from the first to the last dot at top 11
  tl: { flexDirection: 'row', marginTop: 18 },
  tlLine: { position: 'absolute', left: '12.5%', right: '12.5%', top: 11, height: 2, backgroundColor: colors.xaStepLine },
  st: { flex: 1, alignItems: 'center', gap: 6 },
  todo: { color: colors.xaStepTodo },
  // `.d`: 24 round on a 3 px ink ring; `.now` adds a 3 px lime halo outside the ring
  slot: { width: 24, height: 24 },
  halo: { position: 'absolute', top: -6, left: -6, width: 36, height: 36, borderRadius: radius.pill, backgroundColor: colors.xaNowRing },
  ring: { position: 'absolute', top: -3, left: -3, width: 30, height: 30, borderRadius: radius.pill, backgroundColor: colors.ink },
  dot: { width: 24, height: 24, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.xaStepDot },
  dotDone: { backgroundColor: colors.lime },
  dotNow: { backgroundColor: colors.white },
  warn: { marginTop: 14, marginHorizontal: screenPadding, borderRadius: radius.note, backgroundColor: colors.warnT, padding: 16, gap: 10 },
  // `.jd-who`: gap 12, margin 16 20 0
  // wraps so a narrow screen or large text puts the call and Chat buttons under the name, instead of
  // cutting the name to «And…» and breaking «Oppdragsgiver» mid-word (300 pt check, stress round 4)
  who: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginTop: 16, marginHorizontal: screenPadding },
  // the name block takes the row; at least WHO_MIN wide before the buttons have to go to the next line
  whoMain: { flexGrow: 1, flexShrink: 1, flexBasis: WHO_MIN, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  // `.jd-qr`: gap 8, padding 12 20 0
  qr: { gap: 8, paddingTop: 12, paddingHorizontal: screenPadding },
  wx: { marginTop: 16, marginHorizontal: screenPadding },
  ckSec: { paddingBottom: 12 },
  // `.jd-ck`: gap 14, padding 12 0, line2 under each
  ck: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  ckBox: { width: 26, height: 26, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.ringControl, alignItems: 'center', justifyContent: 'center' },
  ckOn: { backgroundColor: colors.ok, borderColor: colors.ok },
  ckDone: { color: colors.mute, textDecorationLine: 'line-through' },
  sugWrap: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  sugHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12, paddingBottom: 8 },
  sug: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 },
  // `.jd-add`: gap 8, margin-top 10; both 46 high
  add: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  addInput: {
    // may shrink below its own width: on a small phone the button was pushed out of the card (2026-11-19)
    flex: 1,
    minWidth: 0,
    height: 46,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.ringInput,
    paddingHorizontal: 16,
    ...text.input,
    backgroundColor: colors.white,
  },
  addBtn: { minHeight: 46 },
  // `.jd-tm`: padding 16, radius 16, warm with a sand ring
  tm: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: radius.m, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  lab: { marginTop: 16, marginBottom: 2 },
  emptyMat: { paddingVertical: 10 },
  // `.xd-price`: label left, value right (may wrap, right-aligned), padding 12 0, line2 under
  price: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  priceL: { flexShrink: 0, maxWidth: '50%' },
  priceR: { flexShrink: 1, textAlign: 'right' },
  whoLabel: { marginTop: 16, marginBottom: 10 },
  pair: { borderRadius: radius.thumb, overflow: 'hidden', marginBottom: 12 },
  pgrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ph: { width: '31.6%', aspectRatio: 1, borderRadius: radius.thumb, overflow: 'hidden', backgroundColor: colors.fill },
  // on a real photo the caption needs its own dark chip to stay readable
  phTag: {
    ...text.cap,
    position: 'absolute',
    left: 6,
    bottom: 6,
    maxWidth: '90%',
    paddingHorizontal: 7,
    minHeight: 20,
    lineHeight: 20,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.galleryCap,
    color: colors.white,
  },
});

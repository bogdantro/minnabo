import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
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
  useProposalsForListing,
  useSendMessage,
  useSetHelperStatus,
  useUpdateJobWorkspace,
  useSharedContact,
} from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { formatTime, shortDate } from '@/lib/datetime';
import { parseDurationHours } from '@/lib/deviceCalendar';
import { haptics } from '@/lib/haptics';
import { safeNavigate, safePush } from '@/lib/nav';
import { WeatherNote } from '@/components/WeatherNote';
import { toast } from '@/lib/toast';
import { pickAndUploadMany } from '@/lib/uploads';
import { colors, fonts, screenPadding, shadow, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import { TryggTurRow, TryggTurSheet } from '@/components/jobbdag/TryggTurSheet';
import { NoShowSheet } from '@/components/rescue/NoShowSheet';
import { ArrivedSheet } from '@/components/rescue/ArrivedSheet';
import { attendanceOf, canReportNoShow, type Attendance } from '@/domain/noShow';
import { isRepeating } from '@/domain/repeat';
import { serverMessage } from '@/lib/errors';
import { BeforeAfter } from '@/components/BeforeAfter';
import { checklistSuggestions } from '@/domain/checklist';
import {
  ActionBar,
  AmountInput,
  Avatar,
  Button,
  CategoryArt,
  Checkbox,
  Chip,
  ChipRow,
  ErrorText,
  Field,
  Icon,
  IconButton,
  Input,
  ListGroup,
  ListRow,
  PaymentNote,
  PhotoAddTile,
  Screen,
  Segmented,
  Sheet,
  Skeleton,
  StatusTag,
  SubHeader,
  TextLink,
  type IconName,
} from '@/components/ui';
import type { ChecklistItem, JobParty, JobPhotoPhase, MaterialPayer } from '@/domain/types';

type Tool = 'tid' | 'mat' | 'bilder';
type Run = 'idle' | 'running' | 'paused' | 'stopped';
const pad = (n: number) => String(n).padStart(2, '0');
const dur = (ms: number) => {
  const min = Math.floor(ms / 60_000);
  const h = Math.floor(min / 60);
  return h ? `${h} t ${min % 60} min` : `${min} min`;
};
const RANK: Record<Attendance, number> = { none: -1, confirmed: 0, onTheWay: 1, arrived: 2 };
const STEP_ICONS: IconName[] = ['check', 'nav', 'pin', 'checks'];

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
 * Jobbdag (design/2027/screens/Jobbdag.dc.html): where things stand today (avtalt → på vei →
 * framme → ferdig), the other person one tap away, the checklist folded, and Trygg tur and
 * Verktøy (tid, materialer, bilder) in sheets.
 */
export function JobbdagScreen({ proposalId }: { proposalId: string }) {
  const t = nb.tb27.jd;
  const router = useRouter();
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
  const offers = useProposalsForListing(proposal?.listingId ?? '');
  const [noShowOpen, setNoShowOpen] = useState(false);

  const [sheet, setSheet] = useState<'trip' | 'tools' | null>(null);
  const [tool, setTool] = useState<Tool>('tid');
  const [listOpen, setListOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [newItem, setNewItem] = useState('');
  const [adding, setAdding] = useState(false);
  const [arrivedOpen, setArrivedOpen] = useState(false);
  const [matForm, setMatForm] = useState(false);
  const [photoPick, setPhotoPick] = useState(false);
  const [uploading, setUploading] = useState(false);

  const running = ws?.timerStartedAt != null;
  // the clock also ticks during a pause ("Pauser" counts up)
  const ticking = running || ws?.pausedAt != null;
  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [ticking]);

  if (!proposal) {
    if (isLoading) return <JobbdagSkeleton />;
    return <FallbackScreen status={isError ? 'error' : 'empty'} onRetry={() => refetch()} title={t.title} />;
  }

  const first = (other?.displayName ?? '').split(' ')[0];
  const run: Run = running ? 'running' : ws?.timerStoppedAt ? 'stopped' : ws && ws.timerAccumMs > 0 ? 'paused' : 'idle';
  const paused = ws ? ws.pausedMs + (ws.pausedAt ? Math.max(0, now - ws.pausedAt) : 0) : 0;
  // CLIENT posted the oppdrag (received the tilbud), HELPER sent it.
  const iAmHelper = proposal.fromProfileId === me.id;
  const myFirst = me.displayName.split(' ')[0];
  const party: Party = {
    CLIENT: iAmHelper
      ? { name: first, initials: other?.initials ?? '·', uri: other?.avatarUrl, me: false }
      : { name: myFirst, initials: me.initials, uri: me.avatarUrl, me: true },
    HELPER: iAmHelper
      ? { name: t.me, initials: me.initials, uri: me.avatarUrl, me: true }
      : { name: first, initials: other?.initials ?? '·', uri: other?.avatarUrl, me: false },
  };
  const tracked = ws ? ws.timerAccumMs + (ws.timerStartedAt ? Math.max(0, now - ws.timerStartedAt) : 0) : 0;
  const secs = Math.floor(tracked / 1000);
  const hh = Math.floor(secs / 3600);
  const mm = Math.floor((secs % 3600) / 60);
  const ss = secs % 60;
  const estText = agreement?.durationText ?? proposal.durationText ?? listing?.task?.durationText;
  const estMs = estText ? parseDurationHours(estText) * 3_600_000 : 0;
  const pct = estMs ? Math.min(100, Math.round((tracked / estMs) * 100)) : 0;
  const items = ws?.checklist ?? [];
  const done = items.filter((x) => x.done).length;
  const suggested = checklistSuggestions(listing, items.map((x) => x.text));
  const mats = ws?.materials ?? [];
  const sum = mats.reduce((a, m) => a + m.amountKr, 0);
  const photos = ws?.photos ?? [];
  const befores = photos.filter((p) => p.phase === 'BEFORE');
  const afters = photos.filter((p) => p.phase === 'AFTER');
  const pairs = Math.min(befores.length, afters.length);
  const phaseLabel: Record<JobPhotoPhase, string> = { BEFORE: t.before, AFTER: t.after, DURING: t.during };
  const cat = categoryArtId(listing?.category.slug ?? 'annet');
  const scheduledAt = agreement?.scheduledAt ?? proposal.scheduledAt;
  const timeText = scheduledAt ? `kl. ${formatTime(scheduledAt)}` : (agreement?.scheduledText ?? proposal.scheduledText ?? '');
  const jobTitle = listing?.title ?? '';
  const place = listing ? listing.location.place || listing.location.municipality : undefined;

  // ---- where things stand today (0074: confirmed, on the way, arrived)
  const att = attendanceOf(agreement);
  const rank = RANK[att];
  const warned = !iAmHelper && att === 'none' && !!agreement?.ownerWarnedAt;
  const at = (iso?: string | null) => (iso ? formatTime(iso) : '');
  const stepTimes = [at(agreement?.helperConfirmedAt), att === 'onTheWay' ? at(agreement?.helperStatusAt) : '', att === 'arrived' ? at(agreement?.helperStatusAt) : '', ''];
  const status = iAmHelper
    ? {
        none: [t.helperNone(first), t.helperNoneSub],
        confirmed: [t.helperConfirmed, t.helperConfirmedSub],
        onTheWay: [t.helperOnTheWay, t.helperOnTheWaySub(first)],
        arrived: [t.helperArrived, t.helperArrivedSub],
      }[att]
    : {
        none: [t.clientNone(first), t.clientNoneSub],
        confirmed: [t.clientConfirmed(first), t.confirmedAt(stepTimes[0])],
        onTheWay: [t.clientOnTheWay(first), t.clientOnTheWaySub(scheduledAt ? `kl. ${formatTime(scheduledAt)}` : '')],
        arrived: [t.clientArrived(first), t.arrivedAt(at(agreement?.helperStatusAt))],
      }[att];
  const next = !iAmHelper ? null : att === 'none' ? t.confirm : att === 'confirmed' ? t.onTheWay : att === 'onTheWay' ? t.arrived : null;
  const busy = confirm.isPending || helperStatus.isPending;
  const nextStep = () => {
    if (busy) return;
    // «framme» asks first whether to share roughly where the helper is (ArrivedSheet, 0078)
    if (att === 'onTheWay') {
      setArrivedOpen(true);
      return;
    }
    const onSuccess = () => {
      haptics.success();
      toast.success(t.toldFirst(first), { icon: 'check', bottom: 150 });
    };
    const onError = (e: unknown) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: 150 });
    if (att === 'none') confirm.mutate(undefined, { onSuccess, onError });
    else helperStatus.mutate('ON_THE_WAY', { onSuccess, onError });
  };

  const canNoShow = canReportNoShow(proposal, agreement, me.id, false);
  const offerPost = listing?.type === 'SERVICE_OFFER';
  const otherOffers = offerPost ? 0 : (offers.data ?? []).filter((p) => p.id !== proposalId && (p.status === 'SENT' || p.status === 'REVISION_PENDING')).length;
  const phone = contact?.phone?.replace(/\s/g, '');
  const ratingText = other?.rating?.count ? other.rating.average.toFixed(1).replace('.', ',') : '';
  // the helper who can't come cancels on the avtale (late cancels count half, 0074); the owner reports
  const wrong = iAmHelper ? () => safePush(`/avtale/${proposalId}`) : canNoShow ? () => setNoShowOpen(true) : undefined;

  const quickSend = (msg: string) => {
    if (!proposal.conversationId) return;
    send.mutate(msg, {
      onSuccess: () => toast.success(t.sent(msg), { icon: 'send', bottom: 150 }),
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: 150 }),
    });
  };

  const toggleTimer = () => {
    haptics.light();
    update.mutate({ kind: 'toggleTimer' });
  };
  const start = () => {
    if (!running) toggleTimer();
    toast.info(run === 'paused' ? nb.jobWorkspace.resumedToast : nb.jobWorkspace.startedToast, { icon: 'play', bottom: 150 });
  };
  const pause = () => {
    if (running) toggleTimer();
    toast.info(nb.jobWorkspace.pausedToast, { icon: 'pause', bottom: 150 });
  };
  const stop = () => {
    haptics.light();
    update.mutate({ kind: 'stopTimer' });
    toast.info(nb.jobWorkspace.stoppedToast(dur(tracked)), { icon: 'clock', bottom: 150 });
  };
  const toggleItem = (id: string) => {
    const it = items.find((x) => x.id === id);
    update.mutate({ kind: 'toggleChecklist', itemId: id });
    if (it && !it.done && items.every((x) => x.id === id || x.done)) toast.success(nb.jobWorkspace.allDoneToast, { icon: 'check', bottom: 150 });
  };
  // «Fra oppdraget»: what the owner ticked when posting (Plen, Hekk …) becomes the list in one tap
  // one after another: each answer replaces the cached list, so parallel calls could land out of order
  const addSuggested = async (texts: string[]) => {
    if (adding) return;
    setAdding(true);
    haptics.light();
    try {
      for (const s of texts) await update.mutateAsync({ kind: 'addChecklist', text: s });
      toast.success(texts.length > 1 ? nb.jobWorkspace.suggestAddedMany(texts.length) : nb.jobWorkspace.addedToast, { icon: 'plus', bottom: 150 });
    } catch (e) {
      toast.error(serverMessage(e, nb.jobWorkspace.suggestFailed));
    } finally {
      setAdding(false);
    }
  };
  const addItem = () => {
    const s = newItem.trim();
    if (!s) return;
    update.mutate({ kind: 'addChecklist', text: s });
    setNewItem('');
    toast.success(nb.jobWorkspace.addedToast, { icon: 'plus', bottom: 150 });
  };
  // Felles → client → helper → Felles
  const cycleWho = (it: ChecklistItem) => {
    const nx: JobParty | undefined = !it.who ? 'CLIENT' : it.who === 'CLIENT' ? 'HELPER' : undefined;
    haptics.light();
    update.mutate({ kind: 'setChecklistWho', itemId: it.id, who: nx });
  };
  const addPhoto = async (phase: JobPhotoPhase) => {
    if (uploading) return;
    setUploading(true);
    try {
      const res = await pickAndUploadMany({ bucket: 'listing-images', folder: me.id, max: 10 });
      for (const r of res) update.mutate({ kind: 'addPhoto', url: r.publicUrl, phase });
      if (res.length) {
        setPhotoPick(false);
        toast.success(nb.jobWorkspace.photoShared(first), { icon: 'image', bottom: 150 });
      }
    } catch (e) {
      toast.error((e as Error).message || nb.jobWorkspace.uploadFailed);
    } finally {
      setUploading(false);
    }
  };
  const payerLabel = (payer: MaterialPayer) =>
    payer === 'CLIENT'
      ? nb.jobWorkspace.buys(party.CLIENT.name)
      : payer === 'HELPER'
        ? nb.jobWorkspace.brings(iAmHelper ? t.i : party.HELPER.name)
        : nb.jobWorkspace.paysOut(iAmHelper ? t.i : party.HELPER.name);

  return (
    <View style={styles.flex}>
      <Screen
        scroll
        spacer="foot"
        header={
          <SubHeader
            title={t.title}
            subtitle={scheduledAt ? shortDate(scheduledAt) : undefined}
            onBack={() => (router.canGoBack() ? router.back() : router.replace(`/avtale/${proposalId}`))}
          />
        }
        footer={
          <ActionBar>
            {/* a fast avtale is finished once, when the season is over (0101) */}
            {isRepeating(agreement) ? (
              <Button label={t.toAvtale} icon="repeat" onPress={() => safePush(`/avtale/${proposalId}`)} style={styles.flex} />
            ) : (
              <Button label={t.finish} onPress={() => safePush(`/fullfor/${proposalId}`)} style={styles.flex} />
            )}
          </ActionBar>
        }
      >
        <LiveTimer running={run === 'running'} startedAt={ws?.timerStartedAt} title={jobTitle} proposalId={proposalId} />

        {/* status */}
        <View style={[styles.px, styles.mt8]}>
          <View style={styles.status} accessibilityRole="summary">
            <Text style={[text.tSmall, styles.onInkSub]}>{iAmHelper ? t.jobAtHome(jobTitle, first, timeText) : t.jobAt(jobTitle, timeText)}</Text>
            <Text style={[text.h1, styles.onInk, styles.mt6]} accessibilityRole="header">
              {status[0]}
            </Text>
            <Text style={[text.tSmall, styles.onInkSub, styles.mt6]}>{status[1]}</Text>
            <View
              style={styles.steps}
              accessible
              accessibilityRole="image"
              accessibilityLabel={t.stepsAria(t.steps.filter((_, i) => i <= rank).join(', '))}
            >
              {t.steps.map((label, i) => {
                const isDone = i <= rank;
                const cur = i === rank + 1;
                return (
                  <View key={label} style={styles.node}>
                    {i > 0 ? <View style={[styles.nodeLine, isDone && styles.nodeLineDone]} /> : null}
                    <View style={[styles.nodeC, isDone && styles.nodeDone, cur && styles.nodeCur]}>
                      <Icon name={isDone ? 'check' : STEP_ICONS[i]} size={14} color={isDone ? colors.ink : cur ? colors.white : colors.onInk75} />
                    </View>
                    <Text style={[styles.nodeLabel, !isDone && !cur && styles.nodeTodo]}>{label}</Text>
                    <Text style={styles.nodeTime}>{isDone ? stepTimes[i] : ''}</Text>
                  </View>
                );
              })}
            </View>
            {next ? (
              <Button label={busy ? t.sending : next} variant="lime" loading={busy} loadingLabel={t.sending} onPress={nextStep} style={styles.mt20} />
            ) : null}
            {iAmHelper && att === 'none' ? (
              <Pressable accessibilityRole="link" onPress={() => safePush(`/avtale/${proposalId}`)} style={styles.cantCome}>
                <Text style={[text.link, styles.onInk]}>{t.cantCome}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {warned ? (
          <View style={[styles.px, styles.mt14]}>
            <View style={styles.warn} accessibilityRole="alert">
              <View style={styles.row10}>
                <Icon name="alert" size={19} color={colors.ink} />
                <Text style={text.bodySemi}>{t.warnedTitle}</Text>
              </View>
              <Text style={text.tSmall}>{t.warnedBody}</Text>
              <View style={styles.row8}>
                <Button label={t.write} variant="white" size="sm" block={false} onPress={openChat} style={styles.flex} />
                {canNoShow ? <Button label={t.findOther} variant="ink" size="sm" block={false} onPress={() => setNoShowOpen(true)} style={styles.flex} /> : null}
              </View>
            </View>
          </View>
        ) : null}

        {/* other person */}
        <View style={[styles.px, styles.mt14]}>
          <View style={[styles.person, shadow.sh1]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={other?.displayName ?? first}
              onPress={() => otherId && safePush(`/profil/${otherId}`)}
              style={({ pressed }) => [styles.personMain, pressed && styles.pressed]}
            >
              <Avatar initials={other?.initials ?? '·'} uri={other?.avatarUrl} seed={otherId} size={48} verified />
              <View style={styles.grow}>
                <Text style={text.title} numberOfLines={1}>
                  {other?.displayName ?? ''}
                </Text>
                <Text style={text.tSmall} numberOfLines={1}>
                  {iAmHelper ? t.metaClient(ratingText) : t.metaHelper(ratingText)}
                </Text>
              </View>
            </Pressable>
            {phone ? <IconButton icon="phone" variant="fill" accessibilityLabel={t.callTo(first)} onPress={() => void Linking.openURL(`tel:${phone}`)} /> : null}
            <IconButton icon="msg" variant="fill" accessibilityLabel={t.writeTo(first)} onPress={openChat} />
          </View>
        </View>
        <View accessibilityLabel={t.quickAria}>
          <ChipRow style={styles.quick}>
            {(iAmHelper ? t.quickHelper : t.quickClient).map((q) => (
              <Chip key={q} label={q} size="sm" onPress={() => quickSend(q)} />
            ))}
          </ChipRow>
        </View>

        {/* the real forecast for the job, from MET */}
        {!warned ? <WeatherNote category={cat} dateISO={scheduledAt} municipality={listing?.location.municipality} style={[styles.px, styles.mt18]} /> : null}

        {/* checklist (folded) */}
        <View style={[styles.px, styles.mt26]}>
          <ListGroup>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: listOpen }}
              accessibilityLabel={`${t.checklist}, ${t.doneOf(done, items.length)}`}
              onPress={() => setListOpen((o) => !o)}
              style={({ pressed }) => [styles.listHead, pressed && styles.pressed]}
            >
              <Icon name="list" size={21} color={colors.ink} />
              <View style={styles.grow}>
                <Text style={text.rowTitle}>{t.checklist}</Text>
                <Text style={text.rowSub}>{t.doneOf(done, items.length)}</Text>
              </View>
              <Icon name={listOpen ? 'up' : 'down'} size={18} color={colors.soft} />
            </Pressable>
            {listOpen ? (
              <View>
                {items.length === 0 ? <Text style={[text.tSmall, styles.empty]}>{t.emptyTasks}</Text> : null}
                {items.map((it) => {
                  const who = it.who ? party[it.who] : null;
                  return (
                    <View key={it.id} style={styles.task}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: it.done }}
                        accessibilityLabel={it.text}
                        accessibilityHint={t.removeHint}
                        onPress={() => toggleItem(it.id)}
                        onLongPress={() => update.mutate({ kind: 'removeChecklist', itemId: it.id })}
                        style={styles.taskMain}
                      >
                        <Checkbox checked={it.done} />
                        <Text style={[styles.taskText, it.done && styles.taskDone]}>{it.text}</Text>
                      </Pressable>
                      {/* a sibling of the task, never inside it: one press, one action */}
                      <Pressable accessibilityRole="button" accessibilityLabel={t.whoAria(who?.name ?? t.shared)} onPress={() => cycleWho(it)} style={styles.who}>
                        {who ? (
                          <Avatar initials={who.initials} uri={who.uri} me={who.me} seed={otherId} size={24} />
                        ) : (
                          <View style={styles.whoShared}>
                            <Icon name="plus" size={12} color={colors.ink2} />
                          </View>
                        )}
                        <Text style={styles.whoText}>{who?.name ?? t.shared}</Text>
                      </Pressable>
                    </View>
                  );
                })}
                {suggested.length ? (
                  <View testID="checklist-suggest">
                    <View style={styles.sugHead}>
                      <Text style={[text.cap, styles.grow]}>{t.fromListing}</Text>
                      {suggested.length > 1 ? <TextLink label={t.addAll} icon={null} onPress={() => void addSuggested(suggested)} /> : null}
                    </View>
                    <View style={styles.sug}>
                      {suggested.map((s) => (
                        <Chip key={s} label={s} icon="plus" size="sm" accessibilityLabel={t.addTaskAria(s)} onPress={adding ? undefined : () => void addSuggested([s])} />
                      ))}
                    </View>
                  </View>
                ) : null}
                <View style={styles.addRow}>
                  <TextInput
                    value={newItem}
                    onChangeText={setNewItem}
                    onSubmitEditing={addItem}
                    returnKeyType="done"
                    placeholder={t.taskPh}
                    placeholderTextColor={colors.placeholder}
                    accessibilityLabel={t.newTask}
                    maxLength={120}
                    style={styles.addInput}
                  />
                  <IconButton icon="plus" variant="dark" accessibilityLabel={t.addTask} disabled={!newItem.trim()} onPress={addItem} />
                </View>
              </View>
            ) : null}
          </ListGroup>
        </View>

        {/* safety + tools */}
        <View style={[styles.px, styles.mt14]}>
          <ListGroup>
            <TryggTurRow onPress={() => setSheet('trip')} />
            <ListRow icon="brief" title={t.tools} subtitle={t.toolsSub} onPress={() => setSheet('tools')} />
          </ListGroup>
        </View>
      </Screen>

      <TryggTurSheet
        visible={sheet === 'trip'}
        onClose={() => setSheet(null)}
        context={{ proposalId, title: jobTitle, who: other?.displayName, place }}
        iAmHelper={iAmHelper}
        onWrong={wrong}
      />

      {/* tools */}
      <Sheet visible={sheet === 'tools'} onClose={() => setSheet(null)} title={t.tools} scroll>
        <Segmented
          accessibilityLabel={t.tools}
          value={tool}
          onChange={setTool}
          options={(['tid', 'mat', 'bilder'] as Tool[]).map((v) => ({ value: v, label: t.tabs[v] }))}
        />
        {tool === 'tid' ? (
          <View style={styles.mt22}>
            <View style={styles.between}>
              <Text style={text.tLabel}>{t.workTime}</Text>
              <StatusTag label={t.run[run]} tone={run === 'running' ? 'ok' : run === 'paused' ? 'warn' : 'plain'} />
            </View>
            <Text style={[styles.clock, styles.mt14]} accessibilityRole="timer" accessibilityLabel={nb.jobWorkspace.timerA11y(hh, mm)}>
              {`${pad(hh)}:${pad(mm)}:${pad(ss)}`}
            </Text>
            <View style={[styles.bar, styles.mt14]}>
              <View style={[styles.barFill, { width: `${pct}%` }]} />
            </View>
            <Text style={[text.cap, styles.mt8]}>{t.timeCap(estText ?? '', dur(paused))}</Text>
            <View style={[styles.row8, styles.mt18]}>
              <Button label={run === 'paused' ? t.resume : t.start} block={false} disabled={running} onPress={start} style={styles.g13} />
              <Button label={t.pause} variant="fill" block={false} disabled={!running} onPress={pause} style={styles.flex} />
              <Button label={t.stop} variant="fill" block={false} disabled={run === 'stopped' || run === 'idle'} onPress={stop} style={styles.flex} />
            </View>
          </View>
        ) : tool === 'mat' ? (
          <View style={styles.mt14}>
            {matForm ? (
              <MaterialForm
                payerLabel={payerLabel}
                onCancel={() => setMatForm(false)}
                onAdd={(label, amountKr, payer) => {
                  update.mutate({ kind: 'addMaterial', label, amountKr, payer });
                  setMatForm(false);
                  toast.success(nb.jobWorkspace.matAdded(label), { icon: 'plus', bottom: 150 });
                }}
              />
            ) : (
              <>
                {mats.length === 0 ? <Text style={[text.tSmall, styles.emptyMat]}>{t.noMaterials}</Text> : null}
                {mats.map((m, i) => (
                  <Pressable
                    key={m.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${m.label}, ${m.amountKr ? `ca. ${groupThousands(m.amountKr)} kr` : t.ownGear}`}
                    accessibilityHint={t.removeHint}
                    onLongPress={() => update.mutate({ kind: 'removeMaterial', itemId: m.id })}
                    style={[styles.matRow, i > 0 && styles.matLine]}
                  >
                    <View style={styles.grow}>
                      <Text style={styles.matName}>{m.label}</Text>
                      <Text style={text.cap}>{payerLabel(m.payer ?? 'CLIENT')}</Text>
                    </View>
                    <Text style={styles.matName}>{m.amountKr ? `ca. ${groupThousands(m.amountKr)} kr` : t.ownGear}</Text>
                  </Pressable>
                ))}
                <View style={[styles.matRow, styles.matLine]}>
                  <Text style={[text.title, styles.grow]}>{t.sum}</Text>
                  <Text style={text.title}>{`ca. ${groupThousands(sum)} kr`}</Text>
                </View>
                <PaymentNote style={styles.mt6} />
                <Button label={t.add} icon="plus" variant="white" onPress={() => setMatForm(true)} style={styles.mt16} />
              </>
            )}
          </View>
        ) : (
          <View style={styles.mt18}>
            {Array.from({ length: pairs }, (_, i) => (
              <View key={befores[i].id} style={styles.pair}>
                <BeforeAfter before={befores[i].url} after={afters[i].url} accessibilityLabel={t.compare(i + 1)} />
              </View>
            ))}
            <View style={styles.pgrid}>
              {photos.map((p) => (
                <View key={p.id} style={styles.ph} accessible accessibilityRole="image" accessibilityLabel={p.caption ?? phaseLabel[p.phase]}>
                  <CategoryArt category={cat} uri={p.url} width="100%" height="100%" radius={16} />
                  <Text style={styles.phTag} numberOfLines={1}>
                    {p.caption ?? (p.at ? `${phaseLabel[p.phase]} · ${formatTime(p.at)}` : phaseLabel[p.phase])}
                  </Text>
                </View>
              ))}
              <View style={styles.ph}>
                <PhotoAddTile onPress={() => setPhotoPick((o) => !o)} label={t.add} />
              </View>
            </View>
            {photoPick ? (
              <View style={[styles.row8, styles.mt14]}>
                <Button label={t.before} variant="fill" size="sm" block={false} disabled={uploading} onPress={() => void addPhoto('BEFORE')} style={styles.flex} />
                <Button label={t.during} variant="fill" size="sm" block={false} disabled={uploading} onPress={() => void addPhoto('DURING')} style={styles.flex} />
                <Button label={uploading ? t.uploading : t.after} size="sm" block={false} disabled={uploading} onPress={() => void addPhoto('AFTER')} style={styles.flex} />
              </View>
            ) : null}
            <Text style={[text.cap, styles.mt12]}>{t.sharedWith(first)}</Text>
          </View>
        )}
      </Sheet>

      {iAmHelper ? <ArrivedSheet visible={arrivedOpen} onClose={() => setArrivedOpen(false)} proposalId={proposalId} otherFirst={first} /> : null}
      <NoShowSheet
        visible={noShowOpen}
        onClose={() => setNoShowOpen(false)}
        proposalId={proposalId}
        helperFirst={first}
        otherOffers={otherOffers}
        offerPost={offerPost}
        initialReason={warned ? 'NO_REPLY' : undefined}
        onDone={() => router.replace(`/avtale/${proposalId}`)}
      />
    </View>
  );
}

type Party = Record<JobParty, { name: string; initials: string; uri?: string; me: boolean }>;

/** «Legg til» in Verktøy › Materialer: what, about how much, and who sorts it out. */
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
      <Text style={[text.tLabel, styles.whoLabel]}>{t.whoSorts}</Text>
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

/** Loading: the status card and the two groups as grey shapes. */
function JobbdagSkeleton() {
  return (
    <Screen header={<SubHeader title={nb.tb27.jd.title} />}>
      <View style={[styles.px, styles.mt8, styles.gap14]}>
        <Skeleton width="100%" height={230} radius={22} />
        <Skeleton width="100%" height={76} radius={22} />
        <Skeleton width="100%" height={56} radius={22} />
        <Skeleton width="100%" height={112} radius={22} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  gap14: { gap: 14 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mt20: { marginTop: 20 },
  mt22: { marginTop: 22 },
  mt26: { marginTop: 26 },
  g13: { flex: 1.3 },
  row8: { flexDirection: 'row', gap: 8 },
  row10: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pressed: { opacity: 0.7 },
  onInk: { color: colors.white },
  onInkSub: { color: colors.onInk75 },
  status: { backgroundColor: colors.ink, borderRadius: 22, paddingTop: 20, paddingHorizontal: 18, paddingBottom: 18 },
  steps: { flexDirection: 'row', marginTop: 22 },
  node: { flex: 1, alignItems: 'center', gap: 7 },
  nodeLine: { position: 'absolute', top: 13, right: '50%', width: '100%', height: 2, backgroundColor: colors.jdTrack },
  nodeLineDone: { backgroundColor: colors.lime },
  nodeC: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.jdTrack },
  nodeDone: { backgroundColor: colors.lime },
  nodeCur: { backgroundColor: colors.ink, borderWidth: 2, borderColor: colors.white },
  nodeLabel: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 15, color: colors.white, textAlign: 'center' },
  nodeTodo: { fontFamily: fonts.bodyMedium, color: colors.onInk70 },
  nodeTime: { fontFamily: fonts.body, fontSize: 12, lineHeight: 12, minHeight: 12, color: colors.onInk70 },
  cantCome: { alignSelf: 'center', marginTop: 4, minHeight: 44, justifyContent: 'center' },
  warn: { borderRadius: 18, backgroundColor: colors.warnT, padding: 16, gap: 10 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.white, borderRadius: 22, paddingVertical: 14, paddingLeft: 16, paddingRight: 14 },
  personMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14 },
  quick: { paddingTop: 10, paddingHorizontal: 20 },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: 12, paddingHorizontal: 18 },
  empty: { paddingHorizontal: 18, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line2 },
  task: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 8, borderTopWidth: 1, borderTopColor: colors.line2 },
  taskMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 8, paddingLeft: 18 },
  taskText: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.ink },
  taskDone: { color: colors.mute, textDecorationLine: 'line-through' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 8 },
  whoShared: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  whoText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink2 },
  sugHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12, paddingBottom: 8, paddingHorizontal: 18, borderTopWidth: 1, borderTopColor: colors.line2 },
  sug: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 4, paddingHorizontal: 16, paddingBottom: 14 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10, paddingHorizontal: 12, paddingBottom: 12, borderTopWidth: 1, borderTopColor: colors.line2 },
  addInput: {
    // may shrink below its own width: on a small phone the button was pushed out of the card (2026-11-19)
    flex: 1,
    minWidth: 0,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.white,
  },
  clock: { fontFamily: fonts.display, fontSize: 48, lineHeight: 50, letterSpacing: -1, color: colors.ink, fontVariant: ['tabular-nums'] },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.fill, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: colors.ink },
  emptyMat: { paddingVertical: 10 },
  matRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10 },
  matLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
  matName: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 19.6, color: colors.ink },
  whoLabel: { marginTop: 16, marginBottom: 10, marginHorizontal: 2 },
  pair: { borderRadius: 16, overflow: 'hidden', marginBottom: 12 },
  pgrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ph: { width: '31.6%', aspectRatio: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.fill },
  // on a real photo the caption needs its own dark chip to stay readable
  phTag: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    maxWidth: '90%',
    paddingHorizontal: 7,
    height: 20,
    lineHeight: 20,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.galleryCap,
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: colors.white,
  },
});

import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { pullRefreshControl, usePullRefresh } from '@/components/ui/PullRefresh';
import { useRouter } from 'expo-router';
import type { AgendaItem } from '@/domain/types';
import { formatPrice, nok } from '@/domain/price';
import nb from '@/i18n/nb';
import { useAgreedSum, useMyAgreements, useProfile } from '@/api/queries';
import { addAgreementToCalendar, agreedDate, daysUntil, deviceCalendarSupported, parseDurationHours } from '@/lib/deviceCalendar';
import { hhmm } from '@/lib/dayWord';
import { setLocalIds, getLocalIds, useLocalSet } from '@/lib/localSet';
import { safePush, leaveFlow } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, radius, screenPadding, text } from '@/theme/theme';
import {
  Avatar,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  OptionRow,
  PaymentNote,
  Pill,
  RowGroupSkeleton,
  Screen,
  Sheet,
  StateView,
  SubHeader,
  Tabs,
  type IconName,
  type PillTone,
} from '@/components/ui';

const t = nb.xEtter.ma;
type Tab = 'up' | 'now' | 'done';
// the date tile's weekday is set in capitals in the design (`.ma-row .dt small` «LØR»)
const WD = ['SØN', 'MAN', 'TIR', 'ONS', 'TOR', 'FRE', 'LØR'];
const EMPTY_ICON: Record<Tab, IconName> = { up: 'cal', now: 'clock', done: 'check' };
/** On this phone: 'sync' when «Synkroniser automatisk» is on, and `p:<proposal id>` for every avtale already added. */
const CAL_KEY = 'minnabo.calendar.v1';
const SYNC = 'sync';

/** «Året ditt» looks back on last year in January, like /aret-ditt does. */
const recapYear = (now: Date) => (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());
const sameDay = (a: Date | null, b: Date) => !!a && a.toDateString() === b.toDateString();
/** Only show a time when the avtale named one («lørdag kl. 10» – not just «lørdag»). */
const timeOf = (a: AgendaItem, at: Date | null) => (at && /kl\.?\s*\d|\d{1,2}[:.]\d{2}/.test(a.scheduledText ?? '') ? hhmm(at) : '');

type Row = { a: AgendaItem; at: Date | null };

/** The dated upcoming avtaler not yet in the phone's calendar get added; returns how many were. */
async function addToCalendar(rows: Row[]): Promise<{ added: number; denied: boolean }> {
  let added = 0;
  const done = new Set(getLocalIds(CAL_KEY));
  for (const { a, at } of rows) {
    if (!at || done.has(`p:${a.proposalId}`)) continue;
    const res = await addAgreementToCalendar({ title: a.listingTitle, start: at, hours: parseDurationHours(a.durationText), notes: formatPrice(a.price) });
    if (res.ok) {
      added += 1;
      done.add(`p:${a.proposalId}`);
    } else if (res.reason === 'denied') {
      setLocalIds(CAL_KEY, [...done]);
      return { added, denied: true };
    }
  }
  setLocalIds(CAL_KEY, [...done]);
  return { added, denied: false };
}

/** Mine avtaler (design/final-2027/source/Ny-MineAvtaler.html): Kommende, Pågår and Fullført. */
export function MineAvtalerScreen() {
  const router = useRouter();
  const { data, isLoading, isError, isFetching, refetch } = useMyAgreements();
  // the spinner only while pulling: a background refetch drew it over the screen on Android (2026-11-18)
  const pull = usePullRefresh();
  const [tab, setTab] = useState<Tab>('up');
  const [cal, setCal] = useState(false);
  const [calIds, , setCalIds] = useLocalSet(CAL_KEY);
  const syncOn = calIds.includes(SYNC);
  // captured once so render stays pure; the list is refetched on pull anyway
  const [now] = useState(() => new Date());
  const agreedSum = useAgreedSum(now.getFullYear());

  const all = useMemo<Row[]>(() => (data ?? []).map((a) => ({ a, at: agreedDate(a) })), [data]);
  const open = all.filter(({ a }) => !a.fullyCompleted && !a.cancelled);
  // «Pågår»: the agreed time has come and the job isn't confirmed done yet. A day that has passed without
  // both confirming stays here (it still needs «Bekreft»), so an avtale is never missing from every tab (2026-11-17).
  const ongoing = open.filter(({ at }) => at && at.getTime() <= now.getTime()).sort((x, y) => y.at!.getTime() - x.at!.getTime());
  // Kommende: every upcoming avtale in date order, the ones without a date last (change log round 14)
  const upcoming = open
    .filter(({ at }) => !at || at.getTime() > now.getTime())
    .sort((x, y) => (x.at?.getTime() ?? Infinity) - (y.at?.getTime() ?? Infinity));
  const finished = all
    .filter(({ a }) => a.fullyCompleted || a.cancelled)
    .sort((x, y) => (y.at?.getTime() ?? Date.parse(y.a.agreedAt)) - (x.at?.getTime() ?? Date.parse(x.a.agreedAt)));
  const dated = upcoming.filter((r) => r.at);
  const live = ongoing.filter((r) => sameDay(r.at, now));
  const earlier = ongoing.filter((r) => !sameDay(r.at, now));

  // «Synkroniser automatisk»: new dated avtaler go into the calendar by themselves while the screen is open
  const pendingSync = syncOn && deviceCalendarSupported ? dated.filter(({ a }) => !calIds.includes(`p:${a.proposalId}`)) : [];
  const syncKey = pendingSync.map((r) => r.a.proposalId).join(',');
  useEffect(() => {
    if (!syncKey) return;
    void addToCalendar(pendingSync);
    // syncKey stands for pendingSync: rerun only when the set of missing avtaler changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncKey]);

  const calAll = async () => {
    setCal(false);
    if (!deviceCalendarSupported) {
      toast.info(t.calUnsupported, { icon: 'cal' });
      return;
    }
    if (!dated.length) {
      toast.info(t.calNone, { icon: 'cal' });
      return;
    }
    // «Legg til alle» adds them all again, so the count in the toast matches the sheet
    setLocalIds(CAL_KEY, getLocalIds(CAL_KEY).filter((id) => id === SYNC));
    const { added, denied } = await addToCalendar(dated);
    if (denied) toast.error(t.calDenied);
    else toast.success(t.calToast(added), { icon: 'check' });
  };

  const toggleSync = () => {
    setCal(false);
    if (!deviceCalendarSupported) {
      toast.info(t.calUnsupported, { icon: 'cal' });
      return;
    }
    setCalIds(syncOn ? calIds.filter((id) => id !== SYNC) : [SYNC, ...calIds]);
    toast.success(syncOn ? t.syncOffToast : t.syncOnToast, { icon: 'check' });
  };

  const count = { up: upcoming.length, now: ongoing.length, done: finished.length };
  // the count badge only when there is something (`.n` hidden at 0); Fullført shows its count too (round 13)
  const tabs = (['up', 'now', 'done'] as const).map((v) => ({ value: v, label: t.tabs[v], count: count[v] || undefined }));
  const empty = count[tab] === 0;

  return (
    <Screen
      scroll
      header={
        <SubHeader
          title={t.title}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/meg'))}
          right={<IconButton icon="cal" variant="flat" accessibilityLabel={t.calendar} onPress={() => setCal(true)} />}
        />
      }
      scrollProps={{ refreshControl: pullRefreshControl(pull) }}
    >
      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {isLoading ? (
        <View style={[styles.px, styles.mt16]} accessibilityLabel={t.loading}>
          <RowGroupSkeleton count={4} />
        </View>
      ) : isError ? (
        <View style={styles.state}>
          <ErrorState title={t.errorTitle} body={t.errorBody} onRetry={() => void refetch()} retrying={isFetching} />
        </View>
      ) : empty ? (
        <View style={styles.state}>
          <StateView icon={EMPTY_ICON[tab]} title={t.empty[tab].title} body={t.empty[tab].sub} actionLabel={t.findJob} onAction={() => leaveFlow('/')} />
        </View>
      ) : (
        <FadeUp key={tab}>
          {tab === 'now' ? live.map((r) => <LiveCard key={r.a.proposalId} row={r} />) : null}
          <View style={styles.list}>
            {(tab === 'up' ? upcoming : tab === 'now' ? earlier : finished).map((r) => (
              <AgreementRow key={r.a.proposalId} row={r} tab={tab} now={now} />
            ))}
          </View>

          {tab === 'done' ? (
            <View style={[styles.px, styles.mt12]}>
              <ListGroup>
                <ListRow
                  icon="chart"
                  title={t.agreedSum}
                  value={agreedSum.data?.totalMinor ? formatPrice(nok(agreedSum.data.totalMinor / 100)) : undefined}
                  onPress={() => safePush('/avtalt-sum')}
                />
                <ListRow icon="sparkle" title={t.year(recapYear(now))} onPress={() => safePush('/aret-ditt')} />
              </ListGroup>
            </View>
          ) : null}
        </FadeUp>
      )}
      {isLoading || isError ? null : <PaymentNote divider style={styles.note} />}
      <View style={styles.bottom} />

      {/* a picker, so no ✕ (change log: sheets) */}
      <Sheet visible={cal} onClose={() => setCal(false)} title={t.calTitle} subtitle={t.calSub} kind="menu">
        <OptionRow icon="cal" title={t.calAll} sub={t.calCount(dated.length)} onPress={() => void calAll()} />
        <OptionRow icon="refresh" title={syncOn ? t.calSyncOn : t.calSyncOff} sub={t.calSyncSub} onPress={toggleSync} last />
      </Sheet>
    </Screen>
  );
}

/** `.ma-live` – a job that is on today: ink card, lime dot, to the jobbdag. */
function LiveCard({ row: { a, at } }: { row: Row }) {
  const { data: other } = useProfile(a.counterpartId);
  const first = (other?.displayName ?? '').split(' ')[0];
  const time = timeOf(a, at);
  const helper = a.role === 'HELPER';
  const line = helper
    ? a.helperStatus === 'ARRIVED'
      ? t.liveYouArrived
      : a.helperStatus === 'ON_THE_WAY'
        ? t.liveYouOnTheWay
        : t.liveHelper(first, time)
    : a.helperStatus === 'ARRIVED'
      ? t.liveArrived(first)
      : a.helperStatus === 'ON_THE_WAY'
        ? t.liveOnTheWay(first, time)
        : t.liveClient(first, time);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={t.liveA11y(a.listingTitle, line)}
      onPress={() => safePush(`/jobbdag/${a.proposalId}`)}
      style={({ pressed }) => [styles.live, pressed && styles.pressed]}
    >
      <View style={styles.liveHalo}>
        <View style={styles.liveDot} />
      </View>
      <View style={styles.flex}>
        <Text style={[text.maTitle, styles.white]} numberOfLines={2}>
          {a.listingTitle}
        </Text>
        <Text style={[text.maLiveSmall, styles.mt3]} numberOfLines={2}>
          {line}
        </Text>
      </View>
      <Icon name="right" size={18} color={colors.lime} />
    </Pressable>
  );
}

/** `.ma-row` – date tile, title, who, a pill and the other person's face. Where it goes depends on the state. */
function AgreementRow({ row: { a, at }, tab, now }: { row: Row; tab: Tab; now: Date }) {
  const { data: other } = useProfile(a.counterpartId);
  const name = other?.displayName ?? '';
  const first = name.split(' ')[0];
  const helper = a.role === 'HELPER';
  const time = timeOf(a, at);

  let sub: string;
  let pill: string;
  let tone: PillTone;
  let href = `/avtale/${a.proposalId}`;
  if (tab === 'done') {
    const line = helper ? t.youHelped(first) : t.helpedYou(first);
    sub = a.myRating != null && !a.cancelled ? t.withStars(line, a.myRating) : line;
    if (a.cancelled) [pill, tone] = [t.cancelled, 'sand'];
    else if (a.myRating == null) [pill, tone, href] = [t.giveReview, 'lime', `/vurder/${a.proposalId}`];
    else [pill, tone] = [t.finished, 'sand'];
  } else {
    sub = [helper ? t.youHelp(first) : t.helpsYou(first), time].filter(Boolean).join(' · ');
    if (tab === 'now') {
      // an earlier day that still waits for «Bekreft jobben»
      [pill, tone, href] = [t.confirmDone, 'warn', `/fullfor/${a.proposalId}`];
    } else if (!at) {
      // no time yet: it is agreed in the chat
      [pill, tone, href] = [t.agreeTime, 'sand', `/avtale/${a.proposalId}`];
    } else {
      const n = daysUntil(at, now);
      if (n <= 1) [pill, tone] = [n <= 0 ? t.today : t.tomorrow, 'lime'];
      else if (a.helperConfirmedAt) [pill, tone] = [t.confirmed, 'green'];
      else [pill, tone] = [helper ? t.waitingYou : t.waitingOn(first), 'warn'];
    }
  }
  const when = at ? at.toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' }) : t.noDate;

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={t.rowA11y(a.listingTitle, when, pill)}
      onPress={() => safePush(href)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      {at ? (
        <View style={styles.date}>
          <Text style={text.maDateWd} maxFontSizeMultiplier={1.3}>
            {WD[at.getDay()]}
          </Text>
          <Text style={[text.maDateNum, styles.mt4]} maxFontSizeMultiplier={1.3}>
            {at.getDate()}
          </Text>
        </View>
      ) : (
        <View style={[styles.date, styles.dateQ]}>
          <Icon name="cal" size={22} color={colors.mute} />
        </View>
      )}
      <View style={styles.flex}>
        <Text style={[text.maTitle, a.cancelled && styles.muted]} numberOfLines={2}>
          {a.listingTitle}
        </Text>
        <Text style={[text.maSub, styles.mt3]} numberOfLines={1}>
          {sub}
        </Text>
        <View style={styles.pill}>
          <Pill label={pill} tone={tone} />
        </View>
      </View>
      <Avatar initials={other?.initials ?? '·'} uri={other?.avatarUrl} seed={a.counterpartId} size={36} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  white: { color: colors.white },
  muted: { color: colors.mute },
  mt3: { marginTop: 3 },
  mt4: { marginTop: 4 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  state: { paddingTop: 48 },
  list: { paddingTop: 4 },
  note: { marginHorizontal: screenPadding, marginTop: 16 },
  pressed: { opacity: 0.9 },
  // `.ma-row`
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: screenPadding },
  rowPressed: { backgroundColor: colors.fill },
  date: {
    width: 56,
    minHeight: 62,
    borderRadius: radius.maDate,
    backgroundColor: colors.warm,
    borderWidth: 1,
    borderColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  dateQ: { backgroundColor: colors.line2, borderColor: colors.line2 },
  pill: { marginTop: 7, alignItems: 'flex-start' },
  // `.ma-live`
  live: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 16,
    marginHorizontal: screenPadding,
    padding: 16,
    borderRadius: radius.card,
    backgroundColor: colors.ink,
  },
  // a 5 pt lime ring round the dot (`box-shadow: 0 0 0 5px`)
  liveHalo: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.liveHalo, alignItems: 'center', justifyContent: 'center' },
  liveDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.lime },
  bottom: { height: 48 },
});

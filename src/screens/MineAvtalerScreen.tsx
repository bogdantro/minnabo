import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { pullRefreshControl, usePullRefresh } from '@/components/ui/PullRefresh';
import { useRouter } from 'expo-router';
import type { AgendaItem } from '@/domain/types';
import { formatPrice, nok } from '@/domain/price';
import nb from '@/i18n/nb';
import { useAgreedSum, useMyAgreements, useProfile } from '@/api/queries';
import { addAgreementToCalendar, daysUntil, deviceCalendarSupported, agreedDate, parseDurationHours } from '@/lib/deviceCalendar';
import { safePush, leaveFlow } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, radius, screenPadding, text } from '@/theme/theme';
import {
  Button,
  Chip,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  PaymentNote,
  RowGroupSkeleton,
  ScaleIn,
  Screen,
  Segmented,
  Sheet,
  StateView,
  StatusTag,
  SubHeader,
  type IconName,
  type StatusTagTone,
} from '@/components/ui';

const t = nb.etter.ma;
type Seg = 'up' | 'now' | 'done';
const WD = ['Søn', 'Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør'];
const MON = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];
const dayKeyOf = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const dayLabel = (d: Date) => `${WD[d.getDay()]} ${d.getDate()}. ${MON[d.getMonth()]}`;
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const EMPTY_ICON: Record<Seg, IconName> = { up: 'cal', now: 'clock', done: 'check' };

/** ISO week number. */
function isoWeek(d: Date): number {
  const u = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = u.getUTCDay() || 7;
  u.setUTCDate(u.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(u.getUTCFullYear(), 0, 1));
  return Math.ceil(((u.getTime() - y0.getTime()) / 86_400_000 + 1) / 7);
}

/** «Året ditt» looks back on last year in January, like /aret-ditt does. */
const recapYear = (now: Date) => (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());

type Row = { a: AgendaItem; at: Date | null };

/** Mine avtaler (design/2027/screens/MineAvtaler.dc.html). */
export function MineAvtalerScreen() {
  const router = useRouter();
  const { data, isLoading, isError, isFetching, refetch } = useMyAgreements();
  // the spinner only while pulling: a background refetch drew it over the screen on Android (2026-11-18)
  const pull = usePullRefresh();
  const [seg, setSeg] = useState<Seg>('up');
  const [day, setDay] = useState<string | null>(null);
  const [cal, setCal] = useState(false);
  // captured once so render stays pure; the list is refetched on pull anyway
  const [now] = useState(() => new Date());
  const year = now.getFullYear();
  const agreedSum = useAgreedSum(year);

  const all = useMemo<Row[]>(() => (data ?? []).map((a) => ({ a, at: agreedDate(a) })), [data]);
  const open = all.filter(({ a }) => !a.fullyCompleted && !a.cancelled);
  // «Pågår»: the agreed time has come and the job isn't confirmed done yet. A day that has passed without
  // both confirming stays here (it still needs «Bekreft»), so an avtale is never missing from every tab (2026-11-17).
  const ongoing = open.filter(({ at }) => at && at.getTime() <= now.getTime()).sort((x, y) => y.at!.getTime() - x.at!.getTime());
  const upcoming = open
    .filter(({ at }) => !at || at.getTime() > now.getTime())
    .sort((x, y) => (x.at?.getTime() ?? Infinity) - (y.at?.getTime() ?? Infinity));
  const finished = all
    .filter(({ a }) => a.fullyCompleted || a.cancelled)
    .sort((x, y) => (y.at?.getTime() ?? Date.parse(y.a.agreedAt)) - (x.at?.getTime() ?? Date.parse(x.a.agreedAt)));

  // two weeks from Monday of this week
  const days = useMemo(() => {
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    return Array.from({ length: 14 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
  }, [now]);
  const hasDeal = new Set(open.filter((r) => r.at).map((r) => dayKeyOf(r.at!)));
  const selDay = days.find((d) => dayKeyOf(d) === day);
  const visibleUp = upcoming.filter(({ at }) => !day || (at && dayKeyOf(at) === day));
  const firstDated = upcoming.find((r) => r.at)?.a.proposalId;

  const calAll = async () => {
    setCal(false);
    const dated = open.filter((x) => x.at && x.at.getTime() > now.getTime());
    if (!dated.length) {
      toast.info(t.calNone, { icon: 'cal' });
      return;
    }
    let ok = 0;
    for (const { a, at } of dated) {
      const res = await addAgreementToCalendar({ title: a.listingTitle, start: at!, hours: parseDurationHours(a.durationText), notes: formatPrice(a.price) });
      if (res.ok) ok += 1;
      else if (res.reason === 'denied') {
        toast.error(nb.avtaleSum.calDenied);
        return;
      }
    }
    toast.success(t.calToast(ok), { icon: 'cal' });
  };

  const list = seg === 'up' ? visibleUp : seg === 'now' ? ongoing : finished;
  const segEmpty = (seg === 'up' ? upcoming : list).length === 0;

  return (
    <Screen
      scroll
      header={
        <SubHeader
          title={t.title}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          right={<IconButton icon="cal" variant="ghost" accessibilityLabel={t.calendar} onPress={() => setCal(true)} />}
        />
      }
      scrollProps={{ refreshControl: pullRefreshControl(pull) }}
    >
      <View style={[styles.px, styles.pt10]}>
        <Segmented
          accessibilityLabel={t.segLabel}
          options={(['up', 'now', 'done'] as const).map((v) => ({ value: v, label: t.segs[v] }))}
          value={seg}
          onChange={setSeg}
        />
      </View>

      {isLoading ? (
        <View style={[styles.px, styles.mt24]} accessibilityLabel={t.loading}>
          <RowGroupSkeleton count={3} />
        </View>
      ) : isError ? (
        <View style={styles.state}>
          <ErrorState title={t.errorTitle} body={t.errorBody} onRetry={() => void refetch()} retrying={isFetching} />
        </View>
      ) : segEmpty ? (
        <View style={styles.state}>
          <StateView icon={EMPTY_ICON[seg]} title={t.empty[seg].title} body={t.empty[seg].sub} actionLabel={t.findJob} onAction={() => leaveFlow('/')} />
        </View>
      ) : (
        <>
          {seg === 'up' && selDay ? (
            <ScaleIn style={[styles.px, styles.mt16, styles.start]}>
              <Chip label={dayLabel(selDay)} selected icon="x" accessibilityLabel={t.dayChipA11y(dayLabel(selDay))} onPress={() => setDay(null)} />
            </ScaleIn>
          ) : null}

          <View style={[styles.px, styles.mt20]}>
            {list.length ? (
              <FadeUp>
                <ListGroup>
                  {list.map((r) => (
                    <AgreementRow key={r.a.proposalId} row={r} seg={seg} now={now} dark={seg === 'up' ? r.a.proposalId === firstDated : isSameDay(r.at, now)} />
                  ))}
                </ListGroup>
              </FadeUp>
            ) : selDay ? (
              <ScaleIn>
                <StateView icon="cal" title={t.dayEmpty(dayLabel(selDay).toLowerCase())} body={t.dayEmptySub} actionLabel={t.showAll} onAction={() => setDay(null)} />
              </ScaleIn>
            ) : null}
          </View>

          {seg === 'done' ? (
            <FadeUp delay={100} style={[styles.px, styles.mt12]}>
              <ListGroup>
                <ListRow
                  icon="chart"
                  title={t.agreedSum}
                  value={agreedSum.data?.totalMinor ? formatPrice(nok(agreedSum.data.totalMinor / 100)) : undefined}
                  onPress={() => safePush('/avtalt-sum')}
                />
                <ListRow icon="sparkle" title={t.year(recapYear(now))} onPress={() => safePush('/aret-ditt')} />
              </ListGroup>
            </FadeUp>
          ) : null}

          <PaymentNote style={[styles.px, styles.mt22]} />
        </>
      )}
      <View style={styles.bottom} />

      <Sheet visible={cal} onClose={() => setCal(false)} title={t.calendar}>
        {[days.slice(0, 7), days.slice(7)].map((week) => (
          <View key={dayKeyOf(week[0])}>
            <Text style={styles.wk}>{t.week(isoWeek(week[0]))}</Text>
            <View style={styles.days} accessibilityLabel={t.week(isoWeek(week[0]))}>
              {week.map((d) => {
                const key = dayKeyOf(d);
                const on = day === key;
                const isToday = isSameDay(d, now);
                const past = !isToday && d.getTime() < now.getTime();
                const dot = hasDeal.has(key);
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${dayLabel(d)}${isToday ? t.todaySuffix : ''}${dot ? t.hasDeal : ''}`}
                    onPress={() => {
                      setDay(on ? null : key);
                      setSeg('up');
                      setCal(false);
                    }}
                    style={({ pressed }) => [styles.d, on && styles.dOn, pressed && styles.pressed]}
                  >
                    <Text style={[styles.dWd, on && styles.onText]}>{WD[d.getDay()]}</Text>
                    <Text style={[styles.dNum, past && !on && styles.dPast, isToday && styles.dToday, on && styles.onText]}>{d.getDate()}</Text>
                    <View style={[styles.dot, dot && (on ? styles.dotOn : styles.dotHas)]} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        {deviceCalendarSupported ? <Button label={t.addToCalendar} icon="download" variant="white" style={styles.mt22} onPress={() => void calAll()} /> : null}
      </Sheet>
    </Screen>
  );
}

function isSameDay(a: Date | null, b: Date) {
  return !!a && dayKeyOf(a) === dayKeyOf(b);
}

/** `.li.ma-row` – date tile, title, who, status tag. Where it goes depends on the state. */
function AgreementRow({ row: { a, at }, seg, now, dark }: { row: Row; seg: Seg; now: Date; dark: boolean }) {
  const { data: other } = useProfile(a.counterpartId);
  const name = other?.displayName ?? '';
  const first = name.split(' ')[0];
  const helper = a.role === 'HELPER';
  const time = at && /kl\.?\s*\d|\d{1,2}[:.]\d{2}/.test(a.scheduledText ?? '') ? hhmm(at) : '';

  let meta: string;
  let status: string;
  let tone: StatusTagTone;
  let href: string;
  if (seg === 'done') {
    meta = a.cancelled ? name : helper ? t.youHelped(name) : t.helpedYou(name);
    href = `/avtale/${a.proposalId}`;
    if (a.cancelled) [status, tone] = [t.cancelled, 'plain'];
    else if (a.myRating == null) [status, tone, href] = [t.giveReview, 'warn', `/vurder/${a.proposalId}`];
    else [status, tone] = [t.reviewed(a.myRating), 'ok'];
  } else {
    meta = [helper ? t.youHelp(first) : t.helpsYou(first), time].filter(Boolean).join(' · ');
    if (seg === 'now') {
      // started today: the job day; an earlier day: it only waits for «Bekreft»
      const today = isSameDay(at, now);
      [status, tone, href] = today ? [t.inProgress, 'ok', `/jobbdag/${a.proposalId}`] : [t.confirmDone, 'warn', `/fullfor/${a.proposalId}`];
    } else if (!at) {
      [status, tone, href] = [t.agreeTime, 'warn', `/avtale/${a.proposalId}`];
    } else {
      const n = daysUntil(at);
      status = n <= 0 ? t.today : n === 1 ? t.tomorrow : t.inDays(n);
      tone = n <= 1 ? 'ok' : 'plain';
      href = `/avtale/${a.proposalId}`;
    }
  }
  const when = at ? dayLabel(at).toLowerCase() : t.noDate;

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={t.rowA11y(a.listingTitle, when, status)}
      onPress={() => safePush(href)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={[styles.date, dark && styles.dateDark]}>
        {at ? (
          <>
            <Text style={[styles.dateWd, dark && styles.dateWdDark]}>{WD[at.getDay()].toUpperCase()}</Text>
            <Text style={[styles.dateNum, dark && styles.onText]}>{at.getDate()}</Text>
          </>
        ) : (
          <Icon name="cal" size={20} color={colors.mute} />
        )}
      </View>
      <View style={styles.lb}>
        <Text style={[text.title, a.cancelled && styles.muted]} numberOfLines={1}>
          {a.listingTitle}
        </Text>
        <Text style={text.rowSub} numberOfLines={1}>
          {meta}
        </Text>
        <StatusTag label={status} tone={tone} style={styles.tag} />
      </View>
      <Icon name="right" size={18} color={colors.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding },
  pt10: { paddingTop: 10 },
  start: { alignItems: 'flex-start' },
  muted: { color: colors.mute },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  mt20: { marginTop: 20 },
  mt22: { marginTop: 22 },
  mt24: { marginTop: 24 },
  state: { paddingTop: 48 },
  pressed: { transform: [{ scale: 0.94 }] },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, minHeight: 80 },
  rowPressed: { backgroundColor: colors.fill },
  date: { width: 48, height: 52, borderRadius: radius.tile, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dateDark: { backgroundColor: colors.ink },
  dateWd: { fontFamily: text.tLabel.fontFamily, fontSize: 10.5, lineHeight: 11, letterSpacing: 0.5, color: colors.mute },
  dateWdDark: { color: colors.lime },
  dateNum: { fontFamily: text.h1.fontFamily, fontSize: 20, lineHeight: 21, letterSpacing: -0.6, color: colors.ink },
  onText: { color: colors.white },
  lb: { flex: 1, minWidth: 0, gap: 3 },
  tag: { marginTop: 4 },
  wk: { ...text.cap, marginTop: 14, marginBottom: 8, marginHorizontal: 2 },
  days: { flexDirection: 'row', gap: 4 },
  d: { flex: 1, height: 60, borderRadius: radius.tile, alignItems: 'center', justifyContent: 'center', gap: 4 },
  dOn: { backgroundColor: colors.ink },
  dWd: { ...text.cap, fontSize: 11.5, lineHeight: 12 },
  dNum: { ...text.title, lineHeight: 17 },
  dPast: { color: colors.mute },
  dToday: { textDecorationLine: 'underline' },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  dotHas: { backgroundColor: colors.ink },
  dotOn: { backgroundColor: colors.lime },
  bottom: { height: 48 },
});

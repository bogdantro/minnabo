import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { GuardianYouth } from '@/domain/types';
import nb from '@/i18n/nb';
import { useGuardianActions, useGuardianOverview } from '@/api/queries';
import { formatTime } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, screenPadding, text } from '@/theme/theme';
import {
  Button,
  ConfirmSheet,
  EmptyState,
  ErrorState,
  ErrorText,
  FadeUp,
  IconButton,
  Input,
  OptionRow,
  PaymentNote,
  RowSkeleton,
  Screen,
  Sheet,
  SubHeader,
  usePullRefresh,
  pullRefreshControl,
} from '@/components/ui';

const t = nb.xUng.guardian;
const CODE_LENGTH = 6;

type TripState = 'none' | 'active' | 'late' | 'done';

/** What a foresatt sees of a «Trygg tur» (pure, for tests). */
export function tripState(trip: GuardianYouth['trip'], now: number): TripState {
  if (!trip) return 'none';
  if (trip.checkedInAt) return 'done';
  if (trip.alertedAt || Date.parse(trip.dueAt) < now) return 'late';
  return 'active';
}

/** The two lines of the «Trygg tur» box: 'På «Trygg tur» til kl. 12:00' / 'Sjekket inn kl. 11:52'. */
export function tripLines(trip: GuardianYouth['trip'], now: number): { state: TripState; title: string; sub?: string } {
  const state = tripState(trip, now);
  if (!trip || state === 'none') return { state, title: t.tripNone };
  if (state === 'done') return { state, title: t.tripDone, sub: t.tripDoneSub(formatTime(trip.checkedInAt!)) };
  if (state === 'late') return { state, title: t.tripLate, sub: t.tripLateSub(formatTime(trip.dueAt)) };
  return { state, title: t.tripOn(formatTime(trip.dueAt)), sub: t.tripStarted(formatTime(trip.startedAt)) };
}

const firstName = (name: string) => name.split(' ')[0] ?? '';
const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
/** 'lør.' -> 'LØR' */
const weekday = (iso: string) => new Date(iso).toLocaleDateString('nb-NO', { weekday: 'short' }).replace('.', '').toUpperCase();

/**
 * Ungdom jeg følger (design/final-2027/source/Ny-Foresatt.html): one card per youth with the «Trygg tur» box and
 * the avtaler coming up, ⋯ → «Slutte å følge» (asks first), and «Koble til en til» with a 6-character code. Read
 * only (0101); the area of a job, never an address (rule 6).
 */
export function GuardianScreen() {
  const router = useRouter();
  const pull = usePullRefresh();
  const { data, isLoading, isError, isFetching, refetch } = useGuardianOverview();
  const { link, unlink } = useGuardianActions();
  const [now] = useState(() => Date.now());
  const [sheet, setSheet] = useState<'what' | 'add' | 'menu' | null>(null);
  const [current, setCurrent] = useState<GuardianYouth | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/meg'));
  const digits = code.replace(/\s/g, '');

  const doLink = () => {
    if (digits.length !== CODE_LENGTH || link.isPending) return;
    link.mutate(digits, {
      onSuccess: (name) => {
        setSheet(null);
        setCode('');
        toast.success(t.linked(firstName(name ?? '')), { icon: 'check' });
      },
      onError: () => setCodeError(true),
    });
  };

  const doUnlink = () => {
    if (!current?.linkId) return;
    unlink.mutate(current.linkId, {
      onSuccess: () => {
        setConfirm(false);
        setCurrent(null);
        toast.success(t.removed, { icon: 'check' });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };

  return (
    <Screen
      scroll
      scrollProps={{ refreshControl: pullRefreshControl(pull) }}
      header={
        <SubHeader
          title={t.title}
          onBack={back}
          right={<IconButton icon="info" variant="flat" accessibilityLabel={t.what} onPress={() => setSheet('what')} testID="guardian-what" />}
        />
      }
    >
      <Text style={[text.meta, styles.px]}>{t.intro}</Text>
      {isLoading ? (
        <View style={[styles.px, styles.mt12]}>
          <RowSkeleton />
        </View>
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} retrying={isFetching} />
      ) : !data?.length ? (
        <EmptyState icon="users" title={t.emptyTitle} body={t.emptyBody} compact />
      ) : (
        data.map((y, i) => (
          <YouthCard
            key={y.id}
            youth={y}
            now={now}
            delay={i * 60}
            onMenu={() => {
              setCurrent(y);
              setSheet('menu');
            }}
          />
        ))
      )}
      <View style={styles.addWrap}>
        <Button
          label={data?.length ? t.add : t.addFirst}
          icon="plus"
          variant="outline"
          onPress={() => {
            setCode('');
            setCodeError(false);
            setSheet('add');
          }}
          testID="guardian-add"
        />
      </View>
      <PaymentNote divider style={styles.note} />

      <Sheet visible={sheet === 'what'} onClose={() => setSheet(null)} title={t.what}>
        <Text style={styles.sheetBody}>{t.whatBody}</Text>
        <Button label={nb.xUng.ok} onPress={() => setSheet(null)} style={styles.mt16} />
      </Sheet>

      <Sheet visible={sheet === 'add'} onClose={() => setSheet(null)} title={t.addTitle} testID="guardian-add-sheet">
        <Text style={[text.meta, styles.mb14]}>{t.addBody}</Text>
        <Input
          value={code}
          onChangeText={(v) => {
            setCode(v.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, CODE_LENGTH + 1));
            setCodeError(false);
          }}
          placeholder="ABC 234"
          maxLength={CODE_LENGTH + 1}
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          accessibilityLabel={t.code}
          error={codeError}
          style={styles.codeInput}
          testID="guardian-code"
        />
        {codeError ? <ErrorText>{t.codeError}</ErrorText> : null}
        <Button
          label={link.isPending ? t.linking : t.link}
          disabled={digits.length !== CODE_LENGTH || link.isPending}
          onPress={doLink}
          style={styles.mt16}
          testID="guardian-link"
        />
      </Sheet>

      <Sheet visible={sheet === 'menu'} onClose={() => setSheet(null)} title={current?.name ?? ''} kind="menu" testID="guardian-menu">
        <OptionRow
          icon="x"
          danger
          title={t.unfollow(firstName(current?.name ?? ''))}
          sub={t.unfollowSub}
          last
          onPress={() => {
            setSheet(null);
            setConfirm(true);
          }}
          testID="guardian-unfollow"
        />
      </Sheet>

      <ConfirmSheet
        visible={confirm}
        onClose={() => setConfirm(false)}
        title={t.unfollowTitle(firstName(current?.name ?? ''))}
        body={t.unfollowBody}
        cancelLabel={nb.xUng.cancel}
        confirmLabel={t.unfollowConfirm}
        confirmVariant="danger"
        loading={unlink.isPending}
        onConfirm={doUnlink}
      />
    </Screen>
  );
}

function YouthCard({ youth: y, now, delay, onMenu }: { youth: GuardianYouth; now: number; delay: number; onMenu: () => void }) {
  const trip = tripLines(y.trip, now);
  const on = trip.state === 'active';
  const late = trip.state === 'late';
  return (
    <FadeUp delay={delay} style={styles.card}>
      {/* `.fs-k .tp` */}
      <View style={styles.top}>
        <View style={styles.av}>
          <Text style={styles.avText} maxFontSizeMultiplier={1.2}>
            {initialsOf(y.name)}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={2}>
            {y.name}
          </Text>
          <Text style={styles.small}>{t.sub(y.age)}</Text>
        </View>
        {y.linkId ? <IconButton icon="more" variant="flat" accessibilityLabel={t.menuA11y(y.name)} onPress={onMenu} testID={`guardian-more-${y.id}`} /> : null}
      </View>
      {/* `.fs-tt` */}
      <View
        style={[styles.trip, on ? styles.tripOn : late ? styles.tripLateBox : trip.state === 'done' ? styles.tripOn : styles.tripOff]}
        accessible
        accessibilityLabel={trip.sub ? `${trip.title}. ${trip.sub}` : trip.title}
        accessibilityLiveRegion={late ? 'assertive' : 'none'}
        testID={`guardian-trip-${y.id}`}
      >
        {/* the dot with its soft green ring (`box-shadow: 0 0 0 4px`) */}
        {on ? (
          <View style={styles.halo}>
            <View style={styles.dot} />
          </View>
        ) : null}
        <View style={styles.flexMin}>
          <Text style={[styles.tripTitle, late && styles.danger, trip.state === 'none' && styles.ink2]}>{trip.title}</Text>
          {trip.sub ? <Text style={styles.tripSub}>{trip.sub}</Text> : null}
        </View>
      </View>
      {y.agreements.length ? (
        <>
          <Text style={styles.gh}>{t.coming}</Text>
          {y.agreements.map((a, i) => (
            <View key={`${a.title}-${i}`} style={[styles.job, i === y.agreements.length - 1 && styles.jobLast]}>
              <View style={styles.dt}>
                {a.scheduledAt ? (
                  <>
                    <Text style={styles.dtW} maxFontSizeMultiplier={1.2}>
                      {weekday(a.scheduledAt)}
                    </Text>
                    <Text style={styles.dtD} maxFontSizeMultiplier={1.2}>
                      {new Date(a.scheduledAt).getDate()}
                    </Text>
                  </>
                ) : (
                  <Text style={styles.dtW}>–</Text>
                )}
              </View>
              <View style={styles.flexMin}>
                <Text style={styles.jobTitle} numberOfLines={2}>
                  {a.title}
                </Text>
                <Text style={styles.small} numberOfLines={2}>
                  {t.jobLine([a.scheduledAt ? t.at(formatTime(a.scheduledAt)) : (a.scheduledText ?? ''), a.place ?? '', a.with])}
                </Text>
              </View>
            </View>
          ))}
        </>
      ) : (
        <Text style={[text.meta, styles.mt12]}>{t.noJobs}</Text>
      )}
    </FadeUp>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  mb14: { marginBottom: 14 },
  flex: { flex: 1, minWidth: 0 },
  flexMin: { flexShrink: 1, minWidth: 0 },
  ink2: { color: colors.ink2 },
  danger: { color: colors.danger },
  // `.fs-k`
  card: { marginTop: 12, marginHorizontal: screenPadding, padding: 16, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  av: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.blueT, alignItems: 'center', justifyContent: 'center' },
  avText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  name: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19.2, color: colors.ink },
  small: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
  // `.fs-tt`
  trip: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.s },
  tripOn: { backgroundColor: colors.limeT },
  tripOff: { backgroundColor: colors.line2 },
  tripLateBox: { backgroundColor: colors.dangerTint },
  halo: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.tripDotHalo, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ok },
  tripTitle: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18.2, color: colors.ink },
  tripSub: { marginTop: 1, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16.25, color: colors.ink2 },
  // `.xgh` + `.fs-a`
  gh: { ...text.eyebrow, marginTop: 16, marginBottom: 4 },
  job: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  jobLast: { borderBottomWidth: 0, paddingBottom: 0 },
  dt: { width: 44, height: 48, borderRadius: radius.tile, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  dtW: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 11, color: colors.danger },
  dtD: { marginTop: 3, fontFamily: fonts.display, fontSize: 18, lineHeight: 18, color: colors.ink },
  jobTitle: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 18.1, color: colors.ink },
  addWrap: { paddingTop: 16, paddingHorizontal: screenPadding },
  note: { marginTop: 14, marginHorizontal: screenPadding },
  sheetBody: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute },
  codeInput: { textAlign: 'center', letterSpacing: 4.4, fontFamily: fonts.display, fontSize: 22 },
});

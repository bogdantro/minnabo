import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { ConsentRecord } from '@/api/ApiClient';
import nb from '@/i18n/nb';
import { useConsentRecords, useProfile, useSetTipsConsent, useUpdateProfile } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { exportMyData } from '@/lib/dataExport';
import { daysAgo, dayMonthYear, formatTime } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { shortName } from '@/components/oppdrag/Home27';
import { colors, radius, screenPadding, sizes, text } from '@/theme/theme';
import { Button, Icon, Pill, RowSkeleton, Screen, SectionHeader, Sheet, SubHeader, Toggle, type IconName, type PillTone } from '@/components/ui';

type Entry = { key: string; title: string; when: string; state: string; tone: PillTone };

const whenOf = (iso: string) =>
  daysAgo(iso) === 0 ? nb.personvern.today(formatTime(iso)) : nb.personvern.when(dayMonthYear(iso), formatTime(iso));

/** Turns consent rows (newest first) into the log: changes on top, onboarding consents below. */
function toEntries(rows: ConsentRecord[], youth: boolean): Entry[] {
  const asc = [...rows].reverse();
  const first = asc[0];
  if (!first) return [];
  const E = nb.personvern.entries;
  const S = nb.personvern.states;
  const at = whenOf(first.createdAt);
  const base: Entry[] = [
    ...(first.terms ? [{ key: 'terms', title: E.terms, when: nb.personvern.viaVipps(at), state: S.accepted, tone: 'green' as PillTone }] : []),
    ...(first.privacy ? [{ key: 'privacy', title: E.privacy, when: nb.personvern.viaVipps(at), state: S.read, tone: 'green' as PillTone }] : []),
    ...(first.age ? [{ key: 'age', title: youth ? E.ageYouth : E.age, when: nb.personvern.viaVipps(at), state: S.confirmed, tone: 'green' as PillTone }] : []),
    ...(first.tips != null ? [{ key: 'tips', title: E.tips, when: at, state: first.tips ? S.accepted : S.off, tone: (first.tips ? 'green' : 'sand') as PillTone }] : []),
  ];
  const changes: Entry[] = [];
  for (let i = 1; i < asc.length; i++) {
    const r = asc[i];
    if (r.tips != null && r.tips !== asc[i - 1].tips) {
      changes.unshift({ key: r.id, title: r.tips ? E.tipsOn : E.tipsOff, when: whenOf(r.createdAt), state: r.tips ? S.on : S.off, tone: r.tips ? 'green' : 'sand' });
    }
  }
  return [...changes, ...base];
}

type SheetName = 'see' | 'log' | 'ret' | null;

/**
 * Personvern (design/final-2027/source/Ny-Personvern.html): «Slik ser andre deg», three switches («Dine valg»),
 * then «Dine data» – export, the consent log, how long data is kept, Vilkår and Slett konto.
 */
export function PersonvernScreen() {
  const t = nb.xTrygg.pv;
  const router = useRouter();
  const me = useCurrentUser();
  const { data: profile } = useProfile(me.id);
  const { data: rows, isLoading } = useConsentRecords();
  const setTips = useSetTipsConsent();
  const update = useUpdateProfile();
  const [sheet, setSheet] = useState<SheetName>(null);
  const [ex, setEx] = useState<'idle' | 'busy' | 'ready'>('idle');

  const tipsOn = !!rows?.[0]?.tips;
  const nabolagOn = profile?.showOnNabolag !== false;
  const topOn = !!profile?.highlightOptIn;
  const entries = toEntries(rows ?? [], me.isYouth);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/innstillinger'));

  const failed = (e: unknown) => toast.error(serverMessage(e, nb.toast.genericError));
  const toggleTips = (on: boolean) =>
    setTips.mutate(on, {
      onSuccess: () => {
        haptics.light();
        toast.success(t.savedLog, { icon: 'check' });
      },
      onError: failed,
    });
  const toggleProfile = (patch: { showOnNabolag?: boolean; highlightOptIn?: boolean }) =>
    update.mutate(patch, {
      onSuccess: () => {
        haptics.light();
        toast.success(t.saved, { icon: 'check' });
      },
      onError: failed,
    });

  const startExport = async () => {
    if (ex === 'busy') return;
    setEx('busy');
    try {
      await exportMyData(me.id);
      haptics.success();
      setEx('ready');
      toast.success(t.exportToast, { icon: 'check' });
    } catch (e) {
      setEx('idle');
      failed(e);
    }
  };

  const switches: { key: string; title: string; sub: string; on: boolean; busy: boolean; set: (on: boolean) => void }[] = [
    { key: 'tips', title: t.tips, sub: t.tipsSub, on: tipsOn, busy: setTips.isPending || !rows, set: toggleTips },
    { key: 'nabolag', title: t.nabolag, sub: t.nabolagSub, on: nabolagOn, busy: update.isPending, set: (on) => toggleProfile({ showOnNabolag: on }) },
    // youth accounts are never ranked among the most helpful, so they don't get that switch
    ...(!me.isYouth ? [{ key: 'top', title: t.top, sub: t.topSub, on: topOn, busy: update.isPending, set: (on: boolean) => toggleProfile({ highlightOptIn: on }) }] : []),
  ];

  return (
    <Screen scroll spacer="none" header={<SubHeader title={t.title} onBack={back} />}>
      <Text style={[text.meta, styles.lead]}>{t.lead}</Text>
      <Row icon="eye" title={t.see} sub={t.seeSub} onPress={() => setSheet('see')} top />

      <SectionHeader title={t.choices} />
      <View style={styles.mt14}>
        {switches.map((s) => (
          <View key={s.key} style={styles.sw}>
            <View style={styles.flex}>
              <Text style={text.pvRowTitle}>{s.title}</Text>
              <Text style={[text.rowSub, styles.mt2]}>{s.on ? s.sub : t.off}</Text>
            </View>
            <Toggle value={s.on} onValueChange={s.set} disabled={s.busy} accessibilityLabel={s.title} />
          </View>
        ))}
      </View>

      <SectionHeader title={t.data} />
      <View style={styles.mt14}>
        <Row
          icon={ex === 'ready' ? 'check' : 'download'}
          title={t.export}
          sub={ex === 'busy' ? t.exportBusy : ex === 'ready' ? t.exportReady : t.exportSub}
          onPress={() => void startExport()}
          busy={ex === 'busy'}
          top
        />
        <Row
          icon="list"
          title={t.log}
          sub={t.logSub}
          onPress={() => setSheet('log')}
          accessibilityLabel={t.logCountA11y(entries.length)}
          right={
            <View style={styles.count}>
              <Text style={text.skBadge}>{entries.length}</Text>
            </View>
          }
        />
        <Row icon="clock" title={t.retention} onPress={() => setSheet('ret')} />
        <Row icon="file" title={t.terms} onPress={() => safePush('/vilkar')} />
        <Row icon="trash" title={t.deleteAccount} onPress={() => safePush('/slett-konto')} danger />
      </View>
      <View style={styles.bottom} />

      <Sheet visible={sheet === 'see'} onClose={() => setSheet(null)} title={t.see} scroll heightRatio={0.88}>
        <Text style={[text.groupHead, styles.gh]}>{t.othersSee.toUpperCase()}</Text>
        {[
          t.seeName(shortName(me.displayName)),
          ...(me.place ? [t.seeArea(me.place)] : []),
          me.isYouth ? t.seeAgeYouth : t.seeAge,
          t.seeReviews,
          t.seeAddress,
        ].map((line) => (
          <SeeLine key={line} yes text={line} />
        ))}
        <Text style={[text.groupHead, styles.gh, styles.mt18]}>{t.othersNever.toUpperCase()}</Text>
        {[t.neverId, t.neverPhone, t.neverNotes].map((line) => (
          <SeeLine key={line} yes={false} text={line} />
        ))}
        <Button
          label={t.seeProfile}
          variant="outline"
          onPress={() => {
            setSheet(null);
            safePush('/profil');
          }}
          style={styles.mt18}
        />
      </Sheet>

      <Sheet visible={sheet === 'log'} onClose={() => setSheet(null)} title={t.log}>
        {isLoading ? (
          <RowSkeleton />
        ) : entries.length ? (
          entries.map((e, i) => (
            <View key={e.key} style={[styles.logRow, i < entries.length - 1 && styles.line]}>
              <View style={styles.flex}>
                <Text style={text.optTitle}>{e.title}</Text>
                <Text style={[text.optSub, styles.mt2]}>{e.when}</Text>
              </View>
              <Pill label={e.state} tone={e.tone} />
            </View>
          ))
        ) : (
          <Text style={text.meta}>{nb.personvern.logEmpty}</Text>
        )}
      </Sheet>

      <Sheet visible={sheet === 'ret'} onClose={() => setSheet(null)} title={t.retention} scroll heightRatio={0.88}>
        {/* The periods are the real ones (website /personvern/ and the nightly job in 0064_retention.sql), not the board's sample lines. */}
        {nb.personvern.retention.map((r, i) => (
          <View key={r.q} style={[styles.ret, i < nb.personvern.retention.length - 1 && styles.line]}>
            <Text style={text.pvRetTitle}>{r.q}</Text>
            <Text style={[text.pvRetBody, styles.mt3]}>{r.a}</Text>
          </View>
        ))}
      </Sheet>
    </Screen>
  );
}

/** `.pv-r` – a full-width row: 40 warm icon tile, title 15/600, optional sub, chevron (or a custom right side). */
function Row({
  icon,
  title,
  sub,
  onPress,
  right,
  danger = false,
  top = false,
  busy = false,
  accessibilityLabel,
}: {
  icon: IconName;
  title: string;
  sub?: string;
  onPress: () => void;
  right?: ReactNode;
  danger?: boolean;
  top?: boolean;
  busy?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (sub ? `${title}, ${sub}` : title)}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.row, top && styles.rowTop, pressed && styles.pressed]}
    >
      <View style={[styles.ic, danger && styles.icDanger]}>
        <Icon name={icon} size={19} color={danger ? colors.danger : colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={[text.pvRowTitle, danger && styles.danger]}>{title}</Text>
        {sub ? <Text style={[text.rowSub, styles.mt2]}>{sub}</Text> : null}
      </View>
      {right ?? <Icon name="right" size={16} color={danger ? colors.danger : colors.mute} />}
    </Pressable>
  );
}

function SeeLine({ yes, text: line }: { yes: boolean; text: string }) {
  return (
    <View style={styles.see}>
      <Icon name={yes ? 'check' : 'x'} size={16} color={yes ? colors.ok : colors.danger} />
      <Text style={[text.pvSee, styles.flex]}>{line}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt2: { marginTop: 2 },
  mt3: { marginTop: 3 },
  mt14: { marginTop: 14 },
  mt18: { marginTop: 18 },
  lead: { marginHorizontal: screenPadding, marginBottom: 8 },
  bottom: { height: 40 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: screenPadding,
    borderBottomWidth: 1,
    borderBottomColor: colors.line2,
  },
  rowTop: { borderTopWidth: 1, borderTopColor: colors.line2 },
  pressed: { backgroundColor: colors.pressTint },
  ic: { width: sizes.optIcon, height: sizes.optIcon, borderRadius: radius.rowIcon, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  icDanger: { backgroundColor: colors.dangerT },
  danger: { color: colors.danger },
  count: { minWidth: sizes.skBadge, height: sizes.skBadge, paddingHorizontal: 7, borderRadius: sizes.skBadge / 2, backgroundColor: colors.line2, alignItems: 'center' },
  sw: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: screenPadding,
    borderBottomWidth: 1,
    borderBottomColor: colors.line2,
  },
  gh: { marginBottom: 2 },
  see: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15 },
  line: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  ret: { paddingVertical: 10 },
});

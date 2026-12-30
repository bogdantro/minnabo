import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import type { AgendaItem } from '@/domain/types';
import nb from '@/i18n/nb';
import { useDeleteMyAccount, useMyAgreements, useMyListings, useProfile, useReviews } from '@/api/queries';
import { signOut } from '@/auth/session';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { exportMyData } from '@/lib/dataExport';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { colors, radius, sizes, text } from '@/theme/theme';
import { Button, Checkbox, ErrorText, Icon, IconButton, Input, OptionCard, Radio, type IconName } from '@/components/ui';

const logo = require('../../assets/logo-icon.png');
const ACTIVE = (a: AgendaItem) => !a.fullyCompleted && !a.cancelled;
const WEEKDAYS = ['SØN', 'MAN', 'TIR', 'ONS', 'TOR', 'FRE', 'LØR'];

/**
 * Slett konto (design/final-2027/source/Ny-SlettKonto.html): a three-step wizard – what is deleted (with a
 * data download first), active avtaler that will be cancelled, then an optional reason and «Jeg forstår …»
 * before the red «Slett konto». The avtaler step is skipped when there are none.
 */
export function DeleteAccountScreen() {
  const t = nb.xTrygg.sl;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const { data: profile } = useProfile(me.id);
  const { data: reviews } = useReviews(me.id);
  const { data: listings } = useMyListings('TASK_REQUEST');
  const { data: agreements } = useMyAgreements();
  const del = useDeleteMyAccount();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [done, setDone] = useState(false);
  const [reason, setReason] = useState<number | null>(null);
  const [other, setOther] = useState('');
  const [sure, setSure] = useState(false);
  const [failed, setFailed] = useState(false);
  const [dl, setDl] = useState<'idle' | 'busy' | 'ok'>('idle');

  const active = (agreements ?? []).filter(ACTIVE);
  const listingCount = (listings ?? []).filter((l) => l.status !== 'REMOVED').length;
  const exit = () => (router.canGoBack() ? router.back() : router.replace('/innstillinger'));
  const back = () => {
    if (step === 1) return exit();
    setFailed(false);
    setStep(step === 3 && active.length ? 2 : 1);
  };
  // Step 2 only exists when there are active avtaler.
  const next = () => {
    if (step === 1) return setStep(active.length ? 2 : 3);
    if (step === 2) return setStep(3);
    doDelete();
  };

  const download = async () => {
    if (dl !== 'idle') return;
    setDl('busy');
    try {
      await exportMyData(me.id);
      setDl('ok');
      toast.success(t.dlToast, { icon: 'check', bottom: 120 });
    } catch (e) {
      setDl('idle');
      toast.error(serverMessage(e, nb.toast.genericError), { bottom: 120 });
    }
  };

  const doDelete = () => {
    if (del.isPending || !sure) return;
    setFailed(false);
    const last = t.reasons.length - 1;
    const why = reason === null ? undefined : reason === last && other.trim() ? `Annet: ${other.trim()}` : t.reasons[reason];
    del.mutate(why, {
      onSuccess: async () => {
        haptics.success();
        setDone(true);
        await signOut();
      },
      onError: () => {
        haptics.warning();
        setFailed(true);
      },
    });
  };

  if (done) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.done}>
          <Image source={logo} style={styles.logo} accessibilityIgnoresInvertColors />
          <Text style={[text.slDone, styles.mt10]} accessibilityRole="header">
            {t.doneTitle}
          </Text>
          <Text style={[text.meta, styles.doneBody]}>{t.doneBody}</Text>
        </View>
        <View style={[styles.doneFoot, { paddingBottom: 34 + insets.bottom / 2 }]}>
          <Button label={t.done} onPress={() => router.replace('/velkommen')} />
        </View>
      </View>
    );
  }

  const rows: { icon: IconName; title: string; sub: string }[] = [
    { icon: 'user', title: t.profile, sub: t.profileSub },
    { icon: 'list', title: t.listings, sub: t.listingsSub(listingCount) },
    { icon: 'msg', title: t.messages, sub: t.messagesSub },
    { icon: 'star', title: t.reviews, sub: t.reviewsSub(reviews?.length ?? 0, profile?.completedTasks ?? 0) },
    { icon: 'bookmark', title: t.saved, sub: t.savedSub },
  ];

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* `.wz-hd` */}
      <View style={styles.head}>
        <IconButton icon="left" variant="flat" accessibilityLabel={t.back} onPress={back} />
        <View style={styles.headMid}>
          <Text style={text.wzHeadTitle} accessibilityRole="header" numberOfLines={1}>
            {t.title}
          </Text>
          <Text style={[text.wzHeadStep, styles.mt1]} numberOfLines={1}>
            {t.step(step)}
          </Text>
        </View>
        <View style={styles.headSide} />
      </View>
      <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[1, 2, 3].map((n) => (
          <View key={n} style={[styles.bar, n <= step && styles.barOn]} />
        ))}
      </View>

      <ScrollView style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {step === 1 ? (
          <>
            <Text style={text.flowTitle}>{t.s1Title}</Text>
            <Text style={[text.wzSub, styles.mt6]}>{t.s1Sub}</Text>
            <View style={styles.sec}>
              {rows.map((r) => (
                <View key={r.title} style={styles.row}>
                  <View style={styles.ic}>
                    <Icon name={r.icon} size={17} color={colors.danger} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={text.pvRowTitle}>{r.title}</Text>
                    <Text style={[text.rowSub, styles.mt2]}>{r.sub}</Text>
                  </View>
                </View>
              ))}
            </View>
            <Text style={[text.meta, styles.mt12]}>{t.legal}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t.dl}, ${dl === 'busy' ? t.dlBusy : dl === 'ok' ? t.dlReady : t.dlIdle}`}
              accessibilityState={{ busy: dl === 'busy' }}
              onPress={() => void download()}
              style={({ pressed }) => [styles.dl, pressed && styles.pressed]}
            >
              <View style={styles.flex}>
                <Text style={text.pvRowTitle}>{t.dl}</Text>
                <Text style={[text.vfRateSub, styles.mt2]}>{dl === 'busy' ? t.dlBusy : dl === 'ok' ? t.dlReady : t.dlIdle}</Text>
              </View>
              <Icon name={dl === 'ok' ? 'check' : 'download'} size={18} color={colors.ink} />
            </Pressable>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={text.flowTitle}>{t.s2Title}</Text>
            <Text style={[text.wzSub, styles.mt6]}>{t.s2Sub(active.length)}</Text>
            {active.map((a) => (
              <AgreementRow key={a.proposalId} item={a} single={active.length === 1} />
            ))}
            {active.length > 1 ? <Text style={[text.meta, styles.mt12]}>{t.s2NoteMany}</Text> : null}
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={text.flowTitle}>{t.s3Title}</Text>
            <Text style={[text.wzSub, styles.mt6]}>{t.s3Sub}</Text>
            <View style={styles.sec} accessibilityRole="radiogroup">
              {t.reasons.map((label, i) => {
                const on = reason === i;
                return (
                  <OptionCard key={label} selected={on} accessibilityLabel={label} onPress={() => setReason(on ? null : i)} style={styles.opt}>
                    <Text style={[text.optTitle, styles.flex]}>{label}</Text>
                    <Radio selected={on} />
                  </OptionCard>
                );
              })}
            </View>
            {reason === t.reasons.length - 1 ? (
              <Input value={other} onChangeText={setOther} multiline placeholder={t.otherPh} accessibilityLabel={t.otherA11y} style={styles.other} />
            ) : null}
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: sure }}
              accessibilityLabel={t.understand}
              onPress={() => setSure(!sure)}
              style={styles.chk}
            >
              <View pointerEvents="none">
                <Checkbox checked={sure} />
              </View>
              <Text style={[text.body, styles.flex]}>{t.understand}</Text>
            </Pressable>
            {failed ? <ErrorText>{t.failed}</ErrorText> : null}
          </>
        ) : null}
      </ScrollView>

      {/* `.wz-f` */}
      <View style={[styles.foot, { paddingBottom: 34 + insets.bottom / 2 }]}>
        <Button label={t.keep} variant="outline" onPress={exit} style={styles.flex} />
        <Button
          label={step === 3 ? t.delete : t.next}
          variant={step === 3 ? 'danger' : 'ink'}
          disabled={step === 3 && !sure}
          onPress={next}
          style={styles.flex}
        />
      </View>

      {del.isPending ? (
        <View style={styles.busy} accessibilityRole="progressbar" accessibilityLabel={t.deleting}>
          <Text style={text.bodySemi}>{t.deleting}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** `.sk2-av`: date tile, title, «Lør 26. des · Kari Holm», then «… får beskjed» and «Skriv til …». */
function AgreementRow({ item: a, single }: { item: AgendaItem; single: boolean }) {
  const t = nb.xTrygg.sl;
  const { data: other } = useProfile(a.counterpartId);
  const first = other?.displayName?.split(' ')[0] ?? '';
  const when = a.scheduledAt ? new Date(a.scheduledAt) : null;
  return (
    <>
      <View style={styles.av}>
        {when ? (
          <View style={styles.dt}>
            <Text style={text.slDay}>{WEEKDAYS[when.getDay()]}</Text>
            <Text style={[text.slDate, styles.mt3]}>{when.getDate()}</Text>
          </View>
        ) : null}
        <View style={styles.flex}>
          <Text style={text.slAvTitle}>{a.listingTitle}</Text>
          <Text style={[text.vfRateSub, styles.mt2]}>{[a.scheduledText, other?.displayName].filter(Boolean).join(' · ')}</Text>
        </View>
      </View>
      {single && first ? (
        <>
          <Text style={[text.meta, styles.mt12]}>{t.s2Note(first)}</Text>
          <Button label={t.writeTo(first)} variant="outline" onPress={() => safePush(`/avtale/${a.proposalId}`)} style={styles.mt14} />
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, minWidth: 0 },
  mt1: { marginTop: 1 },
  mt2: { marginTop: 2 },
  mt3: { marginTop: 3 },
  mt6: { marginTop: 6 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  pressed: { opacity: 0.85 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 56, paddingHorizontal: 8 },
  headMid: { flex: 1, minWidth: 0, alignItems: 'center' },
  headSide: { width: 48 },
  bars: { flexDirection: 'row', gap: 4, paddingHorizontal: 16, paddingBottom: 4 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.line },
  barOn: { backgroundColor: colors.ink },
  body: { paddingTop: 16, paddingHorizontal: 20, paddingBottom: 28 },
  sec: { marginTop: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  ic: { width: sizes.setIcon, height: sizes.setIcon, borderRadius: radius.slIcon, backgroundColor: colors.dangerT, alignItems: 'center', justifyContent: 'center' },
  dl: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, padding: 14, borderRadius: radius.vfCard, backgroundColor: colors.warm },
  av: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, padding: 12, borderRadius: radius.slAv, backgroundColor: colors.warnT },
  dt: { width: sizes.slDateW, minHeight: sizes.slDateH, borderRadius: radius.slDate, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  opt: { marginBottom: 10 },
  other: { minHeight: 90, marginTop: 4 },
  chk: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, minHeight: 44 },
  foot: { flexDirection: 'row', gap: 8, paddingTop: 12, paddingHorizontal: 16, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line },
  busy: { ...StyleSheet.absoluteFill, backgroundColor: colors.rpBusy, alignItems: 'center', justifyContent: 'center' },
  done: { flex: 1, alignItems: 'center', gap: 10, paddingTop: 80, paddingHorizontal: 28 },
  logo: { width: sizes.slLogo, height: sizes.slLogo },
  doneBody: { textAlign: 'center', fontSize: 15 },
  doneFoot: { paddingTop: 16, paddingHorizontal: 16 },
});

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Redirect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { useVippsIdentity } from '@/auth/identity';
import { consentKeys, useGuardianActions } from '@/api/queries';
import { supabase } from '@/lib/supabase';
import { reportError } from '@/lib/reporting';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, text } from '@/theme/theme';
import { Button, Checkbox, ErrorText, Icon, IconButton, Sheet } from '@/components/ui';

const t = nb.xUng.account;

type Step = 1 | 2 | 3;
/** Toasts sit above the wizard footer (`.xtoast` bottom 120 on this board). */
const TOAST_BOTTOM = 120;
/** The footer keeps clear of the home indicator (`.wz-f` padding-bottom 34). */
const FOOT_MIN_PAD = 34;

// ------------------------------------------------------------------
// Pieces
// ------------------------------------------------------------------

/** `.wz-pg` – three bars; a step's bar is ink once you reach it. */
function Progress({ step }: { step: Step }) {
  return (
    <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[1, 2, 3].map((n) => (
        <View key={n} style={[styles.bar, n <= step && styles.barOn]} />
      ))}
    </View>
  );
}

/** `.uk-l` – a green tick (what the account can do) or a grey lock (what waits until 18). */
function CanRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <View style={styles.can}>
      <View style={[styles.canIc, ok ? styles.canIcOk : styles.canIcNo]}>
        <Icon name={ok ? 'check' : 'lock'} size={14} color={ok ? colors.ok : colors.mute} />
      </View>
      <Text style={[styles.canText, !ok && styles.mute]}>{label}</Text>
    </View>
  );
}

/** A text link under a section («Les mer om ungdomskonto», «Slik fungerer koden»). */
function SmallLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={{ top: 8, bottom: 8 }} style={styles.link}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

// ------------------------------------------------------------------
// Screen
// ------------------------------------------------------------------

/**
 * Onboarding · Ungdomskonto (design/final-2027/source/Ny-Ungdomskonto.html), shown when Vipps says the person is
 * under 18: 1 what the account can and can't do · 2 an optional code for a foresatt · 3 the three ticks, then
 * «Velkommen». The ticks are the youth's consent, stored with a timestamp like an adult's, and /ung does not open
 * without them. The limits themselves live on the backend (0038, 0094).
 */
export function YouthAccountScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const id = useVippsIdentity();
  const qc = useQueryClient();
  const { createCode } = useGuardianActions();
  const [step, setStep] = useState<Step>(1);
  const [code, setCode] = useState<string | null>(null);
  const [checks, setChecks] = useState([false, false, false]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [sheet, setSheet] = useState<'about' | 'how' | null>(null);
  const all = checks.every(Boolean);
  const toastBottom = TOAST_BOTTOM + insets.bottom;

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/logg-inn'));
  const back = () => (step === 1 ? leave() : setStep((step - 1) as Step));

  const makeCode = () => {
    const again = !!code;
    setBusy(t.making);
    createCode.mutate(undefined, {
      onSuccess: (c) => {
        setCode(c);
        toast.success(again ? t.codeNew : t.codeReady, { icon: 'check', bottom: toastBottom });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: toastBottom }),
      onSettled: () => setBusy(null),
    });
  };

  const copy = async () => {
    if (!code) return;
    await Clipboard.setStringAsync(code);
    toast.success(t.copied, { icon: 'check', bottom: toastBottom });
  };

  const create = async () => {
    setBusy(t.creating);
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('not signed in');
      const { error } = await supabase
        .from('consent_records')
        .insert({ profile_id: data.user.id, terms: true, privacy: true, age: true, tips: false });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: consentKeys.log });
      setDone(true);
    } catch (e) {
      reportError(e, { where: 'YouthAccountScreen.create' });
      toast.error(nb.consent.saveFailed, { bottom: toastBottom });
    } finally {
      setBusy(null);
    }
  };

  const next = () => {
    if (step < 3) {
      setStep((step + 1) as Step);
      return;
    }
    if (!all) {
      setTried(true);
      return;
    }
    void create();
  };

  // Only reached right after a Vipps login; the identity is still loading for a moment.
  if (!id) return <View style={styles.screen} />;
  // Only for under 18: an adult who opens /ungdomskonto read «… Da får du en ungdomskonto» (2026-11-17).
  if (id.age >= 18) return <Redirect href="/" />;

  const footPad = Math.max(FOOT_MIN_PAD, insets.bottom + 10);
  const nextLabel = step === 3 ? t.create : step === 2 && !code ? t.skip : t.next;

  if (done) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.done}>
          <View style={styles.doneDisc} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="check" size={34} color={colors.ink} />
          </View>
          <Text style={styles.doneTitle} accessibilityRole="header">
            {t.welcome(id.firstName)}
          </Text>
          <Text style={styles.doneBody}>{t.welcomeBody}</Text>
        </View>
        <View style={[styles.endFoot, { paddingBottom: footPad }]}>
          <Button label={t.findJobs} onPress={() => router.replace('/ung')} />
          <Button label={t.offerHelp} variant="outline" onPress={() => router.replace('/legg-ut/tilbyr')} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* `.wz-hd` */}
      <View style={styles.head}>
        <IconButton icon={step === 1 ? 'x' : 'left'} variant="flat" accessibilityLabel={step === 1 ? t.cancel : t.back} onPress={back} />
        <View style={styles.headMid}>
          <Text style={styles.headTitle} accessibilityRole="header" numberOfLines={1}>
            {t.head}
          </Text>
          <Text style={styles.headStep} numberOfLines={1}>
            {t.stepOf(step)}
          </Text>
        </View>
        <View style={styles.headSide} />
      </View>
      <Progress step={step} />

      <ScrollView style={styles.flex} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {step === 1 ? (
          <>
            <Text style={styles.h1}>{t.hello(id.firstName)}</Text>
            <Text style={styles.sub}>{t.age(id.age)}</Text>
            <View style={styles.okPill}>
              <Icon name="verified" size={14} color={colors.ok} />
              <Text style={styles.okText} numberOfLines={1}>
                {t.ageVerified}
              </Text>
            </View>
            <View style={styles.sec}>
              <Text style={text.label}>{t.canTitle}</Text>
              <View style={styles.list}>
                {t.can.map((l) => (
                  <CanRow key={l} ok label={l} />
                ))}
              </View>
            </View>
            <View style={styles.sec}>
              <Text style={text.label}>{t.lockedTitle}</Text>
              <View style={styles.list}>
                {t.locked.map((l) => (
                  <CanRow key={l} ok={false} label={l} />
                ))}
              </View>
            </View>
            <SmallLink label={t.readMore} onPress={() => setSheet('about')} />
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={styles.h1}>{t.s2Title}</Text>
            <Text style={styles.sub}>{t.s2Body}</Text>
            <View style={styles.sec}>
              {code ? (
                <View style={styles.codeCard}>
                  <Text style={styles.codeFor}>{t.codeFor}</Text>
                  <View style={styles.codeRow} accessible accessibilityLabel={t.codeA11y(code.split('').join(' '))}>
                    {code.split('').map((ch, i) => (
                      <View key={`${ch}-${i}`} style={styles.codeBox}>
                        <Text style={styles.codeChar} maxFontSizeMultiplier={1.2}>
                          {ch}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <View style={styles.codeActs}>
                    <Button label={t.copy} size="sm" variant="fill" onPress={() => void copy()} style={styles.flex} />
                    <Button label={t.newCode} size="sm" variant="outline" onPress={makeCode} style={styles.flex} />
                  </View>
                </View>
              ) : (
                <Button label={t.makeCode} onPress={makeCode} />
              )}
              <SmallLink label={t.howLink} onPress={() => setSheet('how')} />
            </View>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={styles.h1}>{t.s3Title}</Text>
            <Text style={styles.sub}>{t.s3Body}</Text>
            <View style={styles.sec}>
              {t.checks.map((label, i) => (
                <Pressable
                  key={label}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: checks[i] }}
                  accessibilityLabel={label}
                  onPress={() => setChecks((c) => c.map((v, j) => (j === i ? !v : v)))}
                  style={styles.chk}
                >
                  <Checkbox checked={checks[i]} />
                  <Text style={styles.chkText}>{label}</Text>
                </Pressable>
              ))}
              {tried && !all ? <ErrorText>{t.checksError}</ErrorText> : null}
              {/* the boxes say «vilkårene» and «personvern», so the texts stay one tap away */}
              <View style={styles.docs}>
                <SmallLink label={t.readTerms} onPress={() => router.push('/vilkar')} />
                <SmallLink label={t.readPrivacy} onPress={() => router.push('/personvern')} />
              </View>
            </View>
          </>
        ) : null}
      </ScrollView>

      {/* `.wz-f` */}
      <View style={[styles.foot, { paddingBottom: footPad }]}>
        {step === 1 ? <Button label={t.cancel} variant="outline" block={false} onPress={leave} style={styles.bk} /> : null}
        <Button label={nextLabel} onPress={next} disabled={!!busy} style={styles.flex} />
      </View>

      <Sheet visible={sheet === 'about'} onClose={() => setSheet(null)} title={t.aboutTitle}>
        <Text style={styles.sheetBody}>{t.aboutBody}</Text>
        <Button label={nb.xUng.ok} onPress={() => setSheet(null)} style={styles.mt16} />
      </Sheet>
      <Sheet visible={sheet === 'how'} onClose={() => setSheet(null)} title={t.howTitle}>
        <Text style={styles.sheetBody}>{t.howBody}</Text>
        <Button label={nb.xUng.ok} onPress={() => setSheet(null)} style={styles.mt16} />
      </Sheet>

      {busy ? (
        <View style={styles.veil} accessibilityLiveRegion="polite" accessibilityRole="progressbar" accessibilityLabel={busy}>
          <Text style={styles.veilText}>{busy}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  flex: { flex: 1, minWidth: 0 },
  mute: { color: colors.mute },
  mt16: { marginTop: 16 },
  // `.wz-hd`
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 56, paddingHorizontal: 8 },
  headMid: { flex: 1, minWidth: 0, alignItems: 'center' },
  headSide: { width: 48 },
  headTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  headStep: { marginTop: 1, fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 14.4, color: colors.mute },
  // `.wz-pg`
  bars: { flexDirection: 'row', gap: 4, paddingHorizontal: 16, paddingBottom: 4 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.line },
  barOn: { backgroundColor: colors.ink },
  // `.wz-b`
  body: { paddingTop: 16, paddingHorizontal: 20, paddingBottom: 28 },
  h1: text.flowTitle,
  sub: { marginTop: 6, fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute },
  sec: { marginTop: 24 },
  list: { marginTop: 8 },
  // `.uk-ok`
  okPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 12,
    minHeight: 30,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: colors.okTint,
  },
  okText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ok },
  // `.uk-l`
  can: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  canIc: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  canIcOk: { backgroundColor: colors.okTint },
  canIcNo: { backgroundColor: colors.line2 },
  canText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 19.5, color: colors.ink },
  link: { alignSelf: 'flex-start', marginTop: 14, paddingVertical: 6 },
  linkText: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute, textDecorationLine: 'underline' },
  // step 2: `.xcard` + `.uk-code`
  codeCard: { alignItems: 'center', padding: 18, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.ringCard },
  codeFor: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute },
  codeRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 14 },
  // 42 wide as designed, shrinking on a narrow screen so the six boxes stay inside the card (300 pt check, round 4)
  codeBox: { flexBasis: 42, flexShrink: 1, maxWidth: 42, minWidth: 0, minHeight: 54, borderRadius: radius.s, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  codeChar: { fontFamily: fonts.display, fontSize: 24, color: colors.ink },
  codeActs: { flexDirection: 'row', gap: 8, marginTop: 14, alignSelf: 'stretch' },
  // step 3: `.xchk`
  chk: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 8,
    padding: 14,
    borderRadius: radius.toast,
    backgroundColor: colors.warm,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  chkText: { flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.ink },
  docs: { flexDirection: 'row', gap: 16 },
  // `.wz-f`
  foot: { flexDirection: 'row', gap: 8, paddingTop: 12, paddingHorizontal: 16, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line },
  bk: { paddingHorizontal: 18 },
  // `.uk-done`
  done: { flex: 1, alignItems: 'center', gap: 10, paddingTop: 70, paddingHorizontal: 28 },
  doneDisc: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { ...text.flowTitle, marginTop: 10, textAlign: 'center' },
  doneBody: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute, textAlign: 'center' },
  endFoot: { paddingTop: 16, paddingHorizontal: 16, gap: 8 },
  sheetBody: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute },
  // busy: the white veil with what is happening
  veil: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 60, backgroundColor: colors.busyVeil, alignItems: 'center', justifyContent: 'center' },
  veilText: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink },
});

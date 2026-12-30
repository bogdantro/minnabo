import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { apiClient } from '@/api/client';
import { dayMonth } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { reportError } from '@/lib/reporting';
import { suspensionCase } from '@/lib/suspension';
import { toast, useToastOffset } from '@/lib/toast';
import { colors, fonts, radius, shadow, text } from '@/theme/theme';
import { Button, Field, Icon, Input, Sheet } from '@/components/ui';

const t = nb.xStart.suspended;

/** The appeal needs a few words before «Send» works (the backend asks for the same, 0120). */
const MIN_APPEAL = 10;
/** The fixed footer (two buttons): toasts sit above it, as in the design (`bottom: 160px`). */
const FOOT_H = 160;

type StepState = 'done' | 'now' | 'next';

/** `.su-tl div` – one step of the case, with the line down to the next. */
function CaseStep({ state, title, meta, last }: { state: StepState; title: string; meta?: string; last?: boolean }) {
  return (
    <View style={styles.step}>
      {last ? null : <View style={styles.stepLine} />}
      <View style={[styles.dot, state === 'done' && styles.dotDone, state === 'now' && styles.dotNow]}>
        {state === 'done' ? <Icon name="check" size={13} color={colors.white} /> : null}
        {state === 'now' ? <Icon name="clock" size={13} color={colors.lime} /> : null}
      </View>
      <View style={styles.stepText}>
        <Text style={styles.stepTitle}>{title}</Text>
        {meta ? <Text style={styles.stepMeta}>{meta}</Text> : null}
      </View>
    </View>
  );
}

/**
 * Suspendert (design/final-2027/source/Ny-Suspendert.html). Shown after AccountGuard signs a suspended account out:
 * login stays blocked until a moderator lifts it, so the page explains the case and takes a message.
 */
export function SuspendedScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState<null | 'what' | 'appeal'>(null);
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  useToastOffset(FOOT_H + insets.bottom);

  // fetched by AccountGuard before the sign-out; missing when the app was opened again on this page
  const kase = suspensionCase.get();

  const openAppeal = () => {
    // without the case token the backend can't tell who writes, so help takes over (as before 0120)
    if (!kase) return router.push('/hjelp');
    setSheet('appeal');
  };

  const send = async () => {
    if (!kase || sending || msg.trim().length < MIN_APPEAL) return;
    setSending(true);
    try {
      await apiClient.sendSuspensionAppeal(kase.appealToken, msg.trim());
      setSent(true);
      setSheet(null);
      setMsg('');
      toast.success(t.thanks, { icon: 'check' });
    } catch (e) {
      reportError(e, { where: 'SuspendedScreen.send' });
      toast.error(serverMessage(e, t.sendFailed));
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name="lock" size={34} color={colors.warn} />
        </View>
        <Text style={styles.h1} accessibilityRole="header">
          {t.title}
        </Text>
        <Text style={styles.lead}>{t.body}</Text>

        <View style={styles.timeline}>
          <CaseStep state="done" title={t.created} meta={kase ? dayMonth(kase.since) : undefined} />
          <CaseStep state="now" title={t.reviewing} meta={t.now} />
          <CaseStep state="next" title={t.answer} meta={t.within} last />
        </View>

        <Pressable onPress={() => setSheet('what')} style={styles.link} accessibilityRole="button">
          <Icon name="info" size={18} color={colors.ink} />
          <Text style={styles.linkText} numberOfLines={1}>
            {t.what}
          </Text>
          <Icon name="right" size={16} color={colors.ink} />
        </Pressable>
      </ScrollView>

      <View style={[styles.foot, { paddingBottom: Math.max(34, insets.bottom + 10) }]}>
        <Button label={sent ? t.sent : t.contact} block onPress={openAppeal} />
        <Button label={t.home} variant="outline" block onPress={() => router.replace('/velkommen')} />
      </View>

      <Sheet visible={sheet === 'what'} onClose={() => setSheet(null)} title={t.what}>
        <Text style={styles.sheetText}>{t.whatBody}</Text>
        <Button label={t.understood} block onPress={() => setSheet(null)} style={styles.sheetBtn} />
      </Sheet>

      <Sheet visible={sheet === 'appeal'} onClose={() => setSheet(null)} title={t.appealTitle}>
        <Field label={t.appealLabel}>
          <Input
            value={msg}
            onChangeText={setMsg}
            placeholder={t.appealPlaceholder}
            accessibilityLabel={t.appealLabel}
            multiline
            numberOfLines={4}
            maxLength={2000}
          />
        </Field>
        <Button
          label={t.send}
          block
          onPress={send}
          loading={sending}
          disabled={msg.trim().length < MIN_APPEAL}
          style={styles.sheetBtn}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  // `.su`
  body: { paddingHorizontal: 24, paddingBottom: 12 },
  icon: { width: 76, height: 76, borderRadius: radius.xl, backgroundColor: colors.warnT, alignItems: 'center', justifyContent: 'center', marginTop: 40, marginBottom: 18 },
  h1: text.flowTitle,
  lead: { ...text.startLead, marginTop: 8 },
  // `.su-tl`
  timeline: { marginTop: 24 },
  step: { flexDirection: 'row', gap: 14, paddingBottom: 18 },
  stepLine: { position: 'absolute', left: 12, top: 28, bottom: 2, width: 2, backgroundColor: colors.line },
  dot: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.ok },
  dotNow: { backgroundColor: colors.ink },
  stepText: { flex: 1, minWidth: 0 },
  stepTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  stepMeta: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
  // `.xlink`
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, marginTop: 4, paddingLeft: 16, paddingRight: 6, borderRadius: radius.m, ...shadow.ringInput },
  linkText: { flex: 1, minWidth: 0, fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  // `.su-f`
  foot: { paddingTop: 12, paddingHorizontal: 24, gap: 8 },
  sheetText: { ...text.body, color: colors.mute },
  sheetBtn: { marginTop: 16 },
});

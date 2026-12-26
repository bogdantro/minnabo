import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import nb from '@/i18n/nb';
import { colors, fonts, shadow } from '@/theme/theme';
import { Image } from '@/components/ui/Image';
import { Button, FadeUp, Icon, ListGroup, ListRow, ScaleIn, Sheet, TextLink, Tile, type IconName } from '@/components/ui';

const logo = require('../../assets/logo-icon.png');

// One blink of the «Vi ser på saken» dot – the design's suBlink (1.6 s, fades to .35 and back).
const BLINK_MS = 800;

const t = nb.suspended;

/** The amber dot that blinks on the step we are on, so the case looks alive, not stuck. */
function NowDot() {
  const reduce = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    o.set(withRepeat(withSequence(withTiming(0.35, { duration: BLINK_MS }), withTiming(1, { duration: BLINK_MS })), -1));
  }, [o, reduce]);
  const style = useAnimatedStyle(() => ({ opacity: o.get() }));
  return <Animated.View style={[styles.nowDot, style]} />;
}

type StepState = 'done' | 'now' | 'next';

function CaseStep({ state, title, meta, first }: { state: StepState; title: string; meta?: string; first?: boolean }) {
  return (
    <View style={[styles.step, !first && styles.stepLine]}>
      <View style={[styles.dot, state === 'done' && styles.dotDone, state === 'now' && styles.dotNow]}>
        {state === 'done' ? <Icon name="check" size={14} color={colors.lime} /> : null}
        {state === 'now' ? <NowDot /> : null}
      </View>
      <Text style={[styles.stepTitle, state === 'next' && styles.stepNext]} numberOfLines={1}>
        {title}
      </Text>
      {meta ? <Text style={styles.stepMeta}>{meta}</Text> : null}
    </View>
  );
}

/**
 * Shown after a suspended account is signed out (AccountGuard). Login stays blocked
 * until a moderator lifts it, so the page only explains and points to help.
 */
export function SuspendedScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [info, setInfo] = useState(false);

  return (
    <View style={styles.screen}>
      <View style={[styles.body, { paddingTop: insets.top + 10 }]}>
        <View style={styles.top} accessibilityRole="header" accessibilityLabel="MinNabo">
          <Image source={logo} style={styles.logo} resizeMode="contain" />
          <Text style={styles.word}>MinNabo</Text>
        </View>

        <View style={styles.stage} accessibilityRole="summary" accessibilityLabel={t.caseLabel}>
          <View style={styles.lockWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.ring, styles.ringFar]} />
            <View style={[styles.ring, styles.ringNear]} />
            <ScaleIn delay={50} style={styles.lock}>
              <Icon name="lock" size={30} color={colors.white} />
            </ScaleIn>
          </View>
          {/* No case date: the backend only says whether the account is suspended (docs/LEFT_OUT.md). */}
          <FadeUp delay={250} style={styles.timeline}>
            <CaseStep first state="done" title={t.created} />
            <CaseStep state="now" title={t.reviewing} meta={t.now} />
            <CaseStep state="next" title={t.answer} meta={t.within} />
          </FadeUp>
        </View>

        <FadeUp delay={100} style={styles.copy}>
          <Text style={styles.h1} accessibilityRole="header">
            {t.title}
          </Text>
          <Text style={styles.lead}>{t.body}</Text>
        </FadeUp>

        <FadeUp delay={200}>
          <ListGroup>
            <ListRow icon="info" tile title={t.what} onPress={() => setInfo(true)} />
            <ListRow icon="msg" tile title={t.contact} subtitle={t.contactSub} onPress={() => router.push('/hjelp')} />
          </ListGroup>
        </FadeUp>
      </View>

      <View style={[styles.foot, { paddingBottom: Math.max(26, insets.bottom + 10) }]}>
        <Button label={t.home} size="lg" onPress={() => router.replace('/velkommen')} />
      </View>

      <Sheet visible={info} onClose={() => setInfo(false)} title={t.what}>
        <View style={styles.points}>
          {t.points.map((p) => (
            <View key={p.text} style={styles.point}>
              <Tile icon={p.icon as IconName} size={40} />
              <Text style={styles.pointText}>{p.text}</Text>
            </View>
          ))}
        </View>
        <TextLink
          label={t.terms}
          onPress={() => {
            setInfo(false);
            router.push('/vilkar');
          }}
          style={styles.terms}
        />
        <Button label={t.understood} size="lg" onPress={() => setInfo(false)} style={styles.mt14} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1, paddingHorizontal: 20 },
  top: { height: 52, flexDirection: 'row', alignItems: 'center', gap: 9 },
  logo: { width: 32, height: 32, borderRadius: 9, backgroundColor: colors.white, padding: 3, borderWidth: 1, borderColor: colors.line },
  word: { fontFamily: fonts.display, fontSize: 19, letterSpacing: -0.57, color: colors.ink },
  stage: { marginTop: 6, height: 328, borderRadius: 32, backgroundColor: colors.stagePaper, overflow: 'hidden' },
  lockWrap: { position: 'absolute', top: 30, left: 0, right: 0, height: 72, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 1.5 },
  ringNear: { width: 124, height: 124, borderColor: colors.calmRing },
  ringFar: { width: 188, height: 188, borderColor: colors.calmRingFar },
  lock: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  timeline: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    backgroundColor: colors.card,
    borderRadius: 22,
    paddingVertical: 6,
    paddingHorizontal: 16,
    ...shadow.storyPaper,
  },
  step: { height: 54, flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.ink, borderWidth: 0 },
  dotNow: { backgroundColor: colors.warnT, borderWidth: 0 },
  nowDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.caseNowDot },
  stepTitle: { flex: 1, minWidth: 0, fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  stepNext: { fontFamily: fonts.bodyMedium, color: colors.mute },
  stepMeta: { fontFamily: fonts.body, fontSize: 13, color: colors.mute },
  copy: { marginTop: 26, marginBottom: 20, paddingHorizontal: 4 },
  h1: { fontFamily: fonts.display, fontSize: 35, lineHeight: 36, letterSpacing: -1.4, color: colors.ink },
  lead: { marginTop: 12, fontFamily: fonts.body, fontSize: 16.5, lineHeight: 24, color: colors.mute },
  foot: { paddingHorizontal: 20 },
  points: { gap: 14 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pointText: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink2 },
  terms: { marginTop: 12 },
  mt14: { marginTop: 14 },
});

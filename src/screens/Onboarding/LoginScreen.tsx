import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  cancelAnimation,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useQueryClient } from '@tanstack/react-query';
import nb from '@/i18n/nb';
import { useVippsIdentity } from '@/auth/identity';
import {
  cancelVippsWindow,
  closeVippsWindow,
  completeVippsLogin,
  startVippsLogin,
  traceStep,
  vippsConfigured,
  waitForSession,
  type VippsCallback,
} from '@/auth/vipps';
import { signOut } from '@/auth/session';
import { toast } from '@/lib/toast';
import { Image } from '@/components/ui/Image';
import { VippsIcon, VippsSmile } from '@/components/VippsLogo';
import { colors, fonts, motion, shadow } from '@/theme/theme';
import { Avatar, Button, FadeUp, Icon, ListGroup, ListRow, Note, ScaleIn, Sheet, Spinner, SubHeader, type IconName } from '@/components/ui';

const logo = require('../../../assets/logo-icon.png');

/**
 * opening → waiting (in Vipps) → signing (code swapped for a session) → done (identity card).
 * error / cancelled / closed are the calm endings with a way back.
 */
type Step = 'opening' | 'waiting' | 'signing' | 'done' | 'error' | 'cancelled' | 'closed';

/** After this long on «Godkjenn i Vipps», say «Fikk du ikke opp Vipps?». */
const SLOW_MS = 20_000;
/** After «returned» the /vipps/callback screen logs in on top; if no session comes, this one says so. */
const RETURN_WAIT_MS = 20_000;

// `.lg-stage` is 380 tall on an 844 phone; shorter phones get a shorter stage, never below this
const STAGE_MAX = 380;
const STAGE_MIN = 300;
/** Room under the stage for the title, the text and «Hva henter vi fra Vipps?». */
const COPY_H = 190;

const ease = Easing.bezier(...motion.ease);

// ------------------------------------------------------------------
// The stage: hand-off, identity card or calm icon
// ------------------------------------------------------------------

const TONES = { navy: 0, lime: 1, paper: 2 } as const;

/** `.lg-stage` – the colour fades (.5 s) as the login moves from Vipps (navy) to done (lime) or calm (paper). */
function LoginStage({ tone, height, children }: { tone: keyof typeof TONES; height: number; children: React.ReactNode }) {
  const p = useSharedValue<number>(TONES[tone]);
  useEffect(() => {
    p.set(withTiming(TONES[tone], { duration: 500, easing: ease }));
  }, [tone, p]);
  const bg = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(p.value, [0, 1, 2], [colors.ink, colors.lime, colors.stagePaper]),
  }));
  return (
    <Animated.View style={[styles.stage, { height }, bg]}>{children}</Animated.View>
  );
}

/** `.lg-dots` – four dots; «go» runs lime along them (towards Vipps, or back when signing), «wait» holds still. */
function Dots({ mode }: { mode: 'go' | 'back' | 'wait' }) {
  return (
    <View style={[styles.dots, mode === 'back' && styles.dotsBack]}>
      {[0, 1, 2, 3].map((i) => (
        <Dot key={i} delay={i * 150} still={mode === 'wait'} />
      ))}
    </View>
  );
}

function Dot({ delay, still }: { delay: number; still: boolean }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (still || reduced) {
      cancelAnimation(p);
      p.set(0);
      return;
    }
    // 1.2 s: lime at 35 %, back to dim by the end
    p.set(withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 420 }), withTiming(0, { duration: 780 })), -1)));
    return () => cancelAnimation(p);
  }, [delay, still, reduced, p]);
  const anim = useAnimatedStyle(() => ({
    backgroundColor: still ? colors.onInk35 : interpolateColor(p.value, [0, 1], [colors.onInk22, colors.lime]),
  }));
  return <Animated.View style={[styles.dot, anim]} />;
}

/** `.lg-tile.vp.wait::after` – a ring that grows out of the Vipps tile while Vipps waits for the person. */
function WaitRing() {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    p.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.ease) }), -1));
    return () => cancelAnimation(p);
  }, [reduced, p]);
  const anim = useAnimatedStyle(() => ({ opacity: 1 - p.value, transform: [{ scale: 0.92 + 0.3 * p.value }] }));
  if (reduced) return null;
  return <Animated.View style={[styles.waitRing, anim]} />;
}

/** MinNabo ↔ Vipps, the three live steps under it. */
function Handoff({ step, slow }: { step: 'opening' | 'waiting' | 'signing'; slow: boolean }) {
  const idx = { opening: 0, waiting: 1, signing: 2 }[step];
  const where = { opening: nb.login.whereOpening, waiting: nb.login.whereWaiting, signing: nb.login.whereSigning }[step];
  // the title under the stage says the same in words, so a screen reader skips the drawing
  return (
    <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.hand}>
        <View style={[styles.tile, styles.tileMn]}>
          <Image source={logo} style={styles.tileLogo} />
        </View>
        <Dots mode={step === 'waiting' ? 'wait' : step === 'signing' ? 'back' : 'go'} />
        <View style={[styles.tile, styles.tileVp]}>
          {step === 'waiting' && !slow ? <WaitRing /> : null}
          <VippsSmile size={46} />
        </View>
      </View>
      <Text style={styles.where}>{where}</Text>
      <View style={styles.steps}>
        {nb.login.steps.map((label, i) => {
          const done = idx > i;
          const now = idx === i;
          return (
            <View key={label} style={[styles.stepRow, i > 0 && styles.stepLine]}>
              <View style={[styles.stepDot, done && styles.stepDone, now && styles.stepNow]}>
                {done ? <Icon name="check" size={14} color={colors.ink} strokeWidth={3} /> : null}
                {now ? <Spinner size={24} thickness={2} color={colors.lime} trackColor={colors.onInk18} /> : null}
              </View>
              <Text style={[styles.stepText, (done || now) && styles.stepTextOn]}>{label}</Text>
              {now && i === 1 ? <Text style={styles.stepMeta}>{nb.login.stepInVipps}</Text> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** `.lg-id` – who Vipps confirmed: name, «Bekreftet med Vipps», age and the masked phone number. */
function IdentityCard({ initials, name, youth, age, phone }: { initials: string; name: string; youth: boolean; age: number; phone: string }) {
  return (
    <View style={styles.idWrap}>
      <View style={[styles.id, shadow.storyLime]}>
        <View style={styles.idHead}>
          <ScaleIn delay={100}>
            <Avatar initials={initials} me size={76} />
          </ScaleIn>
          <ScaleIn delay={550} style={styles.idBadge}>
            <Icon name="check" size={14} color={colors.ink} strokeWidth={3} />
          </ScaleIn>
        </View>
        <Text style={styles.idName}>{name}</Text>
        <View style={styles.idVerified}>
          <View style={styles.vchk}>
            <Icon name="check" size={10} color={colors.lime} strokeWidth={3} />
          </View>
          <Text style={styles.idVerifiedText}>{nb.login.confirmedVipps}</Text>
        </View>
        <View style={[styles.idRow, styles.idRowFirst]}>
          <Text style={styles.idLabel}>{nb.login.age}</Text>
          <View style={[styles.age, youth && styles.ageYouth]}>
            <Text style={[styles.ageText, youth && styles.ageTextYouth]}>{youth ? nb.login.ageYears(age) : nb.login.over18}</Text>
          </View>
        </View>
        {phone ? (
          <View style={[styles.idRow, styles.idRowLine]}>
            <Text style={styles.idLabel}>{nb.login.phone}</Text>
            <Text style={styles.idValue}>{phone}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** `.lg-calm` – a white disc with two faint rings: avbrutt (undo), feil (no network), stengt (hourglass). */
function Calm({ icon }: { icon: IconName }) {
  return (
    <View style={styles.calm} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.calmRing, styles.calmRingFar]} />
      <View style={[styles.calmRing, styles.calmRingNear]} />
      <ScaleIn style={[styles.calmDisc, shadow.sh2]}>
        <Icon name={icon} size={38} color={colors.ink} />
      </ScaleIn>
    </View>
  );
}

// ------------------------------------------------------------------
// Screen
// ------------------------------------------------------------------

/**
 * Onboarding · Logg inn (design/2027/screens/LoggInn.dc.html). Vipps only, and Vipps opens by
 * itself when the screen opens. With EXPO_PUBLIC_VIPPS_CLIENT_ID set this is the real Vipps
 * round-trip (`src/auth/vipps.ts`): the person approves in Vipps, Vipps sends them back to
 * `/vipps/callback`, which renders this screen with `callback`.
 */
export function LoginScreen({ callback }: { callback?: { code?: string; state?: string; error?: string } }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const qc = useQueryClient();
  const id = useVippsIdentity();
  const [step, setStep] = useState<Step>(callback ? 'signing' : 'opening');
  const [result, setResult] = useState<{ isNew: boolean; youth: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [info, setInfo] = useState(false);
  const [footH, setFootH] = useState(150);

  // Every start or cancel begins a new run; whatever an older run hears back is ignored, so
  // «Avbryt» really stops it (and a late session from a cancelled run is signed out again).
  const run = useRef(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const current = (r: number) => alive.current && run.current === r;

  const showDone = (r: { isNew: boolean; youth: boolean }) => {
    setResult(r);
    setStep('done');
    if (!r.isNew) toast.success(nb.login.welcomeBack, { icon: 'check' });
  };

  // Swap what Vipps sent back for a session. It stays on «Logger inn» until that is really
  // decided: an error only shows when no session has appeared after a few seconds (another link
  // from Vipps may still be finishing the same login – see auth/vipps.ts).
  const finish = (cb: VippsCallback, r: number) => {
    setError(null);
    setStep('signing');
    completeVippsLogin(cb)
      .then(async (res) => {
        await qc.invalidateQueries({ queryKey: ['my-account'] }).catch(() => undefined);
        if (!alive.current) return;
        if (run.current !== r) {
          // cancelled while it was logging in: «Ingenting er lagret» must stay true
          void signOut();
          return;
        }
        showDone(res);
      })
      .catch(async (e: unknown) => {
        if ((e as { code?: string }).code === 'REGISTRATION_CLOSED') {
          if (current(r)) setStep('closed');
          return;
        }
        const loggedIn = await waitForSession();
        if (!current(r)) return;
        if (loggedIn) {
          // the login worked after all: go in. The tabs route youth / onboarding correctly.
          router.replace('/');
          return;
        }
        traceStep('shown:error');
        setError(e instanceof Error ? e.message : null);
        setStep('error');
      });
  };

  const start = () => {
    const r = ++run.current;
    setError(null);
    setResult(null);
    if (!vippsConfigured) {
      setError(nb.login.notConfigured);
      setStep('error');
      return;
    }
    setStep('opening');
    startVippsLogin(() => current(r) && setStep('waiting'))
      .then(async (res) => {
        if (!current(r)) return;
        if (res === 'cancel') {
          setStep('cancelled');
        } else if (res === 'returned') {
          // the link opened /vipps/callback, which logs in on top of this screen
          setStep('signing');
          const loggedIn = await waitForSession(RETURN_WAIT_MS);
          if (current(r) && !loggedIn) {
            setError(nb.login.failed);
            setStep('error');
          }
        } else {
          finish(res, r);
        }
      })
      .catch(() => {
        if (!current(r)) return;
        setError(nb.login.openFailed);
        setStep('error');
      });
  };

  // Vipps opens by itself (the design's componentDidMount → start()); back from Vipps, the
  // callback is finished instead – once, and the login window behind it is closed.
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    if (callback) {
      closeVippsWindow();
      finish(callback, run.current);
    } else {
      start();
    }
    // start/finish only read refs and stable setters; run once per screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // «Fikk du ikke opp Vipps?» when nothing has happened for a while
  useEffect(() => {
    if (step !== 'waiting') return;
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [step]);

  const cancel = () => {
    run.current += 1;
    if (step === 'opening' || step === 'waiting') cancelVippsWindow();
    setError(null);
    setStep('cancelled');
  };

  // «Ikke deg? Avbryt» after a real login: sign out again, nothing is kept.
  const notYou = () => {
    run.current += 1;
    setResult(null);
    setStep('cancelled');
    void signOut();
  };

  const toStart = () => router.replace('/velkommen');

  // The age comes from Vipps: new youths open Ungdomskonto, new adults the consents, the rest go in.
  const proceed = () => {
    if (!result) return;
    router.replace(result.youth ? (result.isNew ? '/ungdomskonto' : '/ung') : result.isNew ? '/samtykker' : '/');
  };

  const youth = !!result?.youth;
  const returning = !!result && !result.isNew;
  const first = id?.firstName ?? '';
  const [title, body] = {
    opening: [nb.login.openingTitle, nb.login.openingBody],
    waiting: [nb.login.waitingTitle, slow ? nb.login.slowBody : nb.login.waitingBody],
    signing: [nb.login.signingTitle, nb.login.signingBody],
    done: returning
      ? [nb.login.welcomeBackTitle(first), nb.login.welcomeBackBody]
      : [nb.login.hello(first), youth ? nb.login.youthBody : nb.login.foundYou],
    error: [nb.login.errorTitle, error ?? nb.login.errorBody],
    cancelled: [nb.login.cancelledTitle, nb.login.cancelledBody],
    closed: [nb.login.closedTitle, nb.login.closedBody],
  }[step];

  const inVipps = step === 'opening' || step === 'waiting' || step === 'signing';
  const tone = inVipps ? 'navy' : step === 'done' ? 'lime' : 'paper';
  const calmIcon: IconName = step === 'error' ? 'wifioff' : step === 'closed' ? 'hourglass' : 'undo';

  // stage + copy share what is left between the header and the fixed footer
  const headH = insets.top + 62;
  const stageH = Math.max(STAGE_MIN, Math.min(STAGE_MAX, height - headH - footH - COPY_H - 26));

  const vippsButton = (label: string) => (
    <Button label={label} variant="vipps" size="lg" leading={<VippsIcon size={22} onOrange />} onPress={start} />
  );

  return (
    <View style={styles.screen}>
      <SubHeader title={nb.login.head} onBack={() => (router.canGoBack() ? router.back() : toStart())} />

      <View style={styles.body}>
        <LoginStage tone={tone} height={stageH}>
          {inVipps ? <Handoff step={step} slow={slow} /> : null}
          {step === 'done' && id ? (
            <IdentityCard initials={id.initials} name={id.name} youth={youth} age={id.age} phone={id.phoneMasked} />
          ) : null}
          {step === 'done' && !id ? (
            <View style={styles.calm}>
              <Spinner size={40} thickness={3} color={colors.ink} />
            </View>
          ) : null}
          {!inVipps && step !== 'done' ? <Calm key={step} icon={calmIcon} /> : null}
        </LoginStage>

        <FadeUp playKey={`${step}${slow}`} style={styles.copy}>
          <Text style={styles.h1} accessibilityRole="header" accessibilityLiveRegion="polite">
            {title}
          </Text>
          <Text style={styles.lead}>{body}</Text>
          {step === 'done' && !returning ? (
            <Pressable accessibilityRole="button" onPress={() => setInfo(true)} style={styles.why}>
              <Icon name="info" size={18} color={colors.ink} />
              <Text style={styles.whyText}>{nb.login.why}</Text>
            </Pressable>
          ) : null}
        </FadeUp>
      </View>

      <View style={[styles.foot, { paddingBottom: Math.max(26, insets.bottom + 10) }]} onLayout={(e) => setFootH(e.nativeEvent.layout.height)}>
        {step === 'opening' || step === 'signing' ? (
          <>
            <Button label={nb.login.cancel} variant="white" size="lg" onPress={cancel} />
            <View style={styles.spacer} />
          </>
        ) : null}
        {step === 'waiting' ? (
          <>
            {vippsButton(nb.login.reopen)}
            <SubLink label={nb.login.cancel} onPress={cancel} />
          </>
        ) : null}
        {step === 'error' || step === 'cancelled' ? (
          <>
            {vippsButton(nb.login.retry)}
            <SubLink label={nb.login.toStart} onPress={toStart} />
          </>
        ) : null}
        {step === 'done' ? (
          <>
            <Button
              label={returning ? nb.login.toHome : youth ? nb.login.toYouth : nb.login.continue}
              size="lg"
              iconRight="arrow"
              onPress={proceed}
              disabled={!result}
            />
            {returning ? <View style={styles.spacer} /> : <SubLink label={nb.login.notYou} onPress={notYou} />}
          </>
        ) : null}
        {step === 'closed' ? (
          <>
            <Button label={nb.login.toStart} size="lg" onPress={toStart} />
            <View style={styles.spacer} />
          </>
        ) : null}
        <View style={styles.lock}>
          <Icon name="lock" size={14} color={colors.mute} />
          <Text style={styles.lockText}>{nb.login.neverPayment}</Text>
        </View>
      </View>

      <Sheet visible={info} onClose={() => setInfo(false)} title={nb.login.fromVipps.title}>
        <ListGroup style={styles.fromGroup}>
          <ListRow icon="user" title={nb.login.fromVipps.name} />
          <ListRow icon="phone" title={nb.login.fromVipps.phone} />
          <ListRow icon="mail" title={nb.login.fromVipps.email} />
        </ListGroup>
        <Note icon="lock" style={styles.fromNote}>
          {nb.login.fromVipps.note}
        </Note>
        <Button label={nb.login.fromVipps.ok} size="lg" onPress={() => setInfo(false)} />
      </Sheet>
    </View>
  );
}

/** `.lg-sub` – the quiet second action under the main button. */
function SubLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.sub}>
      <Text style={styles.subText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1, paddingTop: 10 },
  stage: { marginHorizontal: 20, borderRadius: 32, overflow: 'hidden' },

  // hand-off
  hand: { position: 'absolute', left: 0, right: 0, top: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  tile: { width: 80, height: 80, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  tileMn: { backgroundColor: colors.white },
  tileLogo: { width: 50, height: 50 },
  tileVp: { backgroundColor: colors.vipps },
  waitRing: { position: 'absolute', top: -8, left: -8, right: -8, bottom: -8, borderRadius: 30, borderWidth: 2, borderColor: colors.vippsRingLine },
  dots: { flexDirection: 'row', gap: 7 },
  dotsBack: { flexDirection: 'row-reverse' },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  where: { position: 'absolute', left: 0, right: 0, top: 162, textAlign: 'center', fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.onInk60 },
  steps: { position: 'absolute', left: 24, right: 24, bottom: 22 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 42 },
  stepLine: { borderTopWidth: 1, borderTopColor: colors.onInk08 },
  stepDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.onInk25 },
  stepDone: { backgroundColor: colors.lime, borderWidth: 0 },
  stepNow: { borderWidth: 0 },
  stepText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.onInk50 },
  stepTextOn: { color: colors.white },
  stepMeta: { marginLeft: 'auto', fontFamily: fonts.body, fontSize: 13, color: colors.onInk55 },

  // identity
  idWrap: { ...StyleSheet.absoluteFill, justifyContent: 'center', paddingHorizontal: 20 },
  id: { backgroundColor: colors.white, borderRadius: 24, paddingTop: 22, paddingHorizontal: 20, paddingBottom: 8, alignItems: 'stretch' },
  idHead: { alignSelf: 'center', width: 76, height: 76 },
  idBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.white,
  },
  idName: { marginTop: 14, textAlign: 'center', fontFamily: fonts.display, fontSize: 22, lineHeight: 24, letterSpacing: -0.55, color: colors.ink },
  idVerified: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 6 },
  vchk: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  idVerifiedText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.mute },
  idRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48 },
  idRowFirst: { marginTop: 16 },
  idRowLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
  idLabel: { fontFamily: fonts.body, fontSize: 14.5, color: colors.mute },
  idValue: { fontFamily: fonts.bodySemi, fontSize: 14.5, color: colors.ink },
  age: { height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: colors.ink, justifyContent: 'center' },
  ageYouth: { backgroundColor: colors.lime },
  ageText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.lime },
  ageTextYouth: { color: colors.ink },

  // calm
  calm: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  calmDisc: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  calmRing: { position: 'absolute', borderRadius: 999, borderWidth: 1.5 },
  calmRingNear: { width: 168, height: 168, borderColor: colors.calmRing },
  calmRingFar: { width: 248, height: 248, borderColor: colors.calmRingFar },

  // copy
  copy: { paddingHorizontal: 24, paddingTop: 26 },
  h1: { fontFamily: fonts.display, fontSize: 35, lineHeight: 36, letterSpacing: -1.4, color: colors.ink },
  lead: { marginTop: 12, fontFamily: fonts.body, fontSize: 16.5, lineHeight: 24, color: colors.mute },
  why: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 44, marginTop: 6, marginLeft: -2, paddingHorizontal: 2 },
  whyText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, textDecorationLine: 'underline' },

  // footer
  foot: { paddingHorizontal: 20, alignItems: 'stretch' },
  sub: { minHeight: 44, marginTop: 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  subText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  spacer: { height: 44, marginTop: 4 },
  lock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 4 },
  lockText: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17.5, color: colors.mute },
  fromGroup: { borderWidth: 1, borderColor: colors.line2, ...shadow.none },
  fromNote: { marginTop: 14, marginBottom: 18, marginHorizontal: 2 },
});

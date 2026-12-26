import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import nb from '@/i18n/nb';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/api/client';
import { consentKeys, profileKeys, useJoinKommuneWaitlist, useListings } from '@/api/queries';
import { useVippsIdentity } from '@/auth/identity';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useCategoryCatalog } from '@/hooks/useCategories';
import { displayNameOptions } from '@/domain/displayName';
import { detectKommune, locationErrorText } from '@/lib/geo';
import { townLabel, townOf } from '@/lib/places';
import { locationScope } from '@/lib/locationScope';
import { registerForPush } from '@/lib/notifications';
import { sendPendingInvite } from '@/lib/invite';
import { pickAndUpload } from '@/lib/uploads';
import { serverMessage } from '@/lib/errors';
import { reportError } from '@/lib/reporting';
import { toast } from '@/lib/toast';
import { openWebsite } from '@/config/links';
import { INNLANDET_KOMMUNER, LAUNCH_KOMMUNER, expandKommuner, isLaunchKommune } from '@/data/kommuner';
import { Image } from '@/components/ui/Image';
import { colors, fonts, motion, shadow, type CategoryId } from '@/theme/theme';
import {
  Avatar,
  Button,
  Chip,
  FadeUp,
  Field,
  Icon,
  IconButton,
  Input,
  ListGroup,
  ListRow,
  Radio,
  ScaleIn,
  Shake,
  Sheet,
  SlideIn,
  TextLink,
  Toggle,
  type IconName,
} from '@/components/ui';

const logo = require('../../../assets/logo-icon.png');

/** 1 samtykke · 2 område · 3 formål · 4 interesser · 5 varsler · 6 ferdig */
type Step = 1 | 2 | 3 | 4 | 5 | 6;
type Purpose = 'NEED_HELP' | 'WANT_JOBS' | 'BOTH';
type Reach = 0 | 1 | 2;
type Sheets = null | 'terms' | 'privacy' | 'kom' | 'wl' | 'name' | 'photo';
type StepError = { field: 'kom' | 'role'; message: string; button?: string };

const ROLES: { id: Purpose; icon: IconName }[] = [
  { id: 'NEED_HELP', icon: 'hand' },
  { id: 'WANT_JOBS', icon: 'brief' },
  { id: 'BOTH', icon: 'repeat' },
];

/** Choosing a formål moves on by itself after a moment, so the choice is seen first (the design's 480 ms). */
const ROLE_ADVANCE_MS = 480;
/** The count on «Velkommen» ticks up one by one, this fast, after this pause. */
const COUNT_TICK_MS = 70;
const COUNT_DELAY_MS = 500;
/** Interest chips shown on the profile card before «+N». */
const CARD_CATS = 4;

// the drawn map moves a little per kommune, so picking another one feels like moving on the map
const MAP_PAN: Record<string, [number, number]> = {
  Lillehammer: [0, 0],
  Øyer: [-46, 34],
  Gausdal: [52, 14],
  Ringsaker: [-34, -40],
  Hamar: [40, -34],
  Gjøvik: [-56, -8],
  'Nordre Land': [24, 24],
};

const ease = Easing.bezier(...motion.ease);

const initialsOf = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
};

/** 'Øyer' -> 'oyer': search that ignores æ, ø, å and case. */
const fold = (s: string) => s.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').trim();

const clockNow = () => new Date().toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');
const dateNow = () => new Date().toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' });

// ------------------------------------------------------------------
// Pieces
// ------------------------------------------------------------------

/** `.op-bars` – five thin bars; a step's bar fills when you reach it. */
function Bars({ step }: { step: Step }) {
  return (
    <View
      style={styles.bars}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={nb.onboard.stepOf(Math.min(step, 5))}
      accessibilityValue={{ min: 1, max: 5, now: Math.min(step, 5) }}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <Bar key={i} on={i <= step} />
      ))}
    </View>
  );
}

function Bar({ on }: { on: boolean }) {
  const w = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    w.set(withTiming(on ? 1 : 0, { duration: 500, easing: ease }));
  }, [on, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={styles.bar}>
      <Animated.View style={[styles.barFill, fill]} />
    </View>
  );
}

/** The person Vipps confirmed, on the navy stage of step 1. */
function Hello({ initials, name }: { initials: string; name: string }) {
  return (
    <View style={[styles.stage, styles.navy, styles.hello]}>
      <View style={styles.helloAv}>
        <ScaleIn delay={50} style={styles.helloDisc}>
          <Text style={styles.helloIni}>{initials}</Text>
        </ScaleIn>
        <ScaleIn delay={450} style={styles.helloBadge}>
          <Icon name="check" size={14} color={colors.ink} strokeWidth={3} />
        </ScaleIn>
      </View>
      <Text style={styles.helloName}>{name}</Text>
      <View style={styles.helloChips}>
        <View style={styles.helloChip}>
          <Icon name="verified" filled={false} size={15} color={colors.lime} />
          <Text style={styles.helloChipText}>{nb.onboard.confirmed}</Text>
        </View>
        <View style={styles.helloChip}>
          <Text style={styles.helloChipText}>{nb.onboard.adult}</Text>
        </View>
      </View>
    </View>
  );
}

/** One reach ring on the area map: shown/hidden and lime when it is the chosen reach. */
function Ring({ size, shown, on, fill, line, onFill }: { size: number; shown: boolean; on: boolean; fill: string; line: string; onFill?: string }) {
  const p = useSharedValue(shown ? 1 : 0);
  useEffect(() => {
    p.set(withTiming(shown ? 1 : 0, { duration: 600, easing: ease }));
  }, [shown, p]);
  const anim = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scale: 0.6 + 0.4 * p.value }] }));
  return (
    <Animated.View
      style={[
        styles.ring,
        { width: size, height: size, borderRadius: size / 2, marginLeft: -size / 2, marginTop: -size / 2 },
        { backgroundColor: on && onFill ? onFill : fill, borderColor: on && onFill ? colors.reachLineOn : line },
        anim,
      ]}
    />
  );
}

/** `.op-map` – a drawn map (never a real place) with the reach rings and the area pin. */
function AreaMap({ kommune, place, reach, children }: { kommune: string | null; place: string; reach: Reach; children: React.ReactNode }) {
  const [panX, panY] = MAP_PAN[kommune ?? 'Lillehammer'] ?? [24, 24];
  const x = useSharedValue(panX);
  const y = useSharedValue(panY);
  useEffect(() => {
    x.set(withTiming(panX, { duration: 700, easing: ease }));
    y.set(withTiming(panY, { duration: 700, easing: ease }));
  }, [panX, panY, x, y]);
  const layer = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));
  return (
    <View
      style={[styles.stage, styles.paper, styles.map]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={kommune ? nb.onboard.mapAria(place && place !== kommune ? `${place}, ${kommune}` : kommune) : nb.onboard.mapAriaNone}
    >
      <Animated.View style={[styles.mapLayer, layer]}>
        <View style={[styles.water, { left: 40, top: 200, width: 280, height: 140, borderRadius: 80 }]} />
        <View style={[styles.water, { left: 170, top: 30, width: 46, height: 230, borderRadius: 24, transform: [{ rotate: '-24deg' }] }]} />
        <View style={[styles.park, { left: 350, top: 150, width: 110, height: 62 }]} />
        <View style={[styles.park, { left: 270, top: 60, width: 80, height: 44 }]} />
        <View style={[styles.road, { left: 0, right: 0, top: 160, height: 7 }]} />
        <View style={[styles.road, { left: 300, top: 0, bottom: 0, width: 7 }]} />
        <View style={[styles.road, { left: 160, top: 230, width: 360, height: 6, transform: [{ rotate: '-14deg' }] }]} />
        <View style={[styles.road, { left: 380, top: 0, height: 180, width: 5, transform: [{ rotate: '28deg' }] }]} />
      </Animated.View>
      <Ring size={300} shown={!!kommune && reach === 2} on fill={colors.reachR3} line={colors.reachR3Line} onFill={colors.reachR3On} />
      <Ring size={196} shown={!!kommune && reach >= 1} on={reach === 1} fill={colors.reachR2} line={colors.reachR2Line} onFill={colors.reachR2On} />
      <Ring size={104} shown={!!kommune} on={false} fill={colors.reachR1} line={colors.reachR1Line} />
      <View style={styles.pinWrap} pointerEvents="none">
        <View style={[styles.pin, shadow.sh2]}>
          <Icon name="pin" size={15} color={kommune ? colors.ink : colors.mute} />
          <Text style={[styles.pinText, !kommune && styles.muteText]}>{kommune ? place || kommune : nb.onboard.pickArea}</Text>
        </View>
      </View>
      {children}
    </View>
  );
}

/** The pulse round the locate icon while the position is looked up. */
function LocPulse() {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    p.set(withRepeat(withTiming(1, { duration: 1200, easing: Easing.out(Easing.ease) }), -1));
    return () => cancelAnimation(p);
  }, [reduced, p]);
  const anim = useAnimatedStyle(() => ({ opacity: 1 - p.value, transform: [{ scale: 1 + 0.7 * p.value }] }));
  if (reduced) return null;
  return <Animated.View style={[styles.locPulse, anim]} />;
}

/** `.op-lock` – a lock screen with three example notifications (a drawing, not real ones). */
function LockScreen() {
  return (
    <View style={[styles.stage, styles.navy, styles.lock]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={styles.lockDate}>{dateNow()}</Text>
      <Text style={styles.lockTime}>{clockNow()}</Text>
      <View style={styles.notes}>
        {nb.onboard.lock.map((n, i) => (
          <FadeUp key={n.title} delay={200 + i * 350} style={[styles.note, i === 2 && styles.noteDim]}>
            <View style={styles.noteIcon}>
              <Image source={logo} style={styles.noteLogo} />
            </View>
            <View style={styles.flex}>
              <View style={styles.noteHead}>
                <Text style={styles.noteTitle} numberOfLines={1}>
                  {n.title}
                </Text>
                <Text style={styles.noteWhen}>{n.when}</Text>
              </View>
              <Text style={styles.noteText} numberOfLines={1}>
                {n.text}
              </Text>
            </View>
          </FadeUp>
        ))}
      </View>
    </View>
  );
}

/** `.op-sub` / quiet second action. */
function SubLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.sub}>
      <Text style={styles.subText}>{label}</Text>
    </Pressable>
  );
}

// ------------------------------------------------------------------
// Screen
// ------------------------------------------------------------------

/**
 * Onboarding · Oppsett (design/2027/screens/Oppsett.dc.html): one flow from samtykke to ferdig.
 * `/samtykker` opens it on step 1, `/oppsett` (consent already stored) on step 2. Step 1 stores the
 * same consent_records row as before (terms, privacy, age, with the time); step 5 writes the profile.
 */
export function SetupScreen({ start = 2 }: { start?: 1 | 2 }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const me = useCurrentUser();
  const identity = useVippsIdentity();
  const catalog = useCategoryCatalog();
  const join = useJoinKommuneWaitlist();
  const scroll = useRef<ScrollView>(null);

  const [step, setStep] = useState<Step>(start);
  const [dir, setDir] = useState<'forward' | 'back'>('forward');
  const [err, setErr] = useState<StepError | null>(null);
  const [shakeN, setShakeN] = useState(0);
  const [sheet, setSheet] = useState<Sheets>(null);
  const [busy, setBusy] = useState(false);
  // 2
  const [kommune, setKommune] = useState<string | null>(null);
  const [place, setPlace] = useState('');
  const [loc, setLoc] = useState<'idle' | 'busy' | 'done'>('idle');
  const [reach, setReach] = useState<Reach>(1);
  const [q, setQ] = useState('');
  const [wlName, setWlName] = useState('');
  const [wlErr, setWlErr] = useState('');
  const [wlDone, setWlDone] = useState('');
  // 3–5
  const [role, setRole] = useState<Purpose | null>(null);
  const [cats, setCats] = useState<string[]>([]);
  const [tips, setTips] = useState(false);
  // 6
  const fullName = identity?.name || me.displayName || '';
  const nameOptions = useMemo(() => displayNameOptions(fullName), [fullName]);
  // «Fornavn og forbokstav» is the usual choice (and the design's default)
  const [nameIdx, setNameIdx] = useState(1);
  const display = nameOptions[Math.min(nameIdx, nameOptions.length - 1)] ?? fullName;
  const [photo, setPhoto] = useState<{ path: string; url: string } | null>(null);
  const [count, setCount] = useState(0);

  // open oppdrag in all of Innlandet once; the reach choices and «Velkommen» count from it
  const allOppdrag = useListings({ type: 'TASK_REQUEST', municipalities: [...INNLANDET_KOMMUNER] }, 'NEWEST', step >= 2);
  const base = kommune ?? 'Lillehammer';
  const reachCounts = ([0, 1, 2] as Reach[]).map((r) => {
    const set = expandKommuner(base, r);
    return (allOppdrag.data ?? []).filter((l) => set.includes(l.location.municipality)).length;
  });
  const inKommune = (allOppdrag.data ?? []).filter((l) => l.location.municipality === base);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // back to the top for every new step
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  // «12 oppdrag i Lillehammer nå» counts up when the last page opens
  const reduced = useReducedMotion();
  const total = inKommune.length;
  const instant = reduced || total === 0;
  useEffect(() => {
    if (step !== 6 || instant) return;
    let n = 0;
    let tick: ReturnType<typeof setInterval> | undefined;
    const wait = setTimeout(() => {
      tick = setInterval(() => {
        n += 1;
        setCount(n);
        if (n >= total && tick) clearInterval(tick);
      }, COUNT_TICK_MS);
    }, COUNT_DELAY_MS);
    return () => {
      clearTimeout(wait);
      if (tick) clearInterval(tick);
    };
  }, [step, total, instant]);
  const shownCount = instant ? total : count;

  // youth accounts have their own start (Ungdomskonto)
  if (identity?.youth) return <Redirect href="/ungdomskonto" />;

  const go = (n: Step) => {
    setDir(n > step ? 'forward' : 'back');
    setErr(null);
    setSheet(null);
    setStep(n);
  };

  const fail = (e: StepError) => {
    setErr(e);
    setShakeN((x) => x + 1);
  };

  const flash = (msg: string, icon: 'check' | 'pin' | 'bell' | 'camera' | 'trash') => toast.success(msg, { icon, bottom: step === 6 ? 150 : 112 });

  // --- 1 · samtykke ---------------------------------------------------
  const accept = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('not signed in');
      // the age is confirmed by Vipps; tips are asked for on step 5
      const row = { profile_id: data.user.id, terms: true, privacy: true, age: true };
      let { error } = await supabase.from('consent_records').insert({ ...row, tips: false });
      // `tips` arrives with migration 0024; never lose the required consents over it
      if (error && /tips/.test(error.message ?? '')) ({ error } = await supabase.from('consent_records').insert(row));
      if (error) throw error;
      void qc.invalidateQueries({ queryKey: consentKeys.log });
      go(2);
    } catch (e) {
      reportError(e, { where: 'SetupScreen.accept' });
      toast.error(nb.consent.saveFailed, { bottom: 112 });
    } finally {
      setBusy(false);
    }
  };

  // --- 2 · område -------------------------------------------------------
  const pickKommune = (k: string) => {
    // a found town only belongs to the kommune it was found in
    if (k !== kommune) {
      setPlace('');
      if (loc === 'done') setLoc('idle');
    }
    setKommune(k);
    setErr(null);
    setSheet(null);
    setQ('');
  };

  const locate = async () => {
    if (loc === 'busy') return;
    setErr(null);
    setLoc('busy');
    const res = await detectKommune();
    if ('municipality' in res) {
      setKommune(res.municipality);
      setPlace(townOf(res.place, res.municipality) ?? '');
      setLoc('done');
      flash(nb.onboard.found(townLabel(res.place, res.municipality)), 'pin');
    } else {
      setLoc('idle');
      fail({ field: 'kom', message: locationErrorText(res.error) });
    }
  };

  const komRows = LAUNCH_KOMMUNER.filter((k) => !fold(q) || fold(k).includes(fold(q)));

  const sendWaitlist = () => {
    const name = wlName.trim();
    if (join.isPending) return;
    if (name.length < 2) return setWlErr(nb.onboard.wlErrEmpty);
    const here = LAUNCH_KOMMUNER.find((k) => fold(k) === fold(name));
    if (here || isLaunchKommune(name)) return setWlErr(nb.onboard.wlErrHere(here ?? name));
    setWlErr('');
    join.mutate(name, {
      onSuccess: () => setWlDone(name),
      onError: () => setWlErr(nb.toast.genericError),
    });
  };

  // --- 3 · formål -------------------------------------------------------
  const pickRole = (id: Purpose) => {
    setRole(id);
    setErr(null);
    timers.current.push(setTimeout(() => setStep((s) => (s === 3 ? 4 : s)), ROLE_ADVANCE_MS));
  };

  // --- 5 · varsler → save -------------------------------------------------
  const finish = async (push: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (push) await registerForPush();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const id = session?.user?.id;
      if (!id) throw new Error('not signed in');
      const now = new Date().toISOString();
      const { error } = await supabase.from('profiles').upsert(
        {
          id,
          display_name: display,
          initials: initialsOf(display) || 'N',
          purpose: role ?? 'BOTH',
          municipality: kommune,
          // the town «Bruk posisjonen min» found (Moelv); else the kommune itself
          place: place || kommune,
          category_slugs: cats,
          ...(photo?.path ? { avatar_path: photo.path } : {}),
          onboarded_at: now,
          updated_at: now,
        },
        { onConflict: 'id' },
      );
      if (error) throw error;
      locationScope.setReach(reach);
      // optional and never blocking: a missing tips row must not stop the person getting in
      if (tips) await apiClient.setTipsConsent(true).catch((e: unknown) => reportError(e, { where: 'SetupScreen.tips' }));
      // came through «Inviter en nabo»? the inviter gets their «Verver» merke (never blocks Oppsett)
      void sendPendingInvite();
      void qc.invalidateQueries({ queryKey: profileKeys.profile(id) });
      go(6);
      if (push) flash(nb.onboard.pushOn, 'bell');
    } catch (e) {
      reportError(e, { where: 'SetupScreen.finish' });
      toast.error(nb.onboard.saveFailed, { bottom: 112 });
    } finally {
      setBusy(false);
    }
  };

  // --- 6 · ferdig: name and photo are saved straight away --------------------
  const saveName = async (i: number) => {
    setNameIdx(i);
    const name = nameOptions[i];
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const id = session?.user?.id;
    if (!id || !name) return;
    const { error } = await supabase.from('profiles').update({ display_name: name, initials: initialsOf(name) || 'N' }).eq('id', id);
    if (error) {
      reportError(error, { where: 'SetupScreen.name' });
      toast.error(nb.onboard.saveFailed, { bottom: 150 });
      return;
    }
    void qc.invalidateQueries({ queryKey: profileKeys.profile(id) });
  };

  const choosePhoto = async (source: 'camera' | 'library') => {
    setSheet(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const id = session?.user?.id;
      if (!id) throw new Error(nb.setup.photoFailed);
      const res = await pickAndUpload({ bucket: 'avatars', folder: id, source });
      if (!res) return;
      await apiClient.updateProfile({ avatarPath: res.path });
      setPhoto({ path: res.path, url: res.publicUrl });
      void qc.invalidateQueries({ queryKey: profileKeys.profile(id) });
      flash(nb.onboard.photoAdded, 'check');
    } catch (e) {
      reportError(e, { where: 'SetupScreen.photo' });
      toast.error(serverMessage(e, nb.setup.photoFailed), { bottom: 150 });
    }
  };

  const removePhoto = async () => {
    setSheet(null);
    try {
      await apiClient.updateProfile({ avatarPath: null });
      setPhoto(null);
      flash(nb.onboard.photoRemoved, 'trash');
    } catch (e) {
      reportError(e, { where: 'SetupScreen.removePhoto' });
      toast.error(nb.onboard.saveFailed, { bottom: 150 });
    }
  };

  // --- moving on ----------------------------------------------------------
  const check = (n: Step): StepError | null => {
    if (n === 2 && !kommune) return { field: 'kom', message: nb.onboard.errKommune, button: nb.onboard.pickKommuneButton };
    if (n === 3 && !role) return { field: 'role', message: nb.onboard.errRole, button: nb.onboard.pickOneButton };
    return null;
  };
  const blocked = check(step);

  const next = () => {
    if (busy) return;
    if (step === 1) return void accept();
    if (blocked) return fail(blocked);
    go((step + 1) as Step);
  };

  const back = () => {
    if (step > start) return go((step - 1) as Step);
    if (router.canGoBack()) router.back();
    else router.replace('/logg-inn');
  };

  const nextLabel =
    step === 1 ? nb.onboard.accept : blocked?.button ?? (step === 4 ? (cats.length ? nb.onboard.nextCount(cats.length) : nb.onboard.skip) : nb.onboard.next);

  const first = (identity?.firstName || fullName.split(' ')[0]) ?? '';
  const selectedCats = catalog.filter((c) => cats.includes(c.slug));
  const reachLong = nb.onboard.reachLong(base)[reach];
  const info = sheet === 'terms' ? nb.onboard.termsInfo : sheet === 'privacy' ? nb.onboard.privacyInfo : null;
  const errLine = (field: StepError['field']) =>
    err?.field === field ? (
      <View style={styles.err} accessibilityRole="alert">
        <Icon name="alert" size={16} color={colors.danger} />
        <Text style={styles.errText}>{err.message}</Text>
      </View>
    ) : null;
  const footPad = Math.max(26, insets.bottom + 10);

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: insets.top }}>
        {step < 6 ? <Bars step={step} /> : <View style={styles.barsSpace} />}
        <View style={styles.top}>
          {step < 6 ? <IconButton icon="back" variant="ghost" accessibilityLabel={nb.onboard.back} onPress={back} /> : <View style={styles.side} />}
          {step === 4 ? <SubLink label={nb.onboard.skip} onPress={() => go(5)} /> : null}
        </View>
      </View>

      <ScrollView ref={scroll} style={styles.flex} contentContainerStyle={[styles.body, { paddingBottom: (step === 6 ? 180 : 150) + insets.bottom }]} showsVerticalScrollIndicator={false}>
        <SlideIn key={step} direction={dir}>
          {step === 1 ? (
            <>
              <Hello initials={identity?.initials ?? initialsOf(fullName)} name={fullName} />
              <View style={styles.copy}>
                <Text style={styles.h1} accessibilityRole="header">
                  {nb.onboard.s1Title}
                </Text>
                <Text style={styles.lead}>{nb.onboard.s1Body}</Text>
              </View>
              <ListGroup style={styles.docs}>
                <ListRow icon="file" tile title={nb.onboard.terms} subtitle={nb.onboard.termsSub} onPress={() => setSheet('terms')} />
                <ListRow icon="shield" tile title={nb.onboard.privacy} subtitle={nb.onboard.privacySub} onPress={() => setSheet('privacy')} />
              </ListGroup>
              <View style={styles.stamp}>
                <Icon name="clock" size={15} color={colors.mute} />
                <Text style={styles.stampText}>{nb.onboard.stamp}</Text>
              </View>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <AreaMap kommune={kommune} place={place} reach={reach}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ busy: loc === 'busy' }}
                  onPress={locate}
                  style={[styles.loc, shadow.sh2]}
                >
                  <View style={[styles.locIc, loc === 'done' && styles.locIcDone]}>
                    {loc === 'busy' ? <LocPulse /> : null}
                    <Icon name={loc === 'done' ? 'check' : 'locate'} size={17} color={loc === 'done' ? colors.ink : colors.white} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.locTitle} numberOfLines={1}>
                      {loc === 'busy' ? nb.onboard.locBusy : loc === 'done' ? [place, kommune].filter(Boolean).join(', ') : nb.onboard.locIdle}
                    </Text>
                    <Text style={styles.locSub}>{loc === 'busy' ? nb.onboard.locBusySub : loc === 'done' ? nb.onboard.locDoneSub : nb.onboard.locIdleSub}</Text>
                  </View>
                  {loc === 'idle' ? <Icon name="right" size={18} color={colors.ink} /> : null}
                </Pressable>
              </AreaMap>
              <View style={styles.copy}>
                <Text style={styles.h1} accessibilityRole="header">
                  {nb.onboard.s2Title}
                </Text>
                <Text style={styles.lead}>{nb.onboard.s2Body}</Text>
              </View>
              <Text style={styles.h3}>{nb.onboard.kommune}</Text>
              <Shake shakeKey={err?.field === 'kom' ? shakeN : 0}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsOut} contentContainerStyle={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={nb.onboard.kommune}>
                  {LAUNCH_KOMMUNER.map((k) => (
                    <Chip key={k} label={k} selected={kommune === k} onPress={() => pickKommune(k)} />
                  ))}
                  <Chip label={nb.onboard.other} icon="search" onPress={() => setSheet('kom')} />
                </ScrollView>
              </Shake>
              {errLine('kom')}
              {kommune ? (
                <>
                  <Text style={styles.h3}>{nb.onboard.reachTitle}</Text>
                  <View style={styles.seg} accessibilityRole="radiogroup" accessibilityLabel={nb.onboard.reachTitle}>
                    {nb.onboard.reach.map((label, i) => {
                      const on = reach === i;
                      return (
                        <Pressable
                          key={label}
                          accessibilityLabel={`${label.replace('\u00ad', '')}, ${nb.onboard.reachCount(reachCounts[i])}`}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                          onPress={() => setReach(i as Reach)}
                          style={[styles.segItem, on && styles.segOn]}
                        >
                          <Text style={[styles.segLabel, on && styles.whiteText]} numberOfLines={2}>
                            {label}
                          </Text>
                          <Text style={[styles.segCount, on && styles.segCountOn]}>{nb.onboard.reachCount(reachCounts[i])}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}
            </>
          ) : null}

          {step === 3 ? (
            <>
              <View style={[styles.copy, styles.copyTop]}>
                <Text style={styles.h1} accessibilityRole="header">
                  {nb.onboard.s3Title}
                </Text>
                <Text style={styles.lead}>{nb.onboard.s3Body}</Text>
              </View>
              <Shake shakeKey={err?.field === 'role' ? shakeN : 0} style={styles.roles}>
                <View accessibilityRole="radiogroup" accessibilityLabel={nb.onboard.s3Title} style={styles.roles}>
                  {ROLES.map((r) => {
                    const on = role === r.id;
                    const t = nb.onboard.roles[r.id];
                    return (
                      <Pressable
                        key={r.id}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={`${t.title}. ${t.desc}`}
                        onPress={() => pickRole(r.id)}
                        style={[styles.role, !on && shadow.sh1, on && styles.roleOn, err?.field === 'role' && styles.roleBad]}
                      >
                        <View style={[styles.roleTile, on && styles.roleTileOn]}>
                          <Icon name={r.icon} size={24} color={colors.ink} />
                        </View>
                        <View style={styles.flex}>
                          <Text style={[styles.roleTitle, on && styles.whiteText]}>{t.title}</Text>
                          <Text style={[styles.roleDesc, on && styles.roleDescOn]}>{t.desc}</Text>
                        </View>
                        <View style={[styles.rad, on && styles.radOn]} />
                      </Pressable>
                    );
                  })}
                </View>
              </Shake>
              {errLine('role')}
            </>
          ) : null}

          {step === 4 ? (
            <>
              <View style={[styles.copy, styles.copyTop]}>
                <Text style={styles.h1} accessibilityRole="header">
                  {nb.onboard.s4Title[role ?? 'BOTH']}
                </Text>
                <Text style={styles.lead}>{nb.onboard.s4Body}</Text>
              </View>
              <View style={styles.cloud} accessibilityLabel={nb.onboard.interests}>
                {catalog
                  .filter((c) => c.active)
                  .map((c) => {
                    const on = cats.includes(c.slug);
                    return (
                      <Pressable
                        key={c.slug}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => setCats((v) => (on ? v.filter((s) => s !== c.slug) : [...v, c.slug]))}
                        style={[styles.big, on && styles.bigOn]}
                      >
                        <Icon name={c.art as CategoryId} size={19} color={on ? colors.lime : colors.ink} />
                        <Text style={[styles.bigText, on && styles.whiteText]}>{c.label}</Text>
                      </Pressable>
                    );
                  })}
              </View>
            </>
          ) : null}

          {step === 5 ? (
            <>
              <LockScreen />
              <View style={styles.copy}>
                <Text style={styles.h1} accessibilityRole="header">
                  {nb.onboard.s5Title}
                </Text>
                <Text style={styles.lead}>{nb.onboard.s5Body}</Text>
              </View>
              <ListGroup style={styles.tipsGroup}>
                <ListRow
                  icon="sparkle"
                  tile
                  title={nb.onboard.tips}
                  subtitle={nb.onboard.tipsSub}
                  onPress={() => setTips((v) => !v)}
                  chevron={false}
                  right={<Toggle value={tips} onValueChange={setTips} accessibilityLabel={nb.onboard.tips} />}
                />
              </ListGroup>
            </>
          ) : null}

          {step === 6 ? (
            <>
              <View style={[styles.stage, styles.lime, styles.doneStage]}>
                <ScaleIn delay={100} style={[styles.card, shadow.storyLime]}>
                  <View accessible accessibilityLabel={nb.onboard.profileCard}>
                    <View style={styles.cardTop}>
                      <View>
                        <Avatar initials={initialsOf(display)} uri={photo?.url} me size={60} />
                        <View style={styles.cardBadge}>
                          <Icon name="check" size={13} color={colors.ink} strokeWidth={3} />
                        </View>
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.cardName} numberOfLines={1}>
                          {display}
                        </Text>
                        <View style={styles.cardVerified}>
                          <View style={styles.vchk}>
                            <Icon name="check" size={10} color={colors.lime} strokeWidth={3} />
                          </View>
                          <Text style={styles.cardVerifiedText}>{nb.onboard.confirmed}</Text>
                        </View>
                      </View>
                    </View>
                    <View style={styles.cardMeta}>
                      <View style={styles.cardMetaRow}>
                        <Icon name="pin" size={18} color={colors.ink} />
                        <Text style={styles.cardMetaText}>{`${place || base} · ${reachLong}`}</Text>
                      </View>
                      <View style={styles.cardMetaRow}>
                        <Icon name={ROLES.find((r) => r.id === role)?.icon ?? 'users'} size={18} color={colors.ink} />
                        <Text style={styles.cardMetaText}>{role ? nb.onboard.roles[role].long : nb.onboard.noRole}</Text>
                      </View>
                    </View>
                    {selectedCats.length ? (
                      <View style={styles.cardCats}>
                        {selectedCats.slice(0, CARD_CATS).map((c) => (
                          <View key={c.slug} style={styles.cardCat}>
                            <Icon name={c.art as CategoryId} size={15} color={colors.ink} />
                            <Text style={styles.cardCatText}>{c.label}</Text>
                          </View>
                        ))}
                        {selectedCats.length > CARD_CATS ? (
                          <View style={styles.cardCat}>
                            <Text style={styles.cardCatText}>{`+${selectedCats.length - CARD_CATS}`}</Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                </ScaleIn>
              </View>
              <View style={styles.copy}>
                <Text style={styles.h1} accessibilityRole="header">
                  {nb.onboard.welcome(first)}
                </Text>
                {total > 0 ? (
                  <View style={styles.count} accessible accessibilityRole="text" accessibilityLabel={nb.onboard.countAria(total, base)}>
                    <View style={styles.stack}>
                      {inKommune.slice(0, 3).map((l, i) => (
                        <Avatar key={l.id} initials={l.owner.initials} uri={l.owner.avatarUrl} seed={l.owner.id} size={28} style={i > 0 ? styles.stackOver : undefined} />
                      ))}
                    </View>
                    <Text style={styles.countText}>
                      <Text style={styles.countNum}>{shownCount}</Text> {nb.onboard.count(base)}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.h3, styles.readyH]}>{nb.onboard.ready}</Text>
              <ListGroup>
                <ListRow icon="user" tile title={nb.onboard.displayName} subtitle={nb.onboard.displayNameSub(display)} onPress={() => setSheet('name')} />
                <ListRow
                  icon="camera"
                  tile
                  title={photo ? nb.onboard.photoDone : nb.onboard.photoAdd}
                  subtitle={photo ? nb.onboard.photoDoneSub : nb.onboard.photoAddSub}
                  onPress={() => setSheet('photo')}
                />
              </ListGroup>
            </>
          ) : null}
        </SlideIn>
      </ScrollView>

      {/* bunn */}
      <View style={[styles.foot, { paddingBottom: footPad }]}>
        {step <= 4 ? (
          <Button
            label={nextLabel}
            size="lg"
            inactive={!!blocked}
            iconRight={!blocked && step !== 1 ? 'arrow' : undefined}
            loading={busy}
            onPress={next}
          />
        ) : null}
        {step === 5 ? (
          <View style={styles.footRow}>
            <Button label={nb.onboard.notNow} variant="white" size="lg" disabled={busy} onPress={() => finish(false)} style={styles.flex} />
            <Button label={nb.onboard.turnOn} loadingLabel={nb.onboard.turningOn} icon="bell" size="lg" loading={busy} onPress={() => finish(true)} style={styles.flexWide} />
          </View>
        ) : null}
        {step === 6 ? (
          <>
            <Button label={nb.onboard.explore} size="lg" iconRight="arrow" onPress={() => router.replace('/')} />
            <SubLink label={nb.onboard.firstPost} onPress={() => router.replace('/legg-ut')} />
          </>
        ) : null}
      </View>

      {/* vilkår / personvern */}
      <Sheet visible={!!info} onClose={() => setSheet(null)} title={info?.title}>
        {info ? (
          <>
            <View style={styles.points}>
              {info.points.map((p) => (
                <View key={p} style={styles.point}>
                  <View style={styles.dot} />
                  <Text style={styles.pointText}>{p}</Text>
                </View>
              ))}
            </View>
            <TextLink label={info.link} onPress={() => openWebsite(sheet === 'terms' ? 'vilkar' : 'personvern')} style={styles.infoLink} />
            <Button label={nb.onboard.understood} size="lg" onPress={() => setSheet(null)} style={styles.mt14} />
          </>
        ) : null}
      </Sheet>

      {/* kommune-søk */}
      <Sheet visible={sheet === 'kom'} onClose={() => setSheet(null)} title={nb.onboard.komTitle}>
        <View style={styles.search}>
          <Icon name="search" size={20} color={colors.mute} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={nb.onboard.komSearch}
            placeholderTextColor={colors.mute}
            accessibilityLabel={nb.onboard.komSearch}
            autoCorrect={false}
            style={styles.searchInput}
            selectionColor={colors.ink}
          />
        </View>
        {komRows.length ? (
          <ListGroup style={[styles.sheetGroup, styles.mt10]}>
            {komRows.map((k) => (
              <ListRow key={k} title={k} onPress={() => pickKommune(k)} chevron={false} right={<Radio selected={kommune === k} />} />
            ))}
          </ListGroup>
        ) : (
          <View style={styles.none}>
            <Text style={styles.noneTitle}>{nb.onboard.komNone(q.trim())}</Text>
            <Text style={styles.noneSub}>{nb.onboard.komOnlyHere}</Text>
          </View>
        )}
        <ListGroup style={[styles.sheetGroup, styles.mt10]}>
          <ListRow
            icon="globe"
            tile
            title={nb.onboard.elsewhere}
            subtitle={nb.onboard.elsewhereSub}
            onPress={() => {
              setWlDone('');
              setWlErr('');
              setWlName(wlName || (komRows.length ? '' : q.trim()));
              setSheet('wl');
            }}
          />
        </ListGroup>
      </Sheet>

      {/* venteliste */}
      <Sheet visible={sheet === 'wl'} onClose={() => setSheet(null)} title={wlDone ? undefined : nb.onboard.wlTitle}>
        {wlDone ? (
          <>
            <View style={styles.wlDone}>
              <View style={styles.wlCheck}>
                <Icon name="check" size={28} color={colors.ink} />
              </View>
              <Text style={styles.wlDoneTitle} accessibilityRole="header">
                {nb.onboard.wlDoneTitle}
              </Text>
              <Text style={styles.wlDoneText}>{nb.onboard.wlDone(wlDone)}</Text>
            </View>
            <Button label={nb.onboard.close} size="lg" onPress={() => setSheet(null)} style={styles.mt22} />
          </>
        ) : (
          <>
            <Text style={styles.sheetLead}>{nb.onboard.wlBody}</Text>
            <Field label={nb.onboard.wlLabel} error={wlErr || null}>
              <Input
                value={wlName}
                onChangeText={(t) => {
                  setWlName(t.slice(0, 60));
                  setWlErr('');
                }}
                placeholder={nb.onboard.wlPlaceholder}
                accessibilityLabel={nb.onboard.wlLabel}
                error={!!wlErr}
                autoCorrect={false}
              />
            </Field>
            <Button label={nb.onboard.wlSend} size="lg" loading={join.isPending} onPress={sendWaitlist} style={styles.mt18} />
            <Button label={nb.onboard.wlBack} variant="ghost" size="lg" onPress={() => setSheet('kom')} style={styles.mt6} />
          </>
        )}
      </Sheet>

      {/* visningsnavn */}
      <Sheet visible={sheet === 'name'} onClose={() => setSheet(null)} title={nb.onboard.nameTitle}>
        <Text style={styles.sheetLead}>{nb.onboard.nameBody}</Text>
        <ListGroup style={styles.sheetGroup}>
          {nameOptions.map((n, i) => (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityState={{ checked: nameIdx === i }}
              accessibilityLabel={n}
              onPress={() => void saveName(i)}
              style={styles.nameRow}
            >
              <View style={styles.flex}>
                <Text style={styles.nameText}>{n}</Text>
                <Text style={styles.nameKind}>{nb.onboard.nameKinds[i]}</Text>
              </View>
              <Radio selected={nameIdx === i} />
            </Pressable>
          ))}
        </ListGroup>
        <Button label={nb.onboard.done} size="lg" onPress={() => setSheet(null)} style={styles.mt18} />
      </Sheet>

      {/* profilbilde */}
      <Sheet visible={sheet === 'photo'} onClose={() => setSheet(null)} title={nb.onboard.photoTitle}>
        <Text style={styles.sheetLead}>{nb.onboard.photoBody}</Text>
        <ListGroup style={styles.sheetGroup}>
          <ListRow icon="camera" title={nb.onboard.takePhoto} onPress={() => void choosePhoto('camera')} />
          <ListRow icon="image" title={nb.onboard.pickPhoto} onPress={() => void choosePhoto('library')} />
          {photo ? <ListRow icon="trash" title={nb.onboard.removePhoto} danger onPress={() => void removePhoto()} chevron={false} /> : null}
        </ListGroup>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  flexWide: { flex: 1.6 },
  whiteText: { color: colors.white },
  muteText: { color: colors.mute },
  mt6: { marginTop: 6 },
  mt10: { marginTop: 10 },
  mt14: { marginTop: 14 },
  mt18: { marginTop: 18 },
  mt22: { marginTop: 22 },

  // frame
  bars: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 24, marginHorizontal: 20 },
  barsSpace: { height: 24 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.storyBarTrack, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 2, backgroundColor: colors.ink },
  top: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 8, paddingRight: 12 },
  side: { width: 44, height: 44 },
  body: { paddingTop: 6, paddingHorizontal: 20 },
  stage: { borderRadius: 32, overflow: 'hidden' },
  navy: { backgroundColor: colors.ink },
  lime: { backgroundColor: colors.lime },
  paper: { backgroundColor: colors.stagePaper },
  copy: { paddingTop: 24, paddingHorizontal: 4 },
  copyTop: { paddingTop: 10 },
  h1: { fontFamily: fonts.display, fontSize: 33, lineHeight: 34.5, letterSpacing: -1.32, color: colors.ink },
  lead: { marginTop: 10, fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.mute },
  h3: { marginTop: 22, marginBottom: 10, marginHorizontal: 4, fontFamily: fonts.bodySemi, fontSize: 13, letterSpacing: 0.26, color: colors.mute },
  err: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, marginHorizontal: 4 },
  errText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 19, color: colors.danger },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 22, paddingHorizontal: 20, backgroundColor: colors.bg },
  footRow: { flexDirection: 'row', gap: 10 },
  sub: { minHeight: 44, marginTop: 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, alignSelf: 'center' },
  subText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },

  // 1
  hello: { height: 236, alignItems: 'center', justifyContent: 'center' },
  helloAv: { width: 76, height: 76 },
  helloDisc: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  helloIni: { fontFamily: fonts.display, fontSize: 26, color: colors.ink },
  helloBadge: {
    // The design draws the ink ring as a 3px shadow outside the 24px badge, so grow it by the border.
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.ink,
  },
  helloName: { marginTop: 14, fontFamily: fonts.display, fontSize: 22, lineHeight: 24, letterSpacing: -0.55, color: colors.white },
  helloChips: { flexDirection: 'row', gap: 8, marginTop: 12 },
  helloChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.onInk10 },
  helloChipText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.onInk86 },
  docs: { marginTop: 20 },
  stamp: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, marginHorizontal: 4 },
  stampText: { flex: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.mute },

  // 2
  map: { height: 214 },
  mapLayer: { position: 'absolute', top: -60, left: -60, right: -60, bottom: -60 },
  water: { position: 'absolute', backgroundColor: colors.mapWater },
  park: { position: 'absolute', backgroundColor: colors.mapPark, borderRadius: 24 },
  road: { position: 'absolute', backgroundColor: colors.white },
  ring: { position: 'absolute', left: '50%', top: 84, borderWidth: 1.5 },
  pinWrap: { position: 'absolute', left: 0, right: 0, top: 84 - 16, alignItems: 'center', zIndex: 2 },
  pin: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 13, borderRadius: 16, backgroundColor: colors.white },
  pinText: { fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.ink },
  loc: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    height: 52,
    borderRadius: 18,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 10,
    paddingRight: 16,
    zIndex: 3,
  },
  locIc: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  locIcDone: { backgroundColor: colors.lime },
  locPulse: { position: 'absolute', width: 34, height: 34, borderRadius: 17, borderWidth: 6, borderColor: colors.locPulse },
  locTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  locSub: { marginTop: 2, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  chipsOut: { marginHorizontal: -20 },
  chips: { gap: 8, paddingHorizontal: 20, paddingVertical: 2 },
  seg: { flexDirection: 'row', gap: 8 },
  segItem: {
    flex: 1,
    minHeight: 72,
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: 'center',
    gap: 5,
    padding: 12,
  },
  segOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  segLabel: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17, color: colors.ink },
  segCount: { fontFamily: fonts.body, fontSize: 12.5, color: colors.mute },
  segCountOn: { color: colors.onInk70 },

  // 3
  roles: { gap: 10, marginTop: 22 },
  role: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 88, padding: 16, borderRadius: 22, backgroundColor: colors.white },
  roleOn: { backgroundColor: colors.ink },
  roleBad: { borderWidth: 1.5, borderColor: colors.danger, padding: 14.5 },
  roleTile: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  roleTileOn: { backgroundColor: colors.lime },
  roleTitle: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 20, color: colors.ink },
  roleDesc: { marginTop: 4, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.mute },
  roleDescOn: { color: colors.onInk70 },
  rad: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.line },
  radOn: { borderWidth: 7, borderColor: colors.lime, backgroundColor: colors.ink },

  // 4
  cloud: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 22 },
  big: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingLeft: 12, paddingRight: 16, borderRadius: 23, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  bigOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  bigText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },

  // 5
  lock: { height: 300, paddingTop: 26, paddingHorizontal: 14, paddingBottom: 14, alignItems: 'center' },
  lockDate: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.onInk70 },
  lockTime: { marginTop: 6, fontFamily: fonts.displaySemi, fontSize: 54, lineHeight: 56, letterSpacing: -1.6, color: colors.white },
  notes: { alignSelf: 'stretch', marginTop: 20, gap: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.onInk12 },
  noteDim: { opacity: 0.6 },
  noteIcon: { width: 34, height: 34, borderRadius: 9, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  noteLogo: { width: 24, height: 24 },
  noteHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  noteTitle: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17, color: colors.white },
  noteWhen: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.onInk60 },
  noteText: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.onInk75 },
  tipsGroup: { marginTop: 18 },

  // 6
  doneStage: { height: 300, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { alignSelf: 'stretch', backgroundColor: colors.white, borderRadius: 24, padding: 18 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cardBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.white,
  },
  cardName: { fontFamily: fonts.display, fontSize: 20, lineHeight: 22, letterSpacing: -0.4, color: colors.ink },
  cardVerified: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 },
  vchk: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  cardVerifiedText: { fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.mute },
  cardMeta: { gap: 9, marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.line2 },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardMetaText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14.5, lineHeight: 17, color: colors.ink2 },
  cardCats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 },
  cardCat: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: colors.bg },
  cardCatText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },
  count: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  stack: { flexDirection: 'row' },
  stackOver: { marginLeft: -8 },
  countText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 19.5, color: colors.ink2 },
  countNum: { fontFamily: fonts.display, fontSize: 17, color: colors.ink },
  readyH: { marginTop: 26 },

  // sheets
  points: { gap: 12 },
  point: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ink, marginTop: 9 },
  pointText: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink2 },
  infoLink: { marginTop: 10, alignSelf: 'flex-start' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.fill },
  searchInput: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 16, color: colors.ink, paddingVertical: 0 },
  sheetGroup: { borderWidth: 1, borderColor: colors.line2, ...shadow.none },
  sheetLead: { marginTop: -6, marginBottom: 14, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.mute },
  none: { alignItems: 'center', gap: 6, paddingTop: 22, paddingHorizontal: 10, paddingBottom: 10 },
  noneTitle: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink, textAlign: 'center' },
  noneSub: { fontFamily: fonts.body, fontSize: 14, color: colors.mute, textAlign: 'center' },
  wlDone: { alignItems: 'center', gap: 10, paddingTop: 8, paddingHorizontal: 8 },
  wlCheck: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  wlDoneTitle: { marginTop: 8, fontFamily: fonts.display, fontSize: 24, color: colors.ink },
  wlDoneText: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.mute, textAlign: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 10 },
  nameText: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink },
  nameKind: { marginTop: 2, fontFamily: fonts.body, fontSize: 13.5, color: colors.mute },
});


/** `/samtykker`: the same flow, from step 1 (no consent stored yet). */
export function ConsentStart() {
  return <SetupScreen start={1} />;
}

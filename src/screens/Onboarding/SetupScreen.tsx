import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { supabase } from '@/lib/supabase';
import { consentKeys, profileKeys, useJoinKommuneWaitlist } from '@/api/queries';
import { useVippsIdentity } from '@/auth/identity';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { displayNameOptions } from '@/domain/displayName';
import { detectKommune, locationErrorText } from '@/lib/geo';
import { townOf } from '@/lib/places';
import { locationScope } from '@/lib/locationScope';
import { registerForPush } from '@/lib/notifications';
import { sendPendingInvite } from '@/lib/invite';
import { pickAndUpload } from '@/lib/uploads';
import { serverMessage } from '@/lib/errors';
import { reportError } from '@/lib/reporting';
import { toast } from '@/lib/toast';
import { INNLANDET_KOMMUNER, LAUNCH_KOMMUNER, isLaunchKommune } from '@/data/kommuner';
import { Image } from '@/components/ui/Image';
import { colors, fonts, radius, shadow, text } from '@/theme/theme';
import {
  Button,
  Chip,
  ErrorText,
  Icon,
  IconButton,
  Input,
  Note,
  OptionCard,
  OptionRow,
  Radio,
  Sheet,
  Skeleton,
  Spinner,
  type IconName,
} from '@/components/ui';

const t = nb.xStart.setup;

/** 1 samtykke · 2 formål · 3 kommune · 4 interesser · 5 profil; then «Vil du få varsler?» and «Velkommen». */
type Step = 1 | 2 | 3 | 4 | 5;
type Phase = 'wz' | 'notif' | 'done';
type Purpose = 'NEED_HELP' | 'WANT_JOBS' | 'BOTH';

const GOALS: { id: Purpose; icon: IconName }[] = [
  { id: 'NEED_HELP', icon: 'hand' },
  { id: 'WANT_JOBS', icon: 'sparkle' },
  { id: 'BOTH', icon: 'users' },
];

/** Where someone from a kommune we are not in yet is placed meanwhile (the design's «se hva som skjer i Lillehammer»). */
const HOME_KOMMUNE = LAUNCH_KOMMUNER[0];
/** The kommune list: where MinNabo is first, then the rest of Innlandet as «kommer snart». */
const KOMMUNER: { name: string; open: boolean }[] = [
  ...LAUNCH_KOMMUNER.map((name) => ({ name, open: true })),
  ...INNLANDET_KOMMUNER.filter((k) => !isLaunchKommune(k)).map((name) => ({ name, open: false })),
];
/** `.op-ar` – the list scrolls inside this height so the field above stays in view. */
const LIST_MAX_H = 300;
/** Toasts sit above the wizard footer (`bottom: 120px`) or the two buttons of the last pages (`200px`). */
const TOAST_WZ = 120;
const TOAST_END = 200;

const initialsOf = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
};

/** 'Øyer' -> 'oyer': search that ignores æ, ø, å and case. */
const fold = (s: string) => s.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').trim();

// ------------------------------------------------------------------
// Pieces
// ------------------------------------------------------------------

/** `.wz-pg` – five bars; a step's bar is ink once you reach it. */
function Progress({ step }: { step: Step }) {
  return (
    <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[1, 2, 3, 4, 5].map((n) => (
        <View key={n} style={[styles.bar, n <= step && styles.barOn]} />
      ))}
    </View>
  );
}

/** `.op-t` – one of the two short rules on step 1, with the link to the whole text. */
function RuleCard({ icon, title, body, link, onLink }: { icon: IconName; title: string; body: string; link: string; onLink: () => void }) {
  return (
    <View style={styles.rule}>
      <View style={styles.ruleIc}>
        <Icon name={icon} size={20} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.ruleTitle}>{title}</Text>
        <Text style={styles.ruleBody}>{body}</Text>
        <Pressable onPress={onLink} accessibilityRole="link" style={styles.ruleLink} hitSlop={{ top: 8, bottom: 8 }}>
          <Text style={styles.ruleLinkText}>{link}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** `.op-done` – the centred tile, title and line of «Vil du få varsler?» and «Velkommen». */
function Centre({ tone, icon, title, body }: { tone: 'warm' | 'lime'; icon: IconName; title: string; body: string }) {
  return (
    <View style={styles.done}>
      <View style={[styles.doneTile, { backgroundColor: tone === 'lime' ? colors.lime : colors.warm }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon name={icon} size={38} color={colors.ink} />
      </View>
      <Text style={styles.doneTitle} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.doneBody}>{body}</Text>
    </View>
  );
}

// ------------------------------------------------------------------
// Screen
// ------------------------------------------------------------------

/**
 * Onboarding · Oppsett (design/final-2027/source/Ny-Oppsett.html): «Kom i gang» in five steps, then «Vil du få
 * varsler?» and «Velkommen». `/samtykker` opens it on step 1, `/oppsett` (consent already stored) on step 2.
 * Step 1 stores the consent_records row (terms, privacy, age, with the time); «Ferdig» on step 5 writes the profile.
 */
export function SetupScreen({ start = 2 }: { start?: 1 | 2 }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const me = useCurrentUser();
  const identity = useVippsIdentity();
  const join = useJoinKommuneWaitlist();
  const scroll = useRef<ScrollView>(null);

  const [step, setStep] = useState<Step>(start);
  const [phase, setPhase] = useState<Phase>('wz');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  // 2
  const [goal, setGoal] = useState<Purpose | null>(null);
  // 3
  const [kommune, setKommune] = useState<string | null>(null);
  const [place, setPlace] = useState('');
  const [loc, setLoc] = useState<'idle' | 'busy' | 'ok'>('idle');
  const [locErr, setLocErr] = useState('');
  const [q, setQ] = useState('');
  // 4
  const [ints, setInts] = useState<string[]>([]);
  // 5
  const fullName = identity?.name || me.displayName || '';
  const nameOptions = useMemo(() => displayNameOptions(fullName), [fullName]);
  // «Fornavn og forbokstav» is the usual choice (and the design's default)
  const [nameIdx, setNameIdx] = useState(1);
  const display = nameOptions[Math.min(nameIdx, nameOptions.length - 1)] ?? fullName;
  const [photo, setPhoto] = useState<{ path: string; url: string } | null>(null);
  const [photoSheet, setPhotoSheet] = useState(false);
  const [uploading, setUploading] = useState(false);

  // back to the top for every new step
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  // youth accounts have their own start (Ungdomskonto)
  if (identity?.youth) return <Redirect href="/ungdomskonto" />;

  const flash = (msg: string, icon: IconName) => toast.success(msg, { icon, bottom: (phase === 'wz' ? TOAST_WZ : TOAST_END) + insets.bottom });
  const fail = (msg: string) => toast.error(msg, { bottom: (phase === 'wz' ? TOAST_WZ : TOAST_END) + insets.bottom });

  const go = (n: Step) => {
    setTried(false);
    setStep(n);
  };

  const myId = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.user?.id ?? null;
  };

  // --- 1 · samtykke ---------------------------------------------------
  const accept = async () => {
    setBusy(true);
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('not signed in');
      // the age is confirmed by Vipps; tips can be turned on later in Personvern
      const row = { profile_id: data.user.id, terms: true, privacy: true, age: true };
      let { error } = await supabase.from('consent_records').insert({ ...row, tips: false });
      // `tips` arrives with migration 0024; never lose the required consents over it
      if (error && /tips/.test(error.message ?? '')) ({ error } = await supabase.from('consent_records').insert(row));
      if (error) throw error;
      void qc.invalidateQueries({ queryKey: consentKeys.log });
      go(2);
    } catch (e) {
      reportError(e, { where: 'SetupScreen.accept' });
      fail(t.consentFailed);
    } finally {
      setBusy(false);
    }
  };

  // --- 3 · kommune ------------------------------------------------------
  const pickKommune = (k: string) => {
    // a found town only belongs to the kommune it was found in
    if (k !== kommune) {
      setPlace('');
      if (loc === 'ok') setLoc('idle');
    }
    setKommune(k);
    setLocErr('');
    setTried(false);
  };

  const locate = async () => {
    if (loc === 'busy') return;
    setLocErr('');
    setLoc('busy');
    const res = await detectKommune();
    if ('municipality' in res) {
      setKommune(res.municipality);
      setPlace(townOf(res.place, res.municipality) ?? '');
      setQ('');
      setTried(false);
      setLoc('ok');
    } else {
      setLoc('idle');
      setLocErr(locationErrorText(res.error));
    }
  };

  const query = fold(q);
  const komRows = KOMMUNER.filter((k) => !query || fold(k.name).includes(query));
  const soon = !!kommune && !isLaunchKommune(kommune);

  // --- 5 · profil -------------------------------------------------------
  const choosePhoto = async (source: 'camera' | 'library') => {
    setPhotoSheet(false);
    setUploading(true);
    try {
      const id = await myId();
      if (!id) throw new Error(t.photoFailed);
      const res = await pickAndUpload({ bucket: 'avatars', folder: id, source });
      if (!res) return;
      // saved with the rest of the profile on «Ferdig»
      setPhoto({ path: res.path, url: res.publicUrl });
      flash(t.photoAdded, 'check');
    } catch (e) {
      reportError(e, { where: 'SetupScreen.photo' });
      fail(serverMessage(e, t.photoFailed));
    } finally {
      setUploading(false);
    }
  };

  const togglePhoto = () => {
    if (uploading) return;
    if (!photo) return setPhotoSheet(true);
    setPhoto(null);
    flash(t.photoRemoved, 'check');
  };

  // «Ferdig» / «Hopp over» on step 5: the whole profile in one write
  const save = async () => {
    setBusy(true);
    try {
      const id = await myId();
      if (!id) throw new Error('not signed in');
      const now = new Date().toISOString();
      // a kommune we are not in yet: placed in Lillehammer meanwhile, and told when MinNabo comes (waitlist)
      const home = soon ? HOME_KOMMUNE : kommune;
      const { error } = await supabase.from('profiles').upsert(
        {
          id,
          display_name: display,
          initials: initialsOf(display) || 'N',
          purpose: goal ?? 'BOTH',
          municipality: home,
          // the town «Bruk posisjonen min» found (Moelv); else the kommune itself
          place: (!soon && place) || home,
          category_slugs: ints,
          ...(photo?.path ? { avatar_path: photo.path } : {}),
          onboarded_at: now,
          updated_at: now,
        },
        { onConflict: 'id' },
      );
      if (error) throw error;
      // kommune + nabokommuner, the reach Oppsett always started people with
      locationScope.setReach(1);
      if (soon && kommune) join.mutate(kommune, { onError: (e) => reportError(e, { where: 'SetupScreen.waitlist' }) });
      // came through «Inviter en nabo»? the inviter gets their «Verver» merke (never blocks Oppsett)
      void sendPendingInvite();
      void qc.invalidateQueries({ queryKey: profileKeys.profile(id) });
      setPhase('notif');
    } catch (e) {
      reportError(e, { where: 'SetupScreen.save' });
      fail(t.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  // --- «Vil du få varsler?» --------------------------------------------
  const allowPush = async () => {
    setBusy(true);
    try {
      await registerForPush();
    } finally {
      setBusy(false);
    }
    setPhase('done');
    toast.success(t.notifDone, { icon: 'check', bottom: TOAST_END + insets.bottom });
  };

  // --- moving on ----------------------------------------------------------
  const err = step === 2 && !goal ? t.errGoal : step === 3 && !kommune ? t.errKommune : '';

  const next = () => {
    if (busy) return;
    if (err) return setTried(true);
    if (step === 1) return void accept();
    if (step === 5) return void save();
    go((step + 1) as Step);
  };

  const skip = () => (step === 5 ? void save() : go(5));

  const back = () => {
    if (step > start) return go((step - 1) as Step);
    if (router.canGoBack()) router.back();
    else router.replace('/logg-inn');
  };

  const first = identity?.firstName || fullName.split(' ')[0] || '';
  const nextLabel = step === 1 ? t.accept : step === 5 ? t.done : t.next;
  const footPad = Math.max(34, insets.bottom + 10);

  if (phase !== 'wz') {
    const earn = goal === 'WANT_JOBS';
    const doneBody = soon && kommune ? t.doneSoon(kommune, HOME_KOMMUNE) : earn ? t.doneEarn : t.doneHelp;
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        {phase === 'notif' ? (
          <>
            <Centre tone="warm" icon="bell" title={t.notifTitle} body={t.notifBody} />
            <View style={[styles.endFoot, { paddingBottom: footPad }]}>
              <Button label={t.notifOn} block loading={busy} onPress={allowPush} />
              <Button label={t.notifNo} variant="outline" block disabled={busy} onPress={() => setPhase('done')} />
            </View>
          </>
        ) : (
          <>
            <Centre tone="lime" icon="check" title={t.welcome(first)} body={doneBody} />
            <View style={[styles.endFoot, { paddingBottom: footPad }]}>
              <Button label={earn ? t.offer : t.post} block onPress={() => router.replace(earn ? '/legg-ut/tilbyr' : '/legg-ut')} />
              <Button label={t.explore} variant="outline" block onPress={() => router.replace('/')} />
            </View>
          </>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* `.wz-hd` */}
      <View style={styles.head}>
        <IconButton icon="left" variant="flat" accessibilityLabel={t.back} onPress={back} />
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

      <ScrollView ref={scroll} style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {step === 1 ? (
          <>
            <Text style={styles.h1}>{t.s1Title}</Text>
            <Text style={styles.sub}>{t.s1Body}</Text>
            <View style={styles.me}>
              <View style={styles.meAv}>
                <Text style={styles.meIni} maxFontSizeMultiplier={1.2}>
                  {identity?.initials ?? initialsOf(fullName)}
                </Text>
              </View>
              <View style={styles.flex}>
                {fullName ? <Text style={styles.meName}>{fullName}</Text> : <Skeleton width={140} height={16} />}
                <View style={styles.meOk}>
                  <Icon name="verified" filled={false} size={13} color={colors.ok} />
                  <Text style={styles.meOkText}>{t.confirmedAdult}</Text>
                </View>
              </View>
            </View>
            <RuleCard icon="file" title={t.termsTitle} body={t.termsBody} link={t.termsLink} onLink={() => router.push('/vilkar')} />
            <RuleCard icon="lock" title={t.privacyTitle} body={t.privacyBody} link={t.privacyLink} onLink={() => router.push('/personvern')} />
            <Text style={styles.stamp}>{t.stamp}</Text>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={styles.h1}>{t.s2Title}</Text>
            <Text style={styles.sub}>{t.s2Body}</Text>
            <View style={styles.sec} accessibilityRole="radiogroup">
              {GOALS.map((g) => {
                const on = goal === g.id;
                const o = t.goals[g.id];
                return (
                  <OptionCard
                    key={g.id}
                    selected={on}
                    onPress={() => {
                      setGoal(g.id);
                      setTried(false);
                    }}
                    accessibilityLabel={`${o.title}, ${o.sub}`}
                    style={styles.opt}
                  >
                    <View style={[styles.optIc, on && styles.optIcOn]}>
                      <Icon name={g.icon} size={20} color={colors.ink} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.optTitle}>{o.title}</Text>
                      <Text style={styles.optSub}>{o.sub}</Text>
                    </View>
                    <Radio selected={on} />
                  </OptionCard>
                );
              })}
            </View>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={styles.h1}>{t.s3Title}</Text>
            <Text style={styles.sub}>{t.s3Body}</Text>
            <View style={styles.sec}>
              <Pressable onPress={locate} style={styles.locate} accessibilityRole="button" accessibilityState={{ busy: loc === 'busy' }}>
                <View style={styles.optIc}>{loc === 'busy' ? <Spinner size={18} /> : <Icon name="locate" size={20} color={colors.ink} />}</View>
                <View style={styles.flex}>
                  <Text style={styles.optTitle}>
                    {loc === 'busy' ? t.locBusy : loc === 'ok' && kommune ? t.locDone([place, kommune].filter(Boolean).join(', ')) : t.locIdle}
                  </Text>
                  <Text style={styles.optSub}>{t.locSub}</Text>
                </View>
              </Pressable>
              {locErr ? <ErrorText>{locErr}</ErrorText> : null}
              <Input
                value={q}
                onChangeText={setQ}
                placeholder={t.komPlaceholder}
                accessibilityLabel={t.komLabel}
                textContentType="addressCity"
                autoComplete="postal-address-locality"
                autoCorrect={false}
                returnKeyType="done"
                containerStyle={styles.komField}
              />
              <ScrollView style={styles.komList} nestedScrollEnabled keyboardShouldPersistTaps="handled" accessibilityRole="radiogroup">
                {komRows.map((k, i) => (
                  <OptionRow
                    key={k.name}
                    title={k.name}
                    sub={k.open ? t.region : t.region + t.soonSuffix}
                    selected={kommune === k.name}
                    onPress={() => pickKommune(k.name)}
                    last={i === komRows.length - 1}
                  />
                ))}
              </ScrollView>
              {query && !komRows.length ? <Text style={styles.none}>{t.komNone(q.trim())}</Text> : null}
              {soon && kommune ? <Note style={styles.soon}>{t.soon(kommune)}</Note> : null}
            </View>
          </>
        ) : null}

        {step === 4 ? (
          <>
            <Text style={styles.h1}>{t.s4Title[goal ?? 'BOTH']}</Text>
            <Text style={styles.sub}>{t.s4Body}</Text>
            <View style={[styles.sec, styles.chips]}>
              {t.interests.map((c) => {
                const on = ints.includes(c.slug);
                return (
                  <Chip
                    key={c.slug}
                    label={c.label}
                    selected={on}
                    icon={on ? 'check' : undefined}
                    onPress={() => setInts((a) => (on ? a.filter((x) => x !== c.slug) : [...a, c.slug]))}
                  />
                );
              })}
            </View>
          </>
        ) : null}

        {step === 5 ? (
          <>
            <Text style={styles.h1}>{t.s5Title}</Text>
            <Text style={styles.sub}>{t.s5Body}</Text>
            <View style={styles.avWrap}>
              <Pressable
                onPress={togglePhoto}
                style={[styles.bigAv, photo && styles.bigAvPhoto]}
                accessibilityRole="button"
                accessibilityLabel={photo ? t.photoRemove : t.photoAdd}
              >
                {photo ? (
                  <Image source={{ uri: photo.url }} style={styles.bigAvImg} />
                ) : uploading ? (
                  <Spinner size={28} thickness={3} />
                ) : (
                  <Text style={styles.bigAvIni} maxFontSizeMultiplier={1.2}>
                    {initialsOf(display)}
                  </Text>
                )}
              </Pressable>
              <Button
                label={photo ? t.photoRemove : t.photoAdd}
                icon={photo ? 'trash' : 'camera'}
                variant="fill"
                size="sm"
                block={false}
                align="center"
                loading={uploading}
                onPress={togglePhoto}
              />
            </View>
            <View style={styles.sec}>
              <Text style={styles.label}>{t.displayName}</Text>
              <View accessibilityRole="radiogroup">
                {nameOptions.map((n, i) => (
                  <OptionRow
                    key={n}
                    title={n}
                    sub={t.nameSubs[nameOptions.length === 3 ? i : 2]}
                    selected={display === n}
                    onPress={() => setNameIdx(i)}
                    last={i === nameOptions.length - 1}
                  />
                ))}
              </View>
              <Text style={styles.birth}>{t.birthHidden}</Text>
            </View>
          </>
        ) : null}

        {tried && err ? (
          <View style={styles.err}>
            <ErrorText>{err}</ErrorText>
          </View>
        ) : null}
      </ScrollView>

      {/* `.wz-f` */}
      <View style={[styles.foot, { paddingBottom: footPad }]}>
        {step === 4 || step === 5 ? <Button label={t.skip} variant="outline" block={false} disabled={busy} onPress={skip} style={styles.skip} /> : null}
        <Button label={nextLabel} loading={busy} onPress={next} style={styles.flex} />
      </View>

      <Sheet visible={photoSheet} onClose={() => setPhotoSheet(false)} title={t.photoAdd} kind="menu">
        <OptionRow icon="camera" title={t.photoCamera} onPress={() => choosePhoto('camera')} />
        <OptionRow icon="image" title={t.photoLibrary} onPress={() => choosePhoto('library')} last />
      </Sheet>
    </View>
  );
}

/** `/samtykker`: Oppsett from step 1. */
export function ConsentStart() {
  return <SetupScreen start={1} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, minWidth: 0 },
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
  // step 1
  me: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.card, backgroundColor: colors.warm },
  meAv: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.limeT, alignItems: 'center', justifyContent: 'center' },
  meIni: { fontFamily: fonts.display, fontSize: 14, color: colors.ink2 },
  meName: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 18.6, color: colors.ink },
  meOk: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  meOkText: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.ok },
  rule: { flexDirection: 'row', gap: 12, marginTop: 10, padding: 14, borderRadius: radius.card, ...shadow.ringIb },
  ruleIc: { width: 40, height: 40, borderRadius: radius.rowIcon, backgroundColor: colors.limeT, alignItems: 'center', justifyContent: 'center' },
  ruleTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  ruleBody: { marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.ink2 },
  ruleLink: { alignSelf: 'flex-start', marginTop: 6, paddingVertical: 4 },
  ruleLinkText: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 13.5, color: colors.ink, textDecorationLine: 'underline' },
  stamp: { ...text.meta, marginTop: 14 },
  // `.lu-opt`
  opt: { marginBottom: 10 },
  optIc: { width: 40, height: 40, borderRadius: radius.rowIcon, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
  optIcOn: { backgroundColor: colors.white },
  optTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 18.6, color: colors.ink },
  optSub: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
  // step 3
  locate: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, marginBottom: 10, borderRadius: radius.option, backgroundColor: colors.white, ...shadow.ringIb },
  komField: { marginTop: 4 },
  komList: { marginTop: 10, maxHeight: LIST_MAX_H },
  none: { ...text.meta, marginTop: 10 },
  soon: { marginTop: 12 },
  // step 4
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // step 5
  avWrap: { alignItems: 'center', gap: 10, marginTop: 8 },
  bigAv: { width: 112, height: 112, borderRadius: 56, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', boxShadow: `inset 0 0 0 2px ${colors.sand}` },
  bigAvPhoto: { boxShadow: 'none' },
  bigAvImg: { width: 112, height: 112 },
  bigAvIni: { fontFamily: fonts.display, fontSize: 32, color: colors.ink },
  label: { ...text.label, marginBottom: 8 },
  birth: { ...text.meta, marginTop: 6 },
  err: { marginTop: 6 },
  // `.wz-f`
  foot: { flexDirection: 'row', gap: 8, paddingTop: 12, paddingHorizontal: 16, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line },
  skip: { paddingHorizontal: 18 },
  // `.op-done` / `.op-df`
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 10 },
  doneTile: { width: 84, height: 84, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  doneTitle: { ...text.flowTitle, textAlign: 'center' },
  doneBody: { ...text.startLead, textAlign: 'center' },
  endFoot: { paddingTop: 12, paddingHorizontal: 16, gap: 8 },
});

/**
 * Rediger profil (design/final-2027/source/Ny-RedigerProfil.html): the photo with a camera button, «Profilen er
 * N % ferdig» with a «+ …» chip per missing part, the Vipps name (locked), visningsnavn as radio rows, Om meg
 * (max 400), Område (a sheet with every area at once), skills, «Mer om deg» (Språk, Hjemmenotater), and the
 * portfolio. Nothing is saved until «Lagre» in the top bar (the portfolio is the exception: each job is saved
 * when it is added, as before). Leaving with changes asks «Lagre endringene?».
 */
import { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View, type ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import type { PublicProfile } from '@/domain/types';
import nb from '@/i18n/nb';
import { serverMessage } from '@/lib/errors';
import { safePush } from '@/lib/nav';
import { useCategoryCatalog } from '@/hooks/useCategories';
import { WeekdayPicker } from '@/components/WeekdayPicker';
import { PortfolioManager } from '@/components/profile/PortfolioManager';
import { completenessPct, completenessSteps } from '@/domain/profileCompleteness';
import { useSession } from '@/auth/session';
import { useVippsIdentity } from '@/auth/identity';
import { useJoinKommuneWaitlist, useNabolagList, usePortfolio, useProfile, useUpdateProfile } from '@/api/queries';
import { useTrustedContacts } from '@/lib/trustedContacts';
import { displayNameOptions } from '@/domain/displayName';
import { LAUNCH_KOMMUNER, WHOLE_KOMMUNE, isLaunchKommune, profileAreas } from '@/data/kommuner';
import { pickAndUpload } from '@/lib/uploads';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { colors, hitSlopFor, radius, screenPadding, shadow, sizes, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import {
  Avatar,
  Button,
  Chip,
  ConfirmSheet,
  ErrorText,
  Field,
  Icon,
  Input,
  Note,
  OptionRow,
  Radio,
  Screen,
  Sheet,
  Spinner,
  SubHeader,
  TextLink,
  Toggle,
  type IconName,
} from '@/components/ui';

const t = nb.xMeg.edit;
const BIO_MAX = 400;
const AVAILABILITY_MAX = 40;
const WAITLIST_MAX = 60;
/** The design's languages, in its order; a language saved earlier stays in the list. */
const LANGUAGES = ['Norsk', 'Engelsk', 'Arabisk', 'Ukrainsk', 'Tigrinja', 'Polsk', 'Somali', 'Tysk'];
/** A phone number (8 digits, spaces or dots between): contact details belong in the chat. */
const PHONE_RE = /(\d[\s.-]?){8}/;
/** Toasts sit low: this screen has no bottom bar (design `bottom: 40px`). */
const TOAST_BOTTOM = 40;
/** «Lagre» sits right in the top bar; both side slots get its width so the title stays centred. */
const SIDE_WIDTH = 84;
/** Scrolling to a section leaves this much above it (design `offsetTop - 80`). */
const SCROLL_GAP = 80;
const WEEKDAYS = ['søn', 'man', 'tir', 'ons', 'tor', 'fre', 'lør'];

type Form = {
  dn: string;
  bio: string;
  kom: string;
  area: string;
  notes: string;
  /** undefined = unchanged, null = remove, string = new storage path */
  avatarPath: string | null | undefined;
  /** category slugs I want jobs in (Oppdrag for meg, match notifications) */
  skills: string[];
  languages: string[];
  hasCar: boolean;
  availability: string;
  days: number[];
};
type SheetKind = 'photo' | 'area' | 'lang' | 'notes' | 'avail' | 'leave' | null;
type Section = 'bio' | 'cats' | 'port';

const snap = (f: Form) =>
  JSON.stringify([f.dn, f.bio, f.kom, f.area, f.notes, f.avatarPath, [...f.skills].sort(), [...f.languages].sort(), f.hasCar, f.availability, [...f.days].sort()]);

function initialForm(profile: PublicProfile): Form {
  // no fallback: saving must never move someone to a kommune they didn't choose
  const kom = profile.location.municipality ?? '';
  const place = profile.location.place;
  return {
    dn: profile.displayName,
    bio: profile.presentation ?? '',
    kom,
    area: !place || place === kom ? WHOLE_KOMMUNE : place,
    notes: profile.homeNotes ?? '',
    avatarPath: undefined,
    skills: profile.categorySlugs ?? [],
    languages: profile.languages ?? [],
    hasCar: !!profile.hasCar,
    availability: profile.availabilityText ?? '',
    days: profile.availableWeekdays ?? [],
  };
}

const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

export function EditProfileScreen() {
  const { userId } = useSession();
  const { data: profile, isLoading, isError, refetch } = useProfile(userId ?? '');
  // Don't render the form over a profile we couldn't load — saving it would
  // overwrite the real profile with empty strings.
  if (!profile) {
    return <FallbackScreen status={isError ? 'error' : isLoading ? 'loading' : 'error'} onRetry={() => refetch()} title={t.title} />;
  }
  return <EditProfileForm profile={profile} userId={userId ?? ''} />;
}

function EditProfileForm({ profile, userId }: { profile: PublicProfile; userId: string }) {
  // the categories that are switched on, plus any the person already has (so one can be removed)
  const catalog = useCategoryCatalog();
  const router = useRouter();
  const vipps = useVippsIdentity();
  const update = useUpdateProfile();
  const portfolio = usePortfolio(userId || undefined).data ?? [];
  const { contacts } = useTrustedContacts();
  const scrollRef = useRef<ScrollView | null>(null);
  const sectionY = useRef<Partial<Record<Section, number>>>({});

  const [base, setBase] = useState<Form>(() => initialForm(profile));
  const [form, setForm] = useState<Form>(() => initialForm(profile));
  const [preview, setPreview] = useState<string | null | undefined>(undefined);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [busy, setBusy] = useState(false);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const dirty = snap(form) !== snap(base);
  const dnBad = form.dn.trim().length === 0;
  const len = form.bio.trim().length;
  const bioErr = len > BIO_MAX ? t.bioTooLong : PHONE_RE.test(form.bio) ? t.bioPhone : null;
  const notesBad = PHONE_RE.test(form.notes);
  const avatarUri = preview === undefined ? profile.avatarUrl : preview ?? undefined;
  const placeLabel = !form.kom ? '' : form.area === WHOLE_KOMMUNE ? t.whole(form.kom) : `${form.area}, ${form.kom}`;
  // the same six steps as Meg's «Fullfør profilen», counted on what is typed here, so the two agree after saving
  const steps = completenessSteps(
    { ...profile, avatarUrl: avatarUri, presentation: form.bio, categorySlugs: form.skills, homeNotes: form.notes },
    portfolio.length,
    contacts.length > 0,
  );
  const pct = completenessPct(steps);
  const nameOptions = vipps?.name ? displayNameOptions(vipps.name) : [];
  // a saved name from before the 0068 rule stays choosable until another is picked
  const names = nameOptions.length && !nameOptions.includes(base.dn) && base.dn ? [base.dn, ...nameOptions] : nameOptions;
  const languages = [...LANGUAGES, ...form.languages.filter((l) => !LANGUAGES.includes(l))];
  const availSub = [form.hasCar ? t.hasCar : '', form.days.length ? [...form.days].sort().map((d) => WEEKDAYS[d]).join(', ') : '', form.availability.trim()]
    .filter(Boolean)
    .join(' · ');

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/meg'));
  const tryBack = () => (dirty ? setSheet('leave') : leave());

  const scrollTo = (s: Section) => {
    setSheet(null);
    const y = sectionY.current[s];
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - SCROLL_GAP), animated: true });
  };
  const keepY = (s: Section, y: number) => {
    sectionY.current[s] = y;
  };
  // what each «+ …» chip opens
  const missingAction: Record<string, () => void> = {
    photo: () => setSheet('photo'),
    bio: () => scrollTo('bio'),
    cats: () => scrollTo('cats'),
    port: () => scrollTo('port'),
    notes: () => setSheet('notes'),
    contacts: () => safePush('/trygge-kontakter'),
  };

  const pickAvatar = async (source: 'camera' | 'library') => {
    setSheet(null);
    if (!userId) return;
    setBusy(true);
    try {
      const res = await pickAndUpload({ bucket: 'avatars', folder: userId, source });
      if (!res) return;
      setPreview(res.publicUrl);
      set({ avatarPath: res.path });
      toast.success(t.photoPicked, { icon: source === 'camera' ? 'camera' : 'image', bottom: TOAST_BOTTOM });
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.avatarFailed), { bottom: TOAST_BOTTOM });
    } finally {
      setBusy(false);
    }
  };

  const removeAvatar = () => {
    setSheet(null);
    setPreview(null);
    set({ avatarPath: null });
    toast.success(t.photoRemoved, { icon: 'trash', bottom: TOAST_BOTTOM });
  };

  const save = (then?: () => void) => {
    if (!dirty || update.isPending) return;
    if (bioErr || dnBad || notesBad) {
      haptics.warning();
      setSheet(null);
      if (bioErr) scrollTo('bio');
      toast.error(t.fixErrors, { icon: 'alert', bottom: TOAST_BOTTOM });
      return;
    }
    const place = form.area === WHOLE_KOMMUNE ? form.kom : form.area;
    const where = form.kom ? { municipality: form.kom, place } : {};
    update.mutate(
      {
        displayName: form.dn.trim(),
        presentation: form.bio.trim(),
        ...where,
        homeNotes: form.notes.trim(),
        categorySlugs: form.skills,
        languages: form.languages,
        hasCar: form.hasCar,
        availabilityText: form.availability.trim(),
        // only when changed, so saving never touches a column the server may not have yet
        ...(JSON.stringify([...form.days].sort()) !== JSON.stringify([...(profile.availableWeekdays ?? [])].sort()) ? { availableWeekdays: form.days } : {}),
        ...(form.avatarPath !== undefined ? { avatarPath: form.avatarPath } : {}),
      },
      {
        onSuccess: () => {
          haptics.success();
          const next = { ...form, avatarPath: undefined };
          setBase(next);
          setForm(next);
          setPreview(undefined);
          setSheet(null);
          toast.success(pct >= 100 ? t.completeToast : t.savedToast, { icon: 'check', bottom: TOAST_BOTTOM });
          then?.();
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM }),
      },
    );
  };

  const saveLabel = update.isPending ? t.saving : dirty ? t.save : t.savedBtn;
  const saveOn = dirty && !update.isPending;

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        scroll
        scrollRef={scrollRef}
        header={
          <SubHeader
            title={t.title}
            onBack={tryBack}
            sideWidth={SIDE_WIDTH}
            right={
              // `.rp-hd .sv` – an ink pill; grey with mute text when there is nothing to save (round 11)
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={saveLabel}
                accessibilityState={{ disabled: !saveOn, busy: update.isPending }}
                disabled={!saveOn}
                onPress={() => save()}
                hitSlop={hitSlopFor(SIDE_WIDTH, sizes.rpSave)}
                style={[styles.save, saveOn ? styles.saveOn : styles.saveOff]}
                testID="profile-save"
              >
                <Text style={[text.rpSave, { color: saveOn ? colors.white : colors.mute }]} numberOfLines={1}>
                  {saveLabel}
                </Text>
              </Pressable>
            }
          />
        }
        scrollProps={{ keyboardShouldPersistTaps: 'handled' }}
      >
        <View style={styles.body}>
          {/* `.rp-av` – photo with the camera button */}
          <View style={styles.av}>
            <View>
              <Avatar initials={profile.initials} uri={avatarUri} size={sizes.rpAvatar} me={!avatarUri} seed={profile.id} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.changePhoto}
                onPress={() => setSheet('photo')}
                disabled={busy}
                hitSlop={hitSlopFor(sizes.rpCam)}
                style={[styles.cam, shadow.avatarRingLg]}
              >
                {busy ? <Spinner size={16} color={colors.white} /> : <Icon name="camera" size={16} color={colors.white} />}
              </Pressable>
            </View>
          </View>

          {/* `.rp-pc` – how complete the profile is, and a chip per missing part */}
          <View style={styles.pc} accessibilityLabel={t.pctTitle(pct)}>
            <View style={styles.pcTop}>
              <Text style={text.rpPct}>{t.pctTitle(pct)}</Text>
              <Text style={text.rpPct}>{t.pct(pct)}</Text>
            </View>
            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${pct}%` }]} />
            </View>
            {pct < 100 ? (
              <View style={styles.ms}>
                {steps
                  .filter((s) => !s.done)
                  .map((s) => (
                    <Pressable
                      key={s.id}
                      accessibilityRole="button"
                      accessibilityLabel={t.addPart(t.parts[s.id] ?? s.label)}
                      onPress={missingAction[s.id]}
                      hitSlop={hitSlopFor(44, 30)}
                      style={styles.msChip}
                    >
                      <Icon name="plus" size={12} color={colors.ink} />
                      <Text style={text.rpMiss} numberOfLines={1}>
                        {t.parts[s.id] ?? s.label}
                      </Text>
                    </Pressable>
                  ))}
              </View>
            ) : null}
          </View>

          {/* Navn – from Vipps, can't be changed here */}
          <View style={styles.sec}>
            <Text style={[text.label, styles.lab]}>{t.name}</Text>
            <View style={styles.ro} accessible accessibilityLabel={`${t.name}: ${vipps?.name || profile.displayName}, ${t.verified}`}>
              <Text style={[text.rpLocked, styles.flex]} numberOfLines={1}>
                {vipps?.name || profile.displayName}
              </Text>
              <View style={styles.roV}>
                <Icon name="verified" filled={false} size={14} color={colors.ok} />
                <Text style={text.rpVerified} numberOfLines={1}>
                  {t.verified}
                </Text>
              </View>
            </View>
            <Text style={[text.rpHint, styles.mt6]}>{t.nameHint}</Text>
          </View>

          <View style={styles.sec}>
            <Text style={[text.label, styles.lab]}>{t.displayName}</Text>
            {names.length ? (
              // only the Vipps name or its short forms (enforced in the database too, 0068)
              <View style={[styles.seg, shadow.ringIb]} accessibilityRole="radiogroup" accessibilityLabel={t.displayName}>
                {names.map((n, i) => (
                  <Pressable
                    key={n}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: form.dn === n }}
                    accessibilityLabel={n}
                    onPress={() => set({ dn: n })}
                    style={[styles.segRow, i < names.length - 1 && styles.segLine]}
                  >
                    <Text style={[text.rpSeg, styles.flex]} numberOfLines={1}>
                      {n}
                    </Text>
                    <Radio selected={form.dn === n} />
                  </Pressable>
                ))}
              </View>
            ) : (
              <>
                <Input value={form.dn} onChangeText={(dn) => set({ dn })} placeholder={t.displayNamePh} maxLength={30} error={dnBad} accessibilityLabel={t.displayName} />
                {dnBad ? <ErrorText>{t.displayNameErr}</ErrorText> : null}
              </>
            )}
          </View>

          <View style={styles.sec} onLayout={(e) => keepY('bio', e.nativeEvent.layout.y)}>
            <View style={styles.labRow}>
              <Text style={text.label}>{t.bio}</Text>
              <Text style={[text.rpCount, len > BIO_MAX && styles.danger]}>{t.bioCount(len, BIO_MAX)}</Text>
            </View>
            <Input
              value={form.bio}
              onChangeText={(bio) => set({ bio })}
              multiline
              maxLength={BIO_MAX}
              error={!!bioErr}
              placeholder={t.bioPh}
              accessibilityLabel={t.bio}
              style={styles.bioInput}
            />
            {bioErr ? <ErrorText>{bioErr}</ErrorText> : null}
          </View>

          <View style={styles.sec}>
            <Text style={[text.label, styles.lab]}>{t.area}</Text>
            <LinkRow
              icon="mappin"
              title={placeLabel || t.pickKommune}
              sub={t.areaSub}
              onPress={() => setSheet('area')}
              accessibilityLabel={t.areaA11y(placeLabel || t.pickKommune)}
              first
            />
          </View>

          <View style={styles.sec} onLayout={(e) => keepY('cats', e.nativeEvent.layout.y)}>
            <View style={styles.labRow}>
              <Text style={text.label}>{t.skills}</Text>
              <Text style={text.rpCount}>{t.skillsN(form.skills.length)}</Text>
            </View>
            <View style={styles.wrap}>
              {catalog
                .filter((c) => c.active || form.skills.includes(c.slug))
                .map((c) => {
                  const on = form.skills.includes(c.slug);
                  return <Chip key={c.slug} label={c.label} selected={on} icon={on ? 'check' : undefined} onPress={() => set({ skills: toggle(form.skills, c.slug) })} />;
                })}
            </View>
          </View>

          <View style={styles.sec}>
            <Text style={[text.label, styles.lab]}>{t.moreSec}</Text>
            <LinkRow
              icon="globe"
              title={t.languages}
              sub={form.languages.length ? t.languageList(form.languages) : t.noLanguages}
              onPress={() => setSheet('lang')}
              first
            />
            <LinkRow icon="lock" title={t.notes} sub={t.notesSub} onPress={() => setSheet('notes')} />
            {/* not on the board: car and usual days were in «Mer om deg» before and still feed Profil and matches */}
            <LinkRow icon="cal" title={t.avail} sub={availSub || t.availNone} onPress={() => setSheet('avail')} />
          </View>

          <View style={styles.sec} onLayout={(e) => keepY('port', e.nativeEvent.layout.y)}>
            <View style={styles.labRow}>
              <Text style={text.label}>{t.portfolio}</Text>
              <Text style={text.rpCount}>{t.pfN(portfolio.length)}</Text>
            </View>
            <PortfolioManager userId={userId} toastBottom={TOAST_BOTTOM} />
          </View>
        </View>
      </Screen>

      <Sheet visible={sheet === 'photo'} onClose={() => setSheet(null)} title={t.photoSheet} kind="menu">
        <OptionRow icon="camera" title={t.takePhoto} onPress={() => void pickAvatar('camera')} />
        <OptionRow icon="image" title={t.pickAlbum} onPress={() => void pickAvatar('library')} last={!avatarUri} />
        {avatarUri ? <OptionRow icon="trash" title={t.removePhoto} danger last onPress={removeAvatar} /> : null}
        <Text style={[text.meta, styles.mt8]}>{t.photoNote}</Text>
      </Sheet>

      <Sheet visible={sheet === 'area'} onClose={() => setSheet(null)} title={t.area} scroll heightRatio={0.88}>
        <AreaSheetBody form={form} set={set} done={() => setSheet(null)} />
      </Sheet>

      <Sheet visible={sheet === 'lang'} onClose={() => setSheet(null)} title={t.languages}>
        <Text style={[text.meta, styles.mb12]}>{t.langIntro}</Text>
        <View style={styles.wrap}>
          {languages.map((l) => (
            <Chip key={l} label={l} selected={form.languages.includes(l)} onPress={() => set({ languages: toggle(form.languages, l) })} />
          ))}
        </View>
        <Button label={t.done} onPress={() => setSheet(null)} style={styles.mt18} />
      </Sheet>

      <Sheet visible={sheet === 'notes'} onClose={() => setSheet(null)} title={t.notes}>
        <Note icon="lock" style={styles.notesNote}>
          {t.notesNote}
        </Note>
        <Input value={form.notes} onChangeText={(notes) => set({ notes })} multiline error={notesBad} placeholder={t.notesPh} accessibilityLabel={t.notes} />
        {notesBad ? <ErrorText>{t.notesPhone}</ErrorText> : null}
        <Button label={t.done} disabled={notesBad} onPress={() => setSheet(null)} style={styles.mt16} />
      </Sheet>

      <Sheet visible={sheet === 'avail'} onClose={() => setSheet(null)} title={t.avail} scroll>
        <View style={styles.sheetForm}>
          <View style={styles.carRow}>
            <Text style={[text.label, styles.flex]}>{t.hasCar}</Text>
            <Toggle value={form.hasCar} onValueChange={(hasCar) => set({ hasCar })} accessibilityLabel={t.hasCar} />
          </View>
          <Field label={t.days}>
            <WeekdayPicker value={form.days} onChange={(days) => set({ days })} />
            <Input
              value={form.availability}
              onChangeText={(v) => set({ availability: v.slice(0, AVAILABILITY_MAX) })}
              placeholder={t.availabilityPh}
              accessibilityLabel={t.availabilityA11y}
            />
          </Field>
          <Button label={t.done} onPress={() => setSheet(null)} />
        </View>
      </Sheet>

      <ConfirmSheet
        visible={sheet === 'leave'}
        onClose={() => setSheet(null)}
        title={t.leaveQ}
        body={t.leaveText}
        actions={
          <>
            <Button label={update.isPending ? t.saving : t.save} loading={update.isPending} onPress={() => save(leave)} />
            <Button
              label={t.discard}
              variant="outline"
              onPress={() => {
                setSheet(null);
                setForm(base);
                setPreview(undefined);
                leave();
              }}
            />
          </>
        }
      />
    </KeyboardAvoidingView>
  );
}

/** `.rp-link` – icon tile, bold title, quiet line, chevron; a hairline under (and over the first). */
function LinkRow({
  icon,
  title,
  sub,
  onPress,
  accessibilityLabel,
  first = false,
}: {
  icon: IconName;
  title: string;
  sub: string;
  onPress: () => void;
  accessibilityLabel?: string;
  first?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `${title}, ${sub}`}
      onPress={onPress}
      style={({ pressed }) => [styles.link, first && styles.linkFirst, pressed && styles.pressed]}
    >
      <View style={styles.linkIc}>
        <Icon name={icon} size={19} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={text.rpLinkTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[text.rpLinkSub, styles.mt2]}>{sub}</Text>
      </View>
      <Icon name="right" size={16} color={colors.mute} />
    </Pressable>
  );
}

/** «Område»: every area of the kommune at once (round 11), the kommune chips, and the waitlist for others. */
function AreaSheetBody({ form, set, done }: { form: Form; set: (p: Partial<Form>) => void; done: () => void }) {
  const nabolag = useNabolagList(form.kom);
  const join = useJoinKommuneWaitlist();
  const [wait, setWait] = useState<'link' | 'form' | 'done'>('link');
  const [waitText, setWaitText] = useState('');
  const [waitErr, setWaitErr] = useState<string | null>(null);
  const [waitName, setWaitName] = useState('');

  // a kommune saved earlier stays in the list
  const kommuner = [...new Set([...LAUNCH_KOMMUNER, form.kom])].filter(Boolean);
  const areas = useMemo(() => {
    // the nabolag MinNabo has set up in the kommune (website), or the built-in list
    const fromDb = (nabolag.data ?? []).map((n) => n.place).filter(Boolean);
    const list = fromDb.length ? fromDb : profileAreas(form.kom).filter((a) => a !== WHOLE_KOMMUNE);
    return [...new Set([WHOLE_KOMMUNE, ...list, ...(form.area !== WHOLE_KOMMUNE ? [form.area] : [])])];
  }, [nabolag.data, form.kom, form.area]);

  const send = () => {
    const n = waitText.trim();
    if (join.isPending) return;
    if (n.length < 2) return setWaitErr(t.waitEmpty);
    if (isLaunchKommune(n)) return setWaitErr(t.waitInList(n));
    join.mutate(n, {
      onSuccess: () => {
        setWaitName(n);
        setWait('done');
      },
      onError: () => setWaitErr(nb.toast.genericError),
    });
  };

  return (
    <View>
      <Text style={[text.label, styles.lab]}>{t.kommune}</Text>
      <View style={[styles.wrap, styles.mb12]} accessibilityRole="radiogroup" accessibilityLabel={t.kommune}>
        {kommuner.map((k) => (
          <Chip key={k} label={k} size="sm" selected={form.kom === k} role="radio" onPress={() => k !== form.kom && set({ kom: k, area: WHOLE_KOMMUNE })} />
        ))}
      </View>
      {form.kom ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={t.area}>
          {areas.map((a, i) => (
            <OptionRow
              key={a}
              title={a === WHOLE_KOMMUNE ? t.whole(form.kom) : a}
              accessibilityLabel={a === WHOLE_KOMMUNE ? t.whole(form.kom) : a}
              selected={form.area === a}
              last={i === areas.length - 1}
              onPress={() => {
                set({ area: a });
                done();
              }}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.mt16}>
        {wait === 'link' ? (
          <TextLink label={t.waitLink} icon={null} onPress={() => setWait('form')} style={styles.start} />
        ) : wait === 'form' ? (
          <Field label={t.waitLabel} error={waitErr}>
            <View style={styles.waitRow}>
              <Input
                value={waitText}
                onChangeText={(v) => {
                  setWaitText(v.slice(0, WAITLIST_MAX));
                  setWaitErr(null);
                }}
                placeholder={t.waitPh}
                error={!!waitErr}
                autoCorrect={false}
                accessibilityLabel={t.waitLabel}
                containerStyle={styles.flex}
              />
              <Button label={t.waitSend} variant="fill" block={false} loading={join.isPending} onPress={send} />
            </View>
          </Field>
        ) : (
          <View style={styles.waitDone}>
            <Icon name="check" size={16} color={colors.ok} />
            <Text style={[text.meta, styles.ink]}>{t.waitDone(waitName)}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bioInput: { minHeight: sizes.rpBio },
  flex: { flex: 1, minWidth: 0 },
  mt2: { marginTop: 2 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mb12: { marginBottom: 12 },
  start: { alignSelf: 'flex-start' },
  ink: { color: colors.ink },
  danger: { color: colors.danger },
  pressed: { opacity: 0.7 },
  // `.rp-b{padding:8px 20px 40px}`
  body: { paddingTop: 8, paddingHorizontal: screenPadding, paddingBottom: 40 },
  save: { minHeight: sizes.rpSave, paddingHorizontal: 14, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-end' },
  saveOn: { backgroundColor: colors.ink },
  saveOff: { backgroundColor: colors.line2 },
  av: { alignItems: 'center', paddingTop: 6, paddingBottom: 4 },
  cam: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: sizes.rpCam,
    height: sizes.rpCam,
    borderRadius: sizes.rpCam / 2,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // `.rp-pc` – warm card, radius 20
  pc: { marginTop: 16, padding: 14, borderRadius: radius.card, backgroundColor: colors.warm },
  pcTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.white, marginTop: 10, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: colors.limeDeep },
  ms: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  msChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 30,
    paddingHorizontal: 11,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  sec: { marginTop: 24 },
  lab: { marginBottom: 8 },
  labRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 10 },
  // `.rp-ro` – a quiet grey field
  ro: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: sizes.input, paddingHorizontal: 16, borderRadius: radius.input, backgroundColor: colors.line2 },
  roV: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0 },
  // `.rp-seg`
  seg: { borderRadius: radius.rpGroup, overflow: 'hidden', backgroundColor: colors.white },
  segRow: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingHorizontal: 16, gap: 10 },
  segLine: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // `.rp-link`
  link: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  linkFirst: { borderTopWidth: 1, borderTopColor: colors.line2 },
  linkIc: { width: sizes.rowIcon, height: sizes.rowIcon, borderRadius: radius.rowIcon, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  notesNote: { marginBottom: 12 },
  sheetForm: { gap: 22 },
  carRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  waitRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  waitDone: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

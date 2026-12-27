/**
 * Rediger profil (design/2027/screens/RedigerProfil.dc.html): photo with «Profilen er N % ferdig», the Vipps
 * name (locked), visningsnavn, Om meg, Område (a «Hvor bor du?» sheet), skills, and three rows that open
 * sheets – Mer om deg, Hjemmenotater, Portefølje. Nothing is saved until «Lagre» in the sticky bar
 * (the portfolio is the exception: each photo is saved when it is added, as before).
 */
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { PublicProfile } from '@/domain/types';
import nb from '@/i18n/nb';
import { serverMessage } from '@/lib/errors';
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
import { colors, fonts, screenPadding, shadow, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import {
  ActionBar,
  Avatar,
  Button,
  Chip,
  ErrorText,
  Field,
  Icon,
  IconButton,
  Input,
  ListGroup,
  ListRow,
  Pill,
  Screen,
  Segmented,
  SelectBox,
  Sheet,
  Spinner,
  SubHeader,
  TextLink,
  Toggle,
} from '@/components/ui';

const t = nb.meg27.edit;
const BIO_MAX = 400;
const AVAILABILITY_MAX = 40;
const WAITLIST_MAX = 60;
const LANGUAGES = ['Norsk', 'Engelsk', 'Svensk', 'Dansk', 'Polsk', 'Tysk', 'Spansk', 'Arabisk', 'Ukrainsk', 'Tigrinja'];
/** A phone number in «Om meg» (8 digits, spaces or dots between): contact details belong in the chat. */
const PHONE_RE = /(\d[\s.-]?){8}/;
/** The sticky bar is ~112 px high; toasts go above it (design `bottom: 112px`). */
const TOAST_BOTTOM = 112;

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
type SheetKind = 'photo' | 'area' | 'more' | 'notes' | 'port' | null;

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

  const [base, setBase] = useState<Form>(() => initialForm(profile));
  const [form, setForm] = useState<Form>(() => initialForm(profile));
  const [preview, setPreview] = useState<string | null | undefined>(undefined);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [busy, setBusy] = useState(false);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const dirty = snap(form) !== snap(base);
  const dnBad = form.dn.trim().length === 0;
  const len = form.bio.length;
  const bioErr = len > BIO_MAX ? t.bioTooLong : PHONE_RE.test(form.bio) ? t.bioPhone : null;
  const avatarUri = preview === undefined ? profile.avatarUrl : preview ?? undefined;
  const placeLabel = !form.kom ? '' : form.area === WHOLE_KOMMUNE ? t.whole(form.kom) : `${form.area}, ${form.kom}`;
  // the same six steps as Meg's «Fullfør profilen», counted on what is typed here, so the two agree after saving
  const pct = completenessPct(
    completenessSteps(
      { ...profile, avatarUrl: avatarUri, presentation: form.bio, categorySlugs: form.skills, homeNotes: form.notes },
      portfolio.length,
      contacts.length > 0,
    ),
  );
  const nameOptions = vipps?.name ? displayNameOptions(vipps.name) : [];
  // a saved name from before the 0068 rule stays choosable until another is picked
  const names = nameOptions.length && !nameOptions.includes(base.dn) && base.dn ? [base.dn, ...nameOptions] : nameOptions;

  const back = () => (router.canGoBack() ? router.back() : router.replace('/profil'));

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

  const reset = () => {
    setForm(base);
    setPreview(undefined);
    toast.success(t.discarded, { icon: 'undo', bottom: TOAST_BOTTOM });
  };

  const save = () => {
    if (!dirty || update.isPending) return;
    if (bioErr || dnBad) {
      haptics.warning();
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
          toast.success(t.saved, { icon: 'check', bottom: TOAST_BOTTOM });
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM }),
      },
    );
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        scroll
        spacer="foot"
        header={
          <SubHeader
            title={t.title}
            onBack={back}
            right={<IconButton icon="eye" variant="ghost" accessibilityLabel={t.seeProfile} onPress={() => router.push('/profil')} />}
          />
        }
        scrollProps={{ keyboardShouldPersistTaps: 'handled' }}
        footer={
          <ActionBar
            left={
              dirty && !update.isPending ? (
                <View>
                  <Text style={styles.dirty}>{t.dirty}</Text>
                  <TextLink label={t.discard} icon={null} onPress={reset} style={styles.discard} />
                </View>
              ) : (
                <View style={styles.clean}>
                  <Icon name="check" size={16} color={colors.mute} />
                  <Text style={text.tSmall}>{t.clean}</Text>
                </View>
              )
            }
          >
            <Button
              label={update.isPending ? t.saving : t.save}
              variant="ink"
              block={false}
              loading={update.isPending}
              disabled={!dirty && !update.isPending}
              onPress={save}
              style={styles.saveBtn}
            />
          </ActionBar>
        }
      >
        {/* photo */}
        <View style={styles.photo}>
          <View>
            <Avatar initials={profile.initials} uri={avatarUri} size={96} me={!avatarUri} seed={profile.id} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.changePhoto}
              onPress={() => setSheet('photo')}
              disabled={busy}
              style={[styles.cam, shadow.sh2]}
            >
              {busy ? <Spinner size={18} color={colors.ink} /> : <Icon name="camera" size={19} color={colors.ink} />}
            </Pressable>
          </View>
          <Text style={[text.cap, styles.photoNote]}>{t.photoNote(pct)}</Text>
        </View>

        <View style={styles.form}>
          <Field label={t.name} help={t.nameHint}>
            <View>
              <Input value={vipps?.name || profile.displayName} editable={false} accessibilityLabel={t.name} style={styles.locked} />
              <View style={styles.lockSuf} pointerEvents="none">
                <Icon name="lock" size={18} color={colors.mute} />
              </View>
            </View>
          </Field>

          {names.length ? (
            // only the Vipps name or its short forms (enforced in the database too, 0068)
            <Field label={t.displayName}>
              <Segmented accessibilityLabel={t.displayName} value={form.dn} onChange={(dn) => set({ dn })} options={names.map((n) => ({ value: n, label: n }))} />
            </Field>
          ) : (
            <Field label={t.displayName} error={dnBad ? t.displayNameErr : null}>
              <Input value={form.dn} onChangeText={(dn) => set({ dn })} placeholder={t.displayNamePh} maxLength={30} error={dnBad} accessibilityLabel={t.displayName} />
            </Field>
          )}

          <Field label={t.bio}>
            <Input
              value={form.bio}
              onChangeText={(bio) => set({ bio })}
              multiline
              error={!!bioErr}
              placeholder={t.bioPh}
              style={styles.bio}
              accessibilityLabel={t.bio}
            />
            <View style={styles.bioFoot}>
              <View style={styles.flex}>{bioErr ? <ErrorText>{bioErr}</ErrorText> : null}</View>
              <Text style={[styles.cnt, len > BIO_MAX && styles.cntBad]}>{t.bioCount(len, BIO_MAX)}</Text>
            </View>
          </Field>

          <Field label={t.area} help={t.areaHint}>
            <SelectBox value={placeLabel} placeholder={t.pickKommune} onPress={() => setSheet('area')} accessibilityLabel={t.areaAria(placeLabel || t.pickKommune)} />
          </Field>

          <Field label={t.skills}>
            <View style={styles.wrap}>
              {catalog
                .filter((c) => c.active || form.skills.includes(c.slug))
                .map((c) => (
                  <Chip key={c.slug} label={c.label} selected={form.skills.includes(c.slug)} onPress={() => set({ skills: toggle(form.skills, c.slug) })} />
                ))}
            </View>
          </Field>

          <ListGroup>
            <ListRow icon="user" title={t.more} value={t.moreVal(form.languages.length)} onPress={() => setSheet('more')} />
            <ListRow icon="lock" title={t.notes} value={t.private} onPress={() => setSheet('notes')} />
            <ListRow icon="image" title={t.portfolio} value={t.portVal(portfolio.length)} onPress={() => setSheet('port')} />
          </ListGroup>
        </View>
      </Screen>

      <Sheet visible={sheet === 'photo'} onClose={() => setSheet(null)} title={t.photoSheet} subtitle={t.photoSheetSub}>
        <View style={styles.bleed}>
          <ListRow icon="camera" title={t.takePhoto} chevron={false} onPress={() => void pickAvatar('camera')} />
          <View style={styles.hair} />
          <ListRow icon="image" title={t.pickAlbum} chevron={false} onPress={() => void pickAvatar('library')} />
          {avatarUri ? (
            <>
              <View style={styles.hair} />
              <ListRow icon="trash" title={t.removePhoto} danger chevron={false} onPress={removeAvatar} />
            </>
          ) : null}
        </View>
      </Sheet>

      <Sheet visible={sheet === 'area'} onClose={() => setSheet(null)} title={t.areaSheet} scroll heightRatio={0.8}>
        <AreaSheetBody form={form} set={set} done={() => setSheet(null)} />
      </Sheet>

      <Sheet visible={sheet === 'more'} onClose={() => setSheet(null)} title={t.more} scroll>
        <View style={styles.sheetForm}>
          <Field label={t.languages}>
            <View style={styles.wrap}>
              {LANGUAGES.map((l) => (
                <Chip key={l} label={l} selected={form.languages.includes(l)} onPress={() => set({ languages: toggle(form.languages, l) })} />
              ))}
            </View>
          </Field>
          <View style={styles.carRow}>
            <Text style={[styles.carLabel, styles.flex]}>{t.hasCar}</Text>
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
          <Button label={t.done} variant="ink" onPress={() => setSheet(null)} />
        </View>
      </Sheet>

      <Sheet
        visible={sheet === 'notes'}
        onClose={() => setSheet(null)}
        title={t.notes}
        headerAction={<Pill label={t.private} icon="lock" />}
        subtitle={t.notesSub}
      >
        <Input value={form.notes} onChangeText={(notes) => set({ notes })} multiline placeholder={t.notesPh} style={styles.notes} accessibilityLabel={t.notes} />
        <Button label={t.done} variant="ink" style={styles.mt18} onPress={() => setSheet(null)} />
      </Sheet>

      <Sheet
        visible={sheet === 'port'}
        onClose={() => setSheet(null)}
        title={t.portfolio}
        headerAction={<Text style={text.tSmall}>{t.portCount(portfolio.length, 9)}</Text>}
        scroll
      >
        <PortfolioManager userId={userId} showCount={false} />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

/** «Hvor bor du?»: kommune chips, the areas in it, and «Bor du i en annen kommune?» for the waitlist. */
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
    <View style={styles.sheetForm}>
      <Field label={t.kommune}>
        <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={t.kommune}>
          {kommuner.map((k) => (
            <Chip key={k} label={k} selected={form.kom === k} role="radio" onPress={() => k !== form.kom && set({ kom: k, area: WHOLE_KOMMUNE })} />
          ))}
        </View>
      </Field>
      {form.kom ? (
        <Field label={t.area}>
          <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={t.area}>
            {areas.map((a) => (
              <Chip key={a} label={a === WHOLE_KOMMUNE ? t.whole(form.kom) : a} selected={form.area === a} role="radio" onPress={() => set({ area: a })} />
            ))}
          </View>
        </Field>
      ) : null}
      <View>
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
            <Text style={[text.tSmall, styles.ink]}>{t.waitDone(waitName)}</Text>
          </View>
        )}
      </View>
      <Button label={t.done} variant="ink" onPress={done} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt18: { marginTop: 18 },
  start: { alignSelf: 'flex-start' },
  ink: { color: colors.ink },
  photo: { alignItems: 'center', paddingTop: 14, paddingHorizontal: screenPadding },
  cam: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoNote: { marginTop: 14 },
  form: { gap: 26, paddingHorizontal: screenPadding, marginTop: 28 },
  // `.rp-lock` – a quiet grey field: it can't be changed here
  locked: { backgroundColor: colors.fill, color: colors.ink2, borderColor: colors.fill },
  lockSuf: { position: 'absolute', right: 16, top: 0, bottom: 0, justifyContent: 'center' },
  bio: { minHeight: 132 },
  bioFoot: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cnt: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18.2, color: colors.mute },
  cntBad: { color: colors.danger },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sheetForm: { gap: 22 },
  carRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  carLabel: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink },
  notes: { minHeight: 110 },
  waitRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  waitDone: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bleed: { marginHorizontal: -14 },
  hair: { height: 1, backgroundColor: colors.line2 },
  dirty: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 18, color: colors.ink },
  discard: { minHeight: 28, alignSelf: 'flex-start' },
  clean: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  saveBtn: { minWidth: 120 },
});

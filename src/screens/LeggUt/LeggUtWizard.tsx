/**
 * «Trenger hjelp» – Legg ut oppdrag in the final 2027 design (design/final-2027/source/Ny-LeggUt.html, mode 'need';
 * variants Beskriv, Mangler, Oversikt and Rediger): six steps – Kategori, Beskriv, Når, Hvor, Pris, Se over.
 * «Neste» with a mistake marks the step and scrolls to (and focuses) the first field that is wrong.
 *
 * Kept from the earlier wizards: drafts that save themselves, several drafts (?utkast=), «Legg ut igjen»
 * (?kopier=), editing a published oppdrag (?rediger=), ?kategori= and ?tittel= from Sesongsjekk, «Skriv oppdraget
 * fra bildet» (0101), blurring parts of a photo, «Haster» one at a time (0071), faste hjelpere først (0086),
 * «Del hjelperen med naboene» (0108), senior mode on the card (0110), the category questions («Flere detaljer»).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Keyboard, Platform, ScrollView, StyleSheet, Text, View, type TextInput } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { useSession } from '@/auth/session';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useActiveCategories } from '@/hooks/useCategories';
import { useAppSettings, useDraftFromPhoto, useFollowedProfileIds, useListing, useListingEditData, useMyListings, usePostReach, usePriceGuidance } from '@/api/queries';
import { categoryArtId, slugForArtId } from '@/domain/categories';
import { SHARED_STREET_CATEGORIES } from '@/domain/community';
import { isOpenListing } from '@/domain/editing';
import { seasonalCategories } from '@/domain/seasonal';
import { isUrgent } from '@/domain/urgent';
import { PhotoBlurEditor, canBlurPhotos } from '@/components/PhotoBlurEditor';
import { serverMessage } from '@/lib/errors';
import { detectKommune, locationErrorText } from '@/lib/geo';
import { haptics } from '@/lib/haptics';
import { seniorMode } from '@/lib/seniorMode';
import { toast } from '@/lib/toast';
import { pickAndUpload, pickAndUploadMany } from '@/lib/uploads';
import { isVideoUri } from '@/lib/media';
import { colors, screenPadding, shadow, sizes, text, type CategoryId } from '@/theme/theme';
import { Button, ErrorState, FadeUp, Icon, Screen, Sheet, Skeleton } from '@/components/ui';
import { usePublishListing } from './usePublishListing';
import { FORMS } from './wizardConfig';
import {
  WIZARD_STEPS,
  applyCategory,
  applyUrgency,
  buildListing,
  draftHasContent,
  draftStep,
  emptyWizard,
  extrasFor,
  firstInvalid,
  isWizardState,
  newDraftId,
  stepErrors,
  upcomingDays,
  withDefaults,
  wizardDraft,
  wizardFromListing,
  type PriceMode,
  type WizardField,
  type WizardState,
} from './wizardModel';
import { PRAC_KEYS, STRIP_DAYS, areaName, needCardMeta, needPriceText, needRows, pracLabel, priceCfg, priceHint, type WhenChoice } from './needText';
import { MoreDetailsSheet, StepCat, StepDescribe, StepPrice, StepReview, StepWhen, StepWhere, type NeedCtx } from './NeedSteps';
import { AreaSheet, useAreaChoices } from './AreaSheet';
import { BusyOverlay, CloseSheet, MAX_PHOTOS, PhotoSheet, PreviewSheet, ToggleRow, WzFooter, WzHeader, WzTitle } from './wzKit';

const t = nb.xLeggUt.wz;
/** Autosave the draft this long after the last change. */
const AUTOSAVE_MS = 600;
/** A failed «Neste» scrolls the field this far below the top bar, so its label shows too. */
const ERROR_SCROLL_GAP = 96;
const TOAST_BOTTOM = 110;
type SheetName = 'close' | 'area' | 'prev' | 'more' | 'photo' | 'add' | null;

export function LeggUtWizard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { userId } = useSession();
  const me = useCurrentUser();
  const active = useActiveCategories();
  const params = useLocalSearchParams<{ rediger?: string; tilbake?: string; kopier?: string; kategori?: string; utkast?: string; tittel?: string }>();
  // which saved draft this is: the one opened from «Fortsett utkastet», or a new one
  const [draftId] = useState(() => (typeof params.utkast === 'string' && params.utkast ? params.utkast : newDraftId()));
  const resuming = typeof params.utkast === 'string' && !!params.utkast;
  const editId = typeof params.rediger === 'string' && params.rediger ? params.rediger : undefined;
  const editing = !!editId;
  // «Legg ut igjen»: /legg-ut?kopier=<id> – a NEW oppdrag with an older one filled in
  const copyId = !editId && typeof params.kopier === 'string' && params.kopier ? params.kopier : undefined;
  const sourceId = editId ?? copyId;
  const editListing = useListing(sourceId ?? '');
  const editData = useListingEditData(sourceId);
  const [seeded, setSeeded] = useState(false);
  // max distance starts on the website's default (platform.default_radius_km), within 1–30 km
  const { defaultRadiusKm, aiEnabled } = useAppSettings();
  // «Skriv oppdraget fra bildet» (0101): the storage path of the first photo added here, and whether it was used
  const [aiPhotoPath, setAiPhotoPath] = useState<string | null>(null);
  const [aiUsed, setAiUsed] = useState(false);
  const photoDraft = useDraftFromPhoto();
  const startCat = !sourceId && typeof params.kategori === 'string' && params.kategori in FORMS ? (params.kategori as CategoryId) : undefined;
  const [s, setS] = useState<WizardState>(() => {
    const base: WizardState = {
      ...emptyWizard(me.municipality ?? ''),
      ...(defaultRadiusKm ? { km: Math.min(30, Math.max(1, Math.round(defaultRadiusKm))) } : {}),
    };
    // «Få hjelp» from Sesongsjekk (0108): /legg-ut?kategori=…&tittel=… starts with the task as the title
    const startTitle = !sourceId && typeof params.tittel === 'string' ? params.tittel.slice(0, 60) : '';
    const withCat = startCat ? { ...base, ...applyCategory(base, startCat) } : base;
    return startTitle ? { ...withCat, title: startTitle } : withCat;
  });
  const [step, setStep] = useState(1);
  // true after «Endre» / «Fyll inn» on Se over: «Neste» says «Tilbake til oversikten» and there is no back button
  const [ret, setRet] = useState(false);
  // steps where «Neste» was tried: their errors show from then on (design `tried`)
  const [tried, setTried] = useState<Record<number, boolean>>({});
  const [q, setQ] = useState('');
  const [allOpen, setAllOpen] = useState(false);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [photoI, setPhotoI] = useState<number | null>(null);
  const [blurFor, setBlurFor] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [saved, setSaved] = useState(false);
  const [today] = useState(() => new Date());
  const days = useMemo(() => upcomingDays(today, STRIP_DAYS), [today]);
  const followed = useFollowedProfileIds().data ?? [];
  const { publish, busy } = usePublishListing();
  // what was typed for each price type, so switching back and forth keeps it
  const memo = useRef<Partial<Record<PriceMode, string>>>({});

  // ------------------------------------------------------------
  // Scrolling: each step starts at its top; a failed «Neste» scrolls to the first wrong field and focuses it
  // ------------------------------------------------------------
  const scrollRef = useRef<ScrollView>(null);
  const titleRef = useRef<TextInput>(null);
  const descRef = useRef<TextInput>(null);
  const amountRef = useRef<TextInput>(null);
  const [ys] = useState(() => new Map<string, number>());
  const onY = (key: string) => (y: number) => {
    ys.set(key, y);
  };
  const scrollTo = (key: string) => {
    const y = ys.get(key);
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - ERROR_SCROLL_GAP), animated: true });
  };

  // Edit: fill the form from the saved form (or rebuild it from the oppdrag) and open Se over.
  if (editing && !seeded && editListing.data && editData.data) {
    setSeeded(true);
    const w = editData.data.wizard;
    setS(
      isWizardState(w)
        ? // the saved form may still say «Haster» after the deadline has passed
          { ...withDefaults(w), urgent: isUrgent(editListing.data), photos: editListing.data.images.map((im) => im.url) }
        : wizardFromListing(editListing.data, editData.data.privateEstimateMinor),
    );
    setStep(WIZARD_STEPS);
  }
  // Copy: everything as before, but a new time (the old one has passed) and no haste – opens on «Når».
  if (copyId && !seeded && editListing.data && editData.data) {
    setSeeded(true);
    const w = editData.data.wizard;
    const base = isWizardState(w)
      ? { ...withDefaults(w), photos: editListing.data.images.map((im) => im.url) }
      : wizardFromListing(editListing.data, editData.data.privateEstimateMinor);
    setS({ ...base, days: [], keepWhen: undefined, urgent: false, urgency: undefined, whenUnset: true });
    setStep(3);
    toast.info(nb.wizard.copied, { icon: 'repeat', bottom: TOAST_BOTTOM });
  }

  // Continue a saved draft – not when editing, and not over «Legg ut igjen».
  useEffect(() => {
    if (editing || copyId || !resuming) return;
    let alive = true;
    wizardDraft.load(draftId).then((d) => {
      if (alive && d) {
        setS(d.state);
        setStep(draftStep(d));
      }
    });
    return () => {
      alive = false;
    };
  }, [editing, copyId, resuming, draftId]);

  // the kommune on the profile fills an empty Kommune, also when it arrives after the first render
  if (!s.kommune && me.municipality) setS((p) => (p.kommune ? p : { ...p, kommune: me.municipality ?? '' }));

  // ------------------------------------------------------------
  // Autosave – the phone can close the app at any time (a call, low memory), so the draft is kept
  // without a tap on «Lagre»: shortly after each change, and straight away when the app goes to the
  // background. Only after something was changed (opening Legg ut leaves no draft), never when
  // editing a published oppdrag, and never again after «Forkast» or publishing.
  // ------------------------------------------------------------
  const touched = useRef(false);
  const discarded = useRef(false);
  const dirty = useRef(false);
  const latest = useRef({ s, step });
  useEffect(() => {
    latest.current = { s, step };
  }, [s, step]);
  const flush = useCallback(() => {
    if (editing || !dirty.current || discarded.current) return;
    dirty.current = false;
    void wizardDraft.save(latest.current.s, latest.current.step, draftId);
  }, [editing, draftId]);
  useEffect(() => {
    if (!touched.current) return;
    dirty.current = true;
    const tm = setTimeout(flush, AUTOSAVE_MS);
    return () => clearTimeout(tm);
  }, [s, step, flush]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') flush();
    });
    return () => sub.remove();
  }, [flush]);

  const slug = s.cat ? slugForArtId(s.cat) : undefined;
  const { data: guidance } = usePriceGuidance(slug);
  const reach = usePostReach('TASK_REQUEST', slug).data;

  const edit = (patch: Partial<WizardState>) => {
    touched.current = true;
    setSaved(false);
    setS((p) => ({ ...p, ...patch }));
  };
  const go = (n: number, returning = false) => {
    touched.current = true;
    setSheet(null);
    setRet(returning);
    setStep(n);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  // the error under a field, once «Neste» has been tried on this step
  const err = (f: WizardField) => (tried[step] ? (stepErrors(step, s).find((e) => e.field === f)?.message ?? null) : null);
  const ctx: NeedCtx = { s, edit, err, onY, days };

  const next = () => {
    if (step < WIZARD_STEPS) {
      const errs = stepErrors(step, s);
      if (errs.length) {
        setTried((p) => ({ ...p, [step]: true }));
        haptics.error();
        const f = errs[0].field;
        // after the error lines have rendered, so the positions include them
        setTimeout(() => {
          scrollTo(f);
          (f === 'title' ? titleRef : f === 'desc' ? descRef : f === 'amount' ? amountRef : null)?.current?.focus();
        }, 60);
        return;
      }
      go(ret ? WIZARD_STEPS : step + 1);
      return;
    }
    void doPublish();
  };
  const back = () => {
    if (step > 1) go(step - 1);
  };

  // pick a category: its questions and hours come with it; the title suggestions scroll into view
  const pickCat = (c: CategoryId) => {
    // picked from the search: the keyboard would hide the «Neste» button
    Keyboard.dismiss();
    haptics.select();
    if (s.cat !== c) edit(applyCategory(s, c));
    setQ('');
    setTimeout(() => scrollTo('sug'), 80);
  };

  const pickWhen = (c: WhenChoice) => {
    haptics.select();
    if (c === 'urgent') {
      if (otherUrgent) return;
      // «Innen 24 timer»: the haste deadline is the end of tomorrow (0071)
      edit({ ...applyUrgency('tomorrow', days), whenUnset: false });
      return;
    }
    const mode = c === 'by' ? 'innen' : c === 'fixed' ? 'fast' : 'flex';
    const hadDay = !s.urgent && (s.whenMode === 'innen' || s.whenMode === 'fast');
    edit({ urgent: false, urgency: undefined, keepWhen: undefined, whenMode: mode, days: c !== 'flex' && hadDay ? s.days.slice(-1) : [], whenUnset: false });
  };

  const setMode = (m: PriceMode) => {
    if (!s.priceUnset && m === s.priceMode) return;
    memo.current[s.priceMode] = s.amount;
    // «Ønsker tilbud» has no amount: one left over would be saved as a private estimate
    edit({ priceMode: m, priceUnset: false, amount: m === 'offer' ? '' : (memo.current[m] ?? s.amount) });
  };

  const saveDraft = async () => {
    await wizardDraft.save(s, step, draftId);
    toast.success(t.draftSaved, { icon: 'bookmark', bottom: TOAST_BOTTOM });
  };

  const leave = (fallback: string) => {
    if (router.canGoBack()) router.back();
    else router.replace(fallback as never);
  };

  // «Haster» is one oppdrag at a time (0071) – say so here instead of failing on publish
  const mine = useMyListings('TASK_REQUEST');
  const otherUrgent = (mine.data ?? []).find((l) => l.id !== editId && isOpenListing(l.status) && isUrgent(l));

  const areas = useAreaChoices(s.kommune, s.area);
  const locate = async () => {
    if (locating) return;
    setLocating(true);
    const res = await detectKommune();
    setLocating(false);
    if ('municipality' in res) {
      const area = res.place && res.place !== res.municipality ? res.place : res.municipality;
      edit({ kommune: res.municipality, area });
      setSheet(null);
      toast.success(t.found(area), { icon: 'pin', bottom: TOAST_BOTTOM });
    } else {
      toast.error(locationErrorText(res.error), { bottom: TOAST_BOTTOM });
    }
  };

  // ------------------------------------------------------------
  // Photos – «Legg til» picks from the library (on a phone: camera or library), the first one is «Forside»
  // ------------------------------------------------------------
  const addedPhotos = (urls: string[], firstPath?: string) => {
    if (firstPath) setAiPhotoPath((cur) => cur ?? firstPath);
    if (!urls.length) return;
    touched.current = true;
    setS((p) => ({ ...p, photos: [...p.photos, ...urls].slice(0, MAX_PHOTOS) }));
    toast.success(t.photoAdded, { icon: 'check', bottom: TOAST_BOTTOM });
  };
  const takePhoto = async () => {
    setSheet(null);
    if (s.photos.length >= MAX_PHOTOS || !userId) return;
    try {
      setUploading(1);
      const r = await pickAndUpload({ bucket: 'listing-images', folder: userId, source: 'camera', video: true });
      setUploading(0);
      if (r) addedPhotos([r.publicUrl], r.video ? undefined : r.path);
    } catch (e) {
      setUploading(0);
      toast.error(serverMessage(e, t.photoFailed), { bottom: TOAST_BOTTOM });
    }
  };
  const choosePhotos = async () => {
    setSheet(null);
    const room = MAX_PHOTOS - s.photos.length;
    if (room <= 0) return;
    try {
      if (!userId) throw new Error(t.photoFailed);
      const picked = await pickAndUploadMany({ bucket: 'listing-images', folder: userId, max: room, onStart: setUploading, video: true });
      setUploading(0);
      addedPhotos(
        picked.map((r) => r.publicUrl),
        // «Skriv oppdraget fra bildet» reads a photo, never a video
        picked.find((r) => !r.video)?.path,
      );
    } catch (e) {
      setUploading(0);
      toast.error(serverMessage(e, t.photoFailed), { bottom: TOAST_BOTTOM });
    }
  };
  const addPhoto = () => (Platform.OS === 'web' ? void choosePhotos() : setSheet('add'));
  const openPhoto = (i: number) => {
    setPhotoI(i);
    setSheet('photo');
  };
  const makeCover = (i: number) => {
    edit({ photos: [s.photos[i], ...s.photos.filter((_, j) => j !== i)] });
    setSheet(null);
    toast.success(t.coverChanged, { icon: 'check', bottom: TOAST_BOTTOM });
  };
  const removePhoto = (i: number) => {
    const before = s.photos;
    edit({ photos: before.filter((_, j) => j !== i) });
    setSheet(null);
    toast.success(t.photoRemoved, { icon: 'trash', bottom: TOAST_BOTTOM, action: { label: nb.xLeggUt.valg.undo, onPress: () => edit({ photos: before }) } });
  };

  // the suggestion fills the fields; nothing is posted until the person has seen it all
  const draftFromPhoto = () => {
    if (!aiPhotoPath || photoDraft.isPending) return;
    photoDraft.mutate(aiPhotoPath, {
      onSuccess: (d) => {
        haptics.success();
        setAiUsed(true);
        const cat = categoryArtId(d.categorySlug);
        edit({ ...applyCategory(s, cat), title: d.title.slice(0, 60), desc: d.description });
        toast.success(nb.wizard.s1.aiDone, { icon: 'sparkle', bottom: TOAST_BOTTOM });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM }),
    });
  };

  const doPublish = async () => {
    const bad = firstInvalid(s);
    if (bad) {
      setTried((p) => ({ ...p, [bad.step]: true }));
      haptics.error();
      go(bad.step, true);
      return;
    }
    // a new oppdrag: the draft must not come back once it is out
    if (!editing) discarded.current = true;
    const result = await publish(buildListing(s, days), {
      // posted in senior mode: «Hjelp for eldre» on the card (0110)
      extras: { ...extrasFor(s, today), fromSenior: seniorMode.get() || undefined },
      editId,
      draftId,
    });
    if (!result && !editing) discarded.current = false;
    if (result === 'saved') setSaved(true);
  };
  const backAfterEdit = typeof params.tilbake === 'string' && params.tilbake ? params.tilbake : `/oppdrag/${editId}`;

  // the most asked-for categories this month lead, then the website's order, «Litt av hvert» last
  const cats = useMemo<CategoryId[]>(() => {
    const season = seasonalCategories(today).filter((c) => active.includes(c));
    const restCats = active.filter((c) => c !== 'annet' && !season.includes(c));
    return [...season, ...restCats, ...active.filter((c) => c === 'annet')];
  }, [active, today]);

  // ------------------------------------------------------------
  // Render
  // ------------------------------------------------------------
  const names = t.namesNeed;
  const header = (
    <WzHeader
      title={editing ? t.hdEditNeed : t.hdNeed}
      sub={editing ? t.editSub : t.stepTxt(step, names[step - 1])}
      step={step}
      onClose={() => setSheet('close')}
      onSave={editing ? undefined : saveDraft}
    />
  );

  // ?rediger= / ?kopier= before the oppdrag has arrived: a skeleton, or a way to try again
  if (sourceId && !seeded) {
    const failed = editListing.isError || editData.isError;
    return (
      <Screen header={header}>
        <View style={styles.body}>
          {failed ? (
            <ErrorState
              title={t.loadFailed}
              onRetry={() => {
                void editListing.refetch();
                void editData.refetch();
              }}
            />
          ) : (
            <View style={styles.loading} accessibilityLabel={t.loading} accessibilityState={{ busy: true }}>
              <Skeleton width="70%" height={30} radius={8} />
              <Skeleton width="50%" height={18} radius={6} />
              <Skeleton width="100%" height={84} radius={14} />
              <Skeleton width="100%" height={260} radius={14} />
            </View>
          )}
        </View>
      </Screen>
    );
  }

  const rows = needRows(s, days);
  const missing = rows.filter((r) => !r.value).length;
  const ready = missing
    ? { ok: false, title: missing === 1 ? t.almost : t.missing(missing), sub: t.missingSub }
    : { ok: true, title: editing ? t.readyEdit : t.ready, sub: editing ? t.editNeedSub : t.reachNeed(reach?.count ?? 0) };
  const card = {
    photo: s.photos[0],
    icon: s.cat ?? 'annet',
    title: s.title.trim() || t.untitled,
    meta: needCardMeta(s, days),
    price: needPriceText(s) || t.priceMissing,
  };
  const qa = typeof s.answers.qa === 'string' ? s.answers.qa : '';
  const tags = [qa, ...PRAC_KEYS.filter((k) => s.eq[k]).map(pracLabel)].filter(Boolean).slice(0, 4);
  const cfg = priceCfg(s.priceMode, s.cat, s.priceMode === 'budget' && guidance ? guidance : null);
  const hint = priceHint(Number(s.amount) || 0, cfg, s.priceMode === 'hourly', s.area.trim() ? areaName(s) : '', t.basedNeed);
  const sharedStreet = !!s.cat && SHARED_STREET_CATEGORIES.includes(s.cat);
  const reviewExtras =
    !editing && (followed.length > 0 || sharedStreet) ? (
      <View style={styles.extras}>
        {followed.length > 0 && !s.urgent ? (
          <ToggleRow title={t.first} sub={t.firstSub(followed.length)} value={!!s.firstToFollowed} onChange={(v) => edit({ firstToFollowed: v })} a11y={t.first} />
        ) : null}
        {sharedStreet ? <ToggleRow title={t.shared} sub={t.sharedSub} value={!!s.sharedStreet} onChange={(v) => edit({ sharedStreet: v })} a11y={t.shared} /> : null}
      </View>
    ) : null;

  const aiCard =
    aiEnabled && aiPhotoPath && !aiUsed && !s.title.trim() ? (
      <FadeUp style={[styles.aiCard, shadow.sh1]}>
        <View style={styles.aiRow}>
          <View style={styles.aiIc}>
            <Icon name="sparkle" size={20} color={colors.ink} />
          </View>
          <View style={styles.flex}>
            <Text style={text.label}>{nb.wizard.s1.aiTitle}</Text>
            <Text style={text.meta}>{nb.wizard.s1.aiSub}</Text>
          </View>
        </View>
        <Button
          label={photoDraft.isPending ? nb.wizard.s1.aiWorking : nb.wizard.s1.aiCta}
          icon="sparkle"
          variant="ink"
          size="sm"
          loading={photoDraft.isPending}
          onPress={draftFromPhoto}
        />
        <Text style={text.hint}>{nb.wizard.s1.aiPrivacy}</Text>
      </FadeUp>
    ) : null;

  const nextLabel =
    step === WIZARD_STEPS ? (editing ? (saved ? t.toListing : t.saveChanges) : t.publish) : ret ? t.toReview : step === 5 ? t.review : t.next(names[step]);
  const footer = (
    <WzFooter
      onBack={step > 1 && !ret ? back : undefined}
      label={nextLabel}
      onNext={saved && step === WIZARD_STEPS ? () => router.dismissTo(backAfterEdit as never) : next}
    />
  );

  const h1 = step === WIZARD_STEPS && editing ? t.hdEditNeed : t.h1Need[step - 1];
  return (
    <Screen header={header} footer={footer}>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: sizes.spacerFoot + insets.bottom }]}
      >
        <View style={styles.body}>
          <WzTitle h1={h1} sub={t.subNeed[step - 1]} />
          {step === 1 ? (
            <StepCat
              value={s.cat}
              error={err('cat')}
              onY={onY}
              cats={cats}
              q={q}
              onQ={setQ}
              allOpen={allOpen}
              onAll={() => setAllOpen((v) => !v)}
              onPick={pickCat}
              sugTitle={t.sugNeed}
              sugSmall={t.optional}
              // Kategori is only the category; the title is written on Beskriv (user, 2027-01-01)
              sugs={[]}
              sugOn={(x) => s.title === x}
              onSug={(x) => edit({ title: s.title === x ? '' : x })}
            />
          ) : null}
          {step === 2 ? (
            <StepDescribe
              ctx={ctx}
              titleRef={titleRef}
              descRef={descRef}
              uploading={uploading > 0}
              onAddPhoto={addPhoto}
              onOpenPhoto={openPhoto}
              onMore={() => setSheet('more')}
              aiCard={aiCard}
            />
          ) : null}
          {step === 3 ? <StepWhen ctx={ctx} urgentTaken={otherUrgent?.title} onWhen={pickWhen} /> : null}
          {step === 4 ? <StepWhere ctx={ctx} onOpenArea={() => setSheet('area')} /> : null}
          {step === 5 ? <StepPrice ctx={ctx} amountRef={amountRef} onMode={setMode} max={cfg.max} step={cfg.step} hint={hint} /> : null}
          {step === 6 ? (
            <StepReview ready={ready} card={card} onPreview={() => setSheet('prev')} rows={rows.map((r) => ({ label: r.label, value: r.value, onPress: () => go(r.step, true) }))} extras={reviewExtras} />
          ) : null}
        </View>
      </ScrollView>

      <MoreDetailsSheet visible={sheet === 'more'} onClose={() => setSheet(null)} s={s} edit={edit} />
      <AreaSheet
        visible={sheet === 'area'}
        onClose={() => setSheet(null)}
        kommune={s.kommune}
        area={s.area}
        areas={areas}
        onKommune={(k) => edit({ kommune: k, area: '' })}
        onArea={(a) => edit({ area: a })}
        onLocate={locate}
        locating={locating}
      />
      <PhotoSheet
        photos={s.photos}
        index={sheet === 'photo' ? photoI : null}
        onClose={() => setSheet(null)}
        onCover={makeCover}
        onBlur={
          // faces and signs can be covered on a photo, not on a video
          canBlurPhotos && userId && !(sheet === 'photo' && photoI != null && isVideoUri(s.photos[photoI]))
            ? (i) => {
                setSheet(null);
                setBlurFor(s.photos[i]);
              }
            : null
        }
        onRemove={removePhoto}
      />
      <Sheet visible={sheet === 'add'} onClose={() => setSheet(null)} kind="menu" title={t.addPhotoH}>
        <View style={styles.addBtns}>
          <Button label={t.takePhoto} icon="camera" variant="ink" onPress={takePhoto} />
          <Button label={t.choosePhotos} icon="image" variant="outline" onPress={choosePhotos} />
        </View>
      </Sheet>
      <PreviewSheet
        visible={sheet === 'prev'}
        onClose={() => setSheet(null)}
        photo={card.photo}
        icon={card.icon}
        title={card.title}
        meta={card.meta}
        desc={s.desc.trim() || t.noDesc}
        tags={tags}
        priceLabel={s.priceMode === 'offer' ? t.pvPrice : t.pvBudget}
        price={card.price}
      />
      <CloseSheet
        visible={sheet === 'close'}
        onClose={() => setSheet(null)}
        title={editing ? t.closeEditTitle : t.closeTitle}
        body={editing ? t.closeEditNeed : t.closeBody}
        onSave={
          editing
            ? undefined
            : async () => {
                if (draftHasContent({ state: s })) await wizardDraft.save(s, step, draftId);
                setSheet(null);
                toast.success(t.draftSaved, { icon: 'bookmark' });
                leave('/');
              }
        }
        discardLabel={editing ? t.discardEdit : t.discard}
        onDiscard={async () => {
          setSheet(null);
          if (editing) return leave('/mine');
          discarded.current = true;
          await wizardDraft.clear(draftId);
          leave('/');
        }}
      />

      {userId ? (
        <PhotoBlurEditor
          key={blurFor ?? 'none'}
          uri={blurFor}
          folder={userId}
          onClose={() => setBlurFor(null)}
          onSaved={(url) => {
            edit({ photos: s.photos.map((p) => (p === blurFor ? url : p)) });
            setBlurFor(null);
            toast.success(t.blurSaved, { icon: 'check', bottom: TOAST_BOTTOM });
          }}
        />
      ) : null}
      {busy ? <BusyOverlay label={editing ? t.saving : t.publishing} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  scroll: { flexGrow: 1 },
  // `.wz-b` – padding 4 20 0
  // 24 between the step bar and the heading (4 under the bar + 20), so the top doesn't feel crowded (user, 2027-01-01)
  body: { paddingHorizontal: screenPadding, paddingTop: 20 },
  loading: { gap: 14, marginTop: 20 },
  extras: { gap: 4 },
  addBtns: { gap: 8 },
  aiCard: { marginTop: 20, padding: 16, borderRadius: 20, backgroundColor: colors.white, gap: 12 },
  aiRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  aiIc: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.limeT, alignItems: 'center', justifyContent: 'center' },
});

import { AreaMap } from '@/components/AreaMap';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { serverMessage } from '@/lib/errors';
import { useActiveCategories } from '@/hooks/useCategories';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from '@/components/ui/Image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { seniorMode } from '@/lib/seniorMode';
import { SHARED_STREET_CATEGORIES } from '@/domain/community';
import nb from '@/i18n/nb';
import { draftStore } from '@/data/draftStore';
import { LAUNCH_KOMMUNER, WHOLE_KOMMUNE } from '@/data/kommuner';
import { AreaSearch } from '@/components/AreaSearch';
import { detectKommune, locationErrorText } from '@/lib/geo';
import { pickAndUpload, pickAndUploadMany } from '@/lib/uploads';
import { PhotoBlurEditor, canBlurPhotos } from '@/components/PhotoBlurEditor';
import { PhotoOrderControls } from '@/components/PhotoOrder';
import { DraftRow } from '@/components/DraftCard';
import { slugForArtId, categoryLabel, categoryArtId } from '@/domain/categories';
import { useListing, useListingEditData, useMyListings, usePriceGuidance, useAppSettings, useFollowedProfileIds, useDraftFromPhoto } from '@/api/queries';
import { isOpenListing } from '@/domain/editing';
import { isUrgent, URGENCIES } from '@/domain/urgent';
import { formatAmount } from '@/components/ui/Field';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { useSession } from '@/auth/session';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import {
  colors,
  radius,
  safeTopExtra,
  screenPadding,
  shadow,
  text,
  type CategoryId,
} from '@/theme/theme';
import {
  AmountInput,
  Button,
  CategoryArt,
  Chip,
  Dialog,
  ErrorText,
  FadeUp,
  Field,
  FooterRow,
  Icon,
  IconButton,
  Input,
  ListGroup,
  ListingCard,
  ListRow,
  Note,
  OptionCard,
  PhotoAddTile,
  Radio,
  ScaleIn,
  Screen,
  Segmented,
  SelectBox,
  Shake,
  Sheet,
  SlideIn,
  Spinner,
  StickyFooter,
  Toggle,
  type IconKey,
} from '@/components/ui';
import { tileLabel } from '@/lib/tileLabel';
import { PriceRangeHint } from './PriceRangeHint';
import { MiniPreview } from './MiniPreview';
import { ERROR_SCROLL_MARGIN, scrollIntoView } from '@/lib/scrollIntoView';
import { EQUIPMENT, FORMS, MAX_HELPERS, QUICK_AMOUNTS, STEP_NAMES, TILE_TEXT_MAX, TIMES_OF_DAY, type IntakeField } from './wizardConfig';
import {
  applyCategory,
  applyUrgency,
  buildListing,
  emptyWizard,
  extrasFor,
  hourlyTotal,
  isApprox,
  isWizardState,
  wizardFromListing,
  type Answer,
  fmtKr,
  hoursLabel,
  placeLine,
  summary,
  upcomingDays,
  urgencyOf,
  validateStep,
  whenLabel,
  wizardDraft,
  draftHasContent,
  newDraftId,
  type SavedDraft,
  type WizardError,
  type WizardState,
} from './wizardModel';

// «Hvem kan gi tilbud?» (old step 8) is gone: everyone logs in with Vipps, so everyone is verified.
const LAST = 8;
const MAX_PHOTOS = 6;
/** Autosave the draft this long after the last change. */
const AUTOSAVE_MS = 600;


/** Category name in a tile: long words split where the compound joins, never mid-word (lib/tileLabel). */
function TileLabel({ label }: { label: string }) {
  const t = tileLabel(label);
  // grows only a little with large text: three tiles across left no room and split «Vinduspus / s» (2026-11-18)
  return (
    <Text style={[styles.ctL, t.small && styles.ctLSmall]} maxFontSizeMultiplier={TILE_TEXT_MAX}>
      {t.text}
    </Text>
  );
}

/** `.stepper` – − value + (44 px buttons). */
function Stepper({
  value,
  onMinus,
  onPlus,
  minusLabel,
  plusLabel,
  card,
}: {
  value: ReactNode;
  onMinus: () => void;
  onPlus: () => void;
  minusLabel: string;
  plusLabel: string;
  card?: boolean;
}) {
  return (
    <View style={[styles.stepper, card && [styles.stepperCard, shadow.card]]}>
      <Pressable accessibilityRole="button" accessibilityLabel={minusLabel} onPress={onMinus} style={styles.stepBtn}>
        <Icon name="minus" size={18} />
      </Pressable>
      <View style={styles.flex}>{value}</View>
      <Pressable accessibilityRole="button" accessibilityLabel={plusLabel} onPress={onPlus} style={styles.stepBtn}>
        <Icon name="plus" size={18} />
      </Pressable>
    </View>
  );
}

/**
 * Legg ut – 9-step oppdrag wizard (design/screens/LeggUt.dc.html).
 * Opened directly by the Legg ut button (rule 2). Ends in Forhåndsvisning.
 */
/** Hourly prices people usually pick. */
const QUICK_HOURLY = [200, 300, 400, 500];

export function LeggUtWizard() {
  const router = useRouter();
  // the admin's order, with "Annet" first so nobody has to scroll past every category to find it
  const active = useActiveCategories();
  // «Annet» last, as in «Tilby hjelp» (it was first here, last there – 2026-11-17)
  const CATS = useMemo<CategoryId[]>(() => [...active.filter((c) => c !== 'annet'), ...active.filter((c) => c === 'annet')], [active]);
  const insets = useSafeAreaInsets();
  const { userId } = useSession();
  const me = useCurrentUser();
  // Edit mode: /legg-ut?rediger=<id>[&tilbake=<path>] reopens a published oppdrag.
  const params = useLocalSearchParams<{ rediger?: string; tilbake?: string; kopier?: string; kategori?: string; utkast?: string; tittel?: string }>();
  // which saved draft this is: the one opened from «Fortsett», or a new one
  const [draftId] = useState(() => (typeof params.utkast === 'string' && params.utkast ? params.utkast : newDraftId()));
  const resuming = typeof params.utkast === 'string' && !!params.utkast;
  // other drafts, offered on step 1 of a new oppdrag
  const [otherDrafts, setOtherDrafts] = useState<SavedDraft[]>([]);
  const editId = typeof params.rediger === 'string' && params.rediger ? params.rediger : undefined;
  const editing = !!editId;
  // «Legg ut igjen»: /legg-ut?kopier=<id> – a NEW oppdrag with an older one filled in
  const copyId = !editId && typeof params.kopier === 'string' && params.kopier ? params.kopier : undefined;
  const sourceId = editId ?? copyId;
  const editListing = useListing(sourceId ?? '');
  const editData = useListingEditData(sourceId);
  const [editSeeded, setEditSeeded] = useState(false);
  // "Maks avstand til hjelperen" starts on the website's default (platform.default_radius_km), inside the slider's 1–30 km
  const { defaultRadiusKm, aiEnabled } = useAppSettings();
  // «Skriv oppdraget fra bildet» (0101): the storage path of the first photo taken here, and whether it was used
  const [aiPhotoPath, setAiPhotoPath] = useState<string | null>(null);
  const [aiUsed, setAiUsed] = useState(false);
  const photoDraft = useDraftFromPhoto();
  // «Nå i november: Snømåking» on Oppdrag opens /legg-ut?kategori=snomaking with it chosen
  const startCat = !sourceId && typeof params.kategori === 'string' && params.kategori in FORMS ? (params.kategori as CategoryId) : undefined;
  const [s, setS] = useState<WizardState>(() => {
    const base: WizardState = {
      ...emptyWizard(me.municipality ?? ''),
      ...(defaultRadiusKm ? { km: Math.min(30, Math.max(1, Math.round(defaultRadiusKm))) } : {}),
    };
    // «Få hjelp» from Sesongsjekk (0108): /legg-ut?kategori=…&tittel=… starts with the task as the title
    const startTitle = !sourceId && typeof params.tittel === 'string' ? params.tittel.slice(0, 80) : '';
    const withCat = startCat ? { ...base, ...applyCategory(base, startCat) } : base;
    return startTitle ? { ...withCat, title: startTitle } : withCat;
  });
  const [step, setStep] = useState(1);
  // every step starts at its top, however far down the previous one was scrolled
  const scrollRef = useRef<ScrollView>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);
  // ------------------------------------------------------------
  // The first error is scrolled into view – after «Neste», and after «Forhåndsvis» jumps
  // back to a step that isn't done. Each field has a marker just above its input.
  // ------------------------------------------------------------
  const contentRef = useRef<View>(null);
  // a Map kept for the screen's lifetime: the markers register themselves, the effect reads them
  const [targets] = useState(() => new Map<string, View | null>());
  const target = (key: string) => (el: View | null) => {
    targets.set(key, el);
  };
  const [dir, setDir] = useState<'forward' | 'back'>('forward');
  const [ret, setRet] = useState(false);
  const [err, setErr] = useState<WizardError | null>(null);
  const [errN, setErrN] = useState(0);
  useEffect(() => {
    if (!err) return;
    // after the step has rendered (Forhåndsvis may have just switched step)
    const t = setTimeout(() => scrollIntoView(targets.get(err.field), contentRef.current, scrollRef.current, ERROR_SCROLL_MARGIN * 2), 80);
    return () => clearTimeout(t);
  }, [err, errN, targets]);
  const [kSheet, setKSheet] = useState(false);
  const [blurFor, setBlurFor] = useState<string | null>(null);
  // the photo picked to become the cover or move (Legg ut, photos)
  const [photoSel, setPhotoSel] = useState<number | null>(null);
  const followed = useFollowedProfileIds().data ?? [];
  const [closeOpen, setCloseOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [located, setLocated] = useState<string | null>(null);
  const [today] = useState(() => new Date());
  const days = useMemo(() => upcomingDays(today), [today]);

  // Edit mode: fill the form from the saved form (or rebuild it from the oppdrag) and open the summary.
  if (editing && !editSeeded && editListing.data && editData.data) {
    setEditSeeded(true);
    const w = editData.data.wizard;
    setS(
      isWizardState(w)
        ? // the saved form may still say «Det haster» after the deadline has passed
          { ...emptyWizard(), ...w, urgent: isUrgent(editListing.data), photos: editListing.data.images.map((im) => im.url) }
        : wizardFromListing(editListing.data, editData.data.privateEstimateMinor),
    );
    setStep(LAST);
  }
  // Copy: everything as before, but a new time (the old one has passed) and no haste – opens on «Når».
  if (copyId && !editSeeded && editListing.data && editData.data) {
    setEditSeeded(true);
    const w = editData.data.wizard;
    const base = isWizardState(w)
      ? { ...emptyWizard(), ...w, photos: editListing.data.images.map((im) => im.url) }
      : wizardFromListing(editListing.data, editData.data.privateEstimateMinor);
    setS({ ...base, days: [], keepWhen: undefined, urgent: false, urgency: undefined, repeat: base.repeat });
    setStep(5);
    toast.info(nb.wizard.copied, { icon: 'repeat', bottom: 130 });
  }

  // Continue a saved draft ("fortsette der du slapp") – not when editing a published oppdrag,
  // and not over «Legg ut igjen» (the copy is the starting point then).
  useEffect(() => {
    if (editing || copyId) return;
    let alive = true;
    if (resuming) {
      wizardDraft.load(draftId).then((d) => {
        if (alive && d) {
          setS(d.state);
          // a draft from when the wizard had 9 steps may point past the last one
          setStep(Math.min(Math.max(d.step, 1), LAST));
        }
      });
    } else {
      // a new oppdrag: the half-written ones stay, and step 1 offers them
      wizardDraft.list().then((all) => alive && setOtherDrafts(all.filter(draftHasContent)));
    }
    return () => {
      alive = false;
    };
  }, [editing, copyId, resuming, draftId]);

  // The kommune on the profile fills an empty Kommune – also when it arrives after the first
  // render, or a saved draft without one is loaded afterwards.
  if (!s.kommune && me.municipality) setS((p) => (p.kommune ? p : { ...p, kommune: me.municipality ?? '' }));

  // ------------------------------------------------------------
  // Autosave – the phone can close the app at any time (a call, low memory), so the
  // draft is kept without a tap on «Lagre utkast»: shortly after each change, and
  // straight away when the app goes to the background. Only after the person has
  // changed something (opening Legg ut leaves no draft), never when editing a
  // published oppdrag, and never again after «Forkast utkastet».
  // ------------------------------------------------------------
  const touched = useRef(false);
  const discarded = useRef(false);
  // only unsaved changes are written – after publishing, going to the background must
  // not bring the published oppdrag back as a draft
  const dirty = useRef(false);
  const latest = useRef({ s, step });
  // declared before the autosave effect below, so it always sees the newest values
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
    const t = setTimeout(flush, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [s, step, flush]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') flush();
    });
    return () => sub.remove();
  }, [flush]);

  const edit = (patch: Partial<WizardState>) => {
    touched.current = true;
    setS((p) => ({ ...p, ...patch }));
    setErr(null);
  };
  const go = (n: number, d: 'forward' | 'back', returning = false) => {
    touched.current = true;
    setErr(null);
    setDir(d);
    setRet(returning);
    setStep(n);
  };
  const next = () => {
    const v = validateStep(step, s);
    if (v) {
      setErr(v);
      setErrN((n) => n + 1);
      return;
    }
    if (ret) return go(LAST, 'forward');
    if (step < LAST) go(step + 1, 'forward');
  };
  const back = () => {
    if (step > 1) go(step - 1, 'back');
    else setCloseOpen(true);
  };
  const saveDraft = async () => {
    await wizardDraft.save(s, step, draftId);
    toast.success(nb.wizard.draftSaved, { icon: 'bookmark', bottom: 130 });
  };
  const preview = () => {
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const v = validateStep(n, s);
      if (v) {
        go(n, 'back', true);
        setErr(v);
        setErrN((x) => x + 1);
        return;
      }
    }
    draftStore.set(buildListing(s, days), {
      // posted in senior mode: «Hjelp for eldre» on the card (0110)
      extras: { ...extrasFor(s, today), fromSenior: seniorMode.get() || undefined },
      editId,
      draftId,
      back: typeof params.tilbake === 'string' && params.tilbake ? params.tilbake : editId ? `/oppdrag/${editId}` : undefined,
    });
    router.push('/legg-ut/forhandsvisning');
  };

  // «Det haster» is one oppdrag at a time (0071) – say so here instead of failing on publish
  const mine = useMyListings('TASK_REQUEST');
  const otherUrgent = (mine.data ?? []).find((l) => l.id !== editId && isOpenListing(l.status) && isUrgent(l));

  const form = FORMS[s.cat ?? 'annet'];
  const { data: guidance } = usePriceGuidance(s.cat ? slugForArtId(s.cat) : undefined);
  const setAnswer = (key: string, a: Answer) => edit({ answers: { ...s.answers, [key]: a } });
  const amt = Number(s.amount) || 0;
  const errOn = (f: WizardError['field']) => err?.field === f;
  const when = whenLabel(s, days);
  // Only the launch kommuner; an oppdrag being edited keeps the kommune it already has.
  const kommuneList = [...new Set([...(s.kommune ? [s.kommune] : []), ...LAUNCH_KOMMUNER])];
  const sum = summary(s, days);
  const live = useMemo(() => buildListing(s, days), [s, days]);

  const locate = async () => {
    if (locating) return;
    setLocating(true);
    setLocated(null);
    const res = await detectKommune();
    setLocating(false);
    if ('municipality' in res) {
      const area = res.place && res.place !== res.municipality ? res.place : s.area;
      edit({ kommune: res.municipality, area });
      setLocated(area ? `${area}, ${res.municipality}` : res.municipality);
    } else {
      toast.error(locationErrorText(res.error), { bottom: 130 });
    }
  };

  const [uploading, setUploading] = useState(0);
  // photo first (step 1): one photo straight from the camera
  const takePhoto = async () => {
    if (s.photos.length >= MAX_PHOTOS || !userId) return;
    try {
      setUploading(1);
      const r = await pickAndUpload({ bucket: 'listing-images', folder: userId, source: 'camera' });
      setUploading(0);
      if (!r) return;
      touched.current = true;
      setAiPhotoPath((cur) => cur ?? r.path);
      setS((p) => ({ ...p, photos: [...p.photos, r.publicUrl].slice(0, MAX_PHOTOS) }));
      toast.success(nb.wizard.photosAdded(1), { icon: 'image', bottom: 130 });
    } catch (e) {
      setUploading(0);
      toast.error(serverMessage(e, nb.wizard.photoFailed), { bottom: 130 });
    }
  };
  const addPhoto = async () => {
    const room = MAX_PHOTOS - s.photos.length;
    if (room <= 0) return;
    try {
      // Pick several at once; uploads run in parallel.
      if (!userId) throw new Error(nb.wizard.photoFailed);
      const picked = await pickAndUploadMany({ bucket: 'listing-images', folder: userId, max: room, onStart: setUploading });
      const urls = picked.map((r) => r.publicUrl);
      if (picked[0]) setAiPhotoPath((cur) => cur ?? picked[0].path);
      setUploading(0);
      if (!urls.length) return;
      touched.current = true;
      setS((p) => ({ ...p, photos: [...p.photos, ...urls].slice(0, MAX_PHOTOS) }));
      const n = s.photos.length + urls.length;
      toast.success(n >= MAX_PHOTOS ? nb.wizard.photoAddedMax : nb.wizard.photosAdded(urls.length), { icon: 'image', bottom: 130 });
    } catch (e) {
      setUploading(0);
      toast.error(serverMessage(e, nb.wizard.photoFailed), { bottom: 130 });
    }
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
        toast.success(nb.wizard.s1.aiDone, { icon: 'sparkle', bottom: 130 });
        go(2, 'forward');
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: 130 }),
    });
  };

  const errorLine = err ? (
    <View style={styles.mt14}>
      <ErrorText shakeKey={errN}>{err.message}</ErrorText>
    </View>
  ) : null;

  const header = (
    <View style={[styles.wzh, { paddingTop: insets.top + safeTopExtra }]}>
      <BlurView intensity={36} tint="light" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, styles.wzhBg]} />
      <View style={styles.subbar}>
        <IconButton icon="back" accessibilityLabel={step === 1 ? nb.wizard.close : nb.wizard.prev} onPress={back} />
        <Text style={[text.subbarTitle, styles.flex, styles.center]} numberOfLines={1} accessibilityRole="header">
          {editing ? nb.wizard.editTitle : nb.wizard.title}
        </Text>
        <IconButton icon="x" accessibilityLabel={nb.wizard.close} onPress={() => setCloseOpen(true)} />
      </View>
      <View style={styles.wzmeta}>
        <View style={styles.st}>
          <Text style={text.eyebrow}>{nb.wizard.stepOf(step, LAST)}</Text>
          <Text style={[text.label, styles.stepName]}>{STEP_NAMES[step - 1]}</Text>
        </View>
        {editing ? null : (
          <Pressable accessibilityRole="button" onPress={saveDraft} style={styles.draftbtn}>
            <Icon name="bookmark" size={16} />
            <Text style={[text.metaBold, { fontSize: 13 }]}>{nb.wizard.saveDraft}</Text>
          </Pressable>
        )}
      </View>
      <View style={styles.progWrap}>
        <ProgressBar value={step / LAST} />
      </View>
    </View>
  );

  return (
    <View style={styles.flex}>
      <Screen
        scroll
        spacer="foot"
        scrollRef={scrollRef}
        scrollProps={{ keyboardDismissMode: 'on-drag' }}
        contentStyle={{ paddingTop: insets.top + 160 }}
        footer={
          <StickyFooter>
            <FooterRow>
              {step > 1 ? (
                <Button
                  label=""
                  icon="back"
                  variant="ghost"
                  size="lg"
                  block={false}
                  accessibilityLabel={nb.wizard.prev}
                  onPress={back}
                  style={styles.backBtn}
                />
              ) : null}
              {step < LAST ? (
                <Button
                  label={ret ? nb.wizard.saveAndReview : nb.wizard.next}
                  size="lg"
                  iconRight="arrow"
                  onPress={next}
                  style={styles.flex}
                />
              ) : (
                <ScaleIn style={styles.flex}>
                  <Button label={editing ? nb.wizard.previewChanges : nb.wizard.preview} size="lg" icon="eye" onPress={preview} />
                </ScaleIn>
              )}
            </FooterRow>
          </StickyFooter>
        }
      >
        <SlideIn key={step} direction={dir} style={styles.px}>
          <View ref={contentRef} collapsable={false}>
            {/* live preview: the card naboene will see, from step 2 until the summary */}
            {step >= 2 && step < LAST ? <MiniPreview listing={live} /> : null}
          {step === 1 ? (
            <>
              {/* a new oppdrag never replaces the ones you were writing: they are right here */}
              {otherDrafts.length && !s.cat && !s.title.trim() ? (
                <FadeUp style={[styles.drafts, shadow.card]} testID="wizard-drafts">
                  <Text style={[text.eyebrow, styles.draftsTitle]}>{nb.draft.continueTitle}</Text>
                  {otherDrafts.slice(0, 3).map((d) => (
                    <DraftRow key={d.id} draft={d} onPress={() => router.replace(`/legg-ut?utkast=${d.id}`)} />
                  ))}
                </FadeUp>
              ) : null}
              <Text style={styles.q} accessibilityRole="header">{nb.wizard.s1.q}</Text>
              <Text style={styles.qs}>{nb.wizard.s1.sub}</Text>
              {/* photo first: start with a picture of the job – it comes along to step 3 */}
              <FadeUp style={[styles.photoFirst, shadow.card]}>
                {s.photos.length || uploading ? (
                  <View style={styles.pfRow}>
                    <View style={styles.pfThumbs}>
                      {s.photos.slice(0, 3).map((url, i) => (
                        <Image key={url} source={{ uri: url }} style={[styles.pfThumb, i > 0 && styles.pfOverlap]} />
                      ))}
                      {uploading ? (
                        <View style={[styles.pfThumb, styles.pfBusy, s.photos.length > 0 && styles.pfOverlap]}>
                          <Spinner />
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.flex}>
                      <Text style={text.label}>{nb.wizard.s1.photosAdded(s.photos.length)}</Text>
                      <Text style={text.meta}>{nb.wizard.s1.photosLater}</Text>
                    </View>
                    {s.photos.length < MAX_PHOTOS ? (
                      <Button label={nb.wizard.s1.addMore} icon="plus" variant="ghost" size="sm" block={false} onPress={addPhoto} />
                    ) : null}
                  </View>
                ) : (
                  <>
                    <View style={styles.pfRow}>
                      <View style={styles.pfIc}>
                        <Icon name="camera" size={22} color={colors.limeDeep} />
                      </View>
                      <View style={styles.flex}>
                        <Text style={text.label}>{nb.wizard.s1.photoTitle}</Text>
                        <Text style={text.meta}>{nb.wizard.s1.photoSub}</Text>
                      </View>
                    </View>
                    <View style={styles.pfBtns}>
                      <Button label={nb.wizard.s1.takePhoto} icon="camera" variant="ink" size="sm" block={false} onPress={takePhoto} style={styles.flex} />
                      <Button label={nb.wizard.s1.choosePhotos} icon="image" variant="ghost" size="sm" block={false} onPress={addPhoto} style={styles.flex} />
                    </View>
                  </>
                )}
              </FadeUp>
              {aiEnabled && aiPhotoPath && !aiUsed && !s.title.trim() ? (
                <FadeUp style={[styles.aiCard, shadow.card]}>
                  <View style={styles.pfRow}>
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
                  <Text style={styles.aiPrivacy}>{nb.wizard.s1.aiPrivacy}</Text>
                </FadeUp>
              ) : null}
              <View ref={target('cat')} collapsable={false} />
              <Shake shakeKey={errOn('cat') ? errN : 0} style={[styles.ctgrid, errOn('cat') && styles.ctgridErr]}>
                {CATS.map((c, i) => {
                  const on = s.cat === c;
                  return (
                    <FadeUp key={c} delay={Math.min(i + 1, 10) * 50} style={styles.ctCell}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={categoryLabel(c)}
                        accessibilityState={{ selected: on }}
                        onPress={() => edit(on ? {} : applyCategory(s, c))}
                        style={({ pressed }) => [styles.ct, on && [styles.ctOn, shadow.selected], pressed && styles.ctPressed]}
                      >
                        <CategoryArt category={c} width={58} height={58} radius={19} iconSize={26} />
                        <TileLabel label={categoryLabel(c)} />
                        {on ? (
                          <ScaleIn style={styles.ctCk}>
                            <Icon name="check" size={14} color={colors.lime} />
                          </ScaleIn>
                        ) : null}
                      </Pressable>
                    </FadeUp>
                  );
                })}
                {/* empty cells fill the last row, so its tiles keep the same width as the rest (they stretched, 2026-11-17) */}
                {Array.from({ length: (3 - (CATS.length % 3)) % 3 }, (_, k) => (
                  <View key={`fill-${k}`} style={styles.ctCell} />
                ))}
              </Shake>
              {errorLine}
              <Note style={styles.mt18}>{nb.wizard.s1.note}</Note>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Text style={styles.q} accessibilityRole="header">{nb.wizard.s2.q}</Text>
              <Text style={styles.qs}>{nb.wizard.s2.sub}</Text>
              <Field
                label={nb.wizard.s2.label}
                hint={`${s.title.length}/60`}
                style={styles.mt22}
                help={err ? undefined : nb.wizard.s2.help}
              >
                <View ref={target('title')} collapsable={false} />
                <Shake shakeKey={errOn('title') ? errN : 0}>
                  <Input
                    value={s.title}
                    onChangeText={(v) => edit({ title: v.slice(0, 60) })}
                    maxLength={60}
                    placeholder={nb.wizard.s2.ph}
                    autoComplete="off"
                    accessibilityLabel={nb.wizard.s2.label}
                    error={errOn('title')}
                  />
                </Shake>
                {errOn('title') ? <ErrorText shakeKey={errN}>{err!.message}</ErrorText> : null}
              </Field>
              <View style={styles.mt26}>
                <View style={styles.qlab}>
                  <Icon name="sparkle" size={16} color={colors.limeDeep} />
                  <Text style={text.label}>{nb.wizard.s2.suggest(s.cat ? categoryLabel(s.cat) : nb.wizard.s2.task)}</Text>
                </View>
                <View style={styles.sug}>
                  {form.titles.map((t) => {
                    const on = s.title === t;
                    return (
                      <Pressable
                        key={t}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => edit({ title: t })}
                        style={[styles.sugc, on && styles.sugcOn]}
                      >
                        <Icon name={on ? 'check' : 'plus'} size={14} color={colors.limeDeep} />
                        <Text style={[text.chip, { color: on ? colors.limeDeep : colors.ink }]}>{t}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={[styles.goodCard, shadow.card]}>
                <Text style={text.label}>{nb.wizard.s2.goodTitle}</Text>
                <View style={styles.goodRow}>
                  <View style={[styles.goodIcon, { backgroundColor: colors.okTint }]}>
                    <Icon name="check" size={14} color={colors.ok} />
                  </View>
                  <Text style={[text.body, { fontSize: 14 }]}>{nb.wizard.s2.good}</Text>
                </View>
                <View style={styles.goodRow}>
                  <View style={[styles.goodIcon, { backgroundColor: colors.dangerTint }]}>
                    <Icon name="x" size={14} color={colors.danger} />
                  </View>
                  <Text style={[text.body, { fontSize: 14, color: colors.mute }]}>{nb.wizard.s2.bad}</Text>
                </View>
              </View>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <Text style={styles.q} accessibilityRole="header">{nb.wizard.s3.q}</Text>
              <Text style={styles.qs}>{nb.wizard.s3.sub}</Text>
              <Field label={nb.wizard.s3.label} hint={`${s.desc.length}/600`} style={styles.mt22}>
                <View ref={target('desc')} collapsable={false} />
                <Shake shakeKey={errOn('desc') ? errN : 0}>
                  <Input
                    multiline
                    value={s.desc}
                    onChangeText={(v) => edit({ desc: v.slice(0, 600) })}
                    maxLength={600}
                    placeholder={s.cat ? form.descPh : nb.wizard.s3.ph}
                    accessibilityLabel={nb.wizard.s3.label}
                    error={errOn('desc')}
                  />
                </Shake>
                {errOn('desc') ? <ErrorText shakeKey={errN}>{err!.message}</ErrorText> : null}
              </Field>
              <Text style={[text.eyebrow, styles.eyebrowGap]}>{nb.wizard.s3.quick}</Text>
              <View style={[styles.qcard, shadow.card]}>
                {form.fields.map((f, i) => (
                  <View key={`${s.cat}-${f.key}`}>
                    <View ref={target(`q:${f.key}`)} collapsable={false} />
                    {i > 0 ? <View style={[styles.divider, styles.mb16]} /> : null}
                    <IntakeQuestion
                      field={f}
                      value={s.answers[f.key]}
                      onChange={(a) => setAnswer(f.key, a)}
                      error={err?.field === `q:${f.key}`}
                      shakeKey={errN}
                    />
                  </View>
                ))}
                <View style={styles.divider} />
                <View>
                  <QLabel icon="users">{nb.wizard.s3.helpers}</QLabel>
                  <Stepper
                    minusLabel={nb.wizard.s3.fewerHelpers}
                    plusLabel={nb.wizard.s3.moreHelpers}
                    onMinus={() => edit({ helpers: Math.max(1, s.helpers - 1) })}
                    onPlus={() => edit({ helpers: Math.min(MAX_HELPERS, s.helpers + 1) })}
                    value={
                      <Text style={styles.sv}>
                        {s.helpers}
                        <Text style={styles.svSmall}> {s.helpers === 1 ? nb.wizard.s3.person : nb.wizard.s3.persons}</Text>
                      </Text>
                    }
                  />
                </View>
              </View>
              <View style={[styles.labelRow, styles.mt26]}>
                <Text style={text.label}>{nb.wizard.s3.photos}</Text>
                <Text style={text.hint}>{nb.wizard.s3.photoCount(s.photos.length)}</Text>
              </View>
              <View style={styles.phgrid}>
                {s.photos.map((url, i) => (
                  <ScaleIn key={url} style={styles.phCell}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: photoSel === i }}
                      accessibilityLabel={nb.photoOrder.select(i + 1)}
                      onPress={() => setPhotoSel(photoSel === i ? null : i)}
                      style={[styles.phTap, photoSel === i && styles.phSel]}
                    >
                      <Image source={{ uri: url }} style={styles.ph} accessibilityIgnoresInvertColors />
                    </Pressable>
                    {i === 0 ? (
                      <View style={styles.phcover}>
                        <Text style={[text.pill, { fontSize: 10.5 }]}>{nb.wizard.s3.cover}</Text>
                      </View>
                    ) : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={nb.wizard.s3.removePhoto(i + 1)}
                      onPress={() => {
                        setPhotoSel(null);
                        edit({ photos: s.photos.filter((p) => p !== url) });
                        toast.success(nb.wizard.photoRemoved, { icon: 'trash', bottom: 130 });
                      }}
                      style={styles.phx}
                    >
                      <Icon name="x" size={14} color={colors.white} />
                    </Pressable>
                    {canBlurPhotos ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={nb.blur.open(i + 1)} onPress={() => setBlurFor(url)} style={styles.phblur}>
                        <Icon name="eyeoff" size={13} color={colors.white} />
                        <Text style={styles.phblurText}>{nb.blur.short}</Text>
                      </Pressable>
                    ) : null}
                  </ScaleIn>
                ))}
                {uploading > 0
                  ? Array.from({ length: uploading }).map((_, i) => (
                      <View key={`up${i}`} style={[styles.phCell, styles.phUploading]}>
                        <Spinner />
                      </View>
                    ))
                  : null}
                {s.photos.length + uploading < MAX_PHOTOS ? (
                  <View style={styles.phCell}>
                    <PhotoAddTile onPress={addPhoto} />
                  </View>
                ) : null}
              </View>
              {photoSel !== null ? (
                <PhotoOrderControls
                  photos={s.photos}
                  selected={photoSel}
                  onChange={(photos, sel) => {
                    edit({ photos });
                    setPhotoSel(sel);
                  }}
                />
              ) : s.photos.length > 1 ? (
                <Text style={[text.hint, styles.mt12]}>{nb.photoOrder.hint}</Text>
              ) : null}
              <Note style={styles.mt12}>{nb.wizard.s3.photoNote}</Note>
            </>
          ) : null}

          {step === 4 ? (
            <>
              <Text style={styles.q} accessibilityRole="header">{nb.wizard.s4.q}</Text>
              <Text style={styles.qs}>{nb.wizard.s4.sub}</Text>
              <Button
                label={locating ? nb.oppdrag.locating : nb.oppdrag.useLocation}
                icon={locating ? undefined : 'locate'}
                variant="ink"
                loading={locating}
                onPress={locate}
                style={styles.mt22}
              />
              {located ? (
                <FadeUp style={styles.found}>
                  <ScaleIn style={styles.okCircle}>
                    <Icon name="check" size={14} color={colors.white} />
                  </ScaleIn>
                  <Text style={[text.okChip, { fontSize: 14 }]}>{nb.wizard.s4.found(located)}</Text>
                </FadeUp>
              ) : null}
              <Field label={nb.wizard.s4.kommune} style={styles.mt20}>
                <SelectBox
                  value={s.kommune}
                  placeholder={nb.oppdrag.pickKommune}
                  icon="building"
                  onPress={() => setKSheet(true)}
                  accessibilityLabel={nb.wizard.s4.pickKommuneA11y(s.kommune)}
                />
              </Field>
              <Field label={nb.wizard.s4.area} style={styles.mt16}>
                <View ref={target('area')} collapsable={false} />
                {/* the nabolag MinNabo has in this kommune (database), «Hele kommunen» = the kommune itself */}
                <Shake shakeKey={errOn('area') ? errN : 0}>
                  <AreaSearch
                    kommune={s.kommune}
                    value={!s.area ? '' : s.area === s.kommune ? WHOLE_KOMMUNE : s.area}
                    onChange={(a) => edit({ area: a === WHOLE_KOMMUNE ? s.kommune : a })}
                    error={errOn('area')}
                  />
                </Shake>
                {errOn('area') ? <ErrorText shakeKey={errN}>{err!.message}</ErrorText> : null}
              </Field>
              <View style={styles.mt22}>
                <View style={styles.mapc} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <AreaMap municipality={s.kommune} height={156} breathing>
                    <View style={[styles.mapLbl, shadow.card]}>
                      <Icon name="pin" size={14} color={colors.limeDeep} />
                      <Text style={text.metaBold}>{`${placeLine(s) || '…'} · ${nb.wizard.s4.approx}` /* no stand-in «Område,» before an area is picked (2026-11-18) */}</Text>
                    </View>
                  </AreaMap>
                </View>
              </View>
              <View style={[styles.lockCard, shadow.card]}>
                <View style={styles.lockIcon}>
                  <Icon name="lock" size={16} color={colors.lime} />
                </View>
                <Text style={[text.explain, styles.flex]}>
                  <Text style={{ fontFamily: text.label.fontFamily, color: colors.ink }}>{nb.wizard.s4.onlyApprox}</Text>{' '}
                  {nb.wizard.s4.onlyApproxBody}
                </Text>
              </View>
            </>
          ) : null}

          {step === 5 ? (
            <>
              <Text style={styles.q} accessibilityRole="header">{nb.wizard.s5.q}</Text>
              <Text style={styles.qs}>{s.urgent ? nb.wizard.s5.urgentHelp : nb.wizard.s5.help[s.whenMode]}</Text>
              <View style={[styles.qcard, styles.mt20, shadow.card, s.urgent && styles.urgentOn]}>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityLabel={nb.wizard.s5.urgent}
                  accessibilityHint={otherUrgent ? nb.wizard.s5.urgentTaken(otherUrgent.title) : nb.wizard.s5.urgentSub}
                  accessibilityState={{ checked: s.urgent, disabled: !!otherUrgent && !s.urgent }}
                  disabled={!!otherUrgent && !s.urgent}
                  onPress={() => edit(s.urgent ? { urgent: false } : applyUrgency(urgencyOf(s), days))}
                  style={styles.urgentRow}
                >
                  <View style={[styles.urgentIcon, s.urgent && styles.urgentIconOn]}>
                    <Icon name="zap" size={18} color={s.urgent ? colors.white : colors.warn} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={text.label}>{nb.wizard.s5.urgent}</Text>
                    <Text style={text.meta}>{otherUrgent && !s.urgent ? nb.wizard.s5.urgentTaken(otherUrgent.title) : nb.wizard.s5.urgentSub}</Text>
                  </View>
                  <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                    <Toggle value={s.urgent} disabled={!!otherUrgent && !s.urgent} onValueChange={() => undefined} accessibilityLabel={nb.wizard.s5.urgent} />
                  </View>
                </Pressable>
                {s.urgent ? (
                  <FadeUp style={styles.urgentBody}>
                    <QLabel icon="clock">{nb.wizard.s5.urgentHow}</QLabel>
                    <View style={styles.qchips}>
                      {URGENCIES.map((u) => (
                        <Chip
                          key={u}
                          label={nb.wizard.s5.urgency[u]}
                          tone="lime"
                          selected={urgencyOf(s) === u}
                          onPress={() => edit(applyUrgency(u, days))}
                        />
                      ))}
                    </View>
                    <Note>{nb.wizard.s5.urgentNote}</Note>
                  </FadeUp>
                ) : null}
              </View>
              {s.urgent ? null : (
              <>
              <Segmented
                style={styles.mt20}
                value={s.whenMode}
                onChange={(m) => {
                  if (m === s.whenMode) return;
                  const sel = [...s.days].sort();
                  const keep = sel.length ? (m === 'innen' ? sel[sel.length - 1] : sel[0]) : days[Math.min(9, days.length - 1)].iso;
                  edit({ whenMode: m, days: m === 'flex' ? s.days : [keep] });
                }}
                options={[
                  { value: 'fast', label: nb.wizard.s5.fast },
                  { value: 'flex', label: nb.wizard.s5.flex },
                  { value: 'innen', label: nb.wizard.s5.innen },
                ]}
              />
              <View ref={target('days')} collapsable={false} />
              <Shake shakeKey={errOn('days') ? errN : 0}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.dstrip}
                  style={styles.dstripWrap}
                  accessibilityLabel={nb.wizard.s5.pickDays}
                >
                  {days.map((d) => {
                    const on = s.days.includes(d.iso);
                    return (
                      <Pressable
                        key={d.iso}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={`${d.wd} ${d.d}. ${d.mo}`}
                        onPress={() =>
                          edit({
                            days: s.whenMode === 'flex' ? (on ? s.days.filter((x) => x !== d.iso) : [...s.days, d.iso]) : [d.iso],
                            keepWhen: undefined,
                          })
                        }
                        style={[
                          styles.dchip,
                          d.nextWeek && styles.dchipWeek,
                          errOn('days') && styles.dchipErr,
                          on && [styles.dchipOn, shadow.btnInk],
                        ]}
                      >
                        {d.weekTag ? (
                          <View style={styles.wtag}>
                            <Text style={styles.wtagText}>{d.weekTag}</Text>
                          </View>
                        ) : null}
                        <Text style={[styles.wd, on && styles.onDim]}>{d.wd}</Text>
                        <Text style={[styles.dn, on && { color: colors.white }]}>{d.d}</Text>
                        <Text style={[styles.mo, on && styles.onDim]}>{d.mo}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </Shake>
              </>
              )}
              {errOn('days') ? <ErrorText shakeKey={errN}>{err!.message}</ErrorText> : null}
              {when ? (
                <ScaleIn key={s.urgent ? 'u' : 'n'} style={[styles.sumpill, shadow.card]}>
                  <Icon name={s.urgent ? 'zap' : 'cal'} size={16} color={s.urgent ? colors.warn : colors.limeDeep} />
                  <Text style={text.label}>{when}</Text>
                </ScaleIn>
              ) : null}
              <View style={[styles.labelRow, styles.mt26]}>
                <Text style={text.label}>{nb.wizard.s5.tod}</Text>
                <Text style={text.hint}>{nb.wizard.s5.todHint}</Text>
              </View>
              <View style={styles.tod}>
                {TIMES_OF_DAY.map((t) => {
                  const on = s.tod.includes(t.label);
                  return (
                    <Pressable
                      key={t.label}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => edit({ tod: on ? s.tod.filter((x) => x !== t.label) : [...s.tod, t.label] })}
                      style={[styles.todb, on && styles.todbOn]}
                    >
                      <View style={[styles.ti2, on && { backgroundColor: colors.lime }]}>
                        <Icon name={t.icon} size={18} color={colors.ink} />
                      </View>
                      {/* takes the room that is left and shrinks the label: with large text «Ettermiddag» ran past the tile (2026-11-18) */}
                      <View style={styles.todText}>
                        <Text style={text.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                          {t.label}
                        </Text>
                        <Text style={text.small}>{t.sub}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <View style={[styles.labelRow, styles.mt26]}>
                <Text style={text.label}>{nb.wizard.s5.howLong}</Text>
                <Text style={text.hint}>{nb.wizard.s5.estimate}</Text>
              </View>
              <Stepper
                card
                minusLabel={nb.wizard.s5.shorter}
                plusLabel={nb.wizard.s5.longer}
                onMinus={() => edit({ hours: Math.max(1, s.hours - 1) })}
                onPlus={() => edit({ hours: Math.min(12, s.hours + 1) })}
                value={<Text style={styles.sv}>{hoursLabel(s.hours)}</Text>}
              />
              <Note style={styles.mt12}>{nb.wizard.s5.note}</Note>
              <View style={[styles.labelRow, styles.mt26]}>
                <Text style={text.label}>{nb.wizard.s5.repeat}</Text>
                <Text style={text.hint}>{nb.wizard.s5.repeatHint}</Text>
              </View>
              <View style={styles.repeatRow} accessibilityRole="radiogroup" accessibilityLabel={nb.wizard.s5.repeat}>
                {(['ONCE', 'WEEKLY', 'BIWEEKLY', 'MONTHLY'] as const).map((r) => (
                  <Chip
                    key={r}
                    label={nb.wizard.s5.repeatOptions[r]}
                    size="sm"
                    selected={(s.repeat ?? 'ONCE') === r}
                    onPress={() => edit({ repeat: r === 'ONCE' ? undefined : r })}
                  />
                ))}
              </View>
              {s.repeat ? (
                <FadeUp>
                  <Note icon="repeat" style={styles.mt12}>
                    {nb.wizard.s5.repeatNote}
                  </Note>
                </FadeUp>
              ) : null}
            </>
          ) : null}

          {step === 6 ? (
            <>
              <Text style={styles.q} accessibilityRole="header">{nb.wizard.s6.q}</Text>
              <Text style={styles.qs}>{nb.wizard.s6.sub}</Text>
              <Segmented
                style={styles.mt20}
                value={s.priceMode}
                onChange={(m) => edit({ priceMode: m })}
                options={[
                  { value: 'budget', label: nb.wizard.s6.budget },
                  { value: 'hourly', label: nb.wizard.s6.hourly },
                  { value: 'offer', label: nb.wizard.s6.offers },
                ]}
              />
              {s.priceMode === 'hourly' ? (
                <FadeUp style={styles.mt20}>
                  <Field label={nb.wizard.s6.hourlyLabel} hint={nb.wizard.s6.budgetHint}>
                    <View ref={target('amount')} collapsable={false} />
                    <Shake shakeKey={errOn('amount') ? errN : 0}>
                      <AmountInput
                        value={s.amount}
                        onChangeText={(v) => edit({ amount: v })}
                        placeholder="0"
                        error={errOn('amount')}
                        accessibilityLabel={nb.wizard.s6.hourlyLabel}
                      />
                    </Shake>
                    {errOn('amount') ? <ErrorText shakeKey={errN}>{err!.message}</ErrorText> : null}
                    {amt > 0 ? <Note icon="clock">{nb.wizard.s6.hourlyEstimate(hourlyTotal(amt, s.hours))}</Note> : null}
                    <View style={styles.qchips}>
                      {QUICK_HOURLY.map((v) => (
                        <Chip key={v} label={`${fmtKr(v)} / t`} size="sm" tone="lime" selected={amt === v} onPress={() => edit({ amount: String(v) })} />
                      ))}
                    </View>
                  </Field>
                </FadeUp>
              ) : s.priceMode === 'budget' ? (
                <FadeUp style={styles.mt20}>
                  <Field label={nb.wizard.s6.budgetLabel} hint={nb.wizard.s6.budgetHint}>
                    <View ref={target('amount')} collapsable={false} />
                    <Shake shakeKey={errOn('amount') ? errN : 0}>
                      <AmountInput
                        value={s.amount}
                        onChangeText={(v) => edit({ amount: v })}
                        placeholder="0"
                        error={errOn('amount')}
                        accessibilityLabel={nb.wizard.s6.budgetLabel}
                      />
                    </Shake>
                    {errOn('amount') ? <ErrorText shakeKey={errN}>{err!.message}</ErrorText> : null}
                    {s.cat ? (
                      <PriceRangeHint
                        low={guidance ? guidance.low : form.price[0]}
                        high={guidance ? guidance.high : form.price[1]}
                        amount={amt}
                        fromArea={!!guidance}
                      />
                    ) : null}
                    <View style={styles.qchips}>
                      {QUICK_AMOUNTS.map((v) => (
                        <Chip key={v} label={fmtKr(v)} size="sm" tone="lime" selected={amt === v} onPress={() => edit({ amount: String(v) })} />
                      ))}
                    </View>
                  </Field>
                </FadeUp>
              ) : (
                <FadeUp style={styles.offerBlock}>
                  <View style={styles.offerInfo}>
                    <View style={styles.offerIcon}>
                      <Icon name="tag" size={18} color={colors.lime} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={[text.rowTitle, { fontFamily: text.label.fontFamily }]}>{nb.wizard.s6.showsWant}</Text>
                      <Text style={[text.meta, { color: colors.ink2 }]}>{nb.wizard.s6.showsWantBody}</Text>
                    </View>
                  </View>
                  <Field label={nb.wizard.s6.guess} hint={nb.wizard.s6.guessHint} help={nb.wizard.s6.guessHelp}>
                    <AmountInput value={s.amount} onChangeText={(v) => edit({ amount: v })} placeholder="0" accessibilityLabel={nb.wizard.s6.guess} />
                  </Field>
                </FadeUp>
              )}
              <View style={styles.priceNotes}>
                {s.cat && s.priceMode === 'offer' ? (
                  <Note icon="chart">
                    {/* real numbers from earlier tilbud when there are enough; otherwise the fixed range */}
                    {guidance
                      ? nb.wizard.s6.usualArea(categoryLabel(s.cat).toLowerCase(), formatAmount(String(guidance.low)), formatAmount(String(guidance.high)))
                      : nb.wizard.s6.usual(categoryLabel(s.cat).toLowerCase(), formatAmount(String(form.price[0])), formatAmount(String(form.price[1])))}
                  </Note>
                ) : null}
                <Note icon="tag">
                  <Text style={{ fontFamily: text.label.fontFamily, color: colors.ink2 }}>{nb.wizard.s6.guiding}</Text>
                </Note>
                <Note>{nb.wizard.s6.payment}</Note>
              </View>
            </>
          ) : null}

          {step === 7 ? (
            <>
              <Text style={styles.q} accessibilityRole="header">{nb.wizard.s7.q}</Text>
              <Text style={styles.qs}>{nb.wizard.s7.sub}</Text>
              <ListGroup style={styles.mt20}>
                {EQUIPMENT.filter((e) => form.equipment.includes(e.id)).map((e) => (
                  <ListRow
                    key={e.id}
                    icon={e.icon}
                    iconColor={colors.limeDeep}
                    title={e.label}
                    subtitle={e.sub}
                    chevron={false}
                    accessibilityLabel={e.label}
                    onPress={() => edit({ eq: { ...s.eq, [e.id]: !s.eq[e.id] } })}
                    right={
                      <Toggle
                        value={s.eq[e.id]}
                        onValueChange={(v) => edit({ eq: { ...s.eq, [e.id]: v } })}
                        accessibilityLabel={e.label}
                      />
                    }
                  />
                ))}
              </ListGroup>
              <Field
                label={nb.wizard.s7.other}
                hint={`${s.practical.length}/300`}
                help={nb.wizard.s7.otherHelp}
                style={styles.mt22}
              >
                <Input
                  multiline
                  value={s.practical}
                  onChangeText={(v) => edit({ practical: v.slice(0, 300) })}
                  maxLength={300}
                  placeholder={nb.wizard.s7.otherPh}
                  accessibilityLabel={nb.wizard.s7.other}
                />
              </Field>
            </>
          ) : null}

          {step === LAST ? (
            <>
              <Text style={styles.q} accessibilityRole="header">{nb.wizard.s9.q}</Text>
              <Text style={styles.qs}>{nb.wizard.s9.sub}</Text>
              <ListingCard
                style={styles.mt20}
                title={s.title.trim() || nb.wizard.s9.untitled}
                category={s.cat ?? 'annet'}
                photoUri={s.photos[0]}
                place={placeLine(s)}
                priceLabel={s.priceMode === 'budget' ? nb.card.budget : s.priceMode === 'hourly' ? nb.card.hourly : ''}
                priceValue={s.priceMode === 'budget' ? fmtKr(amt) : s.priceMode === 'hourly' ? `${fmtKr(amt)} / t` : nb.card.wantsOffers}
              />
              {!editId && !s.urgent && followed.length ? (
                <View style={styles.firstRow}>
                  <View style={styles.firstIcon}>
                    <Icon name="star" size={18} color={colors.limeDeep} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={[text.rowTitle, { fontFamily: text.label.fontFamily }]}>{nb.firstRefusal.title}</Text>
                    <Text style={text.meta}>{nb.firstRefusal.sub(followed.length)}</Text>
                  </View>
                  <Toggle value={!!s.firstToFollowed} onValueChange={(v) => edit({ firstToFollowed: v })} accessibilityLabel={nb.firstRefusal.title} />
                </View>
              ) : null}
              {s.cat && SHARED_STREET_CATEGORIES.includes(s.cat) && !editId ? (
                <View style={styles.firstRow}>
                  <View style={styles.firstIcon}>
                    <Icon name="users" size={18} color={colors.limeDeep} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={[text.rowTitle, { fontFamily: text.label.fontFamily }]}>{nb.felles.shared.toggle}</Text>
                    <Text style={text.meta}>{nb.felles.shared.toggleSub}</Text>
                  </View>
                  <Toggle value={!!s.sharedStreet} onValueChange={(v) => edit({ sharedStreet: v })} accessibilityLabel={nb.felles.shared.toggle} />
                </View>
              ) : null}
              <View style={styles.sgroups}>
                <SumGroup icon="clip" title={nb.wizard.s9.groups.oppdrag} rows={sum.oppdrag} onEdit={(n) => go(n, 'back', true)} />
                <SumGroup icon="pin" title={nb.wizard.s9.groups.sted} rows={sum.stedTid} onEdit={(n) => go(n, 'back', true)} />
                <SumGroup icon="tag" title={nb.wizard.s9.groups.pris} rows={sum.prisPraktisk} onEdit={(n) => go(n, 'back', true)} />
              </View>
              <Note style={styles.mt16}>{nb.wizard.s9.note}</Note>
            </>
          ) : null}
          </View>
        </SlideIn>
      </Screen>

      {header}

      {userId ? (
        <PhotoBlurEditor
          key={blurFor ?? 'none'}
          uri={blurFor}
          folder={userId}
          onClose={() => setBlurFor(null)}
          onSaved={(url) => {
            edit({ photos: s.photos.map((p) => (p === blurFor ? url : p)) });
            setBlurFor(null);
            toast.success(nb.blur.saved, { icon: 'check', bottom: 130 });
          }}
        />
      ) : null}

      <Sheet visible={kSheet} onClose={() => setKSheet(false)} title={nb.wizard.s4.pickKommune} titleSize="h2" scroll>
        <View style={styles.klist}>
          {kommuneList.map((k) => (
            <OptionCard
              key={k}
              selected={s.kommune === k}
              accessibilityLabel={k}
              onPress={() => {
                edit({ kommune: k, area: k === s.kommune ? s.area : '' });
                setLocated(null);
                setKSheet(false);
              }}
              style={styles.kopt}
            >
              <Radio selected={s.kommune === k} />
              <Text style={[text.optionName, styles.flex, { fontSize: 15 }]}>{k}</Text>
              <Text style={text.meta}>{nb.setup.region}</Text>
            </OptionCard>
          ))}
        </View>
        <Note style={styles.mt16}>{nb.wizard.s4.onlyInnlandet}</Note>
      </Sheet>

      <Dialog
        visible={closeOpen}
        onClose={() => setCloseOpen(false)}
        icon={editing ? 'edit' : 'bookmark'}
        tone={editing ? 'neutral' : 'ok'}
        title={editing ? nb.wizard.editCloseTitle : nb.wizard.closeTitle}
        body={editing ? nb.wizard.editCloseBody : nb.wizard.closeBody}
        actions={
          editing ? (
            <>
              <Button label={nb.wizard.keepEditing} variant="ink" onPress={() => setCloseOpen(false)} />
              <Button
                label={nb.wizard.discardChanges}
                variant="dangerGhost"
                onPress={() => {
                  setCloseOpen(false);
                  if (router.canGoBack()) router.back();
                  else router.replace('/mine');
                }}
              />
            </>
          ) : (
          <>
            <Button
              label={nb.wizard.saveAndClose}
              variant="ink"
              onPress={async () => {
                await wizardDraft.save(s, step, draftId);
                setCloseOpen(false);
                if (router.canGoBack()) router.back();
                else router.replace('/');
              }}
            />
            <Button label={nb.wizard.keepEditing} variant="ghost" onPress={() => setCloseOpen(false)} />
            <Pressable
              accessibilityRole="button"
              style={styles.discard}
              onPress={async () => {
                discarded.current = true;
                await wizardDraft.clear(draftId);
                setCloseOpen(false);
                if (router.canGoBack()) router.back();
                else router.replace('/');
              }}
            >
              <Text style={[text.bodySemi, { color: colors.danger, textDecorationLine: 'underline' }]}>{nb.wizard.discard}</Text>
            </Pressable>
          </>
          )
        }
      />
    </View>
  );
}

/** One category question: chips (single/multi), a stepper, Ja/Nei or a short text. */
function IntakeQuestion({
  field: f,
  value,
  onChange,
  error,
  shakeKey,
}: {
  field: IntakeField;
  value: Answer | undefined;
  onChange: (a: Answer) => void;
  error: boolean;
  shakeKey: number;
}) {
  const icon = f.icon ?? 'info';
  if (f.kind === 'choice') {
    const sel = Array.isArray(value) ? value : typeof value === 'string' && value ? [value] : [];
    return (
      <Shake shakeKey={error ? shakeKey : 0}>
        <QLabel icon={icon}>{f.multi ? `${f.label} ${nb.wizard.s3.pickMany}` : f.label}</QLabel>
        <View style={styles.optrow} accessibilityRole={f.multi ? undefined : 'radiogroup'}>
          {f.options.map((o) => {
            const on = sel.includes(o);
            return (
              <Pressable
                key={o}
                accessibilityRole={f.multi ? 'checkbox' : 'radio'}
                accessibilityState={f.multi ? { checked: on } : { selected: on }}
                onPress={() => onChange(f.multi ? (on ? sel.filter((x) => x !== o) : [...sel, o]) : on ? '' : o)}
                style={[styles.ochip, on && styles.ochipOn, error && !on && styles.ochipErr]}
              >
                {f.multi && on ? <Icon name="check" size={13} color={colors.okText} /> : null}
                <Text style={[text.segment, { color: on ? colors.okText : colors.ink2 }]}>{o}</Text>
              </Pressable>
            );
          })}
        </View>
        {error ? <ErrorText shakeKey={shakeKey}>{nb.wizard.s3.answerThis}</ErrorText> : null}
      </Shake>
    );
  }
  if (f.kind === 'number') {
    const n = typeof value === 'number' ? value : f.def;
    return (
      <View>
        <QLabel icon={icon}>{f.label}</QLabel>
        <Stepper
          minusLabel={`${nb.wizard.s3.less}: ${f.label}`}
          plusLabel={`${nb.wizard.s3.more}: ${f.label}`}
          onMinus={() => onChange(Math.max(f.min, n - f.step))}
          onPlus={() => onChange(Math.min(f.max, n + f.step))}
          value={
            <Text style={styles.sv}>
              {isApprox(f) ? 'ca. ' : ''}
              {n}
              <Text style={styles.svSmall}> {f.unit}</Text>
            </Text>
          }
        />
      </View>
    );
  }
  if (f.kind === 'yesno') {
    return (
      <View>
        <QLabel icon={icon}>{f.label}</QLabel>
        <Segmented
          value={value === 'Nei' ? 'Nei' : 'Ja'}
          onChange={(v) => onChange(v)}
          accessibilityLabel={f.label}
          options={[
            { value: 'Ja', label: 'Ja' },
            { value: 'Nei', label: 'Nei' },
          ]}
        />
      </View>
    );
  }
  return (
    <View>
      <QLabel icon={icon}>{`${f.label} ${nb.wizard.s3.optional}`}</QLabel>
      <Input
        value={typeof value === 'string' ? value : ''}
        onChangeText={(v) => onChange(v.slice(0, f.max ?? 80))}
        placeholder={f.placeholder}
        maxLength={f.max ?? 80}
        accessibilityLabel={f.label}
      />
    </View>
  );
}

function QLabel({ icon, children }: { icon: IconKey; children: string }) {
  return (
    <View style={styles.qlab}>
      <View style={styles.qIcon}>
        <Icon name={icon} size={14} color={colors.limeDeep} />
      </View>
      <Text style={text.label}>{children}</Text>
    </View>
  );
}

function SumGroup({
  icon,
  title,
  rows,
  onEdit,
}: {
  icon: IconKey;
  title: string;
  rows: { k: string; v: string; step: number }[];
  onEdit: (step: number) => void;
}) {
  return (
    <View style={[styles.sgroup, shadow.card]}>
      <View style={styles.gh}>
        <Icon name={icon} size={14} color={colors.mute} />
        <Text style={text.eyebrow}>{title}</Text>
      </View>
      {rows.map((r) => (
        <View key={r.k} style={styles.srow}>
          <View style={styles.sv2}>
            <Text style={[text.small, { fontSize: 12.5 }]}>{r.k}</Text>
            <Text style={[text.bodySemi, { fontSize: 14.5, lineHeight: 19.6 }]}>{r.v}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Endre ${r.k}`} onPress={() => onEdit(r.step)} style={styles.editBtn}>
            <Text style={[text.link, { fontSize: 13.5 }]}>{nb.common.change}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/** 7 px lime progress bar that animates its width. */
function ProgressBar({ value }: { value: number }) {
  const w = useSharedValue(value);
  useEffect(() => {
    w.set(withTiming(value, { duration: 500, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }));
  }, [value, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={styles.prog} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 1, now: value }}>
      <Animated.View style={[styles.progFill, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  drafts: { borderRadius: radius.card, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 18, borderWidth: 1.5, borderColor: colors.limeTint },
  draftsTitle: { color: colors.limeDeep, marginTop: 4, marginBottom: 2 },
  repeatRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  px: { paddingHorizontal: screenPadding },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mt20: { marginTop: 20 },
  mt22: { marginTop: 22 },
  mt26: { marginTop: 26 },
  wzh: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 20, borderBottomWidth: 1, borderBottomColor: colors.navHairline, overflow: 'hidden' },
  wzhBg: { backgroundColor: colors.wizardHeaderBg },
  subbar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 2 },
  wzmeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: screenPadding, paddingBottom: 8 },
  st: { gap: 4, minWidth: 0 },
  stepName: { fontSize: 15.5, lineHeight: 17 },
  draftbtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  progWrap: { marginHorizontal: screenPadding, marginBottom: 14 },
  prog: { height: 7, borderRadius: 4, backgroundColor: colors.progressTrack, overflow: 'hidden' },
  progFill: { height: '100%', borderRadius: 4, backgroundColor: colors.lime },
  backBtn: { width: 58, paddingHorizontal: 0 },
  q: { fontFamily: text.h1.fontFamily, fontSize: 27, lineHeight: 29, letterSpacing: -0.81, color: colors.ink },
  qs: { ...text.body, lineHeight: 21.75, color: colors.ink2, marginTop: 8 },
  photoFirst: { marginTop: 18, borderRadius: radius.card, backgroundColor: colors.white, padding: 14, gap: 12 },
  pfRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pfIc: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.limeTint, alignItems: 'center', justifyContent: 'center' },
  aiCard: { marginTop: 12, borderRadius: radius.card, backgroundColor: colors.limeTint, padding: 14, gap: 12 },
  aiIc: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  aiPrivacy: { ...text.meta, fontSize: 12, color: colors.ink2 },
  pfBtns: { flexDirection: 'row', gap: 8 },
  pfThumbs: { flexDirection: 'row' },
  pfThumb: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: colors.white },
  pfOverlap: { marginLeft: -14 },
  pfBusy: { backgroundColor: colors.neutralPill, alignItems: 'center', justifyContent: 'center' },
  ctgrid: { marginTop: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 10, borderRadius: 24 },
  ctgridErr: { ...shadow.errorOutline, padding: 6, margin: -6, marginTop: 14 },
  ctCell: { width: '30%', flexGrow: 1 },
  ct: {
    borderRadius: radius.card,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    gap: 9,
    paddingTop: 14,
    paddingHorizontal: 6,
    paddingBottom: 12,
  },
  ctOn: { borderColor: colors.ink, backgroundColor: colors.consentOnBg },
  ctPressed: { transform: [{ scale: 0.95 }] },
  ctL: { ...text.label, fontSize: 12.5, lineHeight: 15, textAlign: 'center', minHeight: 30, textAlignVertical: 'center' },
  ctLSmall: { fontSize: 11, lineHeight: 14 },
  ctCk: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qlab: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  qIcon: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.limeTint, alignItems: 'center', justifyContent: 'center' },
  sug: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sugc: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.suggestBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sugcOn: { backgroundColor: colors.limeTint, borderStyle: 'solid', borderColor: colors.chipLimeBorder },
  goodCard: { marginTop: 24, padding: 18, gap: 12, borderRadius: radius.card, backgroundColor: colors.white },
  goodRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  goodIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  eyebrowGap: { marginTop: 26, marginBottom: 12 },
  qcard: { backgroundColor: colors.white, borderRadius: radius.card, padding: 16, gap: 16 },
  optrow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ochip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 42,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1.5,
    borderColor: colors.line,
    justifyContent: 'center',
  },
  ochipOn: { backgroundColor: colors.limeTint, borderColor: colors.lime2 },
  ochipErr: { borderColor: colors.dateErrBorder },
  mb16: { marginBottom: 16 },
  urgentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  urgentOn: { borderWidth: 1.5, borderColor: colors.warn },
  urgentIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.warnTint, alignItems: 'center', justifyContent: 'center' },
  urgentIconOn: { backgroundColor: colors.warn },
  urgentBody: { gap: 12 },
  phUploading: { borderRadius: radius.thumb, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, backgroundColor: colors.line },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface2, borderRadius: 18, padding: 6 },
  stepperCard: { backgroundColor: colors.white },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.stepBtn,
  },
  sv: { fontFamily: text.h3.fontFamily, fontSize: 20, lineHeight: 22, letterSpacing: -0.4, textAlign: 'center', color: colors.ink },
  svSmall: { fontFamily: text.bodySemi.fontFamily, fontSize: 13, color: colors.mute },
  // wraps: with large text a long hint ran off the screen («F.eks. snømåking eller…», 2026-11-18)
  labelRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 2, justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 },
  phgrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  phCell: { width: '31%', aspectRatio: 1 },
  phTap: { width: '100%', height: '100%', borderRadius: 18 },
  phSel: { borderWidth: 3, borderColor: colors.ink },
  ph: { width: '100%', height: '100%', borderRadius: 18 },
  phcover: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    height: 22,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    justifyContent: 'center',
  },
  phblur: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.scrim,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  phblurText: { fontFamily: text.label.fontFamily, fontSize: 11, color: colors.white },
  firstRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  firstIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.limeTint, alignItems: 'center', justifyContent: 'center' },
  phx: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.photoClose,
    alignItems: 'center',
    justifyContent: 'center',
  },
  found: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.okTint,
  },
  okCircle: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.ok, alignItems: 'center', justifyContent: 'center' },
  qchips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  mapc: { borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  mapLbl: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.locButtonBg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lockCard: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  lockIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  dstripWrap: { marginHorizontal: -screenPadding },
  dstrip: { gap: 8, paddingTop: 14, paddingHorizontal: screenPadding, paddingBottom: 8 },
  dchip: {
    width: 60,
    height: 80,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  dchipWeek: { backgroundColor: colors.consentOnBg },
  dchipErr: { borderColor: colors.dateErrBorder },
  dchipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  wd: { fontFamily: text.label.fontFamily, fontSize: 11.5, lineHeight: 11.5, color: colors.mute, textTransform: 'uppercase', letterSpacing: 0.46 },
  dn: { fontFamily: text.h3.fontFamily, fontSize: 23, lineHeight: 23, letterSpacing: -0.46, color: colors.ink },
  mo: { fontFamily: text.bodySemi.fontFamily, fontSize: 11, lineHeight: 11, color: colors.faint },
  onDim: { color: colors.onInk72 },
  wtag: {
    position: 'absolute',
    top: -10,
    left: '50%',
    marginLeft: -24,
    width: 48,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wtagText: { fontFamily: text.count.fontFamily, fontSize: 9.5, lineHeight: 18, color: colors.ink, letterSpacing: 0.38 },
  sumpill: {
    marginTop: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  tod: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  todText: { flex: 1, minWidth: 0 },
  todb: {
    width: '48.5%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  todbOn: { borderColor: colors.lime2, backgroundColor: colors.todOnBg },
  ti2: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  offerBlock: { marginTop: 20, gap: 16 },
  offerInfo: {
    flexDirection: 'row',
    gap: 14,
    padding: 16,
    borderRadius: radius.card,
    backgroundColor: colors.limeTint,
    borderWidth: 1,
    borderColor: colors.offerInfoBorder,
  },
  offerIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  priceNotes: {
    marginTop: 22,
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  sgroups: { gap: 12, marginTop: 16 },
  sgroup: { backgroundColor: colors.white, borderRadius: radius.card, paddingVertical: 4, paddingHorizontal: 16 },
  gh: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, paddingBottom: 6 },
  srow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line2 },
  sv2: { flex: 1, minWidth: 0, gap: 3 },
  editBtn: { minHeight: 44, paddingHorizontal: 4, justifyContent: 'center' },
  klist: { gap: 8 },
  kopt: { paddingVertical: 13, paddingHorizontal: 14 },
  discard: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
});

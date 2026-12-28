/**
 * Legg ut oppdrag (design/2027/screens/LeggUt.dc.html): six steps – Kategori, Beskriv, Når, Hvor, Pris,
 * Se over – with a live preview of the card on steps 1–5 and «Publiser» on the last step.
 *
 * Kept from the 8-step wizard: drafts that save themselves, several drafts, «Legg ut igjen» (?kopier=),
 * editing a published oppdrag (?rediger=), ?kategori= and ?tittel= from Sesongsjekk, «Skriv oppdraget
 * fra bildet» (0101), blurring parts of a photo, «Det haster» one at a time (0071), faste hjelpere først
 * (0086), «Del hjelperen med gata», senior mode on the card (0110), max distance from the website.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { useSession } from '@/auth/session';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useActiveCategories } from '@/hooks/useCategories';
import { useAppSettings, useDraftFromPhoto, useFollowedProfileIds, useListing, useListingEditData, useMyListings, usePriceGuidance } from '@/api/queries';
import { categoryArtId, categoryLabel, slugForArtId } from '@/domain/categories';
import { SHARED_STREET_CATEGORIES } from '@/domain/community';
import { isOpenListing } from '@/domain/editing';
import { seasonalCategories } from '@/domain/seasonal';
import { isUrgent } from '@/domain/urgent';
import { PhotoBlurEditor, canBlurPhotos } from '@/components/PhotoBlurEditor';
import { serverMessage } from '@/lib/errors';
import { detectKommune, locationErrorText } from '@/lib/geo';
import { haptics } from '@/lib/haptics';
import { ERROR_SCROLL_MARGIN, scrollIntoView } from '@/lib/scrollIntoView';
import { seniorMode } from '@/lib/seniorMode';
import { toast } from '@/lib/toast';
import { pickAndUpload, pickAndUploadMany } from '@/lib/uploads';
import { colors, safeTopExtra, screenPadding, shadow, text, type CategoryId } from '@/theme/theme';
import { Button, FadeUp, Icon, IconButton, Screen, Sheet, StickyFooter } from '@/components/ui';
import { MiniPreview } from './MiniPreview';
import { usePublishListing } from './usePublishListing';
import { FORMS } from './wizardConfig';
import {
  WIZARD_STEPS,
  applyCategory,
  buildListing,
  draftHasContent,
  draftStep,
  emptyWizard,
  extrasFor,
  firstInvalid,
  isWizardState,
  newDraftId,
  upcomingDays,
  validateStep,
  wizardDraft,
  wizardFromListing,
  type PriceMode,
  type SavedDraft,
  type WizardError,
  type WizardState,
} from './wizardModel';
import { WHEN_DAYS, priceCfg, priceKnown, priceShow, whenParts } from './wizard27';
import { StepCategory, StepDescribe, StepWhen } from './WizardSteps';
import { StepPrice, StepReview, StepWhere } from './WizardSteps2';
import type { StepCtx } from './wizardParts';

const t = nb.lu27.wiz;
const MAX_PHOTOS = 6;
/** Autosave the draft this long after the last change. */
const AUTOSAVE_MS = 600;
/** A tapped category shows its tick for a moment before step 2 slides in (`pickCat` in the design). */
const AUTO_ADVANCE_MS = 460;

export function LeggUtWizard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { userId } = useSession();
  const me = useCurrentUser();
  const active = useActiveCategories();
  const params = useLocalSearchParams<{ rediger?: string; tilbake?: string; kopier?: string; kategori?: string; utkast?: string; tittel?: string }>();
  // which saved draft this is: the one opened from «Fortsett», or a new one
  const [draftId] = useState(() => (typeof params.utkast === 'string' && params.utkast ? params.utkast : newDraftId()));
  const resuming = typeof params.utkast === 'string' && !!params.utkast;
  const [otherDrafts, setOtherDrafts] = useState<SavedDraft[]>([]);
  const editId = typeof params.rediger === 'string' && params.rediger ? params.rediger : undefined;
  const editing = !!editId;
  // «Legg ut igjen»: /legg-ut?kopier=<id> – a NEW oppdrag with an older one filled in
  const copyId = !editId && typeof params.kopier === 'string' && params.kopier ? params.kopier : undefined;
  const sourceId = editId ?? copyId;
  const editListing = useListing(sourceId ?? '');
  const editData = useListingEditData(sourceId);
  const [editSeeded, setEditSeeded] = useState(false);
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
  // true after «Endre» on Se over: «Neste» says «Ferdig» and goes straight back to step 6
  const [ret, setRet] = useState(false);
  const [err, setErr] = useState<WizardError | null>(null);
  const [errN, setErrN] = useState(0);
  const [sheet, setSheet] = useState<string | null>(null);
  const [closeOpen, setCloseOpen] = useState(false);
  const [blurFor, setBlurFor] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [touchedQ, setTouchedQ] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState(false);
  const [today] = useState(() => new Date());
  const days = useMemo(() => upcomingDays(today, WHEN_DAYS), [today]);
  const followed = useFollowedProfileIds().data ?? [];
  const { publish, busy } = usePublishListing();
  // what was typed for each price mode, so switching back and forth keeps it (`memo` in the design)
  const memo = useRef<Partial<Record<PriceMode, string>>>({});

  // every step starts at its top; an error is scrolled into view (each field has a marker above it)
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);
  const [targets] = useState(() => new Map<string, View | null>());
  const target = (key: string) => (el: View | null) => {
    targets.set(key, el);
  };
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);
  useEffect(() => {
    if (!err) return;
    const tm = setTimeout(() => scrollIntoView(targets.get(err.field), contentRef.current, scrollRef.current, ERROR_SCROLL_MARGIN * 2), 80);
    return () => clearTimeout(tm);
  }, [err, errN, targets]);

  // Edit: fill the form from the saved form (or rebuild it from the oppdrag) and open Se over.
  if (editing && !editSeeded && editListing.data && editData.data) {
    setEditSeeded(true);
    const w = editData.data.wizard;
    setS(
      isWizardState(w)
        ? // the saved form may still say «Det haster» after the deadline has passed
          { ...emptyWizard(), ...w, urgent: isUrgent(editListing.data), photos: editListing.data.images.map((im) => im.url) }
        : wizardFromListing(editListing.data, editData.data.privateEstimateMinor),
    );
    setStep(WIZARD_STEPS);
  }
  // Copy: everything as before, but a new time (the old one has passed) and no haste – opens on «Når».
  if (copyId && !editSeeded && editListing.data && editData.data) {
    setEditSeeded(true);
    const w = editData.data.wizard;
    const base = isWizardState(w)
      ? { ...emptyWizard(), ...w, photos: editListing.data.images.map((im) => im.url) }
      : wizardFromListing(editListing.data, editData.data.privateEstimateMinor);
    setS({ ...base, days: [], keepWhen: undefined, urgent: false, urgency: undefined, repeat: base.repeat });
    setStep(3);
    toast.info(nb.wizard.copied, { icon: 'repeat', bottom: 130 });
  }

  // Continue a saved draft – not when editing, and not over «Legg ut igjen».
  useEffect(() => {
    if (editing || copyId) return;
    let alive = true;
    if (resuming) {
      wizardDraft.load(draftId).then((d) => {
        if (alive && d) {
          setS(d.state);
          setStep(draftStep(d));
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

  // the kommune on the profile fills an empty Kommune, also when it arrives after the first render
  if (!s.kommune && me.municipality) setS((p) => (p.kommune ? p : { ...p, kommune: me.municipality ?? '' }));

  // ------------------------------------------------------------
  // Autosave – the phone can close the app at any time (a call, low memory), so the draft is kept
  // without a tap on «Lagre»: shortly after each change, and straight away when the app goes to the
  // background. Only after something was changed (opening Legg ut leaves no draft), never when
  // editing a published oppdrag, and never again after «Forkast utkastet» or publishing.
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

  const { data: guidance } = usePriceGuidance(s.cat ? slugForArtId(s.cat) : undefined);
  const cfgFor = (m: PriceMode, cat: CategoryId | null) => priceCfg(m, cat, m === 'budget' && guidance ? guidance : null);

  const edit = (patch: Partial<WizardState>) => {
    touched.current = true;
    setSaved(false);
    setS((p) => ({ ...p, ...patch }));
    setErr(null);
  };
  const go = (n: number, returning = false) => {
    touched.current = true;
    setErr(null);
    setSheet(null);
    setRet(returning);
    // Pris opens with the usual amount filled in, so «Neste» works straight away
    if (n === 5 && s.priceMode !== 'offer' && !(Number(s.amount) > 0)) setS((p) => ({ ...p, amount: String(cfgFor(p.priceMode, p.cat).def) }));
    setStep(n);
  };
  const fail = (e: WizardError, n?: number) => {
    if (n) {
      setStep(n);
      setRet(true);
      setSheet(null);
    }
    setErr(e);
    setErrN((x) => x + 1);
    haptics.error();
  };
  const next = () => {
    const v = validateStep(step, s);
    if (v) return fail(v);
    if (ret) return go(WIZARD_STEPS);
    if (step < WIZARD_STEPS) go(step + 1);
  };
  const back = () => {
    if (ret) go(WIZARD_STEPS);
    else if (step > 1) go(step - 1);
  };

  // pick a category: its questions, hours and helpers come with it; step 2 follows once the tick shows
  const advance = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (advance.current) clearTimeout(advance.current);
    },
    [],
  );
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);
  const pickCat = (c: CategoryId) => {
    haptics.select();
    if (s.cat !== c) {
      edit({ ...applyCategory(s, c), ...(s.priceMode === 'budget' && !ret ? { amount: '' } : {}) });
      setTouchedQ({});
    }
    setSheet(null);
    if (advance.current) clearTimeout(advance.current);
    advance.current = setTimeout(() => {
      if (stepRef.current === 1) go(ret ? WIZARD_STEPS : 2);
    }, AUTO_ADVANCE_MS);
  };

  const setMode = (m: PriceMode) => {
    if (m === s.priceMode) return;
    memo.current[s.priceMode] = s.amount;
    const amount = m === 'offer' ? (memo.current.offer ?? '') : memo.current[m] || String(cfgFor(m, s.cat).def);
    edit({ priceMode: m, amount });
  };

  const saveDraft = async () => {
    await wizardDraft.save(s, step, draftId);
    toast.success(t.saved, { icon: 'bookmark', bottom: 130 });
  };

  const leave = (fallback: string) => {
    if (router.canGoBack()) router.back();
    else router.replace(fallback as never);
  };

  // «Det haster» is one oppdrag at a time (0071) – say so here instead of failing on publish
  const mine = useMyListings('TASK_REQUEST');
  const otherUrgent = (mine.data ?? []).find((l) => l.id !== editId && isOpenListing(l.status) && isUrgent(l));

  const locate = async () => {
    if (locating) return;
    setLocating(true);
    const res = await detectKommune();
    setLocating(false);
    if ('municipality' in res) {
      const area = res.place && res.place !== res.municipality ? res.place : s.area;
      edit({ kommune: res.municipality, area });
      toast.success(t.s4.found(area || res.municipality), { icon: 'pin', bottom: 130 });
    } else {
      toast.error(locationErrorText(res.error), { bottom: 130 });
    }
  };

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
    } catch (e) {
      setUploading(0);
      toast.error(serverMessage(e, nb.wizard.photoFailed), { bottom: 130 });
    }
  };
  const addPhotos = async () => {
    const room = MAX_PHOTOS - s.photos.length;
    if (room <= 0) return;
    try {
      if (!userId) throw new Error(nb.wizard.photoFailed);
      const picked = await pickAndUploadMany({ bucket: 'listing-images', folder: userId, max: room, onStart: setUploading });
      setUploading(0);
      if (picked[0]) setAiPhotoPath((cur) => cur ?? picked[0].path);
      const urls = picked.map((r) => r.publicUrl);
      if (!urls.length) return;
      touched.current = true;
      setS((p) => ({ ...p, photos: [...p.photos, ...urls].slice(0, MAX_PHOTOS) }));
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
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: 130 }),
    });
  };

  const doPublish = async () => {
    const bad = firstInvalid(s);
    if (bad) return fail(bad.error, bad.step);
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

  // the most asked-for category this month leads (the hero tile), then the website's order, «Annet» last
  const cats = useMemo<CategoryId[]>(() => {
    const season = seasonalCategories(today).filter((c) => active.includes(c));
    const restCats = active.filter((c) => c !== 'annet' && !season.includes(c));
    return [...season, ...restCats, ...active.filter((c) => c === 'annet')];
  }, [active, today]);

  // ------------------------------------------------------------
  // Render
  // ------------------------------------------------------------
  const ctx: StepCtx = { s, edit, err, errN, days, editing, sheet, setSheet, target };
  const v = validateStep(step, s);
  const W = whenParts(s, days);
  const catName = s.cat ? categoryLabel(s.cat) : '';
  const showPv = step < WIZARD_STEPS;
  const nextLabel = v ? v.button : ret ? t.done : step === 5 ? t.review : t.next(t.nextNames[step - 1]);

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

  const header = (
    <View style={[styles.head, { paddingTop: insets.top + safeTopExtra }]}>
      <View style={styles.top}>
        <IconButton icon="x" variant="ghost" accessibilityLabel={nb.common.close} onPress={() => setCloseOpen(true)} />
        <FadeUp key={`${step}${editing}`} style={styles.cheer}>
          <Icon name={editing ? 'edit' : 'sparkle'} size={13} color={colors.limeD} />
          <Text style={text.luCheer} accessibilityLiveRegion="polite">
            {editing ? t.editCheer : t.cheers[step - 1]}
          </Text>
        </FadeUp>
        {!editing ? (
          <Pressable accessibilityRole="button" onPress={saveDraft} style={({ pressed }) => [styles.save, pressed && styles.pressed]}>
            <Text style={text.luSave}>{t.save}</Text>
          </Pressable>
        ) : (
          <View style={styles.saveGap} />
        )}
      </View>
      <View style={styles.seg} accessibilityRole="progressbar" accessibilityLabel={t.stepOf(step)} accessibilityValue={{ min: 1, max: WIZARD_STEPS, now: step }}>
        {Array.from({ length: WIZARD_STEPS }, (_, i) => (
          <View key={i} style={styles.segTrack}>
            {i < step ? <FadeUp style={styles.segFill} /> : null}
          </View>
        ))}
      </View>
    </View>
  );

  const footer = (
    <StickyFooter>
      <View style={styles.foot}>
        {step > 1 || ret ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t.back} onPress={back} style={({ pressed }) => [styles.backb, pressed && styles.backPressed]}>
            <Icon name="back" size={22} color={colors.ink} />
          </Pressable>
        ) : null}
        {step < WIZARD_STEPS ? (
          <Button label={nextLabel} variant="ink" size="lg" inactive={!!v} iconRight={v ? undefined : 'arrow'} onPress={next} style={styles.flex} />
        ) : saved ? (
          <Button label={t.toListing} variant="ink" size="lg" iconRight="arrow" onPress={() => router.dismissTo(backAfterEdit as never)} style={styles.flex} />
        ) : (
          <Button
            label={busy ? (editing ? t.saving : t.publishing) : editing ? t.saveChanges : t.publish}
            icon={busy ? undefined : editing ? 'check' : 'send'}
            variant={busy ? 'ink' : 'lime'}
            size="lg"
            loading={busy}
            onPress={doPublish}
            style={styles.flex}
          />
        )}
      </View>
    </StickyFooter>
  );

  return (
    <Screen header={header} footer={footer}>
      <ScrollView
        ref={scrollRef}
        stickyHeaderIndices={showPv ? [0] : undefined}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.body, { paddingBottom: 140 + insets.bottom }]}
      >
        {showPv ? (
          <View style={styles.pvWrap}>
            <MiniPreview
              cat={s.cat}
              catName={catName}
              photo={s.photos[0]}
              title={s.title.trim()}
              when={W.short}
              area={s.area ? s.area.trim() || s.kommune : ''}
              price={priceKnown(s) ? priceShow(s) : null}
              urgent={s.urgent}
            />
          </View>
        ) : null}
        <View ref={contentRef} collapsable={false}>
          <FadeUp key={step}>
            {step === 1 ? <StepCategory ctx={ctx} cats={cats} onPick={pickCat} drafts={otherDrafts} onDraft={(id) => router.replace(`/legg-ut?utkast=${id}`)} /> : null}
            {step === 2 ? (
              <StepDescribe
                ctx={ctx}
                touched={touchedQ}
                onTouch={(k) => setTouchedQ((p) => ({ ...p, [k]: true }))}
                uploading={uploading}
                onTakePhoto={takePhoto}
                onChoosePhotos={addPhotos}
                onBlur={canBlurPhotos && userId ? setBlurFor : null}
                aiCard={aiCard}
              />
            ) : null}
            {step === 3 ? <StepWhen ctx={ctx} urgentTaken={otherUrgent?.title} /> : null}
            {step === 4 ? <StepWhere ctx={ctx} locating={locating} onLocate={locate} /> : null}
            {step === 5 ? <StepPrice ctx={ctx} cfg={cfgFor(s.priceMode, s.cat)} onMode={setMode} /> : null}
            {step === 6 ? (
              <StepReview
                ctx={ctx}
                me={{ displayName: me.displayName || nb.preview.you, initials: me.initials, avatarUrl: me.avatarUrl }}
                catName={catName || categoryLabel('annet')}
                photo={s.photos[0]}
                firstCount={followed.length}
                sharedStreet={!!s.cat && SHARED_STREET_CATEGORIES.includes(s.cat)}
                onEdit={(n) => go(n, true)}
              />
            ) : null}
          </FadeUp>
        </View>
      </ScrollView>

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

      <Sheet visible={closeOpen} onClose={() => setCloseOpen(false)} hideClose>
        <View style={styles.closeHead}>
          <Text style={[text.h2, styles.centerTx]}>{editing ? t.close.editTitle : t.close.title}</Text>
          <Text style={[text.body, styles.closeBody]}>{editing ? t.close.editBody : t.close.body}</Text>
        </View>
        <View style={styles.closeBtns}>
          {editing ? (
            <>
              <Button label={t.close.keep} variant="ink" onPress={() => setCloseOpen(false)} />
              <Button
                label={t.close.discardEdit}
                variant="dangerGhost"
                onPress={() => {
                  setCloseOpen(false);
                  leave('/mine');
                }}
              />
            </>
          ) : (
            <>
              <Button
                label={t.close.saveClose}
                variant="ink"
                onPress={async () => {
                  if (draftHasContent({ state: s })) await wizardDraft.save(s, step, draftId);
                  setCloseOpen(false);
                  leave('/');
                }}
              />
              <Button label={t.close.keep} variant="fill" onPress={() => setCloseOpen(false)} />
              <Button
                label={t.close.discard}
                variant="dangerGhost"
                onPress={async () => {
                  discarded.current = true;
                  await wizardDraft.clear(draftId);
                  setCloseOpen(false);
                  leave('/');
                }}
              />
            </>
          )}
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  centerTx: { textAlign: 'center' },
  // `.lu-head` – page grey, X · cheer · Lagre, then the six segments
  head: { backgroundColor: colors.bg, paddingBottom: 10 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  cheer: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  save: { minWidth: 44, minHeight: 44, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  saveGap: { width: 44 },
  seg: { flexDirection: 'row', gap: 5, marginTop: 6, marginHorizontal: screenPadding },
  segTrack: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.fill2, overflow: 'hidden' },
  segFill: { flex: 1, borderRadius: 3, backgroundColor: colors.ink },
  body: { paddingHorizontal: screenPadding },
  pvWrap: { backgroundColor: colors.bg, marginHorizontal: -screenPadding, paddingHorizontal: screenPadding },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backb: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  backPressed: { transform: [{ scale: 0.92 }] },
  aiCard: { marginTop: 14, padding: 16, borderRadius: 20, backgroundColor: colors.white, gap: 12 },
  aiRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  aiIc: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.limeT, alignItems: 'center', justifyContent: 'center' },
  closeHead: { alignItems: 'center', paddingTop: 8, paddingHorizontal: 8 },
  closeBody: { marginTop: 8, textAlign: 'center', color: colors.mute },
  closeBtns: { gap: 8, marginTop: 24 },
});

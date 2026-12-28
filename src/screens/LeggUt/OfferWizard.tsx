/**
 * «Tilbyr hjelp» (design/2027/screens/LeggUtTilbyr.dc.html): a nabo posts what they can do (0076).
 * /legg-ut/tilbyr[?rediger=<id>][?kategori=<id>]. Five steps – Hva, Om hjelpen, Pris, Når og hvor, Se over –
 * with a live preview on steps 1–4, in the offer colour (blue).
 *
 * Youth accounts may post an offer in every category (changed 2026-11-07); the backend enforces it.
 * A new offer ends on Publisert; a saved edit shows «Til tilbudet».
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import nb from '@/i18n/nb';
import { apiClient } from '@/api/client';
import { listingKeys, profileKeys, useListing } from '@/api/queries';
import { useActiveCategories } from '@/hooks/useCategories';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useSession } from '@/auth/session';
import { categoryLabel } from '@/domain/categories';
import { seasonalCategories } from '@/domain/seasonal';
import type { PublicProfile } from '@/domain/types';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { leaveFlow } from '@/lib/nav';
import { ERROR_SCROLL_MARGIN, scrollIntoView } from '@/lib/scrollIntoView';
import { toast } from '@/lib/toast';
import { pickAndUpload, pickAndUploadMany } from '@/lib/uploads';
import { colors, safeTopExtra, screenPadding, text, type CategoryId } from '@/theme/theme';
import { Avatar, Button, FadeUp, Icon, IconButton, Screen, Sheet, Skeleton, StatusTag, StickyFooter } from '@/components/ui';
import { MiniPreview } from './MiniPreview';
import { MAX_PHOTOS } from './PhotoParts';
import { StepCategory } from './WizardSteps';
import { OfferAbout, OfferPrice, OfferReview, OfferWhenWhere, type OfferCtx } from './OfferSteps';
import {
  OFFER_STEPS,
  daysLabel,
  emptyOffer,
  firstOfferError,
  offerError,
  offerFromListing,
  offerListing,
  offerPriceCfg,
  offerPriceKnown,
  offerPriceShow,
  type Err,
  type Form,
  type Price,
} from './offerModel';

export { offerError, offerListing } from './offerModel';

const t = nb.lu27.tilbyr;
/** A tapped category shows its tick for a moment before step 2 slides in (`pickCat` in the design). */
const AUTO_ADVANCE_MS = 460;

export function OfferWizard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const me = useCurrentUser();
  const { userId } = useSession();
  const params = useLocalSearchParams<{ rediger?: string; kategori?: string }>();
  const editId = typeof params.rediger === 'string' && params.rediger ? params.rediger : undefined;
  const editing = !!editId;
  const editListing = useListing(editId ?? '');
  const active = useActiveCategories();
  // «Dette trenger naboene hjelp med» on Oppdrag opens /legg-ut/tilbyr?kategori=snomaking with it chosen
  const [f, setF] = useState<Form>(() => {
    const start = emptyOffer(me.municipality ?? '');
    const k = typeof params.kategori === 'string' ? (params.kategori as CategoryId) : null;
    return !editId && k && active.includes(k) ? { ...start, cat: k } : start;
  });
  const [seeded, setSeeded] = useState(false);
  const [step, setStep] = useState(editing ? OFFER_STEPS : 1);
  // true after «Endre» on Se over: «Neste» says «Ferdig» and goes straight back to step 5
  const [ret, setRet] = useState(editing);
  const [err, setErr] = useState<Err>(null);
  const [errN, setErrN] = useState(0);
  const [sheet, setSheet] = useState<string | null>(null);
  const [closeOpen, setCloseOpen] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [today] = useState(() => new Date());
  // what was typed for each price type, so switching back and forth keeps it (`memo` in the design)
  const memo = useRef<Partial<Record<Price, string>>>({});

  if (editId && !seeded && editListing.data) {
    setSeeded(true);
    setF(offerFromListing(editListing.data));
  }
  // the kommune on the profile fills an empty Kommune, also when it arrives after the first render
  if (!f.kommune && me.municipality && (!editId || seeded)) setF((p) => (p.kommune ? p : { ...p, kommune: me.municipality ?? '' }));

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

  const set = (patch: Partial<Form>) => {
    setSaved(false);
    setF((p) => ({ ...p, ...patch }));
    setErr(null);
  };
  const go = (n: number, returning = false) => {
    setErr(null);
    setSheet(null);
    setRet(returning);
    // Pris opens with a usual amount filled in, so «Neste» works straight away
    if (n === 3 && f.price !== 'BY_AGREEMENT' && !(Number(f.amount) > 0)) setF((p) => ({ ...p, amount: String(offerPriceCfg(p.price).def) }));
    setStep(n);
  };
  const fail = (e: NonNullable<Err>, n?: number) => {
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
    const v = offerError(step, f);
    if (v) return fail(v);
    if (ret) return go(OFFER_STEPS);
    if (step < OFFER_STEPS) go(step + 1);
  };
  const back = () => {
    if (ret) go(OFFER_STEPS);
    else if (step > 1) go(step - 1);
  };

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
    set({ cat: c });
    setSheet(null);
    if (advance.current) clearTimeout(advance.current);
    advance.current = setTimeout(() => {
      if (stepRef.current === 1) go(ret ? OFFER_STEPS : 2);
    }, AUTO_ADVANCE_MS);
  };

  const setPrice = (p: Price) => {
    if (p === f.price) return;
    memo.current[f.price] = f.amount;
    // between hourly and the rest the old amount means something else, so the usual one comes in
    const hourlySwitch = (p === 'HOURLY') !== (f.price === 'HOURLY');
    const amount = p === 'BY_AGREEMENT' ? '' : memo.current[p] || (hourlySwitch || !f.amount ? String(offerPriceCfg(p).def) : f.amount);
    set({ price: p, amount });
  };

  const owner: PublicProfile = useMemo(
    () => ({
      id: me.id || 'me',
      displayName: me.displayName || nb.preview.you,
      initials: me.initials,
      avatarUrl: me.avatarUrl,
      memberSince: '',
      location: { municipality: f.kommune, place: f.area || f.kommune },
      isBusiness: false,
      verifications: [],
    }),
    [me.id, me.displayName, me.initials, me.avatarUrl, f.kommune, f.area],
  );

  const publish = async () => {
    const bad = firstOfferError(f);
    if (bad) return fail(bad.error, bad.step);
    setBusy(true);
    try {
      const listing = offerListing(f, owner);
      const result = editId ? await apiClient.updateOffer(editId, listing) : await apiClient.createListing(listing);
      haptics.success();
      void qc.invalidateQueries({ queryKey: listingKeys.all });
      void qc.invalidateQueries({ queryKey: profileKeys.myListings('SERVICE_OFFER') });
      void qc.invalidateQueries({ queryKey: ['listing'] });
      if (editId) {
        setSaved(true);
        toast.success(t.saved, { icon: 'check', bottom: 130 });
      } else {
        // a new post leaves the wizard behind for good
        leaveFlow(`/legg-ut/publisert?id=${result.id}`);
      }
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError), { bottom: 130 });
    } finally {
      setBusy(false);
    }
  };

  const takePhoto = async () => {
    if (f.photos.length >= MAX_PHOTOS || !userId) return;
    try {
      setUploading(1);
      const r = await pickAndUpload({ bucket: 'listing-images', folder: userId, source: 'camera' });
      setUploading(0);
      if (r) setF((p) => ({ ...p, photos: [...p.photos, r.publicUrl].slice(0, MAX_PHOTOS) }));
    } catch (e) {
      setUploading(0);
      toast.error(serverMessage(e, nb.wizard.photoFailed), { bottom: 130 });
    }
  };
  const addPhotos = async () => {
    const room = MAX_PHOTOS - f.photos.length;
    if (room <= 0 || !userId) return;
    try {
      const urls = (await pickAndUploadMany({ bucket: 'listing-images', folder: userId, max: room, onStart: setUploading })).map((r) => r.publicUrl);
      setUploading(0);
      if (urls.length) setF((p) => ({ ...p, photos: [...p.photos, ...urls].slice(0, MAX_PHOTOS) }));
    } catch (e) {
      setUploading(0);
      toast.error(serverMessage(e, nb.wizard.photoFailed), { bottom: 130 });
    }
  };

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace((editId ? `/oppdrag/${editId}` : '/') as never);
  };

  // the most asked-for category this month leads (the hero tile), then the website's order, «Annet» last
  const cats = useMemo<CategoryId[]>(() => {
    const season = seasonalCategories(today).filter((c) => active.includes(c));
    const rest = active.filter((c) => c !== 'annet' && !season.includes(c));
    return [...season, ...rest, ...active.filter((c) => c === 'annet')];
  }, [active, today]);

  // ------------------------------------------------------------
  // Render
  // ------------------------------------------------------------
  const ctx: OfferCtx = { f, set, err, errN, sheet, setSheet, target };
  const v = offerError(step, f);
  const showPv = step < OFFER_STEPS;
  const nextLabel = v ? v.button : ret ? t.done : step === 4 ? t.review : t.next(t.nextNames[step - 1]);
  const dl = daysLabel(f.days);
  const place = f.area.trim() ? (f.area === f.kommune ? f.kommune : f.area) : '';

  const header = (
    <View style={[styles.head, { paddingTop: insets.top + safeTopExtra }]}>
      <View style={styles.top}>
        <IconButton icon="x" variant="ghost" accessibilityLabel={nb.common.close} onPress={() => setCloseOpen(true)} />
        <FadeUp key={`${step}${editing}`} style={styles.cheer}>
          <Icon name={editing ? 'edit' : 'sparkle'} size={13} color={colors.blueD} />
          <Text style={text.luCheer} accessibilityLiveRegion="polite">
            {editing ? t.editCheer : t.cheers[step - 1]}
          </Text>
        </FadeUp>
        <View style={styles.gap44} />
      </View>
      <View style={styles.seg} accessibilityRole="progressbar" accessibilityLabel={t.stepOf(step)} accessibilityValue={{ min: 1, max: OFFER_STEPS, now: step }}>
        {Array.from({ length: OFFER_STEPS }, (_, i) => (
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
        {step > 1 ? (
          <Pressable accessibilityRole="button" accessibilityLabel={nb.lu27.wiz.back} onPress={back} style={({ pressed }) => [styles.backb, pressed && styles.backPressed]}>
            <Icon name="back" size={22} color={colors.ink} />
          </Pressable>
        ) : null}
        {step < OFFER_STEPS ? (
          <Button label={nextLabel} variant="ink" size="lg" inactive={!!v} iconRight={v ? undefined : 'arrow'} onPress={next} style={styles.flex} />
        ) : saved ? (
          <Button label={t.toOffer} variant="ink" size="lg" iconRight="arrow" onPress={leave} style={styles.flex} />
        ) : (
          <Button
            label={busy ? (editing ? t.saving : t.publishing) : editing ? t.saveChanges : t.publish}
            icon={busy ? undefined : editing ? 'check' : 'send'}
            variant={busy ? 'ink' : 'lime'}
            size="lg"
            loading={busy}
            onPress={publish}
            style={styles.flex}
          />
        )}
      </View>
    </StickyFooter>
  );

  // ?rediger= before the offer has arrived: a skeleton, or a way to try again
  if (editId && !seeded) {
    return (
      <Screen header={header}>
        <View style={styles.body}>
          {editListing.isError ? (
            <View style={styles.loadErr}>
              <Text style={[text.body, styles.centerTx]}>{t.loadFailed}</Text>
              <Button label={nb.lu27.pub.retry} variant="ink" block={false} onPress={() => void editListing.refetch()} />
            </View>
          ) : (
            <View style={styles.loading} accessibilityLabel={t.loading} accessibilityState={{ busy: true }}>
              <Skeleton width="60%" height={30} radius={8} />
              <Skeleton width="100%" height={220} radius={24} />
              <Skeleton width="100%" height={260} radius={20} />
            </View>
          )}
        </View>
      </Screen>
    );
  }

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
              cat={f.cat}
              catName={f.cat ? categoryLabel(f.cat) : ''}
              title={f.title.trim()}
              when={dl}
              area={place}
              price={offerPriceKnown(f) ? offerPriceShow(f) : null}
              urgent={false}
              lead={<Avatar initials={me.initials} uri={me.avatarUrl} size={48} me verified />}
              tag={<StatusTag label={t.offerTag} tone="offer" />}
            />
          </View>
        ) : null}
        <View ref={contentRef} collapsable={false}>
          <FadeUp key={step}>
            {step === 1 ? (
              <StepCategory ctx={{ s: { cat: f.cat }, err, errN, sheet, setSheet, target }} cats={cats} onPick={pickCat} tone="offer" title={t.s1.title} group={t.s1.group} />
            ) : null}
            {step === 2 ? <OfferAbout ctx={ctx} uploading={uploading} onTakePhoto={takePhoto} onChoosePhotos={addPhotos} /> : null}
            {step === 3 ? <OfferPrice ctx={ctx} onPrice={setPrice} /> : null}
            {step === 4 ? <OfferWhenWhere ctx={ctx} /> : null}
            {step === 5 ? (
              <OfferReview ctx={ctx} me={{ displayName: me.displayName || nb.preview.you, initials: me.initials, avatarUrl: me.avatarUrl }} onEdit={(n) => go(n, true)} />
            ) : null}
          </FadeUp>
        </View>
      </ScrollView>

      <Sheet visible={closeOpen} onClose={() => setCloseOpen(false)} hideClose>
        <View style={styles.closeHead}>
          <Text style={[text.h2, styles.centerTx]}>{editing ? t.close.editTitle : t.close.title}</Text>
          <Text style={[text.body, styles.closeBody]}>{editing ? t.close.editBody : t.close.body}</Text>
        </View>
        <View style={styles.closeBtns}>
          <Button label={t.close.keep} variant="ink" onPress={() => setCloseOpen(false)} />
          <Button
            label={editing ? t.close.editCta : t.close.cta}
            variant="dangerGhost"
            onPress={() => {
              setCloseOpen(false);
              leave();
            }}
          />
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  centerTx: { textAlign: 'center' },
  // `.lt-head` – page grey, X · cheer, then the five segments in the offer blue
  head: { backgroundColor: colors.bg, paddingBottom: 10 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  cheer: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gap44: { width: 44 },
  seg: { flexDirection: 'row', gap: 5, marginTop: 6, marginHorizontal: screenPadding },
  segTrack: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.fill2, overflow: 'hidden' },
  segFill: { flex: 1, borderRadius: 3, backgroundColor: colors.blue },
  body: { paddingHorizontal: screenPadding },
  pvWrap: { backgroundColor: colors.bg, marginHorizontal: -screenPadding, paddingHorizontal: screenPadding },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backb: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  backPressed: { transform: [{ scale: 0.92 }] },
  loading: { gap: 16, marginTop: 16 },
  loadErr: { gap: 16, marginTop: 40, alignItems: 'center' },
  closeHead: { alignItems: 'center', paddingTop: 8, paddingHorizontal: 8 },
  closeBody: { marginTop: 8, textAlign: 'center', color: colors.mute },
  closeBtns: { gap: 8, marginTop: 24 },
});

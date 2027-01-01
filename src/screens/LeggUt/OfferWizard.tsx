/**
 * «Tilbyr hjelp» in the final 2027 design (design/final-2027/source/Ny-LeggUt.html, mode 'offer'; boards
 * Ny-LeggUtTilbyr and Ny-LeggUtTilbyr-Oversikt): a nabo posts what they can do (0076).
 * /legg-ut/tilbyr[?rediger=<id>][?kategori=<id>][?utkast=1]. Six steps – Kategori, Om hjelpen, Når, Område, Pris,
 * Se over. «Lagre» keeps one draft on the phone.
 *
 * Youth accounts may post an offer in every category (changed 2026-11-07); the backend enforces it.
 * A new offer ends on Publisert; a saved edit shows «Til tilbudet».
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, View, type TextInput } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import nb from '@/i18n/nb';
import { apiClient } from '@/api/client';
import { listingKeys, profileKeys, useListing } from '@/api/queries';
import { useActiveCategories } from '@/hooks/useCategories';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useSession } from '@/auth/session';
import { displayNameOptions } from '@/domain/displayName';
import { seasonalCategories } from '@/domain/seasonal';
import type { PublicProfile } from '@/domain/types';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { leaveFlow } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { pickAndUpload, pickAndUploadMany } from '@/lib/uploads';
import { screenPadding, sizes, type CategoryId } from '@/theme/theme';
import { Button, ErrorState, Screen, Sheet, Skeleton } from '@/components/ui';
import { StepCat, StepReview } from './NeedSteps';
import { OfferAbout, OfferPrice, OfferWhen, OfferWhere, type OfferCtx } from './OfferSteps';
import { useAreaChoices } from './AreaSheet';
import { priceHint } from './needText';
import {
  OFFER_STEPS,
  emptyOffer,
  firstOfferError,
  offerCardMeta,
  offerDraft,
  offerDraftHasContent,
  offerErrors,
  offerFromListing,
  offerListing,
  offerPriceCfg,
  offerPriceText,
  offerRows,
  type Form,
  type OfferField,
  type Price,
} from './offerModel';
import { BusyOverlay, CloseSheet, MAX_PHOTOS, PhotoSheet, PreviewSheet, WzFooter, WzHeader, WzTitle } from './wzKit';

export { offerError, offerListing } from './offerModel';

const t = nb.xLeggUt.wz;
/** A failed «Neste» scrolls the field this far below the top bar, so its label shows too. */
const ERROR_SCROLL_GAP = 96;
const TOAST_BOTTOM = 110;
type SheetName = 'close' | 'prev' | 'photo' | 'add' | null;

export function OfferWizard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const me = useCurrentUser();
  const { userId } = useSession();
  const params = useLocalSearchParams<{ rediger?: string; kategori?: string; utkast?: string }>();
  const editId = typeof params.rediger === 'string' && params.rediger ? params.rediger : undefined;
  const editing = !!editId;
  const resuming = !editId && !!params.utkast;
  const editListing = useListing(editId ?? '');
  const active = useActiveCategories();
  // «Dette trenger naboene hjelp med» on Oppdrag opens /legg-ut/tilbyr?kategori=snomaking with it chosen
  const [f, setF] = useState<Form>(() => {
    const start = emptyOffer(me.municipality ?? '');
    const k = typeof params.kategori === 'string' ? (params.kategori as CategoryId) : null;
    return !editId && k && active.includes(k) ? { ...start, cat: k } : start;
  });
  const [seeded, setSeeded] = useState(false);
  const [step, setStep] = useState(1);
  // true after «Endre» / «Fyll inn» on Se over: «Neste» says «Tilbake til oversikten»
  const [ret, setRet] = useState(false);
  const [tried, setTried] = useState<Record<number, boolean>>({});
  const [q, setQ] = useState('');
  const [allOpen, setAllOpen] = useState(false);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [photoI, setPhotoI] = useState<number | null>(null);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [today] = useState(() => new Date());
  // what was typed for each price type, so switching back and forth keeps it
  const memo = useRef<Partial<Record<Price, string>>>({});

  if (editId && !seeded && editListing.data) {
    setSeeded(true);
    setF(offerFromListing(editListing.data));
    setStep(OFFER_STEPS);
  }
  // the kommune on the profile fills an empty Kommune, also when it arrives after the first render
  if (!f.kommune && me.municipality && (!editId || seeded)) setF((p) => (p.kommune ? p : { ...p, kommune: me.municipality ?? '' }));

  // «Fortsett utkastet» on «Hva vil du legge ut?»
  useEffect(() => {
    if (!resuming) return;
    let alive = true;
    void offerDraft.load().then((d) => {
      if (alive && d) {
        setF(d.form);
        setStep(Math.min(Math.max(d.step, 1), OFFER_STEPS));
      }
    });
    return () => {
      alive = false;
    };
  }, [resuming]);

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

  const set = (patch: Partial<Form>) => {
    setSaved(false);
    setF((p) => ({ ...p, ...patch }));
  };
  const go = (n: number, returning = false) => {
    setSheet(null);
    setRet(returning);
    setStep(n);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const err = (field: OfferField) => (tried[step] ? (offerErrors(step, f).find((e) => e.field === field)?.message ?? null) : null);
  const ctx: OfferCtx = { f, set, err, onY };

  const next = () => {
    if (step < OFFER_STEPS) {
      const errs = offerErrors(step, f);
      if (errs.length) {
        setTried((p) => ({ ...p, [step]: true }));
        haptics.error();
        const field = errs[0].field;
        setTimeout(() => {
          scrollTo(field);
          (field === 'title' ? titleRef : field === 'desc' ? descRef : field === 'amount' ? amountRef : null)?.current?.focus();
        }, 60);
        return;
      }
      go(ret ? OFFER_STEPS : step + 1);
      return;
    }
    void publish();
  };

  const pickCat = (c: CategoryId) => {
    // picked from the search: the keyboard would hide the «Neste» button
    Keyboard.dismiss();
    haptics.select();
    if (c !== f.cat) set({ cat: c, services: [] });
    setQ('');
    setTimeout(() => scrollTo('sug'), 80);
  };

  const setPrice = (p: Price) => {
    if (p === f.price) return;
    if (f.price) memo.current[f.price] = f.amount;
    set({ price: p, amount: p === 'BY_AGREEMENT' ? '' : (memo.current[p] ?? f.amount) });
  };

  const name = displayNameOptions(me.displayName || nb.preview.you)[1] ?? me.displayName;
  const owner: PublicProfile = useMemo(
    () => ({
      id: me.id || 'me',
      displayName: me.displayName || nb.preview.you,
      initials: me.initials,
      avatarUrl: me.avatarUrl,
      memberSince: '',
      location: { municipality: f.kommune, place: f.areas[0] || f.kommune },
      isBusiness: false,
      verifications: [],
    }),
    [me.id, me.displayName, me.initials, me.avatarUrl, f.kommune, f.areas],
  );

  const publish = async () => {
    const bad = firstOfferError(f);
    if (bad) {
      setTried((p) => ({ ...p, [bad.step]: true }));
      haptics.error();
      go(bad.step, true);
      return;
    }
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
        toast.success(t.savedEdit, { icon: 'check', bottom: TOAST_BOTTOM });
      } else {
        await offerDraft.clear();
        // a new post leaves the wizard behind for good
        leaveFlow(`/legg-ut/publisert?id=${result.id}`);
      }
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM });
    } finally {
      setBusy(false);
    }
  };

  // ------------------------------------------------------------
  // Photos
  // ------------------------------------------------------------
  const added = (urls: string[]) => {
    if (!urls.length) return;
    setF((p) => ({ ...p, photos: [...p.photos, ...urls].slice(0, MAX_PHOTOS) }));
    toast.success(t.photoAdded, { icon: 'check', bottom: TOAST_BOTTOM });
  };
  const takePhoto = async () => {
    setSheet(null);
    if (f.photos.length >= MAX_PHOTOS || !userId) return;
    try {
      setUploading(1);
      const r = await pickAndUpload({ bucket: 'listing-images', folder: userId, source: 'camera', video: true });
      setUploading(0);
      if (r) added([r.publicUrl]);
    } catch (e) {
      setUploading(0);
      toast.error(serverMessage(e, t.photoFailed), { bottom: TOAST_BOTTOM });
    }
  };
  const choosePhotos = async () => {
    setSheet(null);
    const room = MAX_PHOTOS - f.photos.length;
    if (room <= 0 || !userId) return;
    try {
      const picked = await pickAndUploadMany({ bucket: 'listing-images', folder: userId, max: room, onStart: setUploading, video: true });
      setUploading(0);
      added(picked.map((r) => r.publicUrl));
    } catch (e) {
      setUploading(0);
      toast.error(serverMessage(e, t.photoFailed), { bottom: TOAST_BOTTOM });
    }
  };
  const removePhoto = (i: number) => {
    const before = f.photos;
    set({ photos: before.filter((_, j) => j !== i) });
    setSheet(null);
    toast.success(t.photoRemoved, { icon: 'trash', bottom: TOAST_BOTTOM, action: { label: nb.xLeggUt.valg.undo, onPress: () => set({ photos: before }) } });
  };

  const saveDraft = async () => {
    await offerDraft.save(f, step);
    toast.success(t.draftSaved, { icon: 'bookmark', bottom: TOAST_BOTTOM });
  };
  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace((editId ? `/oppdrag/${editId}` : '/') as never);
  };

  // the most asked-for categories this month lead, then the website's order, «Litt av hvert» last
  const cats = useMemo<CategoryId[]>(() => {
    const season = seasonalCategories(today).filter((c) => active.includes(c));
    const rest = active.filter((c) => c !== 'annet' && !season.includes(c));
    return [...season, ...rest, ...active.filter((c) => c === 'annet')];
  }, [active, today]);
  const areas = useAreaChoices(f.kommune, '');

  // ------------------------------------------------------------
  // Render
  // ------------------------------------------------------------
  const names = t.namesOffer;
  const header = (
    <WzHeader
      title={editing ? t.hdEditOffer : t.hdOffer}
      sub={editing ? t.editSub : t.stepTxt(step, names[step - 1])}
      step={step}
      onClose={() => setSheet('close')}
      onSave={editing ? undefined : saveDraft}
    />
  );

  // ?rediger= before the offer has arrived: a skeleton, or a way to try again
  if (editId && !seeded) {
    return (
      <Screen header={header}>
        <View style={styles.body}>
          {editListing.isError ? (
            <ErrorState title={t.loadFailed} onRetry={() => void editListing.refetch()} />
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

  const rows = offerRows(f);
  const missing = rows.filter((r) => !r.value).length;
  const ready = missing
    ? { ok: false, title: missing === 1 ? t.almost : t.missing(missing), sub: t.missingSub }
    : { ok: true, title: editing ? t.readyEdit : t.ready, sub: editing ? t.editOfferSub : t.reachOffer };
  const card = {
    photo: f.photos[0],
    icon: f.cat ?? 'annet',
    title: f.title.trim() || t.untitled,
    meta: offerCardMeta(f, name),
    price: offerPriceText(f) || t.priceMissing,
  };
  const cfg = offerPriceCfg(f.price);
  const hint = priceHint(Number(f.amount) || 0, cfg, f.price === 'HOURLY', '', t.basedOffer);
  const nextLabel =
    step === OFFER_STEPS ? (editing ? (saved ? t.toOffer : t.saveChanges) : t.publish) : ret ? t.toReview : step === 5 ? t.review : t.next(names[step]);
  const footer = (
    <WzFooter onBack={step > 1 && !ret ? () => go(step - 1) : undefined} label={nextLabel} onNext={saved && step === OFFER_STEPS ? leave : next} />
  );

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
          <WzTitle h1={step === OFFER_STEPS && editing ? t.hdEditOffer : t.h1Offer[step - 1]} sub={t.subOffer[step - 1]} />
          {step === 1 ? (
            <StepCat
              value={f.cat}
              error={err('cat')}
              onY={onY}
              cats={cats}
              q={q}
              onQ={setQ}
              allOpen={allOpen}
              onAll={() => setAllOpen((v) => !v)}
              onPick={pickCat}
              sugTitle={t.sugOffer}
              sugSmall={t.sugOfferSmall}
              sugs={f.cat ? nb.xLeggUt.services[f.cat] : []}
              sugOn={(x) => f.services.includes(x)}
              onSug={(x) => set({ services: f.services.includes(x) ? f.services.filter((y) => y !== x) : [...f.services, x] })}
              sugError={err('sug')}
            />
          ) : null}
          {step === 2 ? (
            <OfferAbout
              ctx={ctx}
              titleRef={titleRef}
              descRef={descRef}
              uploading={uploading > 0}
              onAddPhoto={() => (Platform.OS === 'web' ? void choosePhotos() : setSheet('add'))}
              onOpenPhoto={(i) => {
                setPhotoI(i);
                setSheet('photo');
              }}
            />
          ) : null}
          {step === 3 ? <OfferWhen ctx={ctx} /> : null}
          {step === 4 ? <OfferWhere ctx={ctx} areas={areas} /> : null}
          {step === 5 ? <OfferPrice ctx={ctx} amountRef={amountRef} onPrice={setPrice} max={cfg.max} step={cfg.step} hint={hint} /> : null}
          {step === 6 ? <StepReview ready={ready} card={card} onPreview={() => setSheet('prev')} rows={rows.map((r) => ({ label: r.label, value: r.value, onPress: () => go(r.step, true) }))} /> : null}
        </View>
      </ScrollView>

      <PhotoSheet
        photos={f.photos}
        index={sheet === 'photo' ? photoI : null}
        onClose={() => setSheet(null)}
        onCover={(i) => {
          set({ photos: [f.photos[i], ...f.photos.filter((_, j) => j !== i)] });
          setSheet(null);
          toast.success(t.coverChanged, { icon: 'check', bottom: TOAST_BOTTOM });
        }}
        onBlur={null}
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
        desc={f.about.trim() || t.noDesc}
        tags={[...f.services, ...f.exp].slice(0, 4)}
        priceLabel={t.pvPrice}
        price={card.price}
      />
      <CloseSheet
        visible={sheet === 'close'}
        onClose={() => setSheet(null)}
        title={editing ? t.closeEditTitle : t.closeTitle}
        body={editing ? t.closeEditOffer : t.closeBody}
        onSave={
          editing
            ? undefined
            : async () => {
                if (offerDraftHasContent(f)) await offerDraft.save(f, step);
                setSheet(null);
                toast.success(t.draftSaved, { icon: 'bookmark' });
                leave();
              }
        }
        discardLabel={editing ? t.discardEdit : t.discard}
        onDiscard={async () => {
          setSheet(null);
          if (!editing && resuming) await offerDraft.clear();
          leave();
        }}
      />
      {busy ? <BusyOverlay label={editing ? t.saving : t.publishing} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1 },
  // 24 between the step bar and the heading (4 under the bar + 20), so the top doesn't feel crowded (user, 2027-01-01)
  body: { paddingHorizontal: screenPadding, paddingTop: 20 },
  loading: { gap: 14, marginTop: 20 },
  addBtns: { gap: 8 },
});

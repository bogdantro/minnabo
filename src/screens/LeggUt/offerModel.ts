/**
 * «Tilbyr hjelp» in the final 2027 design (design/final-2027/source/Ny-LeggUt.html, mode 'offer', and
 * Ny-LeggUtTilbyr): the form, its checks, the words Se over and Publisert show, the mapping to and from a
 * listing (0076), and the one saved draft. The screen lives in OfferWizard.tsx.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import nb from '@/i18n/nb';
import { categoryArtId, categoryBySlug, categoryLabel, slugForArtId } from '@/domain/categories';
import { WEEKDAYS } from '@/domain/offer';
import { groupThousands, nok } from '@/domain/price';
import type { Listing, PriceMode, PublicProfile } from '@/domain/types';
import type { CategoryId } from '@/theme/theme';

const t = nb.xLeggUt.wz;

export const OFFER_STEPS = 6;
export const MAX_KM = 30;
/** «Hvor langt kan du reise?» starts on 3 km, as in the design. */
export const DEFAULT_KM = 3;

export type Price = 'FROM' | 'FIXED' | 'HOURLY' | 'BY_AGREEMENT';
export type Form = {
  cat: CategoryId | null;
  /** «Velg det du kan» – at least one */
  services: string[];
  title: string;
  about: string;
  /** from an older offer – kept on save, no longer asked */
  years: number;
  months: number;
  /** «Erfaring og utstyr» chips */
  exp: string[];
  /** free text of an older offer that isn't one of the chips – kept as it was */
  equipment: string;
  photos: string[];
  /** null on a new form until a price type is picked */
  price: Price | null;
  amount: string;
  /** 0 = Sunday … 6 = Saturday */
  days: number[];
  /** «Tidspunkt» chips */
  ot: string[];
  /** «Kan komme på kort varsel» */
  kv: boolean;
  /** free text of an older offer that isn't one of the chips – kept as it was */
  when: string;
  kommune: string;
  /** «Områder» – an area name, or the kommune for «Hele <kommune>» */
  areas: string[];
  km: number;
};
export type OfferField = 'cat' | 'sug' | 'title' | 'desc' | 'days' | 'areas' | 'ptype' | 'amount';
export type OfferError = { field: OfferField; message: string };

export const emptyOffer = (kommune: string): Form => ({
  cat: null, services: [], title: '', about: '', years: 0, months: 0, exp: [], equipment: '', photos: [],
  price: null, amount: '', days: [], ot: [], kv: false, when: '', kommune, areas: [], km: DEFAULT_KM,
});

/** Every problem on a step, in screen order (design `err`). */
export function offerErrors(step: number, f: Form): OfferError[] {
  const out: OfferError[] = [];
  if (step === 1) {
    if (!f.cat) out.push({ field: 'cat', message: t.errCat });
    else if (!f.services.length) out.push({ field: 'sug', message: t.errSug });
  }
  if (step === 2) {
    if (f.title.trim().length < 5) out.push({ field: 'title', message: t.errTitle });
    if (f.about.trim().length < 10) out.push({ field: 'desc', message: t.errDesc(f.about.trim().length) });
  }
  if (step === 3 && !f.days.length) out.push({ field: 'days', message: t.errWd });
  if (step === 4 && !f.areas.length) out.push({ field: 'areas', message: t.errOa });
  if (step === 5) {
    if (!f.price) out.push({ field: 'ptype', message: t.errPtype });
    else if (f.price !== 'BY_AGREEMENT' && !(Number(f.amount) > 0)) out.push({ field: 'amount', message: t.errAmtOffer });
  }
  return out;
}
export const offerError = (step: number, f: Form): OfferError | null => offerErrors(step, f)[0] ?? null;

/** The first step (1–5) that isn't done – «Publiser» goes back there. */
export function firstOfferError(f: Form): { step: number; error: OfferError } | null {
  for (let n = 1; n < OFFER_STEPS; n++) {
    const e = offerError(n, f);
    if (e) return { step: n, error: e };
  }
  return null;
}

/** Slider range and the usual price (the design's 400–700 kr, 250–450 kr/t). */
export function offerPriceCfg(p: Price | null) {
  return p === 'HOURLY' ? { max: 1000, step: 25, low: 250, high: 450 } : { max: 3000, step: 50, low: 400, high: 700 };
}

/** 'Fra 300 kr' · '450 kr/t' · '1 200 kr' · 'Etter avtale'; '' while something is missing. */
export function offerPriceText(f: Pick<Form, 'price' | 'amount'>): string {
  if (!f.price) return '';
  if (f.price === 'BY_AGREEMENT') return nb.xLeggUt.wz.agreeTxt;
  const amt = Number(f.amount) || 0;
  if (!amt) return '';
  const n = groupThousands(amt);
  if (f.price === 'HOURLY') return `${n} ${t.krH}`;
  if (f.price === 'FROM') return `Fra ${n} ${t.kr}`;
  return `${n} ${t.kr}`;
}

const same = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
export const WORKDAYS = [1, 2, 3, 4, 5];
export const WEEKEND = [6, 0];
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];
export const DAY_GROUPS: [string, number[]][] = [
  [t.dayGroups[0], WORKDAYS],
  [t.dayGroups[1], WEEKEND],
  [t.dayGroups[2], ALL_DAYS],
];

/** [1..5] -> 'Hverdager', [6,0] -> 'Helg', all -> 'Alle dager', else 'Man, ons' (a weekday is capital only at the start). '' when none. */
export function daysLabel(days: number[]): string {
  const d = [...new Set(days)];
  if (!d.length) return '';
  if (d.length === 7) return t.allDays;
  if (same(d, WORKDAYS)) return t.workdays;
  if (same(d, WEEKEND)) return t.weekend;
  return WEEKDAYS.filter((w) => d.includes(w.i)).map((w, k) => (k === 0 ? w.short : w.short.toLowerCase())).join(', ');
}

/** 'Hverdager · før kl. 8 · kort varsel' – text after «·» lower case. */
export function offerWhenText(f: Pick<Form, 'days' | 'ot' | 'kv'>): string {
  const d = daysLabel(f.days);
  if (!d) return '';
  return d + (f.ot.length ? ` · ${f.ot.join(', ').toLowerCase()}` : '') + (f.kv ? ` · ${t.kvTxt}` : '');
}

/** «Hele Lillehammer» is stored as the kommune itself. */
export const areaLabel = (a: string, kommune: string) => (a === kommune ? t.whole(kommune) : a);

/** Se over: label, value ('' = missing) and the step «Endre» opens. */
export function offerRows(f: Form): { label: string; value: string; step: number }[] {
  const [lCat, lText, lWhen, lWhere, lPrice, lPhotos] = t.rowsOffer;
  const cat = f.cat ? (f.cat === 'annet' ? t.misc : categoryLabel(f.cat)) : '';
  return [
    { label: lCat, value: cat && f.services.length ? `${cat} · ${f.services.join(', ').toLowerCase()}` : cat, step: 1 },
    { label: lText, value: f.title.trim().length >= 5 && f.about.trim().length >= 10 ? f.title.trim() : '', step: 2 },
    { label: lWhen, value: offerWhenText(f), step: 3 },
    { label: lWhere, value: f.areas.length ? `${f.areas.map((a) => areaLabel(a, f.kommune)).join(', ')} · ${t.km(f.km)}` : '', step: 4 },
    { label: lPrice, value: offerPriceText(f), step: 5 },
    { label: lPhotos, value: t.photosN(f.photos.length), step: 2 },
  ];
}

/** 'Mari H. · Nordre Ål +1' under the title on the card. */
export function offerCardMeta(f: Pick<Form, 'areas' | 'kommune'>, name: string): string {
  const first = f.areas[0] ? areaLabel(f.areas[0], f.kommune) : t.areaPh;
  return `${name} · ${first}${f.areas.length > 1 ? ` +${f.areas.length - 1}` : ''}`;
}

// ------------------------------------------------------------
// Listing ↔ form. The chips are stored in the offer's text fields (equipmentText, availabilityText) so the
// offer page and older app versions read them as before; anything else typed earlier is kept after them.
// ------------------------------------------------------------

const SEP = ', ';
/** 'a, b' + 'old text' -> 'a, b · old text' */
const joinParts = (chips: string[], extra: string) => [chips.join(SEP), extra.trim()].filter(Boolean).join(' · ');
/** Picks the known chips out of a stored text; the rest stays as free text. */
function splitParts(stored: string | undefined, known: readonly string[]): { chips: string[]; extra: string } {
  const parts = (stored ?? '').split(/\s*·\s*|,\s*/).map((p) => p.trim()).filter(Boolean);
  const lower = known.map((k) => k.toLowerCase());
  const chips: string[] = [];
  const extra: string[] = [];
  for (const p of parts) {
    const i = lower.indexOf(p.toLowerCase());
    if (i >= 0) chips.push(known[i]);
    else extra.push(p);
  }
  return { chips: [...new Set(chips)], extra: extra.join(SEP) };
}

/** The form → a Listing for createListing / updateOffer. */
export function offerListing(f: Form, owner: PublicProfile): Listing {
  const cat = f.cat ?? 'annet';
  const amt = Number(f.amount) || 0;
  const priceMode: PriceMode = f.price ?? 'BY_AGREEMENT';
  const areas = f.areas.includes(f.kommune) ? [f.kommune] : f.areas;
  return {
    id: `l-offer-${Date.now()}`,
    type: 'SERVICE_OFFER',
    title: f.title.trim(),
    category: categoryBySlug(slugForArtId(cat)),
    priceMode,
    price: priceMode !== 'BY_AGREEMENT' && amt > 0 ? nok(amt) : undefined,
    // several areas read «Nordre Ål, Søre Ål» – approximate only, never an address
    location: { municipality: f.kommune, place: areas.join(SEP) || f.kommune },
    images: f.photos.map((url, i) => ({ id: `op-${i}`, url })),
    owner,
    createdAt: new Date().toISOString(),
    status: 'PUBLISHED',
    offer: {
      about: f.about.trim(),
      services: f.services,
      experienceMonths: f.years * 12 + f.months || undefined,
      equipmentText: joinParts(f.exp, f.equipment) || undefined,
      availabilityText: joinParts([...f.ot, ...(f.kv ? [t.kvTxt] : [])], f.when) || undefined,
      availableWeekdays: [...f.days].sort(),
      maxDistanceKm: f.km,
    },
  };
}

/** A saved offer → the form, for ?rediger=. */
export function offerFromListing(l: Listing): Form {
  const o = l.offer;
  const exp = splitParts(o?.equipmentText, t.expOpts);
  const when = splitParts(o?.availabilityText, [...t.otimes, t.kvTxt]);
  const kommune = l.location.municipality;
  const place = l.location.place || kommune;
  return {
    cat: categoryArtId(l.category.slug),
    services: o?.services ?? [],
    title: l.title,
    about: o?.about ?? '',
    years: Math.floor((o?.experienceMonths ?? 0) / 12),
    months: (o?.experienceMonths ?? 0) % 12,
    exp: exp.chips,
    equipment: exp.extra,
    photos: l.images.map((im) => im.url),
    price: l.priceMode === 'BY_AGREEMENT' || !l.price ? 'BY_AGREEMENT' : l.priceMode === 'FIXED' || l.priceMode === 'HOURLY' ? l.priceMode : 'FROM',
    amount: l.price ? String(Math.round(l.price.amountMinor / 100)) : '',
    days: o?.availableWeekdays ?? [],
    ot: when.chips.filter((c) => c !== t.kvTxt),
    kv: when.chips.includes(t.kvTxt),
    when: when.extra,
    kommune,
    areas: place.split(SEP).map((a) => a.trim()).filter(Boolean),
    km: o?.maxDistanceKm ?? DEFAULT_KM,
  };
}

// ------------------------------------------------------------
// The one saved «Tilbyr hjelp» draft («Lagre» / «Lagre utkast»), kept on the phone
// ------------------------------------------------------------

const DRAFT_KEY = 'minnabo.leggUt.offerDraft.v1';
export type OfferDraft = { form: Form; step: number; updatedAt: string };

export const offerDraft = {
  async load(): Promise<OfferDraft | null> {
    try {
      const raw = await AsyncStorage.getItem(DRAFT_KEY);
      const d = raw ? (JSON.parse(raw) as OfferDraft) : null;
      return d && d.form && typeof d.form.title === 'string' ? { ...d, form: { ...emptyOffer(d.form.kommune ?? ''), ...d.form } } : null;
    } catch {
      return null;
    }
  },
  async save(form: Form, step: number): Promise<void> {
    await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify({ form, step, updatedAt: new Date().toISOString() }));
  },
  async clear(): Promise<void> {
    await AsyncStorage.removeItem(DRAFT_KEY);
  },
};
export const offerDraftHasContent = (f: Form) => !!(f.cat || f.title.trim());

/**
 * «Tilbyr hjelp» (design/2027/screens/LeggUtTilbyr.dc.html): the form, its checks and the text the
 * preview, the review card and Publisert show. The screen lives in OfferWizard.tsx.
 */
import nb from '@/i18n/nb';
import { categoryArtId, categoryBySlug, slugForArtId } from '@/domain/categories';
import { WEEKDAYS } from '@/domain/offer';
import { nok } from '@/domain/price';
import type { Listing, PriceMode, PublicProfile } from '@/domain/types';
import type { CategoryId } from '@/theme/theme';
import { formatAmount } from '@/components/ui/Field';

const t = nb.lu27.tilbyr;

export const OFFER_STEPS = 5;
export const MAX_KM = 30;
export const MAX_YEARS = 40;
/** Reiser inntil – the design starts at 5 km. */
export const DEFAULT_KM = 5;

export type Price = 'FROM' | 'FIXED' | 'HOURLY' | 'BY_AGREEMENT';
export type Form = {
  cat: CategoryId | null;
  /** extra services from an older offer – kept on save, no longer edited here */
  services: string[];
  title: string;
  about: string;
  years: number;
  /** 0–11, on top of the years */
  months: number;
  equipment: string;
  photos: string[];
  price: Price;
  amount: string;
  days: number[];
  when: string;
  kommune: string;
  area: string;
  km: number;
};
export type OfferErrField = 'cat' | 'title' | 'about' | 'amount' | 'days' | 'area';
/** message under the field, and what «Neste» says instead while it is missing */
export type Err = { field: OfferErrField; message: string; button: string } | null;

export const emptyOffer = (kommune: string): Form => ({
  cat: null, services: [], title: '', about: '', years: 0, months: 0, equipment: '', photos: [],
  price: 'FROM', amount: '', days: [], when: '', kommune, area: '', km: DEFAULT_KM,
});

const err = (field: OfferErrField, key: keyof typeof t.err): Err => ({ field, message: t.err[key][0], button: t.err[key][1] });

/** Step → the first problem, or null. Exported for the tests. */
export function offerError(step: number, f: Form): Err {
  if (step === 1 && !f.cat) return err('cat', 'cat');
  if (step === 2 && !f.title.trim()) return err('title', 'title');
  if (step === 2 && f.title.trim().length < 5) return err('title', 'titleShort');
  if (step === 2 && f.about.trim().length < 20) return err('about', 'about');
  if (step === 3 && f.price !== 'BY_AGREEMENT' && !(Number(f.amount) > 0)) return err('amount', 'amount');
  if (step === 4 && !f.days.length) return err('days', 'days');
  if (step === 4 && !f.area.trim()) return err('area', 'area');
  return null;
}

/** The first step with a problem, for «Publiser» from Se over. */
export function firstOfferError(f: Form): { step: number; error: NonNullable<Err> } | null {
  for (let n = 1; n < OFFER_STEPS; n++) {
    const e = offerError(n, f);
    if (e) return { step: n, error: e };
  }
  return null;
}

/** The slider and ± for each price type (`priceCfg` in the design). */
export function offerPriceCfg(p: Price) {
  return p === 'HOURLY' ? { min: 100, max: 800, step: 25, def: 250 } : { min: 50, max: 3000, step: 50, def: 300 };
}

const kr = (n: number) => `${formatAmount(String(n)).replace(/ /g, '\u00a0')}\u00a0kr`;

/** 'Fra 300 kr' · '250 kr/t' · '300 kr fast pris' · 'Etter avtale'. */
export function offerPriceShow(f: Pick<Form, 'price' | 'amount'>): string {
  const amt = Number(f.amount) || 0;
  if (f.price === 'BY_AGREEMENT' || amt <= 0) return t.priceAgree;
  if (f.price === 'FROM') return t.priceFrom(kr(amt));
  if (f.price === 'HOURLY') return t.priceHourly(kr(amt));
  return t.priceFixed(kr(amt));
}
export const offerPriceKnown = (f: Pick<Form, 'price' | 'amount'>) => f.price === 'BY_AGREEMENT' || Number(f.amount) > 0;

const same = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
export const WORKDAYS = [1, 2, 3, 4, 5];
export const WEEKEND = [0, 6];
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];

/** [1..5] -> 'Hverdager', [0,6] -> 'Helg', all -> 'Alle dager', else 'man, ons'. '' when none. */
export function daysLabel(days: number[]): string {
  const d = [...new Set(days)];
  if (!d.length) return '';
  if (d.length === 7) return t.allDays;
  if (same(d, WORKDAYS)) return t.workdays;
  if (same(d, WEEKEND)) return t.weekend;
  return WEEKDAYS.filter((w) => d.includes(w.i)).map((w) => w.short.toLowerCase()).join(', ');
}
export const dayGroup = (days: number[]) => {
  const d = [...new Set(days)];
  return { wd: same(d, WORKDAYS), we: same(d, WEEKEND), all: d.length === 7 };
};

/** 'Ledig hverdager · før kl. 8' – or 'Ingen dager valgt'. */
export function scheduleLine(f: Pick<Form, 'days' | 'when'>): string {
  const dl = daysLabel(f.days);
  const base = dl ? t.ledig(dl.toLowerCase()) : t.noDays;
  return f.when.trim() ? `${base} · ${f.when.trim().toLowerCase()}` : base;
}

/** 'Nordre Ål, Lillehammer' · 'Hele Lillehammer' · 'Lillehammer'. */
export function offerPlaceLine(f: Pick<Form, 'area' | 'kommune'>): string {
  if (f.area && f.area !== f.kommune) return `${f.area}, ${f.kommune}`;
  return f.area ? t.whole(f.kommune) : f.kommune;
}

/** 3 years 6 months -> '3 år og 6 mnd'; '' when nothing is given. */
export function expText(years: number, months: number): string {
  if (!(years * 12 + months)) return '';
  if (!years) return t.mnd(months);
  return months ? t.yearsMonths(years, months) : t.years(years);
}

/** The about text cut to fit one summary row: a first short sentence, else ~32 characters and ' …'. */
export function shortAbout(about: string): string {
  const at = about.trim();
  if (at.length <= 34) return at;
  const first = at.match(/^.{10,33}?[.!?](?=\s+[A-ZÆØÅ]|$)/);
  return first && first[0].length <= 34 ? first[0] : `${at.slice(0, 32).replace(/\s+\S*$/, '')} …`;
}

/** The form → a Listing for createListing / updateOffer. */
export function offerListing(f: Form, owner: PublicProfile): Listing {
  const cat = f.cat ?? 'annet';
  const amt = Number(f.amount) || 0;
  const priceMode: PriceMode = f.price;
  return {
    id: `l-offer-${Date.now()}`,
    type: 'SERVICE_OFFER',
    title: f.title.trim(),
    category: categoryBySlug(slugForArtId(cat)),
    priceMode,
    price: priceMode !== 'BY_AGREEMENT' && amt > 0 ? nok(amt) : undefined,
    location: { municipality: f.kommune, place: f.area.trim() || f.kommune },
    images: f.photos.map((url, i) => ({ id: `op-${i}`, url })),
    owner,
    createdAt: new Date().toISOString(),
    status: 'PUBLISHED',
    offer: {
      about: f.about.trim(),
      services: f.services,
      experienceMonths: f.years * 12 + f.months || undefined,
      equipmentText: f.equipment.trim() || undefined,
      availabilityText: f.when.trim() || undefined,
      availableWeekdays: [...f.days].sort(),
      maxDistanceKm: f.km,
    },
  };
}

/** A saved offer → the form, for ?rediger=. */
export function offerFromListing(l: Listing): Form {
  const o = l.offer;
  return {
    cat: categoryArtId(l.category.slug),
    services: o?.services ?? [],
    title: l.title,
    about: o?.about ?? '',
    years: Math.floor((o?.experienceMonths ?? 0) / 12),
    months: (o?.experienceMonths ?? 0) % 12,
    equipment: o?.equipmentText ?? '',
    photos: l.images.map((im) => im.url),
    price: l.priceMode === 'BY_AGREEMENT' || !l.price ? 'BY_AGREEMENT' : l.priceMode === 'FIXED' || l.priceMode === 'HOURLY' ? l.priceMode : 'FROM',
    amount: l.price ? String(Math.round(l.price.amountMinor / 100)) : '',
    days: o?.availableWeekdays ?? [],
    when: o?.availabilityText ?? '',
    kommune: l.location.municipality,
    // place = kommune means «Hele kommunen»
    area: l.location.place,
    km: o?.maxDistanceKm ?? DEFAULT_KM,
  };
}

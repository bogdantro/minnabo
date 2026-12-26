/**
 * One search, described once (design 2027: Sok.dc.html builds it, SeAlle.dc.html shows the hits).
 *
 * Søk and Se alle pass the same description back and forth as link parameters, so a search can be
 * shared, saved, opened from a notification or run again from Lagrede and always look the same.
 * The old parameter names (`sort=NEWEST`, `kind=SERVICE_OFFER`, `category=…`) still work, because
 * saved searches and links from before 2027 use them.
 */
import { expandKommuner } from '@/data/kommuner';
import type { Reach } from '@/lib/locationScope';
import type { CategoryId } from '@/theme/theme';
import { categoryArtId, slugForArtId } from './categories';
import { fitsAfterWork, matchesFilters, WHEN_FILTERS, type WhenFilter } from './listingFilters';
import type { Listing, ListingFilter, ListingSort } from './types';
import { isUrgent } from './urgent';

/** «Trenger hjelp» (oppdrag) or «Tilbyr hjelp» (naboer who offer help). */
export type SearchKind = 'need' | 'offer';
/** «Nærmest», «Nyeste», «Haster først», «Lavest pris». */
export type SearchSort = 'near' | 'new' | 'urgent' | 'low';
export const SEARCH_SORTS: SearchSort[] = ['near', 'new', 'urgent', 'low'];

export type SearchSpec = {
  q: string;
  kind: SearchKind;
  cats: CategoryId[];
  /** the kommune to search from; undefined = the one on my profile */
  kommune?: string;
  /** how far around it; undefined = the reach I use on Hjem */
  reach?: Reach;
  /** an exact list from a saved search made before 2027; wins over kommune + reach */
  kommuner?: string[];
  when: WhenFilter | null;
  /** «Etter jobb» */
  afterWork: boolean;
  sort: SearchSort;
  /** «Fra X kr»; 0 = any price */
  minKr: number;
  urgent: boolean;
  /** «Inntil X km» from a saved search made before 2027 (the 2027 screens have no distance slider) */
  km?: number;
};

export const EMPTY_SEARCH: SearchSpec = { q: '', kind: 'need', cats: [], when: null, afterWork: false, sort: 'near', minKr: 0, urgent: false };

/** The kommuner a search covers, given where I am on Hjem. */
export function searchKommuner(s: SearchSpec, mine: { municipality?: string; reach: Reach }): string[] {
  if (s.kommuner?.length) return s.kommuner;
  return expandKommuner(s.kommune ?? mine.municipality, s.reach ?? mine.reach);
}

/** The place a search starts from and its reach, falling back to mine. */
export function searchPlace(s: SearchSpec, mine: { municipality?: string; reach: Reach }): { kommune?: string; reach: Reach } {
  return { kommune: s.kommune ?? mine.municipality, reach: s.reach ?? mine.reach };
}

// ------------------------------------------------------------------
// Link parameters
// ------------------------------------------------------------------

const enc = encodeURIComponent;

/** EMPTY_SEARCH -> ''; snømåking for naboer -> 'q=sn%C3%B8m%C3%A5king&type=tilbud'. Defaults are left out. */
export function specToQuery(s: SearchSpec): string {
  const out: string[] = [];
  if (s.q.trim()) out.push(`q=${enc(s.q.trim())}`);
  if (s.kind === 'offer') out.push('type=tilbud');
  if (s.cats.length) out.push(`cats=${s.cats.map(slugForArtId).join(',')}`);
  if (s.kommuner?.length) out.push(`kommuner=${s.kommuner.map(enc).join(',')}`);
  else {
    if (s.kommune) out.push(`kommune=${enc(s.kommune)}`);
    if (s.reach !== undefined) out.push(`reach=${s.reach}`);
  }
  if (s.when) out.push(`when=${s.when}`);
  if (s.afterWork) out.push('kveld=1');
  if (s.sort !== 'near') out.push(`sort=${s.sort}`);
  if (s.minKr > 0) out.push(`min=${s.minKr}`);
  if (s.urgent) out.push('urgent=1');
  if (s.km) out.push(`km=${s.km}`);
  return out.join('&');
}

type Params = Partial<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const list = (v: string | string[] | undefined) =>
  one(v)
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

/** Pre-2027 saved searches store the server's sort names. */
const OLD_SORTS: Record<string, SearchSort> = { RELEVANCE: 'near', DISTANCE: 'near', NEWEST: 'new', PRICE: 'low' };

/** The other way round: what a link (or `useLocalSearchParams`) says. Unknown values fall back to the default. */
export function specFromParams(p: Params): SearchSpec {
  const kind = one(p.type) === 'tilbud' || ['tilbud', 'SERVICE_OFFER'].includes(one(p.kind)) ? 'offer' : 'need';
  const slugs = list(p.cats).length ? list(p.cats) : one(p.category) && one(p.category) !== 'alle' ? [one(p.category)] : [];
  const sortRaw = one(p.sort);
  const sort = (SEARCH_SORTS as string[]).includes(sortRaw) ? (sortRaw as SearchSort) : (OLD_SORTS[sortRaw] ?? 'near');
  const reachN = Number(one(p.reach));
  const min = Number(one(p.min));
  const km = Number(one(p.km));
  const when = one(p.when);
  const kommuner = list(p.kommuner);
  return {
    q: one(p.q),
    kind,
    cats: [...new Set(slugs.map((x) => categoryArtId(x)))],
    kommune: one(p.kommune) || undefined,
    reach: one(p.reach) !== '' && [0, 1, 2].includes(reachN) ? (reachN as Reach) : undefined,
    kommuner: kommuner.length ? kommuner : undefined,
    when: (WHEN_FILTERS as string[]).includes(when) ? (when as WhenFilter) : null,
    afterWork: one(p.kveld) === '1',
    sort,
    minKr: Number.isFinite(min) && min > 0 ? min : 0,
    urgent: one(p.urgent) === '1',
    km: Number.isFinite(km) && km > 0 ? km : undefined,
  };
}

// ------------------------------------------------------------------
// Filtering and sorting on the phone
// (the words and the kommuner go to the server; everything else is applied here, so a sheet can show
// a live «Vis N oppdrag» while the person is still choosing)
// ------------------------------------------------------------------

const priceKr = (l: Listing) => (l.price ? l.price.amountMinor : Number.MAX_SAFE_INTEGER);

export function sortSearch(items: Listing[], sort: SearchSort): Listing[] {
  const out = [...items];
  const dist = (l: Listing) => l.location.distanceKm ?? 999;
  if (sort === 'near') out.sort((a, b) => dist(a) - dist(b));
  if (sort === 'new') out.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  if (sort === 'urgent') out.sort((a, b) => Number(isUrgent(b)) - Number(isUrgent(a)) || dist(a) - dist(b));
  if (sort === 'low') out.sort((a, b) => priceKr(a) - priceKr(b));
  return out;
}

export function applySearch(items: Listing[], s: SearchSpec, now = new Date()): Listing[] {
  const type = s.kind === 'offer' ? 'SERVICE_OFFER' : 'TASK_REQUEST';
  const hits = items.filter(
    (l) =>
      (!s.cats.length || s.cats.includes(categoryArtId(l.category.slug))) &&
      (!s.km || (l.location.distanceKm ?? 0) <= s.km) &&
      matchesFilters(l, { kind: type, when: s.when, minBudgetKr: s.minKr, urgentOnly: s.urgent }, now) &&
      (!s.afterWork || fitsAfterWork(l)),
  );
  return sortSearch(hits, s.sort);
}

// ------------------------------------------------------------------
// Saved searches (saved_searches.filter is JSON; the server's alert trigger reads type, query and categories)
// ------------------------------------------------------------------

const SAVED_SORT: Record<SearchSort, ListingSort> = { near: 'DISTANCE', new: 'NEWEST', urgent: 'RELEVANCE', low: 'PRICE' };

export function specToSaved(s: SearchSpec, kommuner: string[]): { filter: ListingFilter; sort: ListingSort } {
  const term = s.q.trim();
  return {
    filter: {
      type: s.kind === 'offer' ? 'SERVICE_OFFER' : 'TASK_REQUEST',
      query: term || undefined,
      categorySlug: s.cats.length === 1 ? slugForArtId(s.cats[0]) : undefined,
      categorySlugs: s.cats.length > 1 ? s.cats.map(slugForArtId) : undefined,
      municipalities: kommuner.length ? kommuner : undefined,
      reach: s.kommuner?.length ? undefined : s.reach,
      when: s.when ?? undefined,
      afterWork: s.afterWork || undefined,
      minBudgetKr: s.minKr || undefined,
      urgentOnly: s.urgent || undefined,
      maxDistanceKm: s.km,
    },
    sort: SAVED_SORT[s.sort],
  };
}

/** A saved search back into a search. The kommune list it was saved with is kept exactly. */
export function savedToSpec(saved: { filter: ListingFilter; sort: ListingSort }): SearchSpec {
  const f = saved.filter;
  const slugs = f.categorySlugs?.length ? f.categorySlugs : f.categorySlug && f.categorySlug !== 'alle' ? [f.categorySlug] : [];
  const m = f.municipalities ?? [];
  const known = typeof f.reach === 'number' && m.length ? { kommune: m[0], reach: f.reach } : { kommuner: m.length ? m : undefined };
  return {
    ...EMPTY_SEARCH,
    q: f.query ?? '',
    kind: f.type === 'SERVICE_OFFER' ? 'offer' : 'need',
    cats: [...new Set(slugs.map((x) => categoryArtId(x)))],
    ...known,
    when: f.when ?? null,
    afterWork: !!f.afterWork,
    sort: OLD_SORTS[saved.sort] ?? 'near',
    minKr: f.minBudgetKr ?? 0,
    urgent: !!f.urgentOnly,
    km: f.maxDistanceKm,
  };
}

/** The link that runs a saved search in Se alle. */
export function savedToHref(saved: { filter: ListingFilter; sort: ListingSort }): string {
  const q = specToQuery(savedToSpec(saved));
  return q ? `/oppdrag-liste?${q}` : '/oppdrag-liste';
}

/** Is this search one of the saved ones? Compared on what it finds, not on its name. */
export function sameSaved(a: { filter: ListingFilter }, b: { filter: ListingFilter }): boolean {
  const key = (f: ListingFilter) => {
    const cats = f.categorySlugs?.length ? [...f.categorySlugs].sort() : f.categorySlug && f.categorySlug !== 'alle' ? [f.categorySlug] : [];
    return JSON.stringify([
      f.type ?? 'TASK_REQUEST',
      (f.query ?? '').trim().toLowerCase(),
      cats,
      [...(f.municipalities ?? [])].sort(),
      f.when ?? null,
      !!f.afterWork,
      f.minBudgetKr ?? 0,
      !!f.urgentOnly,
      f.maxDistanceKm ?? null,
    ]);
  };
  return key(a.filter) === key(b.filter);
}

/** «2 nye treff»: posts newer than the last run (or the save) that match its words, kind and categories. */
export function savedFreshCount(saved: { filter: ListingFilter; createdAt: string; lastRunAt?: string }, items: Listing[]): number {
  const f = saved.filter;
  const since = Date.parse(saved.lastRunAt ?? saved.createdAt);
  const slugs = f.categorySlugs?.length ? f.categorySlugs : f.categorySlug && f.categorySlug !== 'alle' ? [f.categorySlug] : [];
  const term = (f.query ?? '').trim().toLowerCase();
  return items.filter(
    (l) =>
      Date.parse(l.createdAt) > since &&
      (!f.type || l.type === f.type) &&
      (!slugs.length || slugs.includes(l.category.slug)) &&
      (!term || `${l.title} ${l.task?.description ?? ''}`.toLowerCase().includes(term)),
  ).length;
}

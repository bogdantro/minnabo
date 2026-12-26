/**
 * The hits for one search (src/domain/search.ts), shared by Søk (the live «Vis N oppdrag») and Se alle (the list).
 * The words and the kommuner go to the server; the rest is filtered on the phone. A typo that finds nothing on
 * the server is matched loosely against everything in the same kommuner instead («snømåkign» -> «snømåking»).
 */
import { useMemo } from 'react';
import { useListings } from '@/api/queries';
import { applySearch, searchKommuner, type SearchSpec } from '@/domain/search';
import type { Listing } from '@/domain/types';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { fuzzyMatch } from '@/lib/fuzzy';
import { useLocationScope } from '@/lib/locationScope';

const NO_IDS: string[] = [];

export function useSearchResults(spec: SearchSpec, opts: { hiddenIds?: string[]; hiddenCats?: string[] } = {}) {
  const me = useCurrentUser();
  const scope = useLocationScope();
  // a youth account helps people who need it; it never shops for other helpers (rule 5)
  const kind = me.isYouth ? 'need' : spec.kind;
  const type = kind === 'offer' ? 'SERVICE_OFFER' : 'TASK_REQUEST';
  const kommuner = searchKommuner(spec, scope);
  const term = useDebouncedValue(spec.q.trim(), 300);
  const typing = term !== spec.q.trim();
  const jobs = useListings({ type, query: term || undefined, municipalities: kommuner }, 'RELEVANCE');
  const needFuzzy = term.length >= 3 && !jobs.isLoading && !jobs.isError && (jobs.data ?? []).length === 0;
  const everything = useListings({ type, municipalities: kommuner }, 'NEWEST', needFuzzy);

  const hiddenIds = opts.hiddenIds ?? NO_IDS;
  const hiddenCats = opts.hiddenCats ?? NO_IDS;
  // your own posts are in Mine, not something to find; hidden ones stay hidden until «Vis igjen»
  const keep = useMemo(
    () => (l: Listing) => l.owner.id !== me.id && !hiddenIds.includes(l.id) && !hiddenCats.includes(l.category.slug),
    [me.id, hiddenIds, hiddenCats],
  );
  const base = useMemo(() => (jobs.data ?? []).filter(keep), [jobs.data, keep]);
  const fuzzy = useMemo(() => (needFuzzy ? fuzzyMatch((everything.data ?? []).filter(keep), term) : []), [needFuzzy, everything.data, keep, term]);
  const usedFuzzy = needFuzzy && fuzzy.length > 0;
  const pool = usedFuzzy ? fuzzy : base;
  const effective = useMemo(() => ({ ...spec, kind }), [spec, kind]);
  const results = useMemo(() => applySearch(pool, effective), [pool, effective]);
  // the same hits before categories are chosen: Søk's suggestions count per category
  const anyCat = useMemo(() => applySearch(pool, { ...effective, cats: [] }), [pool, effective]);

  return {
    results,
    anyCat,
    kommuner,
    kind,
    term,
    usedFuzzy,
    loading: jobs.isLoading || typing || !scope.ready,
    isError: jobs.isError,
    isFetching: jobs.isFetching,
    refetch: () => void jobs.refetch(),
  };
}

/**
 * «Lagre søk» on Søk and Se alle: is this search saved, and save or unsave it. Saving turns the bell on
 * («Få varsel om nye treff»); unsaving can be undone from the toast.
 */
import nb from '@/i18n/nb';
import { useAddSavedSearch, useRemoveSavedSearch, useSavedSearches } from '@/api/queries';
import { categoryLabel } from '@/domain/categories';
import { sameSaved, specToSaved, type SearchSpec } from '@/domain/search';
import { toast } from '@/lib/toast';

/** `texts` lets a screen use its own toast words (Alle oppdrag: «Lagret. Du får varsel om nye treff.»). */
export function useSaveSearch(spec: SearchSpec, kommuner: string[], fallbackName: string, texts?: { saved: string; unsaved: string }) {
  const saved = useSavedSearches().data ?? [];
  const add = useAddSavedSearch();
  const remove = useRemoveSavedSearch();
  const mine = specToSaved(spec, kommuner);
  const match = saved.find((s) => sameSaved(s, mine));

  const toggle = () => {
    if (match) {
      const back = { name: match.name, filter: match.filter, sort: match.sort, alert: match.alert };
      remove.mutate(match.id, {
        onSuccess: () => toast.success(texts?.unsaved ?? nb.sokeside.unsavedToast, { icon: 'x', action: { label: nb.sokeside.undo, onPress: () => add.mutate(back) } }),
        onError: () => toast.error(nb.toast.genericError),
      });
      return;
    }
    const name = spec.q.trim() || spec.cats.map((c) => categoryLabel(c)).join(', ') || fallbackName;
    add.mutate(
      { name, ...mine, alert: true },
      { onSuccess: () => toast.success(texts?.saved ?? nb.sokeside.savedToast, { icon: 'bell' }), onError: () => toast.error(nb.toast.genericError) },
    );
  };

  return { saved, isSaved: !!match, toggle, busy: add.isPending || remove.isPending };
}

import { useState } from 'react';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import type { ListingExtras } from '@/api/ApiClient';
import { useCreateListing, useUpdateListing } from '@/api/queries';
import type { Listing } from '@/domain/types';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { wizardDraft } from './wizardModel';

export type PublishMeta = { extras?: ListingExtras; editId?: string; draftId?: string };

/**
 * «Publiser» / «Lagre endringer» for an oppdrag – shared by the last wizard step and Forhåndsvisning.
 * A new oppdrag goes straight to Publisert (no extra «Fortsett» tap) and its draft is thrown away;
 * an edit is saved and reported with a toast, and the caller decides where to go.
 */
export function usePublishListing() {
  const router = useRouter();
  const create = useCreateListing();
  const update = useUpdateListing();
  const [busy, setBusy] = useState(false);

  const publish = async (listing: Listing, meta: PublishMeta): Promise<'saved' | 'created' | null> => {
    setBusy(true);
    if (meta.editId) {
      try {
        await update.mutateAsync({ id: meta.editId, listing, extras: meta.extras ?? { offerAudience: 'ALL' } });
        haptics.success();
        toast.success(nb.xLeggUt.wz.savedEdit, { icon: 'check', bottom: 130 });
        setBusy(false);
        return 'saved';
      } catch (e) {
        setBusy(false);
        toast.error(serverMessage(e, nb.preview.saveFailed), { bottom: 130 });
        return null;
      }
    }
    try {
      const id = (await create.mutateAsync({ listing, extras: meta.extras })).id;
      await wizardDraft.clear(meta.draftId);
      haptics.success();
      router.replace(`/legg-ut/publisert?id=${id}`);
      return 'created';
    } catch (e) {
      setBusy(false);
      // the word filter and the spam limit explain themselves
      toast.error(serverMessage(e, nb.preview.publishFailed), { bottom: 130 });
      return null;
    }
  };

  return { publish, busy };
}

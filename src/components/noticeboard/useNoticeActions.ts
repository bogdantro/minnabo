/**
 * What one can do with an oppslag – like, «Fortsatt aktuelt», avslutt / åpne igjen, lagre, fjern, pin – with the
 * same toasts on Oppslagstavla and on the oppslag's own page (0191), so the two never drift apart.
 */
import type { NoticeboardPost } from '@/domain/types';
import nb from '@/i18n/nb';
import {
  useDeleteNoticeboardPost,
  useKeepNotice,
  useSavedNoticeIds,
  useToggleNoticeLike,
  useToggleSavedNotice,
  useUpdateNoticeboardPost,
} from '@/api/queries';
import { usePinNotice } from '@/api/communityQueries';
import { confirm } from '@/lib/confirm';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';

export function useNoticeActions() {
  const del = useDeleteNoticeboardPost();
  const savedIds = useSavedNoticeIds().data ?? [];
  const toggleSaved = useToggleSavedNotice();
  const toggleLike = useToggleNoticeLike();
  const update = useUpdateNoticeboardPost();
  const keep = useKeepNotice();
  const pinNotice = usePinNotice();
  const t = nb.xFelles2.board;

  const keepNotice = (post: NoticeboardPost) =>
    keep.mutate(post.id, {
      onSuccess: () => {
        haptics.success();
        toast.success(nb.noticeboard.stillKept, { icon: 'check' });
      },
      onError: () => toast.error(nb.toast.genericError),
    });
  const toggleDone = (post: NoticeboardPost) =>
    update.mutate(
      { id: post.id, patch: { done: !post.doneAt } },
      {
        onSuccess: () => toast.success(post.doneAt ? nb.noticeboard.reopened : nb.noticeboard.markedDone, { icon: post.doneAt ? 'undo' : 'check' }),
        onError: () => toast.error(nb.toast.genericError),
      },
    );
  // one behaviour everywhere (change log «Saved posts»): «Lagret» + «Se lagrede», «Fjernet fra lagrede»
  const save = (id: string) => {
    const was = savedIds.includes(id);
    toggleSaved.mutate(id, {
      onSuccess: () =>
        was
          ? toast.success(t.unsaved, { icon: 'x' })
          : toast.success(t.saved, { icon: 'bookmark', action: { label: t.seeSaved, onPress: () => safePush('/lagrede') } }),
      onError: () => toast.error(nb.toast.genericError),
    });
  };
  const like = (post: NoticeboardPost) => {
    haptics.light();
    toggleLike.mutate(post, { onError: () => toast.error(nb.toast.genericError) });
  };
  /** Asks first; `onRemoved` runs once it is gone (the page goes back). */
  const remove = async (id: string, onRemoved?: () => void) => {
    const b = nb.felles27.board;
    const ok = await confirm({ title: b.removeTitle, message: b.removeBody, destructive: true, confirmLabel: b.removeOk });
    if (ok)
      del.mutate(id, {
        onSuccess: () => {
          toast.success(nb.noticeboard.deleted);
          onRemoved?.();
        },
      });
  };
  const pin = (p: NoticeboardPost, on: boolean) =>
    pinNotice.mutate(
      { noticeId: p.id, pin: on },
      {
        onSuccess: () => toast.success(on ? nb.felles.nabolag.pinnedToast : nb.felles.nabolag.unpinnedToast),
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );

  return { savedIds, keepNotice, toggleDone, save, like, remove, pin };
}

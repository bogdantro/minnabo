import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { LendItem, NoticeboardPost } from '@/domain/types';
import nb from '@/i18n/nb';
import { useLendBusyDays, useLendItem, useLendRequests } from '@/api/queries';
import { busyToday, dateOf } from '@/domain/lend';
import { shortDate } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { Button, StatusTag } from '@/components/ui';
import { PostBox } from '@/components/noticeboard/NoticePanels';
import { LendItemSheet } from './LendItemSheet';

const label = (day: string) => shortDate(dateOf(day).toISOString());

/**
 * A «Lån ut» oppslag is a thing on Utlån (0107), so the board shows the same loan in one row (2027 `.ot-box`):
 * «Ledig i dag · gratis» (or when it is back), and «Spør om lån» opening the very same popup as on Utlån.
 * My own request shows its state; the owner gets «Forespørsler».
 */
export function LendPanel({ post, meId, mine }: { post: NoticeboardPost; meId: string; mine: boolean }) {
  const item = useLendItem(post.lendItemId).data ?? null;
  const busyData = useLendBusyDays(post.lendItemId ?? '', !!post.lendItemId).data;
  const busy = useMemo(() => busyData ?? [], [busyData]);
  const requests = useLendRequests(!!post.lendItemId).data ?? [];
  const [today] = useState(() => new Date());
  const [open, setOpen] = useState<LendItem | null>(null);

  // before 0107 is on the server there is no thing behind the oppslag yet: show nothing rather than a dead button
  if (!post.lendItemId || !item) return null;

  const out = busyToday(busy, today);
  const mineOpen = requests.find((r) => r.itemId === item.id && r.borrowerId === meId && (r.status === 'PENDING' || r.status === 'ACCEPTED'));
  const waiting = mine ? requests.filter((r) => r.itemId === item.id && r.status === 'PENDING').length : 0;
  const closed = !!post.doneAt || !item.active;
  const asks = () => safePush('/utlan?fane=foresporsler');

  return (
    <PostBox row testID="lend-panel">
      <View style={styles.flex}>
        {mineOpen ? (
          <StatusTag label={nb.lend.status[mineOpen.status]} tone={mineOpen.status === 'ACCEPTED' ? 'ok' : 'warn'} />
        ) : mine && waiting ? (
          <StatusTag label={nb.lend.wantCount(waiting)} tone="warn" />
        ) : out ? (
          <StatusTag label={nb.lend.busyUntil(label(out.toDate))} tone="warn" />
        ) : (
          <StatusTag label={nb.felles27.lend.freeToday} tone="ok" />
        )}
      </View>
      {mine || mineOpen ? (
        <Button label={nb.lend.tabAsks} variant="white" size="sm" block={false} onPress={asks} />
      ) : !closed ? (
        <Button
          label={nb.lend.ask}
          variant="white"
          size="sm"
          block={false}
          onPress={() => {
            haptics.light();
            setOpen(item);
          }}
        />
      ) : null}
      <LendItemSheet item={open} onClose={() => setOpen(null)} onOpenItem={setOpen} onSeeRequests={asks} />
    </PostBox>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
});

import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useConversations, useListingsByIds, useRespondToProposal, useSentProposals } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import type { Proposal } from '@/domain/types';
import { formatProposalPrice } from '@/domain/price';
import { serverMessage } from '@/lib/errors';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import nb from '@/i18n/nb';
import { colors, radius, screenPadding, text } from '@/theme/theme';
import {
  Button,
  Chip,
  ConfirmSheet,
  EmptyState,
  ErrorState,
  IconButton,
  PaymentNote,
  Pill,
  Screen,
  Sheet,
  Skeleton,
  SubHeader,
  type PillTone,
} from '@/components/ui';

const s = nb.xo.sent;
const FILTERS = ['all', 'pend', 'acc', 'end'] as const;
type Filter = (typeof FILTERS)[number];
type Group = Exclude<Filter, 'all'>;
type StatusKey = keyof typeof s.status;
const SKELETON_ROWS = 3;

export type SentRow = {
  id: string;
  listingId: string;
  conversationId: string;
  title: string;
  who: string;
  amount: string;
  message: string;
  status: StatusKey;
  group: Group;
  createdAt: string;
};

/** Which filter a tilbud belongs to, and how its pill reads. An unanswered tilbud past its date has run out. */
export function sentStatus(p: Pick<Proposal, 'status' | 'expiresAt'>, now: Date): { status: StatusKey; group: Group } {
  if (p.status === 'ACCEPTED') return { status: 'acc', group: 'acc' };
  if (p.status === 'WITHDRAWN') return { status: 'wd', group: 'end' };
  if (p.status === 'DECLINED') return { status: 'dec', group: 'end' };
  if (p.status === 'CANCELLED') return { status: 'cancelled', group: 'end' };
  if (p.expiresAt && Date.parse(p.expiresAt) < now.getTime()) return { status: 'exp', group: 'end' };
  return { status: 'pend', group: 'pend' };
}

const PILL: Record<StatusKey, PillTone> = { acc: 'green', pend: 'sand', dec: 'sand', wd: 'sand', exp: 'sand', done: 'green', cancelled: 'sand' };

/**
 * Ny-MineTilbud – «Tilbud du har sendt» (adults; design/final-2027/source/Ny-MineTilbud.html): every tilbud I
 * gave on someone else's oppdrag, filtered Alle · Venter · Godtatt · Avsluttet with counts from the same list.
 * A waiting one can be withdrawn (asks first), an accepted one opens its avtale. Youth accounts keep their own
 * «Mine tilbud» inside /ung (rule 5), so they never land here.
 */
export function MineTilbudScreen() {
  const me = useCurrentUser();
  const qc = useQueryClient();
  const sent = useSentProposals(!!me.id);
  const convs = useConversations();
  const [filter, setFilter] = useState<Filter>('all');
  const [how, setHow] = useState(false);
  const [withdrawing, setWithdrawing] = useState<SentRow | null>(null);
  const [now] = useState(() => new Date());
  const respond = useRespondToProposal(withdrawing?.conversationId ?? '');
  const ids = [...new Set((sent.data ?? []).map((p) => p.listingId))];
  const listings = useListingsByIds(ids);

  const rows = useMemo<SentRow[]>(() => {
    return (sent.data ?? [])
      .filter((p) => p.status !== 'DRAFT')
      .map((p) => {
        const conv = (convs.data ?? []).find((c) => c.id === p.conversationId);
        const l = listings[p.listingId];
        return { p, conv, l };
      })
      // only tilbud on other people's oppdrag: on my own «Tilbyr hjelp» I send the tilbud too, but that is my post
      .filter(({ conv, l }) => (conv?.listing.type ?? l?.type ?? 'TASK_REQUEST') === 'TASK_REQUEST')
      .map(({ p, conv, l }) => ({
        id: p.id,
        listingId: p.listingId,
        conversationId: p.conversationId,
        title: conv?.listing.title ?? l?.title ?? '',
        who: conv?.counterpart.displayName ?? l?.owner.displayName ?? '',
        amount: formatProposalPrice(p),
        message: p.message?.trim() ?? '',
        createdAt: p.createdAt,
        ...sentStatus(p, now),
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [sent.data, convs.data, listings, now]);

  const count = (f: Filter) => rows.filter((r) => f === 'all' || r.group === f).length;
  const shown = rows.filter((r) => filter === 'all' || r.group === filter);
  const retrying = sent.isFetching;

  const doWithdraw = async () => {
    if (!withdrawing) return;
    try {
      await respond.mutateAsync({ proposalId: withdrawing.id, event: 'WITHDRAW', actor: 'PROPOSER' });
      void qc.invalidateQueries({ queryKey: ['proposals'] });
      void qc.invalidateQueries({ queryKey: ['offer-count'] });
      setWithdrawing(null);
      toast.success(s.withdrawn, { icon: 'check' });
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError));
    }
  };

  return (
    <Screen
      white
      header={
        <SubHeader
          title={s.title}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/meg'))}
          right={<IconButton icon="info" variant="flat" accessibilityLabel={s.how} onPress={() => setHow(true)} testID="sent-how" />}
        />
      }
    >
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.intro}>{s.intro}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} accessibilityRole="tablist">
          {FILTERS.map((f) => (
            <Chip
              key={f}
              label={s.filters[f]}
              count={sent.data ? count(f) : undefined}
              size="sm"
              selected={filter === f}
              onPress={() => setFilter(f)}
              testID={`sent-filter-${f}`}
            />
          ))}
        </ScrollView>

        {sent.isLoading ? (
          <View style={styles.px} accessibilityLabel={s.loading}>
            {Array.from({ length: SKELETON_ROWS }, (_, i) => (
              <Skeleton key={i} height={150} radius={radius.m} style={styles.mt14} />
            ))}
          </View>
        ) : sent.isError ? (
          <View style={styles.state}>
            <ErrorState onRetry={() => void sent.refetch()} retrying={retrying} />
          </View>
        ) : sent.isPaused && !sent.data ? (
          <View style={styles.state}>
            <ErrorState title={nb.state.offlineTitle} body={nb.state.offline} onRetry={() => void sent.refetch()} retrying={retrying} />
          </View>
        ) : shown.length ? (
          shown.map((r) => <Row key={r.id} row={r} onWithdraw={() => setWithdrawing(r)} />)
        ) : (
          <View style={styles.state}>
            <EmptyState icon="tag" title={s.emptyTitle} body={s.emptyBody} actionLabel={s.find} onAction={() => safePush('/oppdrag-liste')} compact ink />
          </View>
        )}

        <PaymentNote style={styles.note} />
      </ScrollView>

      <ConfirmSheet
        visible={!!withdrawing}
        onClose={() => setWithdrawing(null)}
        title={s.wdTitle}
        body={s.wdBody}
        confirmLabel={s.wdConfirm}
        confirmVariant="danger"
        cancelLabel={nb.xo.cancel}
        loading={respond.isPending}
        onConfirm={doWithdraw}
      />
      <Sheet visible={how} onClose={() => setHow(false)} title={s.how} testID="sent-how-sheet">
        <Text style={styles.howBody}>{s.howBody}</Text>
        <Button label={s.howOk} onPress={() => setHow(false)} style={styles.mt16} />
      </Sheet>
    </Screen>
  );
}

/** `.um-r` – the oppdrag (opens it), the status, who and the amount, my message, and what I can do now. */
function Row({ row, onWithdraw }: { row: SentRow; onWithdraw: () => void }) {
  return (
    <View style={styles.row} testID={`sent-row-${row.id}`}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={s.open(row.title)}
          onPress={() => safePush(`/oppdrag/${row.listingId}`)}
          hitSlop={{ top: 12, bottom: 12 }}
          style={({ pressed }) => [styles.flex, pressed && styles.dim]}
        >
          <Text style={text.umTitle} numberOfLines={2}>
            {row.title}
          </Text>
        </Pressable>
        <Pill label={s.status[row.status]} tone={PILL[row.status]} />
      </View>
      <Text style={[text.umSub, styles.mt3]} numberOfLines={1}>
        {s.rowSub(row.who, row.amount)}
      </Text>
      {row.message ? <Text style={[text.umMsg, styles.msg]}>{row.message}</Text> : null}
      {row.group === 'acc' ? (
        <View style={styles.acts}>
          <Button label={s.seeAgreement} size="sm" block={false} onPress={() => safePush(`/avtale/${row.id}`)} />
          <Button label={s.chat} size="sm" variant="fill" block={false} onPress={() => safePush(`/chat/${row.conversationId}`)} />
        </View>
      ) : row.group === 'pend' ? (
        <View style={styles.acts}>
          <Button label={s.chat} size="sm" variant="fill" block={false} onPress={() => safePush(`/chat/${row.conversationId}`)} />
          <Button label={s.withdraw} size="sm" variant="outline" block={false} onPress={onWithdraw} testID={`withdraw-${row.id}`} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 40 },
  px: { paddingHorizontal: screenPadding },
  flex: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.7 },
  mt3: { marginTop: 3 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  intro: { ...text.tSmall, color: colors.mute, paddingHorizontal: screenPadding },
  // `.xfl`
  filters: { gap: 8, paddingHorizontal: screenPadding, paddingTop: 14, paddingBottom: 4 },
  state: { paddingHorizontal: screenPadding, paddingTop: 24 },
  // `.um-r`
  row: { paddingVertical: 14, paddingHorizontal: screenPadding, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  msg: { marginTop: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.m, backgroundColor: colors.line2 },
  acts: { flexDirection: 'row', gap: 8, marginTop: 10 },
  note: { marginTop: 16, marginHorizontal: screenPadding },
  howBody: { ...text.body, color: colors.mute },
});

import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import nb from '@/i18n/nb';
import type { Listing, ListingStatus } from '@/domain/types';
import { formatProposalPrice } from '@/domain/price';
import { useConversations, useListingsByIds, useMyListings, useRespondToProposal, useSentProposals, useSetListingStatus } from '@/api/queries';
import { sentStatus, type SentRow } from '@/screens/MineTilbudScreen';
import { listingPlace } from '@/components/OppdragCard';
import { homePrice } from '@/components/oppdrag/HomeParts';
import { serverMessage } from '@/lib/errors';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, screenPadding, text } from '@/theme/theme';
import {
  Button,
  Chip,
  ConfirmSheet,
  EmptyState,
  ErrorState,
  IconButton,
  PaymentNote,
  Pill,
  Sheet,
  Skeleton,
  SubHeader,
  Tabs,
  Toggle,
  type PillTone,
} from '@/components/ui';

const t = nb.xUng.offers;
const FILTERS = ['all', 'pend', 'acc', 'end'] as const;
type Filter = (typeof FILTERS)[number];
export type OffersTab = 'sent' | 'off';
const SKELETON_ROWS = 3;
const PILL: Record<SentRow['status'], PillTone> = { acc: 'green', pend: 'sand', dec: 'sand', wd: 'sand', exp: 'sand', done: 'green', cancelled: 'sand' };
/** «Det jeg tilbyr»: the offers that can be switched on and off (ended and removed ones live on Mine oppføringer). */
const SWITCHABLE: ListingStatus[] = ['PUBLISHED', 'ACTIVE', 'RECEIVING_OFFERS', 'PAUSED'];

export type YouthSent = {
  rows: SentRow[];
  loading: boolean;
  error: boolean;
  offline: boolean;
  retrying: boolean;
  refetch: () => void;
};

/**
 * Every tilbud this youth gave on someone else's oppdrag, newest first, with its group (Venter · Godtatt ·
 * Avsluttet). One source for «Mine tilbud», the «{n} venter» lines on Hjem and Meg, «{n} tilbud» and the
 * «Tilbud sendt» tags (change log §3).
 */
export function useYouthSent(enabled: boolean): YouthSent {
  const sent = useSentProposals(enabled);
  const convs = useConversations();
  const listings = useListingsByIds([...new Set((sent.data ?? []).map((p) => p.listingId))]);
  const [now] = useState(() => new Date());
  const rows = useMemo<SentRow[]>(
    () =>
      (sent.data ?? [])
        .filter((p) => p.status !== 'DRAFT')
        .map((p) => ({ p, conv: (convs.data ?? []).find((c) => c.id === p.conversationId), l: listings[p.listingId] }))
        // only tilbud on other people's oppdrag: on the youth's own «Tilbyr hjelp» the tilbud is sent from the chat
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
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [sent.data, convs.data, listings, now],
  );
  return {
    rows,
    loading: sent.isLoading,
    error: sent.isError,
    offline: sent.isPaused && !sent.data,
    retrying: sent.isFetching,
    refetch: () => void sent.refetch(),
  };
}

/** The youth's own «Tilbyr hjelp» posts that can be paused or switched back on. */
export function useYouthOffers() {
  const mine = useMyListings('SERVICE_OFFER');
  const offers = (mine.data ?? []).filter((l) => SWITCHABLE.includes(l.status));
  return { offers, active: offers.filter((l) => l.status !== 'PAUSED').length, query: mine };
}

/**
 * Ung · Mine tilbud (design/final-2027/source/Ny-UngMineTilbud.html): «Tilbud sendt» with Alle · Venter · Godtatt
 * · Avsluttet and their counts, a waiting one can be withdrawn (asks first), an accepted one opens its avtale; and
 * «Det jeg tilbyr», where each «Tilbyr hjelp» post is switched on or off. Inside /ung, so the youth bar stays.
 */
export function YouthOffers({ sent, tab, onTab, onBack, onFind }: { sent: YouthSent; tab: OffersTab; onTab: (t: OffersTab) => void; onBack: () => void; onFind: () => void }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('all');
  const [how, setHow] = useState(false);
  const [withdrawing, setWithdrawing] = useState<SentRow | null>(null);
  const respond = useRespondToProposal(withdrawing?.conversationId ?? '');
  const { offers, query } = useYouthOffers();
  const setStatus = useSetListingStatus();
  const rows = sent.rows;
  const count = (f: Filter) => rows.filter((r) => f === 'all' || r.group === f).length;
  const shown = rows.filter((r) => filter === 'all' || r.group === filter);

  const doWithdraw = async () => {
    if (!withdrawing) return;
    try {
      await respond.mutateAsync({ proposalId: withdrawing.id, event: 'WITHDRAW', actor: 'PROPOSER' });
      void qc.invalidateQueries({ queryKey: ['proposals'] });
      void qc.invalidateQueries({ queryKey: ['offer-count'] });
      setWithdrawing(null);
      toast.success(t.withdrawn, { icon: 'check' });
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError));
    }
  };

  const toggle = (l: Listing) => {
    const on = l.status !== 'PAUSED';
    setStatus.mutate(
      { id: l.id, status: on ? 'PAUSED' : 'PUBLISHED' },
      {
        onSuccess: () => toast.success(on ? t.paused : t.activeAgain, { icon: 'check' }),
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  };

  return (
    <View style={styles.flex}>
      <SubHeader title={t.title} onBack={onBack} right={<IconButton icon="info" variant="flat" accessibilityLabel={t.how} onPress={() => setHow(true)} testID="youth-offers-how" />} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Tabs tabs={[{ value: 'sent', label: t.tabs.sent }, { value: 'off', label: t.tabs.off }]} value={tab} onChange={onTab} />

        {tab === 'sent' ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
              {FILTERS.map((f) => (
                <Chip
                  key={f}
                  label={t.filters[f]}
                  count={sent.loading ? undefined : count(f)}
                  size="sm"
                  selected={filter === f}
                  onPress={() => setFilter(f)}
                  testID={`youth-filter-${f}`}
                />
              ))}
            </ScrollView>
            {sent.loading ? (
              <View style={styles.px} accessibilityLabel={t.loading}>
                {Array.from({ length: SKELETON_ROWS }, (_, i) => (
                  <Skeleton key={i} height={150} radius={radius.m} style={styles.mt14} />
                ))}
              </View>
            ) : sent.error ? (
              <ErrorState onRetry={sent.refetch} retrying={sent.retrying} />
            ) : sent.offline ? (
              <ErrorState title={nb.state.offlineTitle} body={nb.state.offline} onRetry={sent.refetch} retrying={sent.retrying} />
            ) : shown.length ? (
              shown.map((r) => <SentRowView key={r.id} row={r} onWithdraw={() => setWithdrawing(r)} />)
            ) : (
              <EmptyState icon="tag" title={t.emptyTitle} body={t.emptyBody} actionLabel={t.find} onAction={onFind} compact ink />
            )}
          </>
        ) : (
          <>
            {query.isLoading ? (
              <View style={styles.px}>
                <Skeleton height={64} radius={radius.m} style={styles.mt14} />
              </View>
            ) : query.isError ? (
              <ErrorState onRetry={() => void query.refetch()} retrying={query.isFetching} />
            ) : offers.length ? (
              offers.map((l) => <OfferRow key={l.id} listing={l} onToggle={() => toggle(l)} />)
            ) : (
              <EmptyState icon="sparkle" title={t.noOffersTitle} body={t.noOffersBody} compact />
            )}
            <View style={styles.newWrap}>
              <Button label={t.offerNew} icon="plus" variant="outline" onPress={() => safePush('/legg-ut/tilbyr')} />
            </View>
          </>
        )}

        <PaymentNote divider style={styles.note} />
      </ScrollView>

      <ConfirmSheet
        visible={!!withdrawing}
        onClose={() => setWithdrawing(null)}
        title={t.wdTitle}
        body={t.wdBody}
        confirmLabel={t.wdConfirm}
        confirmVariant="danger"
        cancelLabel={nb.xUng.cancel}
        loading={respond.isPending}
        onConfirm={doWithdraw}
      />
      <Sheet visible={how} onClose={() => setHow(false)} title={t.how} testID="youth-offers-how-sheet">
        <Text style={styles.howBody}>{t.howBody}</Text>
        <Button label={nb.xUng.ok} onPress={() => setHow(false)} style={styles.mt16} />
      </Sheet>
    </View>
  );
}

/** `.um-r` – the oppdrag (opens it), the status, who and the amount, my message, and what I can do now. */
function SentRowView({ row, onWithdraw }: { row: SentRow; onWithdraw: () => void }) {
  return (
    <View style={styles.row} testID={`youth-sent-${row.id}`}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t.open(row.title)}
          onPress={() => safePush(`/oppdrag/${row.listingId}`)}
          hitSlop={{ top: 12, bottom: 12 }}
          style={({ pressed }) => [styles.flex, pressed && styles.dim]}
        >
          <Text style={text.umTitle} numberOfLines={2}>
            {row.title}
          </Text>
        </Pressable>
        <Pill label={nb.xo.sent.status[row.status]} tone={PILL[row.status]} />
      </View>
      <Text style={[text.umSub, styles.mt3]} numberOfLines={1}>
        {t.rowSub(row.who, row.amount)}
      </Text>
      {row.message ? <Text style={[text.umMsg, styles.msg]}>{row.message}</Text> : null}
      {row.group === 'acc' ? (
        <View style={styles.acts}>
          <Button label={t.seeAgreement} size="sm" block={false} onPress={() => safePush(`/avtale/${row.id}`)} />
          <Button label={t.chat} size="sm" variant="fill" block={false} onPress={() => safePush(`/chat/${row.conversationId}`)} />
        </View>
      ) : row.group === 'pend' ? (
        <View style={styles.acts}>
          <Button label={t.chat} size="sm" variant="fill" block={false} onPress={() => safePush(`/chat/${row.conversationId}`)} />
          <Button label={t.withdraw} size="sm" variant="outline" block={false} onPress={onWithdraw} testID={`youth-withdraw-${row.id}`} />
        </View>
      ) : null}
    </View>
  );
}

/** `.um-of` – title and «area · price» (or «Pauset – skjult fra søk»), the switch on the right as a sibling. */
function OfferRow({ listing: l, onToggle }: { listing: Listing; onToggle: () => void }) {
  const on = l.status !== 'PAUSED';
  const sub = on ? `${listingPlace(l)} · ${homePrice(l)}` : t.pausedSub;
  return (
    <View style={styles.of} testID={`youth-offer-${l.id}`}>
      <Pressable accessibilityRole="link" accessibilityLabel={t.openOffer(l.title)} onPress={() => safePush(`/oppdrag/${l.id}`)} style={({ pressed }) => [styles.flex, pressed && styles.dim]}>
        <Text style={styles.ofTitle} numberOfLines={2}>
          {l.title}
        </Text>
        <Text style={[text.umSub, styles.mt3]} numberOfLines={1}>
          {sub}
        </Text>
      </Pressable>
      <Toggle value={on} onValueChange={onToggle} accessibilityLabel={t.toggleA11y(l.title)} tone="ok" />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  content: { paddingBottom: 140 },
  px: { paddingHorizontal: screenPadding },
  dim: { opacity: 0.7 },
  mt3: { marginTop: 3 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  // `.xfl`
  filters: { gap: 8, paddingHorizontal: screenPadding, paddingTop: 14, paddingBottom: 4 },
  // `.um-r`
  row: { paddingVertical: 14, paddingHorizontal: screenPadding, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  msg: { marginTop: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.s, backgroundColor: colors.line2 },
  acts: { flexDirection: 'row', gap: 8, marginTop: 10 },
  // `.um-of`
  of: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: screenPadding, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  ofTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, color: colors.ink },
  newWrap: { paddingTop: 16, paddingHorizontal: screenPadding },
  note: { marginHorizontal: screenPadding, marginTop: 16 },
  howBody: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute },
});

import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Proposal, PublicProfile } from '@/domain/types';
import { formatProposalPrice } from '@/domain/price';
import { isExpiredProposal, isTakenListing } from '@/domain/editing';
import nb from '@/i18n/nb';
import { useListing, useProfilesByIds, useProposalsForListing, useReliability, useRespondToProposal } from '@/api/queries';
import { formatTime, shortDate } from '@/lib/datetime';
import { agreedDate } from '@/lib/deviceCalendar';
import { haptics } from '@/lib/haptics';
import { serverMessage } from '@/lib/errors';
import { toast, useToastOffset } from '@/lib/toast';
import { colors, radius, shadow, text } from '@/theme/theme';
import { GodtaSheet } from '@/components/TilbudSheets';
import { BAR_SPACE, BottomBar, firstName, ratingText } from '@/components/avtale/Xa';
import { Avatar, Button, EmptyState, ErrorState, PaymentNote, Radio, Skeleton, SubHeader } from '@/components/ui';

/** The grid has room for three columns on a phone (`.sm-hd` 104px + 3 × 1fr). */
const MAX_COLS = 3;
/** Fewer completed jobs than this reads «Ny her». */
const NEW_HERE_BELOW = 3;
/** Comparing needs at least two open tilbud. */
const MIN_COLS = 2;
const OPEN = ['SENT', 'REVISION_PENDING'];

type Col = { p: Proposal; from?: PublicProfile; first: string };

/** Sort key for «Tidligst»: the offered time, tilbud without a day last. */
const whenKey = (p: Proposal) => agreedDate(p)?.getTime() ?? Number.MAX_SAFE_INTEGER;
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** ['søn 27. des', 'kl. 09:00'] from the real timestamp, else the free text as it was typed. */
function whenParts(p: Proposal): [string, string | undefined] {
  if (p.scheduledAt) return [lowerFirst(shortDate(p.scheduledAt)), `kl. ${formatTime(p.scheduledAt)}`];
  const [day, time] = (p.scheduledText ?? '–').split(/ (?=kl\. )/);
  return [lowerFirst(day), time];
}

/**
 * Sammenlign tilbud (design/final-2027/source/Ny-Sammenlign.html): two or three tilbud side by side – price,
 * time, duration, rating, jobs, «Møter opp», forbehold and Vipps – with «Lavest», «Tidligst» and «Best» marked.
 * Tap a neighbour's column head to pick it, then «Godta» right here.
 * `picked`: the tilbud ticked on Mottatte tilbud (otherwise the first three open ones, cheapest first).
 */
export function SammenlignTilbudScreen({ listingId, picked }: { listingId: string; picked?: string[] }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data: listing } = useListing(listingId);
  const { data, isLoading, isError, isFetching, refetch } = useProposalsForListing(listingId);
  const [sel, setSel] = useState<string | null>(null);
  const [godta, setGodta] = useState(false);
  const t = nb.xa.sm;
  useToastOffset(BAR_SPACE);

  const proposals = useMemo(() => {
    const open = (data ?? []).filter((p) => OPEN.includes(p.status) && !isExpiredProposal(p));
    const chosen = picked?.length ? open.filter((p) => picked.includes(p.id)) : [];
    return (chosen.length >= MIN_COLS ? chosen : open).slice(0, MAX_COLS);
  }, [data, picked]);
  const profiles = useProfilesByIds(useMemo(() => proposals.map((p) => p.fromProfileId), [proposals]));
  const cols: Col[] = proposals
    .map((p) => {
      const from = profiles[p.fromProfileId];
      return { p, from, first: firstName(from?.displayName) };
    })
    .sort((a, b) => a.p.price.amountMinor - b.p.price.amountMinor);
  const selCol = cols.find((c) => c.p.id === sel);
  const respond = useRespondToProposal(selCol?.p.conversationId ?? '');
  const taken = !!listing && isTakenListing(listing.status);
  const back = () => (router.canGoBack() ? router.back() : router.replace(`/tilbud?oppdrag=${listingId}`));
  const header = <SubHeader title={t.title} onBack={back} />;

  if (isLoading || isError || cols.length < MIN_COLS || taken) {
    return (
      <View style={styles.wrap}>
        {header}
        {isLoading ? (
          <View style={styles.skel} accessibilityLabel={nb.xa.mt.loading}>
            <Skeleton height={16} width={220} />
            <Skeleton height={96} radius={radius.m} />
            <Skeleton height={320} radius={radius.m} />
          </View>
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} retrying={isFetching} />
        ) : (
          <EmptyState icon="checks" title={t.empty} body={t.emptySub} actionLabel={t.toOffers} onAction={() => router.replace(`/tilbud?oppdrag=${listingId}`)} />
        )}
      </View>
    );
  }

  const minP = Math.min(...cols.map((c) => c.p.price.amountMinor));
  const rated = cols.filter((c) => c.from?.rating?.count);
  const bestR = rated.length ? Math.max(...rated.map((c) => c.from!.rating!.average)) : null;
  const minWhen = Math.min(...cols.map((c) => whenKey(c.p)));

  const accept = async () => {
    if (!selCol) return false;
    try {
      await respond.mutateAsync({ proposalId: selCol.p.id, event: 'ACCEPT', actor: 'RECIPIENT' });
      haptics.success();
      return true;
    } catch (e) {
      // the database's own reason (a review owed, the oppdrag already taken …)
      toast.error(serverMessage(e, nb.toast.genericError));
      return false;
    }
  };

  const rows: { label: string; cell: (c: Col) => CellValue }[] = [
    { label: t.rows.price, cell: (c) => ({ v: formatProposalPrice(c.p), best: c.p.price.amountMinor === minP ? t.lowest : undefined }) },
    {
      label: t.rows.when,
      cell: (c) => {
        const [day, time] = whenParts(c.p);
        return { v: day, sub: time, best: whenKey(c.p) === minWhen && minWhen !== Number.MAX_SAFE_INTEGER ? t.earliest : undefined };
      },
    },
    { label: t.rows.duration, cell: (c) => ({ v: c.p.durationText ?? listing?.task?.durationText ?? '–' }) },
    {
      label: t.rows.rating,
      cell: (c) =>
        c.from?.rating?.count
          ? { v: `★ ${ratingText(c.from.rating.average)}`, sub: t.reviews(c.from.rating.count), best: c.from.rating.average === bestR ? t.best : undefined }
          : { v: '–', sub: t.noRating },
    },
    {
      label: t.rows.jobs,
      cell: (c) => {
        const n = c.from?.completedTasks ?? 0;
        return { v: String(n), sub: n < NEW_HERE_BELOW ? t.newHere : undefined };
      },
    },
  ];
  const tail: { label: string; cell: (c: Col) => CellValue }[] = [
    { label: t.rows.caveats, cell: (c) => ({ v: c.p.caveats || t.none }) },
    // every account is made with Vipps, so this is always ticked
    { label: t.rows.vipps, cell: () => ({ v: '✓', label: t.yes }) },
  ];

  return (
    <View style={styles.wrap}>
      {header}
      <ScrollView contentContainerStyle={{ paddingBottom: BAR_SPACE + insets.bottom }} stickyHeaderIndices={[1]} showsVerticalScrollIndicator={false}>
        <Text style={[text.meta, styles.intro]}>{t.intro(listing?.title ?? '')}</Text>
        {/* `.sm-hd` – the column heads are the radio buttons */}
        <View style={styles.hd} accessibilityRole="radiogroup" accessibilityLabel={t.pick}>
          <View style={styles.labelCol} />
          {cols.map((c) => {
            const on = sel === c.p.id;
            return (
              <Pressable
                key={c.p.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t.colAria(c.from?.displayName ?? '', formatProposalPrice(c.p))}
                onPress={() => setSel(c.p.id)}
                style={[styles.head, on && styles.headOn]}
              >
                <View style={[styles.avRing, on && styles.avRingOn]}>
                  <Avatar initials={c.from?.initials ?? '·'} uri={c.from?.avatarUrl} seed={c.p.fromProfileId} size={48} />
                </View>
                <Text style={text.xaSmHd} numberOfLines={1}>
                  {c.first}
                </Text>
                {c.p.availableTodayAt ? (
                  <Text style={[text.xaSmBest, styles.center]} numberOfLines={1}>
                    {t.canToday}
                  </Text>
                ) : null}
                <Radio selected={on} />
              </Pressable>
            );
          })}
        </View>
        <View>
          {rows.map((r) => (
            <CompareRow key={r.label} label={r.label} cols={cols} sel={sel} cell={r.cell} />
          ))}
          <ShowsUpRow cols={cols} sel={sel} />
          {tail.map((r) => (
            <CompareRow key={r.label} label={r.label} cols={cols} sel={sel} cell={r.cell} />
          ))}
        </View>
        <PaymentNote divider />
      </ScrollView>

      {/* `.sm-bar` */}
      <BottomBar style={styles.barGap}>
        <View style={styles.flex}>
          <Text style={text.xaSmBarB} numberOfLines={1}>
            {selCol ? t.barTitle(selCol.first, formatProposalPrice(selCol.p)) : t.pickOne}
          </Text>
          <Text style={[text.xaBarSmall, styles.mt2]} numberOfLines={1}>
            {selCol ? whenParts(selCol.p).filter(Boolean).join(' ') : t.pickOneSub}
          </Text>
        </View>
        <Button label={t.godta} block={false} inactive={!selCol} onPress={() => (selCol ? setGodta(true) : undefined)} testID="sm-godta" />
      </BottomBar>

      {selCol ? (
        <GodtaSheet
          key={selCol.p.id}
          visible={godta}
          onClose={() => setGodta(false)}
          first={selCol.first}
          onConfirm={accept}
          onAgreement={() => router.replace(`/avtale/${selCol.p.id}`)}
        />
      ) : null}
    </View>
  );
}

type CellValue = { v: string; sub?: string; best?: string; label?: string };

/** `.sm-r` – a label column, then one value per neighbour; the picked column is lime-tinted. */
function CompareRow({ label, cols, sel, cell }: { label: string; cols: Col[]; sel: string | null; cell: (c: Col) => CellValue }) {
  return (
    <View style={styles.row}>
      <Text style={[text.xaSmLabel, styles.labelCol, styles.lab]}>{label}</Text>
      {cols.map((c) => (
        <Cell key={c.p.id} on={sel === c.p.id} {...cell(c)} />
      ))}
    </View>
  );
}

function Cell({ v, sub, best, label, on }: CellValue & { on: boolean }) {
  return (
    <View style={[styles.cell, on && styles.cellOn]} accessible accessibilityLabel={[label ?? v, sub, best].filter(Boolean).join(', ')}>
      <Text style={text.xaSmVal}>{v}</Text>
      {sub ? <Text style={[text.xaSmSub, styles.mt3]}>{sub}</Text> : null}
      {best ? (
        <View style={styles.best}>
          <Text style={text.xaSmBest}>{best}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** «Møter opp» needs each helper's reliability (0074 counts no-shows), so its row loads them itself. */
function ShowsUpRow({ cols, sel }: { cols: Col[]; sel: string | null }) {
  return (
    <View style={styles.row}>
      <Text style={[text.xaSmLabel, styles.labelCol, styles.lab]}>{nb.xa.sm.rows.showsUp}</Text>
      {cols.map((c) => (
        <ShowsUpCell key={c.p.id} profileId={c.p.fromProfileId} on={sel === c.p.id} />
      ))}
    </View>
  );
}

function ShowsUpCell({ profileId, on }: { profileId: string; on: boolean }) {
  const r = useReliability(profileId).data;
  if (r?.showsUp == null) return <Cell v="–" sub={nb.xa.sm.tooFew} on={on} />;
  return <Cell v={`${r.showsUp} %`} on={on} />;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.white },
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  mt2: { marginTop: 2 },
  mt3: { marginTop: 3 },
  skel: { gap: 12, padding: 20 },
  intro: { marginHorizontal: 20, marginBottom: 8 },
  // `.sm-hd`: 104px + columns, padding 6 12 0 0, white, line under it; sticky
  hd: { flexDirection: 'row', paddingTop: 6, paddingRight: 12, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  labelCol: { width: 104 },
  // `.sm-hd .c`: gap 6, padding 8 2 12, radius 16 16 0 0; on = lime tint
  head: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6, paddingTop: 8, paddingHorizontal: 2, paddingBottom: 12, borderTopLeftRadius: radius.m, borderTopRightRadius: radius.m },
  headOn: { backgroundColor: colors.limeTint },
  avRing: { borderRadius: 26, padding: 2, backgroundColor: colors.white },
  avRingOn: { backgroundColor: colors.ink },
  // `.sm-r`: line2 divider; `.l` padding 14 8 14 20; `.v` padding 14 4
  row: { flexDirection: 'row', paddingRight: 12, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  lab: { paddingVertical: 14, paddingLeft: 20, paddingRight: 8 },
  cell: { flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 4 },
  cellOn: { backgroundColor: colors.limeTint },
  // `.best`: margin-top 5, padding 2 6, radius 6, ok tint
  best: { marginTop: 5, paddingVertical: 2, paddingHorizontal: 6, borderRadius: radius.xaBest, backgroundColor: colors.okTint },
  barGap: { gap: 12, ...shadow.hairlineTop },
});

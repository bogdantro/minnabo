import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Proposal, PublicProfile } from '@/domain/types';
import { formatPrice, groupThousands } from '@/domain/price';
import { budgetKr } from '@/domain/newHelper';
import { isExpiredProposal, isTakenListing } from '@/domain/editing';
import nb from '@/i18n/nb';
import { useListing, useProfilesByIds, useProposalsForListing, useReliability, useReplyMinutes, useRespondToProposal } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { formatTime, replyTime, shortDate } from '@/lib/datetime';
import { agreedDate } from '@/lib/deviceCalendar';
import { haptics } from '@/lib/haptics';
import { serverMessage } from '@/lib/errors';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, screenPadding, shadow, sizes, text } from '@/theme/theme';
import { AcceptedOverlay, GodtaSheet, type AgreementSummary } from '@/components/TilbudSheets';
import {
  ActionBar,
  Avatar,
  Button,
  Card,
  ErrorState,
  Icon,
  IconButton,
  OptionCard,
  PaymentNote,
  Radio,
  Screen,
  Sheet,
  Skeleton,
  SubHeader,
} from '@/components/ui';

type Sort = 'pris' | 'vurdering' | 'dato';
const SORTS: Sort[] = ['pris', 'vurdering', 'dato'];
/** The grid has room for three columns on a phone (`.sm-grid.n3`). */
const MAX_COLS = 3;
/** «Møter opp» this high counts as the best (design: ≥ 99 %). */
const SHOWS_UP_BEST = 99;
/** Fewer completed jobs than this reads «Ny her». */
const NEW_HERE_BELOW = 3;
const OPEN = ['SENT', 'REVISION_PENDING'];

type Col = { p: Proposal; from?: PublicProfile; kr: number; first: string };

/** Sort key for «Tidligst»: the offered time, tilbud without a day last. */
const whenKey = (p: Proposal) => agreedDate(p)?.getTime() ?? Number.MAX_SAFE_INTEGER;
/** 'søn 27. des' + 'kl. 09:00' from the real timestamp, else the free text as it was typed. */
function whenParts(p: Proposal): [string, string | undefined] {
  if (p.scheduledAt) return [shortDate(p.scheduledAt), `kl. ${formatTime(p.scheduledAt)}`];
  const [day, time] = (p.scheduledText ?? '–').split(/ (?=kl\. )/);
  return [day, time];
}

/**
 * Sammenlign (design/2027/screens/Sammenlign.dc.html): two or three tilbud side by side – price, time,
 * rating, jobs and «Møter opp», the best of each ticked. Pick a neighbour and «Godta» right here.
 * `picked`: the tilbud ticked on Mottatte tilbud (otherwise the first three open ones).
 */
export function SammenlignTilbudScreen({ listingId, picked }: { listingId: string; picked?: string[] }) {
  const router = useRouter();
  const me = useCurrentUser();
  const { data: listing } = useListing(listingId);
  const { data, isLoading, isError, isFetching, refetch } = useProposalsForListing(listingId);
  const [sort, setSort] = useState<Sort>('pris');
  const [sel, setSel] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'sort' | 'more' | 'godta' | null>(null);
  const [success, setSuccess] = useState(false);
  const t = nb.tb27.sm;

  const proposals = useMemo(() => {
    const open = (data ?? []).filter((p) => OPEN.includes(p.status) && !isExpiredProposal(p));
    const chosen = picked?.length ? open.filter((p) => picked.includes(p.id)) : [];
    return (chosen.length >= 2 ? chosen : open).slice(0, MAX_COLS);
  }, [data, picked]);
  const profiles = useProfilesByIds(useMemo(() => proposals.map((p) => p.fromProfileId), [proposals]));
  const cols: Col[] = proposals.map((p) => {
    const from = profiles[p.fromProfileId];
    return { p, from, kr: Math.round(p.price.amountMinor / 100), first: (from?.displayName ?? '').split(' ')[0] };
  });
  const sorted = [...cols].sort((a, b) => {
    if (sort === 'vurdering') return (b.from?.rating?.average ?? 0) - (a.from?.rating?.average ?? 0);
    if (sort === 'dato') return whenKey(a.p) - whenKey(b.p);
    return a.kr - b.kr;
  });
  const selCol = cols.find((c) => c.p.id === sel);
  const respond = useRespondToProposal(selCol?.p.conversationId ?? '');
  const taken = !!listing && isTakenListing(listing.status);
  const place = listing?.location.place || listing?.location.municipality;

  const header = (
    <SubHeader
      title={t.title}
      subtitle={listing?.title}
      onBack={() => (router.canGoBack() ? router.back() : router.replace(`/tilbud?oppdrag=${listingId}`))}
      right={cols.length ? <IconButton icon="sliders" variant="ghost" accessibilityLabel={t.sortAria(t.sorts[sort])} onPress={() => setSheet('sort')} /> : undefined}
    />
  );

  if (isLoading || isError || cols.length === 0 || taken) {
    return (
      <Screen header={header}>
        {isLoading ? (
          <View style={[styles.px, styles.skel]}>
            <Skeleton height={130} radius={radius.card} />
            <Skeleton height={380} radius={radius.card} />
          </View>
        ) : isError ? (
          <View style={styles.errorBox}>
            <ErrorState onRetry={() => void refetch()} retrying={isFetching} />
          </View>
        ) : (
          <View style={styles.errorBox}>
            <ErrorState title={t.empty} onRetry={() => void refetch()} />
          </View>
        )}
      </Screen>
    );
  }

  const minP = Math.min(...cols.map((c) => c.kr));
  const maxP = Math.max(...cols.map((c) => c.kr));
  const rated = cols.filter((c) => c.from?.rating?.count);
  const bestR = rated.length ? Math.max(...rated.map((c) => c.from!.rating!.average)) : null;
  const minWhen = Math.min(...cols.map((c) => whenKey(c.p)));
  const maxJobs = Math.max(...cols.map((c) => c.from?.completedTasks ?? 0));
  const budget = listing ? budgetKr(listing) : null;

  const summary: AgreementSummary | null = selCol
    ? { task: listing?.title ?? '', helper: '', price: formatPrice(selCol.p.price), when: selCol.p.scheduledText ?? whenParts(selCol.p).filter(Boolean).join(' '), place, caveats: selCol.p.caveats }
    : null;

  const accept = async () => {
    if (!selCol) return false;
    try {
      await respond.mutateAsync({ proposalId: selCol.p.id, event: 'ACCEPT', actor: 'RECIPIENT' });
      haptics.success();
      setSheet(null);
      setSuccess(true);
      return true;
    } catch (e) {
      // the database's own reason (a review owed, the oppdrag already taken …)
      toast.error(serverMessage(e, nb.toast.genericError));
      return false;
    }
  };

  return (
    <View style={styles.flex}>
      <Screen
        scroll
        spacer="foot"
        header={header}
        footer={
          selCol ? (
            <ActionBar title={selCol.from?.displayName ?? ''} sub={[formatPrice(selCol.p.price), whenParts(selCol.p)[0]].join(' · ')}>
              <Button label={t.godtaName(selCol.first)} block={false} onPress={() => setSheet('godta')} />
            </ActionBar>
          ) : (
            <ActionBar title={t.pickOne} sub={t.pickOneSub}>
              <Button label={t.godta} block={false} disabled onPress={() => undefined} />
            </ActionBar>
          )
        }
      >
        {/* heads */}
        <View style={[styles.px, styles.grid, styles.mt12]} accessibilityRole="radiogroup" accessibilityLabel={t.pick}>
          {sorted.map((c) => {
            const on = sel === c.p.id;
            return (
              <Pressable
                key={c.p.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t.colAria(c.from?.displayName ?? '', formatPrice(c.p.price))}
                onPress={() => setSel(on ? null : c.p.id)}
                style={[styles.head, on ? styles.headOn : shadow.sh1]}
              >
                <Avatar initials={c.from?.initials ?? '·'} uri={c.from?.avatarUrl} seed={c.p.fromProfileId} size={48} verified />
                <Text style={styles.nm} numberOfLines={1}>
                  {c.first}
                </Text>
                {c.p.availableTodayAt ? <Text style={styles.today}>{t.canToday}</Text> : null}
                <Radio selected={on} />
              </Pressable>
            );
          })}
        </View>

        {/* the five rows */}
        <View style={[styles.px, styles.mt12]}>
          <Card style={styles.table}>
            <CompareRow first label={t.rows.price} cols={sorted} cell={(c) => ({ v: formatPrice(c.p.price), best: c.kr === minP && cols.length > 1 })} />
            <CompareRow
              label={t.rows.when}
              cols={sorted}
              cell={(c) => {
                const [day, time] = whenParts(c.p);
                return { v: day, sub: time, best: whenKey(c.p) === minWhen && minWhen !== Number.MAX_SAFE_INTEGER };
              }}
            />
            <CompareRow
              label={t.rows.rating}
              cols={sorted}
              cell={(c) =>
                c.from?.rating?.count
                  ? { v: c.from.rating.average.toFixed(1).replace('.', ','), sub: t.reviews(c.from.rating.count), best: c.from.rating.average === bestR }
                  : { v: '–', sub: t.noRating }
              }
            />
            <CompareRow
              label={t.rows.jobs}
              cols={sorted}
              cell={(c) => {
                const n = c.from?.completedTasks ?? 0;
                return { v: String(n), sub: n < NEW_HERE_BELOW ? t.newHere : undefined, best: n === maxJobs && n > 0 };
              }}
            />
            <ShowsUpRow cols={sorted} />
          </Card>
        </View>

        <View style={[styles.px, styles.mt8]}>
          <Pressable accessibilityRole="button" onPress={() => setSheet('more')} style={styles.more}>
            <Text style={text.more}>{t.moreDetails}</Text>
            <Icon name="right" size={16} color={colors.mute} />
          </Pressable>
        </View>
        <View style={[styles.px, styles.mt14]}>
          <PaymentNote />
        </View>
      </Screen>

      <Sheet visible={sheet === 'sort'} onClose={() => setSheet(null)} title={t.sortTitle} hideClose>
        <View style={styles.gap8} accessibilityRole="radiogroup" accessibilityLabel={t.sortBy}>
          {SORTS.map((s) => (
            <OptionCard
              key={s}
              selected={sort === s}
              onPress={() => {
                setSort(s);
                setSheet(null);
              }}
              accessibilityLabel={t.sorts[s]}
            >
              <Text style={[text.optionName, styles.flex]}>{t.sorts[s]}</Text>
              <Radio selected={sort === s} />
            </OptionCard>
          ))}
        </View>
      </Sheet>

      <Sheet visible={sheet === 'more'} onClose={() => setSheet(null)} title={t.moreDetails} hideClose scroll>
        <View style={[styles.grid, styles.pb6]}>
          {sorted.map((c) => (
            <View key={c.p.id} style={styles.cell}>
              <Avatar initials={c.from?.initials ?? '·'} uri={c.from?.avatarUrl} seed={c.p.fromProfileId} size={32} />
              <Text style={styles.small}>{c.first}</Text>
            </View>
          ))}
        </View>
        <MoreRow label={t.more.duration} cols={sorted} value={(c) => c.p.durationText ?? listing?.task?.durationText ?? '–'} />
        <View style={styles.rowLine}>
          <Text style={styles.lab}>{t.more.reply}</Text>
          <View style={styles.grid}>
            {sorted.map((c) => (
              <ReplyCell key={c.p.id} profileId={c.p.fromProfileId} />
            ))}
          </View>
        </View>
        <MoreRow label={t.more.livesIn} cols={sorted} value={(c) => c.from?.location.place || c.from?.location.municipality || '–'} />
        <MoreRow label={t.more.caveats} cols={sorted} value={(c) => c.p.caveats || t.none} />
        <MoreRow label={t.more.vipps} cols={sorted} value={() => t.yes} />
        <Text style={[text.cap, styles.mt8]}>{t.range(groupThousands(minP), groupThousands(maxP), budget != null ? groupThousands(budget) : null)}</Text>
      </Sheet>

      {selCol && summary ? (
        <GodtaSheet visible={sheet === 'godta'} onClose={() => setSheet(null)} first={selCol.first} title={t.godtaTitle(selCol.first)} summary={summary} onConfirm={accept} />
      ) : null}

      {success && selCol && summary ? (
        <AcceptedOverlay
          meInitials={me.initials}
          meAvatar={me.avatarUrl}
          them={{ initials: selCol.from?.initials ?? '·', avatarUrl: selCol.from?.avatarUrl, id: selCol.p.fromProfileId }}
          summary={summary}
          onClose={() => setSuccess(false)}
          onAgreement={() => router.replace(`/avtale/${selCol.p.id}`)}
          onChat={() => safePush(`/chat/${selCol.p.conversationId}`)}
        />
      ) : null}
    </View>
  );
}

type CellValue = { v: string; sub?: string; best?: boolean };

/** `.sm-row` – a label over one cell per column; the best value is bold with a green tick. */
function CompareRow({ label, cols, cell, first }: { label: string; cols: Col[]; cell: (c: Col) => CellValue; first?: boolean }) {
  return (
    <View style={[styles.rowLine, first && styles.rowFirst]}>
      <Text style={styles.lab}>{label}</Text>
      <View style={styles.grid}>
        {cols.map((c) => (
          <Cell key={c.p.id} {...cell(c)} />
        ))}
      </View>
    </View>
  );
}

function Cell({ v, sub, best }: CellValue) {
  return (
    <View style={styles.cell}>
      <View style={styles.cellTop}>
        <Text style={[styles.cellV, best && styles.cellBest]} numberOfLines={2}>
          {v}
        </Text>
        {best ? <View accessible accessibilityLabel={nb.tb27.sm.best}><Icon name="check" size={14} color={colors.ok} /></View> : null}
      </View>
      {sub ? <Text style={styles.small}>{sub}</Text> : null}
    </View>
  );
}

/** «Møter opp» needs each helper's reliability (0074 counts no-shows), so its row loads them itself. */
function ShowsUpRow({ cols }: { cols: Col[] }) {
  const t = nb.tb27.sm;
  return (
    <View style={styles.rowLine}>
      <Text style={styles.lab}>{t.rows.showsUp}</Text>
      <View style={styles.grid}>
        {cols.map((c) => (
          <ShowsUpCell key={c.p.id} profileId={c.p.fromProfileId} />
        ))}
      </View>
    </View>
  );
}

function ShowsUpCell({ profileId }: { profileId: string }) {
  const r = useReliability(profileId).data;
  if (r?.showsUp == null) return <Cell v="–" sub={nb.tb27.sm.tooFew} />;
  return <Cell v={`${r.showsUp} %`} best={r.showsUp >= SHOWS_UP_BEST} />;
}

function ReplyCell({ profileId }: { profileId: string }) {
  const minutes = useReplyMinutes(profileId).data;
  return (
    <View style={styles.cell}>
      <Text style={styles.moreV}>{minutes != null ? replyTime(minutes, true) : '–'}</Text>
    </View>
  );
}

function MoreRow({ label, cols, value }: { label: string; cols: Col[]; value: (c: Col) => string }) {
  return (
    <View style={styles.rowLine}>
      <Text style={styles.lab}>{label}</Text>
      <View style={styles.grid}>
        {cols.map((c) => (
          <View key={c.p.id} style={styles.cell}>
            <Text style={styles.moreV}>{value(c)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  pb6: { paddingBottom: 6 },
  gap8: { gap: 8 },
  skel: { gap: 12, marginTop: 12 },
  errorBox: { height: 420 },
  grid: { flexDirection: 'row', gap: 8 },
  head: { flex: 1, minWidth: 0, alignItems: 'center', gap: 8, paddingTop: 16, paddingHorizontal: 6, paddingBottom: 14, borderRadius: 20, backgroundColor: colors.white },
  headOn: { ...shadow.headOn, borderWidth: 0 },
  nm: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink, maxWidth: '100%' },
  today: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 15, color: colors.okText },
  table: { paddingVertical: 4, paddingHorizontal: 16 },
  rowLine: { paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.line2 },
  rowFirst: { borderTopWidth: 0 },
  lab: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 13, color: colors.mute, marginBottom: 10 },
  cell: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  cellTop: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%', paddingHorizontal: 2 },
  cellV: { fontFamily: fonts.body, fontSize: 15, lineHeight: 19.5, color: colors.ink2, flexShrink: 1, textAlign: 'center' },
  cellBest: { fontFamily: fonts.bodySemi, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16, color: colors.mute, textAlign: 'center' },
  moreV: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18, color: colors.ink2, textAlign: 'center' },
  more: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
});

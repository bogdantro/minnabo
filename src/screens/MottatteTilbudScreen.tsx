import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pullRefreshControl, usePullRefresh } from '@/components/ui/PullRefresh';
import type { Listing, Proposal, PublicProfile } from '@/domain/types';
import { categoryArtId } from '@/domain/categories';
import { formatProposalPrice } from '@/domain/price';
import nb from '@/i18n/nb';
import { isExpiredProposal, isOpenListing, isTakenListing } from '@/domain/editing';
import { isUrgent } from '@/domain/urgent';
import { useMakeListingUrgent, useMyListings, useProfilesByIds, useReceivedProposals } from '@/api/queries';
import { dayMonth, formatTime, shortDate } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { safePush } from '@/lib/nav';
import { shareListing } from '@/lib/share';
import { toast, useToastOffset } from '@/lib/toast';
import { colors, radius, sizes, text } from '@/theme/theme';
import { BAR_SPACE, BottomBar, firstName, ratingText } from '@/components/avtale/Xa';
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Icon,
  IconButton,
  OptionRow,
  PaymentNote,
  PhotoSlot,
  Pill,
  type PillTone,
  Sheet,
  Skeleton,
  SubHeader,
} from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

type Sort = 'rec' | 'low' | 'best' | 'early';
type SheetName = 'menu' | 'jobs' | 'sort' | 'how' | 'more' | null;
const SORTS: Sort[] = ['rec', 'low', 'best', 'early'];
/** Sammenlign shows at most three columns side by side. */
const MAX_COMPARE = 3;
const MIN_COMPARE = 2;
const DONE_STATUSES = ['COMPLETED', 'REVIEWED'];

// a tilbud nobody answered within its 14 days is no longer "new" – it can't be accepted
const isNew = (p: Proposal) => p.status === 'SENT' && !isExpiredProposal(p);
const isOpenOffer = (p: Proposal) => (p.status === 'SENT' || p.status === 'REVISION_PENDING') && !isExpiredProposal(p);
const whenMs = (p: Proposal) => Date.parse(p.scheduledAt ?? '') || Number.MAX_SAFE_INTEGER;

/** One of my oppdrag with the tilbud it got – the unit the screen shows at a time. */
type Group = { listing: Listing; offers: Proposal[]; open: Proposal[]; fresh: number; done: boolean; latest: number };

/**
 * Mottatte tilbud (design/final-2027/source/Ny-MottatteTilbud.html): the tilbud on one of my oppdrag at a
 * time – the oppdrag card on top switches («Dine oppdrag»). Open tilbud can be sorted and, after «Sammenlign»,
 * ticked (2–3) for Sammenlign; answered ones are listed under «Avsluttede». `listingId` comes from the oppdrag page.
 */
export function MottatteTilbudScreen({ listingId }: { listingId?: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const proposals = useReceivedProposals();
  const mine = useMyListings('TASK_REQUEST');
  const urgent = useMakeListingUrgent();
  // the spinner only while pulling: a background refetch drew it over the screen on Android (2026-11-18)
  const pull = usePullRefresh();
  const [picked, setPicked] = useState<string | undefined>(listingId);
  const [sort, setSort] = useState<Sort>('rec');
  const [cmp, setCmp] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [sheet, setSheet] = useState<SheetName>(null);
  useToastOffset(cmp ? BAR_SPACE : null);
  const t = nb.xa.mt;

  const groups = useMemo<Group[]>(() => {
    const all = (proposals.data ?? []).filter((p) => p.status !== 'DRAFT');
    // Only my own oppdrag (rule 1): tilbud on someone else's offer, or on a removed listing, are not shown here.
    return (mine.data ?? [])
      .map((listing) => {
        const offers = all.filter((p) => p.listingId === listing.id);
        const taken = isTakenListing(listing.status);
        const open = taken ? [] : offers.filter(isOpenOffer);
        return {
          listing,
          offers,
          open,
          fresh: open.filter(isNew).length,
          done: DONE_STATUSES.includes(listing.status),
          latest: Math.max(Date.parse(listing.createdAt) || 0, ...offers.map((p) => Date.parse(p.createdAt))),
        };
      })
      .filter((g) => g.offers.length > 0 || isOpenListing(g.listing.status))
      // the oppdrag with new tilbud first, then the newest activity
      .sort((a, b) => b.fresh - a.fresh || b.open.length - a.open.length || b.latest - a.latest);
  }, [proposals.data, mine.data]);

  const group = groups.find((g) => g.listing.id === picked) ?? groups[0];
  const senderIds = useMemo(() => [...new Set((group?.offers ?? []).map((p) => p.fromProfileId))], [group]);
  const profiles = useProfilesByIds(senderIds);

  const loading = proposals.isLoading || mine.isLoading;
  const failed = proposals.isError || mine.isError;
  const retrying = proposals.isFetching || mine.isFetching;
  const retry = () => {
    void proposals.refetch();
    void mine.refetch();
  };

  const open = useMemo(() => group?.open ?? [], [group]);
  const closed = (group?.offers ?? []).filter((p) => !open.includes(p));
  const rating = (p: Proposal) => profiles[p.fromProfileId]?.rating?.average ?? 0;
  const priceKr = (p: Proposal) => p.price.amountMinor / 100;

  // «Anbefalt»: rating, price and time together – the best score leads (and gets the tag)
  const score = useMemo(() => {
    const prices = open.map(priceKr);
    const lo = Math.min(...prices);
    const hi = Math.max(...prices);
    const whens = open.map(whenMs).filter((w) => w < Number.MAX_SAFE_INTEGER);
    const early = Math.min(...whens);
    const late = Math.max(...whens);
    const s: Record<string, number> = {};
    for (const p of open) {
      const r = (profiles[p.fromProfileId]?.rating?.average ?? 0) / 5;
      const pr = hi > lo ? (hi - priceKr(p)) / (hi - lo) : 1;
      const w = whenMs(p);
      const tm = w === Number.MAX_SAFE_INTEGER ? 0 : late > early ? (late - w) / (late - early) : 1;
      s[p.id] = r * 0.5 + pr * 0.3 + tm * 0.2;
    }
    return s;
  }, [open, profiles]);
  const list = [...open].sort((a, b) => {
    if (sort === 'low') return a.price.amountMinor - b.price.amountMinor;
    if (sort === 'best') return rating(b) - rating(a);
    if (sort === 'early') return whenMs(a) - whenMs(b);
    return (score[b.id] ?? 0) - (score[a.id] ?? 0);
  });
  const recommendedId = open.length >= MIN_COMPARE ? [...open].sort((a, b) => (score[b.id] ?? 0) - (score[a.id] ?? 0))[0]?.id : undefined;

  const tap = (p: Proposal) => {
    if (!cmp) {
      safePush(`/tilbud/${p.id}`);
      return;
    }
    const on = sel.includes(p.id);
    if (!on && sel.length >= MAX_COMPARE) {
      toast.info(t.maxThree, { icon: 'info' });
      return;
    }
    setSel(on ? sel.filter((x) => x !== p.id) : [...sel, p.id]);
  };
  const toggleCmp = () => {
    setCmp(!cmp);
    setSel([]);
  };
  const pickListing = (id: string) => {
    setPicked(id);
    setSheet(null);
    setCmp(false);
    setSel([]);
  };
  const close = () => setSheet(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/mine'));

  const makeUrgent = () => {
    if (!group) return;
    setSheet(null);
    urgent.mutate(group.listing.id, {
      onSuccess: () => toast.success(t.urgentToast, { icon: 'check' }),
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };
  const share = () => {
    if (!group) return;
    setSheet(null);
    void shareListing(group.listing.id, group.listing.title);
  };
  const askNeighbour = () => {
    setSheet(null);
    safePush(group ? `/oppdrag-liste?type=tilbud&category=${group.listing.category.slug}` : '/oppdrag-liste?type=tilbud');
  };
  const listingUrgent = !!group && isUrgent(group.listing);

  return (
    <View style={styles.wrap}>
      <SubHeader
        title={nb.tb27.mt.title}
        onBack={back}
        right={<IconButton icon="more" variant="flat" accessibilityLabel={nb.xa.more} onPress={() => setSheet('menu')} disabled={!group} />}
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: (cmp ? BAR_SPACE : 30) + insets.bottom }}
        showsVerticalScrollIndicator={false}
        refreshControl={pullRefreshControl(pull)}
      >
        {loading ? (
          <View style={styles.skel} accessibilityLabel={t.loading}>
            <Skeleton height={76} radius={radius.l} />
            <Skeleton height={20} width="40%" />
            <Skeleton height={150} radius={radius.l} />
            <Skeleton height={150} radius={radius.l} />
          </View>
        ) : failed ? (
          <ErrorState onRetry={retry} retrying={retrying} />
        ) : (
          <>
            {group ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.switchAria(group.listing.title)}
                onPress={() => setSheet('jobs')}
                style={({ pressed }) => [styles.job, pressed && styles.dim]}
                testID="mt-listing"
              >
                <PhotoSlot uri={group.listing.images[0]?.url} icon={categoryArtId(group.listing.category.slug)} width={52} height={52} rounded={radius.tile} />
                <View style={styles.flex}>
                  <Text style={text.xaDayB} numberOfLines={1}>
                    {group.listing.title}
                  </Text>
                  <Text style={[text.xaOfMeta, styles.mt3]} numberOfLines={1}>
                    {listingMeta(group)}
                  </Text>
                </View>
                <Icon name="down" size={18} color={colors.mute} />
              </Pressable>
            ) : null}

            {open.length || closed.length ? (
              <>
                {open.length ? (
                  <View style={styles.bar}>
                    <View style={styles.flex}>
                      <Text style={text.xaBarB}>{t.count(open.length, group?.fresh ?? 0)}</Text>
                      <Text style={[text.xaBarSmall, styles.mt2]}>{cmp ? t.pickTwoThree : t.sortedBy(t.sorts[sort])}</Text>
                    </View>
                    <View style={styles.barBtns}>
                      {open.length >= MIN_COMPARE ? (
                        <Button
                          label={t.compare}
                          size="sm"
                          variant={cmp ? 'fill' : 'outline'}
                          block={false}
                          onPress={toggleCmp}
                          accessibilityLabel={t.compare}
                          testID="mt-cmp-toggle"
                        />
                      ) : null}
                      <IconButton icon="sliders" accessibilityLabel={t.sortAria(t.sorts[sort])} onPress={() => setSheet('sort')} />
                    </View>
                  </View>
                ) : null}

                {list.map((p) => (
                  <OfferCard
                    key={p.id}
                    p={p}
                    from={profiles[p.fromProfileId]}
                    cmp={cmp}
                    selected={sel.includes(p.id)}
                    recommended={p.id === recommendedId}
                    onPress={() => tap(p)}
                  />
                ))}

                {closed.length ? (
                  <>
                    <Text style={[text.xaGh, styles.gh]} {...HEADING_2}>{t.ended}</Text>
                    {closed.map((p) => (
                      <ClosedRow key={p.id} p={p} from={profiles[p.fromProfileId]} group={group!} />
                    ))}
                  </>
                ) : null}
              </>
            ) : (
              <EmptyState
                icon="hourglass"
                title={t.noOffers}
                body={t.noOffersSub}
                actionLabel={group ? t.getMore : undefined}
                onAction={group ? () => setSheet('more') : undefined}
                compact
                ink
              />
            )}
            <PaymentNote divider />
          </>
        )}
      </ScrollView>

      {cmp ? (
        <BottomBar style={styles.cmpBar} testID="mt-cmp-bar">
          <Text style={[text.label, styles.flex]}>{sel.length ? t.cmpPicked(sel.length) : t.cmpNone}</Text>
          <Button label={t.cancel} variant="fill" size="sm" block={false} onPress={toggleCmp} />
          <Button
            label={t.compare}
            size="sm"
            block={false}
            inactive={sel.length < MIN_COMPARE}
            onPress={() => (group && sel.length >= MIN_COMPARE ? safePush(`/tilbud/sammenlign/${group.listing.id}?valgt=${sel.join(',')}`) : undefined)}
            testID="mt-cmp-go"
          />
        </BottomBar>
      ) : null}

      {/* ⋯ – a menu: no title, no ✕ */}
      <Sheet visible={sheet === 'menu'} onClose={close} kind="menu" testID="mt-menu">
        <OptionRow
          icon="clip"
          title={t.menu.seeListing}
          onPress={() => {
            close();
            if (group) safePush(`/oppdrag/${group.listing.id}`);
          }}
        />
        <OptionRow icon="zap" title={t.menu.getMore} sub={t.menu.getMoreSub} onPress={() => setSheet('more')} />
        <OptionRow icon="info" title={t.menu.how} onPress={() => setSheet('how')} last />
      </Sheet>

      <Sheet visible={sheet === 'jobs'} onClose={close} title={t.yourListings} kind="menu" scroll>
        <View accessibilityRole="radiogroup">
          {groups.map((g, i) => (
            <OptionRow
              key={g.listing.id}
              title={g.listing.title}
              sub={t.listingSub(g.open.length)}
              selected={g.listing.id === group?.listing.id}
              onPress={() => pickListing(g.listing.id)}
              last={i === groups.length - 1}
            />
          ))}
        </View>
      </Sheet>

      <Sheet visible={sheet === 'sort'} onClose={close} title={t.sortTitle} kind="menu">
        <View accessibilityRole="radiogroup">
          {SORTS.map((s, i) => (
            <OptionRow
              key={s}
              title={t.sorts[s]}
              sub={s === 'rec' ? t.recSub : undefined}
              selected={sort === s}
              onPress={() => {
                setSort(s);
                close();
              }}
              last={i === SORTS.length - 1}
            />
          ))}
        </View>
      </Sheet>

      <Sheet visible={sheet === 'more'} onClose={close} title={t.getMore} kind="menu">
        {!listingUrgent ? <OptionRow icon="zap" title={t.urgent} sub={t.urgentSub} onPress={makeUrgent} /> : null}
        <OptionRow icon="share" title={t.share} sub={t.shareSub} onPress={share} />
        <OptionRow icon="users" title={t.ask} sub={t.askSub} onPress={askNeighbour} last />
      </Sheet>

      {/* information: keeps its ✕ */}
      <Sheet visible={sheet === 'how'} onClose={close} title={t.menu.how} testID="mt-how">
        {t.how.map((s, i) => (
          <View key={s.t} style={[styles.how, i < t.how.length - 1 && styles.howLine]}>
            <View style={styles.howIc}>
              <Icon name={s.icon} size={20} color={colors.ink} />
            </View>
            <View style={styles.flex}>
              <Text style={text.optTitle}>{s.t}</Text>
              <Text style={[text.optSub, styles.mt2]}>{s.d}</Text>
            </View>
          </View>
        ))}
      </Sheet>
    </View>
  );
}

/** 'Nordre Ål · søn 27. des'; a done oppdrag says «Fullført». */
function listingMeta(g: Group): string {
  const l = g.listing;
  const place = l.location.place || l.location.municipality;
  // the listing has no completion date, so a done oppdrag only says «Fullført»
  if (g.done) return nb.tb27.mt.listingSub(true, 0, 0);
  const when = lowerFirst(l.task?.scheduledText);
  return [place, when].filter(Boolean).join(' · ');
}

/** Text after «·» starts lowercase (copy standard): 'Fredag ettermiddag' -> 'fredag ettermiddag'. */
const lowerFirst = (s?: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : '');

/** 'søn 27. des, 09:00' from the real timestamp, else the text as it was typed. */
function whenText(p: Proposal): string {
  if (p.scheduledAt) {
    const d = shortDate(p.scheduledAt);
    return `${d.charAt(0).toLowerCase()}${d.slice(1)}, ${formatTime(p.scheduledAt)}`;
  }
  return lowerFirst(p.scheduledText);
}

/** `.mt-of` – the whole card is one button: open the tilbud, or (in compare mode) tick it. */
function OfferCard({
  p,
  from,
  cmp,
  selected,
  recommended,
  onPress,
}: {
  p: Proposal;
  from?: PublicProfile;
  cmp: boolean;
  selected: boolean;
  recommended: boolean;
  onPress: () => void;
}) {
  const t = nb.xa.mt;
  const name = from?.displayName ?? '';
  const price = formatProposalPrice(p);
  const fresh = isNew(p);
  const when = whenText(p);
  // rating and jobs come from the same profile record as Tilbud and Sammenlign
  const meta = [from?.rating?.count ? `★ ${ratingText(from.rating.average)}` : null, when].filter(Boolean).join(' · ');
  const tags: { tone: PillTone; label: string }[] = [];
  if (recommended) tags.push({ tone: 'lime', label: t.recommended });
  if (from?.youthAge != null) tags.push({ tone: 'blue', label: t.youth });
  if (p.status === 'REVISION_PENDING') tags.push({ tone: 'warn', label: t.changeAsked });
  return (
    <Pressable
      accessibilityRole={cmp ? 'checkbox' : 'link'}
      accessibilityState={cmp ? { checked: selected } : undefined}
      accessibilityLabel={cmp ? t.pickAria(name) : t.rowAria(name, price, when, fresh)}
      onPress={onPress}
      style={({ pressed }) => [styles.of, cmp && selected && styles.ofSel, pressed && styles.dim]}
    >
      {fresh && !cmp ? (
        <View style={styles.newPill} testID="mt-new">
          <Pill label={t.newPill} tone="lime" />
        </View>
      ) : null}
      <Avatar initials={from?.initials ?? '·'} uri={from?.avatarUrl} seed={p.fromProfileId} size={48} />
      <View style={styles.flex}>
        <View style={styles.r1}>
          <Text style={[text.xaOfName, styles.shrink]} numberOfLines={1}>
            {name}
          </Text>
          <Text style={text.xaOfPrice} numberOfLines={1}>
            {price}
          </Text>
        </View>
        {meta ? <Text style={[text.xaOfMeta, styles.mt4]}>{meta}</Text> : null}
        {p.message ? (
          <Text style={[text.xaOfMsg, styles.mt8]} numberOfLines={3}>
            «{p.message}»
          </Text>
        ) : null}
        {tags.length ? (
          <View style={styles.tags}>
            {tags.map((g) => (
              <Pill key={g.label} label={g.label} tone={g.tone} />
            ))}
          </View>
        ) : null}
      </View>
      {cmp ? (
        <View style={[styles.ck, selected && styles.ckOn]}>{selected ? <Icon name="check" size={14} color={colors.white} /> : null}</View>
      ) : null}
    </Pressable>
  );
}

/** `.mt-old` – an answered tilbud: «Grete Nilsen · ca. 400 kr», «Avslått 15. des». */
function ClosedRow({ p, from, group }: { p: Proposal; from?: PublicProfile; group: Group }) {
  const t = nb.xa.mt.st;
  const name = from?.displayName ?? '';
  const onHold = isTakenListing(group.listing.status) && (p.status === 'SENT' || p.status === 'REVISION_PENDING') && !isExpiredProposal(p);
  const status =
    p.status === 'ACCEPTED'
      ? t.accepted
      : onHold
        ? t.onHold
        : isExpiredProposal(p)
          ? p.expiresAt
            ? t.expired(dayMonth(p.expiresAt))
            : t.expiredPlain
          : p.status === 'DECLINED'
            ? p.respondedAt
              ? t.declined(dayMonth(p.respondedAt))
              : t.declinedPlain
            : p.status === 'WITHDRAWN'
              ? t.withdrew(firstName(name))
              : t.cancelled;
  const label = nb.xa.mt.endedRow(name, formatProposalPrice(p));
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${label}, ${status}`}
      onPress={() => safePush(p.status === 'ACCEPTED' ? `/avtale/${p.id}` : `/tilbud/${p.id}`)}
      style={({ pressed }) => [styles.old, pressed && styles.dim]}
    >
      <Avatar initials={from?.initials ?? '·'} uri={from?.avatarUrl} seed={p.fromProfileId} size={40} />
      <View style={styles.flex}>
        <Text style={text.xaOldB} numberOfLines={1}>
          {label}
        </Text>
        <Text style={[text.xaOldSmall, styles.mt2]}>{status}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.white },
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  dim: { opacity: 0.7 },
  mt2: { marginTop: 2 },
  mt3: { marginTop: 3 },
  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  skel: { gap: 12, padding: 20 },
  // `.mt-job`: gap 12, margin 4 20 0, padding 12, radius 20, #DCDDE3 ring
  job: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
    marginHorizontal: 20,
    padding: 12,
    borderRadius: radius.l,
    borderWidth: 1,
    borderColor: colors.ringIb,
  },
  // `.mt-bar`: padding 18 20 6
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 18, paddingHorizontal: 20, paddingBottom: 6 },
  barBtns: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  // `.mt-of`: gap 12, margin 10 20 0, padding 16, radius 20, #E3E3E7 ring; selected = 2 px ink
  of: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 10,
    marginHorizontal: 20,
    padding: 16,
    borderRadius: radius.l,
    borderWidth: 1,
    borderColor: colors.ringCard,
    backgroundColor: colors.white,
  },
  ofSel: { borderWidth: 2, borderColor: colors.ink, padding: 15 },
  newPill: { position: 'absolute', top: -8, left: 16, zIndex: 1 },
  r1: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  // `.mt-of .ck`: 26, radius 8, 2 px control ring, margin-top 12; on = ink
  ck: { width: 26, height: 26, borderRadius: radius.xaCk, borderWidth: 2, borderColor: colors.ringControl, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  ckOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  gh: { marginTop: 28, marginBottom: 4, marginHorizontal: 20 },
  // `.mt-old`: gap 12, padding 12 20
  old: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 20 },
  // `.mt-cmp`: padding 12 20 30, gap 12
  cmpBar: { paddingTop: 12, gap: 12 },
  how: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  howLine: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  howIc: { width: sizes.optIcon, height: sizes.optIcon, borderRadius: radius.rowIcon, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
});

import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { pullRefreshControl, usePullRefresh } from '@/components/ui/PullRefresh';
import type { Listing, Proposal, PublicProfile } from '@/domain/types';
import { categoryArtId } from '@/domain/categories';
import { formatPrice } from '@/domain/price';
import nb from '@/i18n/nb';
import { isNewHelper } from '@/domain/newHelper';
import { ReliableBadge } from '@/components/ReliableBadge';
import { WEEKDAYS } from '@/domain/offer';
import { editListingHref, isExpiredProposal, isOpenListing, isTakenListing } from '@/domain/editing';
import { useMyListings, useProfilesByIds, useReceivedProposals } from '@/api/queries';
import { dayMonth, formatTime, shortDate } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, screenPadding, shadow, sizes, text } from '@/theme/theme';
import {
  ActionBar,
  Avatar,
  Button,
  Checkbox,
  ErrorState,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  OptionCard,
  PaymentNote,
  PhotoSlot,
  Radio,
  Screen,
  Segmented,
  Sheet,
  Skeleton,
  SubHeader,
  StatusTag,
  type StatusTagTone,
  Tile,
} from '@/components/ui';

type Seg = 'alle' | 'nye' | 'besvart';
type Sort = 'anbefalt' | 'pris' | 'vurdering' | 'dato';
type SheetName = 'menu' | 'switch' | 'sort' | 'info' | 'tips' | null;
const SORTS: Sort[] = ['anbefalt', 'pris', 'vurdering', 'dato'];
const SEGS: Seg[] = ['alle', 'nye', 'besvart'];
/** Sammenlign shows at most three columns side by side. */
const MAX_COMPARE = 3;
const DONE_STATUSES = ['COMPLETED', 'REVIEWED'];
const TIP_ICONS = ['camera', 'tag', 'zap', 'share'] as const;

// a tilbud nobody answered within its 14 days is no longer "new" – it can't be accepted
const isNew = (p: Proposal) => p.status === 'SENT' && !isExpiredProposal(p);
const isOpenOffer = (p: Proposal) => (p.status === 'SENT' || p.status === 'REVISION_PENDING') && !isExpiredProposal(p);
const firstName = (p?: PublicProfile) => (p?.displayName ?? '').split(' ')[0];

/** One of my oppdrag with the tilbud it got – the unit the screen shows at a time. */
type Group = { listing: Listing; offers: Proposal[]; open: Proposal[]; fresh: number; done: boolean; latest: number };

/**
 * Mottatte tilbud (design/2027/screens/MottatteTilbud.dc.html): the tilbud on one of my oppdrag at a
 * time («Bytt oppdrag» in the «…» menu switches). Open tilbud can be sorted, filtered and ticked for
 * Sammenlign (2–3); answered ones fold under «Avsluttede». `listingId` comes from the oppdrag page.
 */
export function MottatteTilbudScreen({ listingId }: { listingId?: string }) {
  const router = useRouter();
  const proposals = useReceivedProposals();
  const mine = useMyListings('TASK_REQUEST');
  // the spinner only while pulling: a background refetch drew it over the screen on Android (2026-11-18)
  const pull = usePullRefresh();
  const [picked, setPicked] = useState<string | undefined>(listingId);
  const [seg, setSeg] = useState<Seg>('alle');
  const [sort, setSort] = useState<Sort>('anbefalt');
  const [sel, setSel] = useState<string[]>([]);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [showClosed, setShowClosed] = useState(false);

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

  const open = group?.open ?? [];
  const closed = (group?.offers ?? []).filter((p) => !open.includes(p));
  const rating = (p: Proposal) => profiles[p.fromProfileId]?.rating?.average ?? 0;
  const list = open
    .filter((p) => seg === 'alle' || (seg === 'nye' ? isNew(p) : !isNew(p)))
    .sort((a, b) => {
      if (sort === 'pris') return a.price.amountMinor - b.price.amountMinor;
      if (sort === 'vurdering') return rating(b) - rating(a);
      if (sort === 'dato') return (Date.parse(a.scheduledAt ?? '') || Infinity) - (Date.parse(b.scheduledAt ?? '') || Infinity);
      return Number(isNew(b)) - Number(isNew(a)) || Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  const selOffers = open.filter((p) => sel.includes(p.id));
  const closedOpen = showClosed || open.length === 0;
  const t = nb.tb27.mt;

  const toggle = (p: Proposal) => {
    const on = sel.includes(p.id);
    if (!on && sel.length >= MAX_COMPARE) {
      toast.info(t.maxThree, { icon: 'info' });
      return;
    }
    setSel(on ? sel.filter((x) => x !== p.id) : [...sel, p.id]);
  };
  const pickListing = (id: string) => {
    setPicked(id);
    setSheet(null);
    setSel([]);
    setSeg('alle');
    setShowClosed(false);
  };
  const editListing = () => {
    setSheet(null);
    if (group) safePush(editListingHref(group.listing.id, '/tilbud'));
  };
  const close = () => setSheet(null);

  return (
    <View style={styles.flex}>
      <Screen
        scroll
        spacer={sel.length ? 'foot' : 'none'}
        header={
          <SubHeader
            title={t.title}
            onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            right={<IconButton icon="more" variant="ghost" accessibilityLabel={t.more} onPress={() => setSheet('menu')} disabled={!group} />}
          />
        }
        scrollProps={{ refreshControl: pullRefreshControl(pull) }}
        footer={
          sel.length ? (
        <ActionBar>
          <View style={styles.stack}>
            {selOffers.map((p, i) => {
              const from = profiles[p.fromProfileId];
              return <Avatar key={p.id} initials={from?.initials ?? '·'} uri={from?.avatarUrl} seed={p.fromProfileId} size={32} ring style={i > 0 ? styles.overlap : undefined} />;
            })}
          </View>
          <View style={styles.abL}>
            <Text style={styles.abTitle}>{t.picked(sel.length)}</Text>
            <Text style={styles.abSub} numberOfLines={1}>
              {sel.length < 2 ? t.pickOneMore : selOffers.map((p) => firstName(profiles[p.fromProfileId])).join(t.and)}
            </Text>
          </View>
          <Button
            label={sel.length >= 2 ? t.compareN(sel.length) : t.compare}
            variant="ink"
            block={false}
            disabled={sel.length < 2}
            onPress={() => group && safePush(`/tilbud/sammenlign/${group.listing.id}?valgt=${sel.join(',')}`)}
          />
        </ActionBar>
          ) : null
        }
      >
        {loading ? (
          <View style={[styles.px, styles.skel]} accessibilityLabel={t.loading}>
            <Skeleton height={80} radius={radius.card} />
            <Skeleton height={20} width="40%" style={styles.mt18} />
            <Skeleton height={260} radius={radius.card} />
          </View>
        ) : failed ? (
          <View style={styles.errorBox}>
            <ErrorState onRetry={retry} retrying={retrying} />
          </View>
        ) : (
          <>
            {group ? (
              <View style={[styles.px, styles.mt8]}>
                <ListGroup>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={t.seeListing(group.listing.title)}
                    onPress={() => safePush(`/oppdrag/${group.listing.id}`)}
                    style={({ pressed }) => [styles.li, styles.center, pressed && styles.pressed]}
                    testID="mt-listing"
                  >
                    <PhotoSlot uri={group.listing.images[0]?.url} icon={categoryArtId(group.listing.category.slug)} width={48} height={48} rounded={radius.tile} />
                    <View style={styles.lb}>
                      <Text style={styles.lt} numberOfLines={1}>
                        {group.listing.title}
                      </Text>
                      <Text style={styles.lm} numberOfLines={1}>
                        {listingMeta(group)}
                      </Text>
                    </View>
                    <Icon name="right" size={18} color={colors.mute} />
                  </Pressable>
                </ListGroup>
              </View>
            ) : null}

            {open.length ? (
              <View style={styles.mt30}>
                <View style={styles.sec}>
                  <Text style={text.sectionTitle} accessibilityRole="header">
                    {t.offersTitle(open.length, group?.fresh ?? 0)}
                  </Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={t.sortAria(t.sorts[sort])} onPress={() => setSheet('sort')} style={styles.secBtn}>
                    <Icon name="sliders" size={16} color={colors.mute} />
                    <Text style={text.more}>{t.sorts[sort]}</Text>
                  </Pressable>
                </View>
                <Text style={[text.tSmall, styles.px, styles.hint]}>{t.pickHint}</Text>
                <View style={styles.px}>
                  {list.length ? (
                    <ListGroup>
                      {list.map((p) => (
                        <OfferRow key={p.id} p={p} from={profiles[p.fromProfileId]} selected={sel.includes(p.id)} onToggle={() => toggle(p)} />
                      ))}
                    </ListGroup>
                  ) : (
                    <View style={[styles.card, shadow.sh1]}>
                      <Text style={text.title}>{seg === 'nye' ? t.emptyNew : t.emptyAnswered}</Text>
                      <Button label={t.showAll} variant="white" size="sm" block={false} align="center" onPress={() => setSeg('alle')} style={styles.mt6} />
                    </View>
                  )}
                </View>
              </View>
            ) : null}

            {closed.length ? (
              <View style={[styles.px, styles.mt14]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: closedOpen }}
                  onPress={() => setShowClosed(!showClosed)}
                  style={styles.more}
                >
                  <Text style={text.more}>{t.closed(!!group?.done, closed.length)}</Text>
                  <Icon name={closedOpen ? 'up' : 'down'} size={16} color={colors.mute} />
                </Pressable>
                {closedOpen ? (
                  <ListGroup style={styles.mt4}>
                    {closed.map((p) => (
                      <ClosedRow key={p.id} p={p} from={profiles[p.fromProfileId]} group={group!} />
                    ))}
                  </ListGroup>
                ) : null}
              </View>
            ) : null}

            {!group || group.offers.length === 0 ? (
              <View style={styles.empty}>
                <View style={[styles.ei, shadow.sh1]}>
                  <Icon name="hourglass" size={26} color={colors.ink} />
                </View>
                <Text style={[text.h3, styles.centerText]} accessibilityRole="header">
                  {t.noOffers}
                </Text>
                <Text style={[text.tSmall, styles.centerText]}>{t.noOffersSub}</Text>
                {group ? <Button label={t.getMore} variant="white" size="sm" block={false} align="center" onPress={() => setSheet('tips')} style={styles.mt6} /> : null}
              </View>
            ) : null}

            <View style={[styles.px, styles.mt26]}>
              <PaymentNote />
            </View>
          </>
        )}
      </Screen>


      <Sheet visible={sheet === 'menu'} onClose={close}>
        <View style={styles.bleed}>
        <ListRow icon="list" title={t.menu.switch} value={String(groups.length)} onPress={() => setSheet('switch')} />
        <View style={styles.sheetLine} />
        <ListRow icon="edit" title={t.menu.edit} onPress={editListing} />
        <View style={styles.sheetLine} />
        <ListRow icon="sparkle" title={t.menu.tips} onPress={() => setSheet('tips')} />
        <View style={styles.sheetLine} />
        <ListRow icon="info" title={t.menu.info} onPress={() => setSheet('info')} />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'switch'} onClose={close} title={t.yourListings} scroll>
        {groups.map((g, i) => {
          const on = g.listing.id === group?.listing.id;
          return (
            <View key={g.listing.id} style={styles.bleed}>
              {i > 0 ? <View style={styles.sheetLine} /> : null}
              <ListRow
                leading={<Tile icon={categoryArtId(g.listing.category.slug)} size={40} />}
                title={g.listing.title}
                subtitle={t.listingSub(g.done, g.open.length, g.fresh)}
                right={<Radio selected={on} />}
                chevron={false}
                onPress={() => pickListing(g.listing.id)}
              />
            </View>
          );
        })}
      </Sheet>

      <Sheet visible={sheet === 'sort'} onClose={close} title={t.sortTitle}>
        <View style={styles.gap8} accessibilityRole="radiogroup" accessibilityLabel={t.sortBy}>
          {SORTS.map((s) => (
            <OptionCard key={s} selected={sort === s} onPress={() => setSort(s)} accessibilityLabel={t.sorts[s]}>
              <Text style={[text.optionName, styles.flex]}>{t.sorts[s]}</Text>
              <Radio selected={sort === s} />
            </OptionCard>
          ))}
        </View>
        <Text style={[text.tLabel, styles.label]}>{t.show}</Text>
        <Segmented accessibilityLabel={t.showOffers} options={SEGS.map((s) => ({ value: s, label: t.segs[s] }))} value={seg} onChange={setSeg} />
        <Button label={t.done} variant="ink" onPress={close} style={styles.mt22} />
      </Sheet>

      <Sheet visible={sheet === 'info'} onClose={close} title={t.infoTitle}>
        <View style={styles.steps}>
          {t.steps.map((s, i) => (
            <View key={s.t} style={styles.step}>
              <View style={styles.stepN}>
                <Text style={styles.stepNText}>{i + 1}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={text.title}>{s.t}</Text>
                <Text style={[text.tSmall, styles.mt2]}>{s.d}</Text>
              </View>
            </View>
          ))}
        </View>
        <Button label={t.gotIt} variant="ink" onPress={close} style={styles.mt24} />
      </Sheet>

      <Sheet visible={sheet === 'tips'} onClose={close} title={t.getMore}>
        <View style={styles.tips}>
          {t.tips.map((tip, i) => (
            <View key={tip} style={styles.tip}>
              <Tile icon={TIP_ICONS[i]} size={40} />
              <Text style={[styles.tipText, styles.flex]}>{tip}</Text>
            </View>
          ))}
        </View>
        <Button label={t.editListing} variant="ink" onPress={editListing} style={styles.mt24} />
      </Sheet>
    </View>
  );
}

/** 'Nordre Ål · søn 27. des'; a done oppdrag says when it was done. */
function listingMeta(g: Group): string {
  const l = g.listing;
  const place = l.location.place || l.location.municipality;
  // the listing has no completion date, so a done oppdrag only says «Fullført»
  if (g.done) return nb.tb27.mt.listingSub(true, 0, 0);
  const when = l.task?.scheduledText;
  return [place, when].filter(Boolean).join(' · ');
}

function OfferRow({ p, from, selected, onToggle }: { p: Proposal; from?: PublicProfile; selected: boolean; onToggle: () => void }) {
  const t = nb.tb27.mt;
  const name = from?.displayName ?? '';
  const price = formatPrice(p.price);
  const fresh = isNew(p);
  const when = p.scheduledText ?? (p.scheduledAt ? `${shortDate(p.scheduledAt)}, ${formatTime(p.scheduledAt)}` : '');
  const stars = from?.rating?.count ? from.rating.average.toFixed(1).replace('.', ',') : '';
  const meta = [stars, when].filter(Boolean).join(' · ');
  const freeDay = p.scheduledAt && from?.availableWeekdays?.includes(new Date(p.scheduledAt).getDay()) ? WEEKDAYS.find((w) => w.i === new Date(p.scheduledAt!).getDay()) : undefined;
  return (
    <View style={[styles.rowWrap, selected && styles.rowSel]}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t.rowAria(name, price, fresh)}
        onPress={() => safePush(`/tilbud/${p.id}`)}
        style={({ pressed }) => [styles.li, styles.center, styles.roomRight, pressed && styles.pressed]}
      >
        <Avatar initials={from?.initials ?? '·'} uri={from?.avatarUrl} seed={p.fromProfileId} size={44} verified />
        <View style={[styles.lb, styles.gap3]}>
          <View style={styles.top}>
            <View style={styles.name}>
              {fresh ? <View style={styles.newDot} testID="mt-new" /> : null}
              <Text style={[styles.lt, styles.shrink]} numberOfLines={1}>
                {name}
              </Text>
            </View>
            <Text style={styles.lp}>{price}</Text>
          </View>
          {meta ? (
            <View style={styles.meta}>
              {stars ? <Icon name="star" size={13} color={colors.ink} filled /> : null}
              <Text style={[styles.lm, styles.shrink]} numberOfLines={1}>
                {meta}
              </Text>
            </View>
          ) : null}
          {from?.youthAge != null ? <Text style={styles.youth}>{nb.youth.marker(from.youthAge)}</Text> : null}
          {from && isNewHelper(from, new Date()) ? <Text style={styles.youth}>{nb.card.newHelper}</Text> : null}
          <ReliableBadge profileId={p.fromProfileId} />
          {freeDay ? <Text style={[text.meta, styles.free]}>{nb.availability.freeOn(freeDay.long)}</Text> : null}
          {p.status === 'REVISION_PENDING' ? (
            <StatusTag label={t.changeAsked} tone="warn" />
          ) : p.message ? (
            <Text style={styles.msg} numberOfLines={1}>
              {p.message}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {/* a sibling of the row's link, never inside it (a button in a button is invalid on the web) */}
      <View style={styles.chk}>
        <Checkbox checked={selected} onChange={onToggle} accessibilityLabel={t.compareOne(name)} />
      </View>
    </View>
  );
}

function ClosedRow({ p, from, group }: { p: Proposal; from?: PublicProfile; group: Group }) {
  const t = nb.tb27.mt.st;
  const name = from?.displayName ?? '';
  const onHold = isTakenListing(group.listing.status) && (p.status === 'SENT' || p.status === 'REVISION_PENDING') && !isExpiredProposal(p);
  const when = (iso?: string) => (iso ? dayMonth(iso) : '');
  let status: string;
  let tone: StatusTagTone = 'plain';
  if (p.status === 'ACCEPTED') {
    status = t.accepted;
    tone = 'ok';
  } else if (onHold) status = t.onHold;
  else if (isExpiredProposal(p)) {
    status = p.expiresAt ? t.expired(when(p.expiresAt)) : t.expiredPlain;
    tone = 'warn';
  } else if (p.status === 'DECLINED') status = p.respondedAt ? (group.done ? t.declined(when(p.respondedAt)) : t.youDeclined(when(p.respondedAt))) : t.declinedPlain;
  else if (p.status === 'WITHDRAWN') status = t.withdrew(firstName(from));
  else status = t.cancelled;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${name}, ${status}`}
      onPress={() => safePush(p.status === 'ACCEPTED' ? `/avtale/${p.id}` : `/tilbud/${p.id}`)}
      style={({ pressed }) => [styles.li, styles.center, pressed && styles.pressed]}
    >
      <Avatar initials={from?.initials ?? '·'} uri={from?.avatarUrl} seed={p.fromProfileId} size={44} />
      <View style={[styles.lb, styles.gap3]}>
        <Text style={[styles.lt, styles.closedName]} numberOfLines={1}>
          {name}
        </Text>
        <StatusTag label={status} tone={tone} />
      </View>
      <Text style={[styles.lp, styles.closedPrice]}>{formatPrice(p.price)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  px: { paddingHorizontal: screenPadding },
  center: { alignItems: 'center' },
  centerText: { textAlign: 'center' },
  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt14: { marginTop: 14 },
  mt18: { marginTop: 18 },
  mt22: { marginTop: 22 },
  mt24: { marginTop: 24 },
  mt26: { marginTop: 26 },
  mt30: { marginTop: 30 },
  gap3: { gap: 3 },
  gap8: { gap: 8 },
  navbar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 6 },
  navTitle: { flex: 1, textAlign: 'center' },
  skel: { gap: 12, marginTop: 8 },
  errorBox: { height: 460 },
  li: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 16, backgroundColor: colors.white },
  pressed: { backgroundColor: colors.fill },
  lb: { flex: 1, minWidth: 0, gap: 4 },
  lt: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20.8, letterSpacing: -0.16, color: colors.ink },
  lm: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18.9, color: colors.mute },
  lp: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  sec: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: screenPadding, marginBottom: 12 },
  secBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: sizes.minTouch, marginVertical: -14 },
  hint: { marginTop: -2, marginBottom: 12 },
  rowWrap: { backgroundColor: colors.white },
  rowSel: { backgroundColor: colors.footTint },
  roomRight: { paddingRight: 56, backgroundColor: 'transparent' },
  chk: { position: 'absolute', right: 6, top: 0, bottom: 0, width: sizes.minTouch, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1, minWidth: 0 },
  newDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  msg: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18.9, color: colors.ink2 },
  youth: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 17, color: colors.ink },
  free: { color: colors.okText },
  closedName: { color: colors.ink2 },
  closedPrice: { color: colors.mute },
  card: { backgroundColor: colors.white, borderRadius: radius.card, alignItems: 'center', gap: 8, paddingVertical: 28, paddingHorizontal: 18 },
  more: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  empty: { alignItems: 'center', gap: 10, paddingTop: 64, paddingHorizontal: 32, paddingBottom: 28 },
  ei: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  stack: { flexDirection: 'row' },
  overlap: { marginLeft: -10 },
  abL: { flex: 1, minWidth: 0 },
  abTitle: { fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 20.6, color: colors.ink },
  abSub: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16.9, color: colors.mute },
  bleed: { marginHorizontal: -18 },
  sheetLine: { height: 1, backgroundColor: colors.line2 },
  label: { marginTop: 22, marginBottom: 10, marginHorizontal: 2 },
  steps: { gap: 18 },
  step: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  stepN: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  stepNText: { fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.ink },
  tips: { gap: 14 },
  tip: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  tipText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink2 },
});

/**
 * Mine oppføringer (design/2027/screens/MineOppforinger.dc.html): Aktive / Utkast / Avsluttet, both kinds of
 * post in one list with a «Vis» type filter, and a «…» sheet per row with what fits its state.
 * Utkast are the half-written oppdrag kept on the phone (wizardDraft) plus any DRAFT row on the server.
 */
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';
import type { AgendaItem, Listing, ListingStatus, Proposal } from '@/domain/types';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { canEditListing, editListingHref } from '@/domain/editing';
import { isOffer } from '@/domain/offer';
import nb from '@/i18n/nb';
import { useConversations, useMyAgreements, useMyListings, useProfile, useReceivedProposals, useSetListingStatus } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { dayMonth } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { draftHasContent, wizardDraft, type SavedDraft } from '@/screens/LeggUt/wizardModel';
import { homePrice } from '@/components/oppdrag/HomeParts';
import { listingSchedule } from '@/components/OppdragCard';
import { LeggUtChooser } from '@/components/LeggUtChooser';
import { ModerationBanner } from '@/components/ModerationBanner';
import { colors, fonts, screenPadding, text } from '@/theme/theme';
import {
  Dialog,
  EmptyState,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListingRow,
  ListRow,
  OptionCard,
  PaymentNote,
  Pill,
  Radio,
  RowGroupSkeleton,
  Screen,
  Segmented,
  Sheet,
  StatusTag,
  SubHeader,
  Tile,
  pullRefreshControl,
  usePullRefresh,
  type IconName,
} from '@/components/ui';

const t = nb.meg27.mine;

type Tab = 'aktive' | 'utkast' | 'avsluttet';
type Kind = 'alle' | 'need' | 'offer';
const TABS: Tab[] = ['aktive', 'utkast', 'avsluttet'];
const KINDS: Kind[] = ['alle', 'need', 'offer'];
const EMPTY_ICON: Record<Tab, IconName> = { aktive: 'clip', utkast: 'edit', avsluttet: 'archive' };

/** Steps in the oppdrag wizard (LeggUtWizard LAST), for «Steg 3 av 8». */
const WIZARD_STEPS = 8;
/** The toast sits above the bottom edge; this screen has no sticky footer (design `bottom: 30px`). */
const TOAST_BOTTOM = 30;

// an oppdrag with an avtale is taken but still the owner's business: it stays under Aktive with «Avtale med …»
const ONGOING: ListingStatus[] = ['OFFER_ACCEPTED', 'AGREED', 'IN_PROGRESS', 'COMPLETION_SENT'];
const DONE: ListingStatus[] = ['COMPLETED', 'REVIEWED'];
const ENDED: ListingStatus[] = ['ARCHIVED', 'CANCELLED', 'EXPIRED'];

function tabOf(s: ListingStatus): Tab {
  if (s === 'DRAFT') return 'utkast';
  if (DONE.includes(s) || ENDED.includes(s)) return 'avsluttet';
  return 'aktive';
}

const isPendingOffer = (p: Proposal) => p.status === 'SENT' || p.status === 'REVISION_PENDING';

/** 'i dag', 'i går' or '18. des' – when a draft was last touched. */
function editedWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  return diff === 0 ? t.today : diff === 1 ? t.yesterday : dayMonth(iso);
}

/** Everything a row and its sheet need, worked out once. */
type Item = {
  key: string;
  kind: 'need' | 'offer';
  tab: Tab;
  title: string;
  icon: IconName;
  photo?: string;
  listing?: Listing;
  draft?: SavedDraft;
  /** pending tilbud on my oppdrag */
  offers: Proposal[];
  /** tilbud I haven't opened yet – the «N nye tilbud» pill */
  fresh: number;
  /** chats on my «Tilbyr hjelp» post */
  chats: number;
  deal?: AgendaItem;
};

export function MyListingsScreen() {
  const pull = usePullRefresh();
  const router = useRouter();
  // a youth account only posts «Tilbyr hjelp» (0084), so the type filter is fixed
  const youth = useCurrentUser().isYouth;
  const [picked, setKind] = useState<Kind>('alle');
  const kind: Kind = youth ? 'offer' : picked;
  const [tab, setTab] = useState<Tab>('aktive');

  const needQ = useMyListings('TASK_REQUEST');
  const offerQ = useMyListings('SERVICE_OFFER');
  const received = useReceivedProposals().data ?? [];
  const agreements = useMyAgreements().data ?? [];
  const conversations = useConversations().data ?? [];
  const setStatus = useSetListingStatus();

  const [drafts, setDrafts] = useState<SavedDraft[]>([]);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void wizardDraft.list().then((all) => {
        if (alive) setDrafts(all.filter(draftHasContent));
      });
      return () => {
        alive = false;
      };
    }, []),
  );

  const [sheetKey, setSheetKey] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [kindOpen, setKindOpen] = useState(false);
  const [chooser, setChooser] = useState(false);

  const listings = [...(youth ? [] : needQ.data ?? []), ...(offerQ.data ?? [])];
  const items: Item[] = [
    ...listings.map((l): Item => {
      const offers = received.filter((p) => p.listingId === l.id && isPendingOffer(p));
      return {
        key: l.id,
        kind: isOffer(l) ? 'offer' : 'need',
        tab: tabOf(l.status),
        title: l.title,
        icon: categoryArtId(l.category.slug),
        photo: l.images[0]?.url,
        listing: l,
        offers,
        fresh: offers.filter((p) => !p.seenAt).length,
        chats: conversations.filter((c) => c.listing.id === l.id).length,
        deal: agreements.find((a) => a.listingId === l.id && a.role === 'CLIENT' && !a.cancelled),
      };
    }),
    // drafts on the phone are oppdrag (the offer wizard doesn't keep drafts)
    ...(youth ? [] : drafts).map(
      (d): Item => ({
        key: `draft:${d.id}`,
        kind: 'need',
        tab: 'utkast',
        title: d.state.title.trim() || (d.state.cat ? categoryLabel(d.state.cat) : t.draftUntitled),
        icon: d.state.cat ?? 'annet',
        draft: d,
        offers: [],
        fresh: 0,
        chats: 0,
      }),
    ),
  ];
  const ofKind = items.filter((x) => kind === 'alle' || x.kind === kind);
  const shown = ofKind.filter((x) => x.tab === tab);
  const sel = items.find((x) => x.key === (sheetKey ?? confirmKey));

  const loading = (!youth && needQ.isLoading) || offerQ.isLoading;
  const isError = (!youth && needQ.isError) || offerQ.isError;
  const refetch = () => {
    void needQ.refetch();
    void offerQ.refetch();
  };

  const offerMode = kind === 'offer';
  const newPost = () => (offerMode ? safePush('/legg-ut/tilbyr') : setChooser(true));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const change = (l: Listing, next: ListingStatus, msg: string, icon: IconName) => {
    const prev = l.status;
    setSheetKey(null);
    setConfirmKey(null);
    haptics.light();
    setStatus.mutate(
      { id: l.id, status: next },
      {
        onSuccess: () =>
          toast.success(msg, {
            icon,
            bottom: TOAST_BOTTOM,
            action: { label: t.undo, onPress: () => setStatus.mutate({ id: l.id, status: prev }) },
          }),
        onError: () => toast.error(nb.toast.genericError, { bottom: TOAST_BOTTOM }),
      },
    );
  };
  // an oppdrag that still has open tilbud goes back to «receiving offers»; an offer is simply open (0076)
  const activeStatus = (x: Item): ListingStatus => (x.kind === 'need' && x.offers.length ? 'RECEIVING_OFFERS' : 'PUBLISHED');

  const discard = (d: SavedDraft) => {
    setSheetKey(null);
    setConfirmKey(null);
    void wizardDraft.clear(d.id);
    setDrafts((list) => list.filter((x) => x.id !== d.id));
    haptics.light();
    toast.success(t.toastDiscarded, {
      icon: 'trash',
      bottom: TOAST_BOTTOM,
      action: {
        label: t.undo,
        onPress: () => {
          void wizardDraft.save(d.state, d.step, d.id);
          setDrafts((list) => [d, ...list.filter((x) => x.id !== d.id)].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)));
        },
      },
    });
  };

  const go = (href: string) => {
    setSheetKey(null);
    safePush(href);
  };

  const kindLabel = t.kinds[picked];
  const empty = t.empty[tab];

  return (
    <Screen
      scroll
      spacer="none"
      scrollProps={{ refreshControl: pullRefreshControl(pull) }}
      header={
        <SubHeader
          title={t.title}
          onBack={back}
          right={<IconButton icon="plus" variant="ghost" accessibilityLabel={offerMode ? t.newOffer : t.newNeed} onPress={newPost} />}
        />
      }
    >
      <View style={[styles.px, styles.pt10]}>
        <Segmented accessibilityLabel={t.tabsLabel} value={tab} onChange={setTab} options={TABS.map((v) => ({ value: v, label: t.tabs[v] }))} />
      </View>

      <View style={[styles.px, styles.countRow]}>
        <Text style={text.tSmall}>{t.count(shown.length)}</Text>
        {youth ? null : (
          <Pressable accessibilityRole="button" accessibilityLabel={t.kindAria(kindLabel)} onPress={() => setKindOpen(true)} style={styles.more}>
            <Text style={styles.moreText}>{kindLabel}</Text>
            <Icon name="down" size={16} color={colors.ink} />
          </Pressable>
        )}
      </View>
      {youth ? <Text style={[text.cap, styles.px, styles.youth]}>{t.youthNote}</Text> : null}

      {loading ? (
        <View style={[styles.px, styles.mt4]}>
          <RowGroupSkeleton count={3} />
        </View>
      ) : isError ? (
        <View style={styles.state}>
          <ErrorState onRetry={refetch} />
        </View>
      ) : shown.length ? (
        <FadeUp style={[styles.px, styles.mt4]}>
          <ListGroup>
            {shown.map((x) => (
              <Animated.View key={x.key} exiting={FadeOut.duration(300)} layout={LinearTransition.duration(300)}>
                <MineRow item={x} onMore={() => setSheetKey(x.key)} />
              </Animated.View>
            ))}
          </ListGroup>
        </FadeUp>
      ) : (
        <View style={styles.state}>
          <EmptyState
            icon={EMPTY_ICON[tab]}
            title={offerMode ? empty.offer : empty.need}
            body={empty.text}
            actionLabel={offerMode ? t.newOffer : t.newNeed}
            onAction={newPost}
          />
        </View>
      )}

      <PaymentNote style={[styles.px, styles.mt22]} />
      <View style={styles.bottom} />

      <Sheet visible={kindOpen} onClose={() => setKindOpen(false)} title={t.kindSheet}>
        <View style={styles.opts} accessibilityRole="radiogroup" accessibilityLabel={t.kindGroup}>
          {KINDS.map((k) => (
            <OptionCard
              key={k}
              selected={picked === k}
              accessibilityLabel={t.kinds[k]}
              onPress={() => {
                setKind(k);
                setKindOpen(false);
              }}
            >
              <Radio selected={picked === k} />
              <Text style={[text.optionName, styles.flex]}>{t.kinds[k]}</Text>
            </OptionCard>
          ))}
        </View>
      </Sheet>

      <Sheet visible={!!sheetKey} onClose={() => setSheetKey(null)}>
        {sel ? <ActionsBody item={sel} go={go} change={change} activeStatus={activeStatus} askDelete={() => {
          setConfirmKey(sel.key);
          setSheetKey(null);
        }} /> : null}
      </Sheet>

      <Dialog
        visible={!!confirmKey}
        onClose={() => setConfirmKey(null)}
        title={sel?.draft ? t.discardQ : t.delQ}
        body={sel?.draft ? t.discardText : t.delText}
        cancelLabel={t.cancel}
        confirmLabel={t.confirmDel}
        confirmVariant="danger"
        onConfirm={() => {
          if (sel?.draft) discard(sel.draft);
          else if (sel?.listing) change(sel.listing, 'REMOVED', t.toastDeleted, 'trash');
        }}
      />

      <LeggUtChooser
        visible={chooser}
        onClose={() => setChooser(false)}
        onPick={(k) => {
          setChooser(false);
          safePush(k === 'need' ? '/legg-ut' : '/legg-ut/tilbyr');
        }}
      />
    </Screen>
  );
}

/** «Avtale med Jonas» – the helper's first name comes from their profile. */
function useDealName(deal?: AgendaItem) {
  const { data } = useProfile(deal?.counterpartId ?? '');
  return deal ? (data?.displayName ? t.deal(data.displayName.split(' ')[0]) : t.dealNoName) : '';
}

/** The status words after the type: «Steg 3 av 8», «Avtale med Jonas», «3 nye tilbud», «Pauset» … */
function useStatusText(x: Item): string {
  const dealText = useDealName(x.deal);
  const l = x.listing;
  if (x.draft) return t.step(Math.max(1, x.draft.step), WIZARD_STEPS);
  if (!l) return '';
  if (l.status === 'DRAFT') return t.step(1, WIZARD_STEPS);
  if (DONE.includes(l.status)) return t.done;
  if (ENDED.includes(l.status)) return t.ended;
  // moderation first: nobody else can see it yet
  if (l.moderation?.pendingReview) return t.pending;
  if (l.moderation?.hidden) return t.hidden;
  if (l.status === 'PAUSED') return t.paused;
  if (x.deal || ONGOING.includes(l.status)) return dealText || t.dealNoName;
  if (x.kind === 'offer') return t.requests(x.chats);
  if (x.fresh) return t.fresh(x.fresh);
  if (x.offers.length) return t.offers(x.offers.length);
  return t.noOffers;
}

function subOf(x: Item): string {
  if (x.draft) return t.draftEdited(editedWhen(x.draft.updatedAt));
  const l = x.listing!;
  const when = isOffer(l) ? listingSchedule(l) : l.task?.scheduledText;
  if (tabOf(l.status) === 'avsluttet') return l.location.place || l.location.municipality;
  return [when, homePrice(l)].filter(Boolean).join(' · ');
}

const typeLabel = (x: Item) => (x.kind === 'offer' ? t.kinds.offer : t.kinds.need);

/** `.li` with a type tag, the status after it (or as an ink pill when new tilbud wait) and a «…» button. */
function MineRow({ item: x, onMore }: { item: Item; onMore: () => void }) {
  const status = useStatusText(x);
  const hot = x.fresh > 0 && x.tab === 'aktive' && !ONGOING.includes(x.listing?.status ?? 'DRAFT') && x.listing?.status !== 'PAUSED';
  const href = x.draft
    ? `/legg-ut?utkast=${x.draft.id}`
    : x.listing?.status === 'DRAFT'
      ? editListingHref(x.key, '/mine')
      : hot
        ? `/tilbud?oppdrag=${x.key}`
        : `/oppdrag/${x.key}`;
  return (
    <ListingRow
      title={x.title}
      meta={subOf(x)}
      icon={x.icon}
      photoUri={x.photo}
      accessibilityLabel={t.rowA11y(x.title, typeLabel(x), status)}
      onPress={() => safePush(href)}
      onMore={onMore}
      moreLabel={t.moreLabel(x.title)}
      tag={
        <View style={styles.st}>
          <StatusTag label={hot ? typeLabel(x) : `${typeLabel(x)} · ${status}`} tone={x.kind} />
          {hot ? <Pill label={status} tone="dark" /> : null}
        </View>
      }
    />
  );
}

/** The «…» sheet: head with tile, title and status, then only the actions that fit the state. */
function ActionsBody({
  item: x,
  go,
  change,
  activeStatus,
  askDelete,
}: {
  item: Item;
  go: (href: string) => void;
  change: (l: Listing, next: ListingStatus, msg: string, icon: IconName) => void;
  activeStatus: (x: Item) => ListingStatus;
  askDelete: () => void;
}) {
  const status = useStatusText(x);
  const l = x.listing;
  const isDraft = !!x.draft || l?.status === 'DRAFT';
  const st = l?.status;
  const ongoing = !!st && (ONGOING.includes(st) || !!x.deal);
  const done = !!st && DONE.includes(st);
  const ended = !!st && ENDED.includes(st);
  const active = !!st && tabOf(st) === 'aktive' && st !== 'PAUSED';
  const pending = !!l?.moderation?.pendingReview;

  // the one place this post leads to, like the design's `open`
  let open: { href: string; icon: IconName; label: string } | null = null;
  if (l && !isDraft) {
    if (ongoing || done) open = { href: x.deal ? `/avtale/${x.deal.proposalId}` : '/avtaler', icon: 'cal', label: t.seeDeal };
    else if (x.kind === 'need' && x.offers.length >= 2) open = { href: `/tilbud?oppdrag=${l.id}`, icon: 'tag', label: t.seeOffers };
    else if (x.kind === 'need' && x.offers.length === 1) open = { href: `/tilbud/${x.offers[0].id}`, icon: 'tag', label: t.seeOffer };
    else if (x.kind === 'offer' && x.chats) open = { href: '/innboks', icon: 'msg', label: t.openChats };
    else open = { href: `/oppdrag/${l.id}`, icon: 'eye', label: t.seeListing };
  }
  const editHref = x.draft
    ? `/legg-ut?utkast=${x.draft.id}`
    : l && x.kind === 'offer'
      ? `/legg-ut/tilbyr?rediger=${l.id}`
      : l
        ? editListingHref(l.id, '/mine')
        : '';
  const canEdit = isDraft || (!!st && canEditListing(st));

  return (
    <View>
      <View style={styles.shHead}>
        <Tile icon={x.icon} />
        <View style={styles.flex}>
          <Text style={styles.shTitle} numberOfLines={1} accessibilityRole="header">
            {x.title}
          </Text>
          <Text style={text.tSmall}>{`${typeLabel(x)} · ${status}`}</Text>
        </View>
      </View>
      {pending && active ? (
        <View style={styles.pendNote}>
          <Icon name="hourglass" size={16} color={colors.mute} />
          <Text style={[text.cap, styles.flex]}>{t.pendingNote}</Text>
        </View>
      ) : null}
      {/* hidden by moderation: the reason and what to do, as on the oppdrag page */}
      {l?.moderation?.hidden ? <ModerationBanner listing={l} style={styles.mt12} /> : null}
      <View style={styles.bleed}>
        {open ? <ListRow icon={open.icon} title={open.label} onPress={() => go(open.href)} /> : null}
        {canEdit ? <ListRow icon="edit" title={isDraft ? t.resumeDraft : t.edit} onPress={() => go(editHref)} /> : null}
        {/* calling an avtale off can't be undone with «Angre», so «Ledig igjen» opens the avtale, where it is done */}
        {ongoing && active && x.deal ? <ListRow icon="refresh" title={t.free} chevron={false} onPress={() => go(`/avtale/${x.deal!.proposalId}`)} /> : null}
        {l && active && !ongoing && !pending ? (
          <ListRow icon="pause" title={t.pause} subtitle={t.pauseSub} chevron={false} onPress={() => change(l, 'PAUSED', t.toastPaused, 'pause')} />
        ) : null}
        {l && (st === 'PAUSED' || ended) ? (
          <ListRow icon="play" title={st === 'PAUSED' ? t.activate : t.activateAgain} chevron={false} onPress={() => change(l, activeStatus(x), t.toastActive, 'play')} />
        ) : null}
        {/* «Legg ut igjen» copies the oppdrag with everything filled in */}
        {l && x.kind === 'need' && (done || ended) ? <ListRow icon="repeat" title={t.repost} onPress={() => go(`/legg-ut?kopier=${l.id}`)} /> : null}
        {l && !isDraft && !ongoing && (active || st === 'PAUSED') ? (
          <ListRow icon="archive" title={t.end} chevron={false} onPress={() => change(l, 'ARCHIVED', t.toastEnded, 'archive')} />
        ) : null}
        {/* an avtale must be called off before the oppdrag can go */}
        {ongoing ? null : <ListRow icon="trash" title={isDraft && x.draft ? t.discardDraft : t.del} danger chevron={false} onPress={askDelete} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  pt10: { paddingTop: 10 },
  mt4: { marginTop: 4 },
  mt12: { marginTop: 12 },
  mt22: { marginTop: 22 },
  bottom: { height: 60 },
  state: { paddingTop: 8 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, minHeight: 44 },
  more: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  moreText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  youth: { marginTop: -4, marginBottom: 10 },
  st: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, minHeight: 26 },
  opts: { gap: 8 },
  shHead: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 16, marginBottom: 4, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  shTitle: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 21.25, letterSpacing: -0.26, color: colors.ink },
  pendNote: { flexDirection: 'row', gap: 8, paddingTop: 12, paddingHorizontal: 4, paddingBottom: 4 },
  // `.mo-acts .r{padding:12px 4px}` – the rows' 18 px padding pulled back to 4 px from the sheet edge
  bleed: { marginHorizontal: -14 },
});

/**
 * Mine oppføringer (design/final-2027/source/Ny-MineOppforinger.html): Aktive · Utkast · Avsluttet tabs with counts,
 * a type filter (Alle typer · Trenger hjelp · Tilbyr hjelp), `.xlr` rows with a coloured status line and – when
 * there is something to do – one button under the row («Se tilbudene», «Åpne chattene», «Se avtalen», «Fortsett
 * utkastet»). The ⋯ sheet offers what fits the row's state; deletes ask first; every change has «Angre».
 * Utkast are the half-written oppdrag kept on the phone (wizardDraft) plus any DRAFT row on the server.
 */
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';
import type { AgendaItem, Listing, ListingStatus, Proposal } from '@/domain/types';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { canEditListing, editListingHref } from '@/domain/editing';
import { DONE_STATUSES, ENDED_STATUSES, ONGOING_STATUSES, isNewOffer, isPendingOffer, myListingTab, type MyListingTab } from '@/domain/myListings';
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
import { LrRow, RowDivider, StatusDot } from '@/components/meg/MegRows';
import { colors, screenPadding, sizes, text } from '@/theme/theme';
import {
  Button,
  Chip,
  ConfirmSheet,
  EmptyState,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  OptionRow,
  PaymentNote,
  RowGroupSkeleton,
  Screen,
  Sheet,
  SubHeader,
  Tabs,
  type IconName,
} from '@/components/ui';

const t = nb.xMeg.mine;

type Kind = 'alle' | 'need' | 'offer';
const TABS: MyListingTab[] = ['aktive', 'utkast', 'avsluttet'];
const KINDS: Kind[] = ['alle', 'need', 'offer'];
const EMPTY_ICON: Record<MyListingTab, IconName> = { aktive: 'list', utkast: 'edit', avsluttet: 'archive' };

/** Steps in the oppdrag wizard (LeggUtWizard LAST), for «Steg 3 av 8». */
const WIZARD_STEPS = 8;
/** No sticky footer here: toasts sit low (design `bottom: 30px`). */
const TOAST_BOTTOM = 30;

/** The status dot colours (`.xlr .st .d`): lime-dark, ok, warn, grey. */
type Tone = 'lime' | 'ok' | 'warn' | 'mute';
const DOT: Record<Tone, string> = { lime: colors.limeDeep, ok: colors.ok, warn: colors.warn, mute: colors.dotMute };

/** 'i dag', 'i går' or '18. des' – when a draft was last touched. */
function editedWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  return diff === 0 ? t.today : diff === 1 ? t.yesterday : dayMonth(iso);
}

/** «Lør 9. jan» → «lør 9. jan»: text after «·» is lowercase (change log §4). */
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Everything a row and its sheet need, worked out once. */
type Item = {
  key: string;
  kind: 'need' | 'offer';
  tab: MyListingTab;
  title: string;
  icon: IconName;
  photo?: string;
  listing?: Listing;
  draft?: SavedDraft;
  /** pending tilbud on my oppdrag */
  offers: Proposal[];
  /** tilbud I haven't opened yet – «N nye tilbud» (the same rule as Meg's red pill) */
  fresh: number;
  /** chats on my «Tilbyr hjelp» post */
  chats: number;
  deal?: AgendaItem;
};

export function MyListingsScreen() {
  const router = useRouter();
  // a youth account only posts «Tilbyr hjelp» (0084), so the type filter is fixed
  const youth = useCurrentUser().isYouth;
  const [picked, setKind] = useState<Kind>('alle');
  const kind: Kind = youth ? 'offer' : picked;
  const [tab, setTab] = useState<MyListingTab>('aktive');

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
  const [chooser, setChooser] = useState(false);

  const listings = [...(youth ? [] : needQ.data ?? []), ...(offerQ.data ?? [])].filter((l) => l.status !== 'REMOVED');
  const items: Item[] = [
    ...listings.map((l): Item => {
      const offers = received.filter((p) => p.listingId === l.id && isPendingOffer(p));
      return {
        key: l.id,
        kind: isOffer(l) ? 'offer' : 'need',
        tab: myListingTab(l.status),
        title: l.title,
        icon: categoryArtId(l.category.slug),
        photo: l.images[0]?.url,
        listing: l,
        offers,
        fresh: offers.filter((p) => isNewOffer(p)).length,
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
  const shown = items.filter((x) => x.tab === tab && (kind === 'alle' || x.kind === kind));
  // the tab counts are every type, like the design's `cnt()` – the same numbers as Meg's tile
  const count = (v: MyListingTab) => items.filter((x) => x.tab === v).length;
  const sel = items.find((x) => x.key === (sheetKey ?? confirmKey));

  const loading = (!youth && needQ.isLoading) || offerQ.isLoading;
  const isError = (!youth && needQ.isError) || offerQ.isError;
  const refetch = () => {
    void needQ.refetch();
    void offerQ.refetch();
  };

  const offerMode = kind === 'offer';
  const newPost = () => (offerMode ? safePush('/legg-ut/tilbyr') : setChooser(true));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/meg'));

  const change = (l: Listing, next: ListingStatus, msg: string) => {
    const prev = l.status;
    setSheetKey(null);
    setConfirmKey(null);
    haptics.light();
    setStatus.mutate(
      { id: l.id, status: next },
      {
        onSuccess: () =>
          toast.success(msg, {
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

  const empty = t.empty[tab];

  return (
    <Screen
      scroll
      header={
        <SubHeader
          title={t.title}
          onBack={back}
          right={<IconButton icon="plus" variant="flat" accessibilityLabel={offerMode ? t.newOffer : t.newNeed} onPress={newPost} />}
        />
      }
    >
      <Tabs value={tab} onChange={setTab} tabs={TABS.map((v) => ({ value: v, label: t.tabs[v], count: count(v) || undefined }))} />

      {youth ? (
        <Text style={[text.meta, styles.youth]}>{t.youthNote}</Text>
      ) : (
        // `.xfl` – the type filter
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow} contentContainerStyle={styles.filters} accessibilityLabel={t.kindGroup}>
          {KINDS.map((k) => (
            <Chip key={k} label={t.kinds[k]} size="sm" selected={picked === k} onPress={() => setKind(k)} testID={`mine-kind-${k}`} />
          ))}
        </ScrollView>
      )}

      {loading ? (
        <View style={styles.skel}>
          <RowGroupSkeleton count={3} />
        </View>
      ) : isError ? (
        <View style={styles.state}>
          <ErrorState onRetry={refetch} />
        </View>
      ) : shown.length ? (
        <FadeUp>
          {shown.map((x) => (
            <Animated.View key={x.key} exiting={FadeOut.duration(300)} layout={LinearTransition.duration(300)}>
              <MineRow item={x} onMore={() => setSheetKey(x.key)} />
            </Animated.View>
          ))}
        </FadeUp>
      ) : (
        <EmptyState
          icon={EMPTY_ICON[tab]}
          title={empty.title}
          body={offerMode ? empty.offer : empty.need}
          // only «Aktive» offers to post (the design's drafts and ended tabs have no button)
          {...(tab === 'aktive' ? { actionLabel: offerMode ? t.newOffer : t.newNeed, onAction: newPost } : {})}
        />
      )}

      <PaymentNote style={styles.note} />
      <View style={styles.bottom} />

      <Sheet visible={!!sheetKey} onClose={() => setSheetKey(null)} kind="menu" title={sel?.title}>
        {sel ? (
          <ActionsBody
            item={sel}
            go={go}
            change={change}
            activeStatus={activeStatus}
            askDelete={() => {
              setConfirmKey(sel.key);
              setSheetKey(null);
            }}
          />
        ) : null}
      </Sheet>

      <ConfirmSheet
        visible={!!confirmKey}
        onClose={() => setConfirmKey(null)}
        title={sel?.draft ? t.discardQ : t.delQ}
        body={sel?.draft ? t.discardText : t.delText}
        cancelLabel={t.cancel}
        confirmLabel={sel?.draft ? t.confirmDiscard : t.confirmDel}
        confirmVariant="danger"
        onConfirm={() => {
          if (sel?.draft) discard(sel.draft);
          else if (sel?.listing) change(sel.listing, 'REMOVED', t.toastDeleted);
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

/** «Avtale med Jonas» / «Med Ola Bakken» – the helper's name comes from their profile. */
function useDealName(deal?: AgendaItem) {
  const { data } = useProfile(deal?.counterpartId ?? '');
  return data?.displayName ?? '';
}

/** The status line under a row: words and dot colour («3 nye tilbud» lime, «Avtale med Jonas» green …). */
function useStatus(x: Item): { label: string; tone: Tone } {
  const dealName = useDealName(x.deal);
  const l = x.listing;
  if (x.draft) return { label: t.step(Math.max(1, x.draft.step), WIZARD_STEPS), tone: 'warn' };
  if (!l) return { label: '', tone: 'mute' };
  if (l.status === 'DRAFT') return { label: t.step(1, WIZARD_STEPS), tone: 'warn' };
  if (DONE_STATUSES.includes(l.status)) return { label: dealName ? t.doneWith(dealName) : t.done, tone: 'ok' };
  if (ENDED_STATUSES.includes(l.status)) return { label: x.kind === 'offer' ? t.endedOffer : t.noneChosen, tone: 'mute' };
  // moderation first: nobody else can see it yet
  if (l.moderation?.pendingReview) return { label: t.pending, tone: 'warn' };
  if (l.moderation?.hidden) return { label: t.hidden, tone: 'warn' };
  if (l.status === 'PAUSED') return { label: t.paused, tone: 'mute' };
  if (x.deal || ONGOING_STATUSES.includes(l.status)) return { label: dealName ? t.deal(dealName.split(' ')[0]) : t.dealNoName, tone: 'ok' };
  if (x.kind === 'offer') return { label: t.requests(x.chats), tone: 'lime' };
  if (x.fresh) return { label: t.fresh(x.fresh), tone: 'lime' };
  if (x.offers.length) return { label: t.offers(x.offers.length), tone: 'lime' };
  return { label: t.noOffers, tone: 'lime' };
}

/** «Trenger hjelp · lør 9. jan · ca. 300 kr» – type, then when and price (or where, once it has ended). */
function subOf(x: Item): string {
  const type = x.kind === 'offer' ? t.kinds.offer : t.kinds.need;
  if (x.draft) return `${type} · ${lowerFirst(t.draftEdited(editedWhen(x.draft.updatedAt)))}`;
  const l = x.listing!;
  const rest =
    myListingTab(l.status) === 'avsluttet'
      ? [l.location.place || l.location.municipality]
      : [isOffer(l) ? listingSchedule(l) : l.task?.scheduledText, homePrice(l)];
  return [type, ...rest.filter(Boolean).map((s) => lowerFirst(String(s)))].join(' · ');
}

/** The one thing to do now, as a button under the row (`.mo-act`); nothing while paused. */
function actionOf(x: Item): { label: string; href: string } | null {
  if (x.draft) return { label: t.resumeDraft, href: `/legg-ut?utkast=${x.draft.id}` };
  const l = x.listing;
  if (!l) return null;
  if (l.status === 'DRAFT') return { label: t.resumeDraft, href: editListingHref(l.id, '/mine') };
  if (x.tab !== 'aktive' || l.status === 'PAUSED') return null;
  if (x.deal) return { label: t.seeDeal, href: `/avtale/${x.deal.proposalId}` };
  if (x.kind === 'need' && x.fresh) return { label: t.seeOffers, href: `/tilbud?oppdrag=${l.id}` };
  if (x.kind === 'offer' && x.chats) return { label: t.openChats, href: '/innboks' };
  return null;
}

/** `.xlr` + the button under it + the divider. */
function MineRow({ item: x, onMore }: { item: Item; onMore: () => void }) {
  const status = useStatus(x);
  const sub = subOf(x);
  const action = actionOf(x);
  const href = x.draft ? `/legg-ut?utkast=${x.draft.id}` : x.listing?.status === 'DRAFT' ? editListingHref(x.key, '/mine') : `/oppdrag/${x.key}`;
  const off = x.listing?.status === 'PAUSED' || x.tab === 'avsluttet';
  return (
    <View>
      <LrRow
        title={x.title}
        sub={sub}
        icon={x.icon}
        photoUri={x.photo}
        off={off}
        status={<StatusDot color={DOT[status.tone]} label={status.label} />}
        accessibilityLabel={t.rowA11y(x.title, sub, status.label)}
        onPress={() => safePush(href)}
        right={<IconButton icon="more" variant="flat" accessibilityLabel={t.moreLabel(x.title)} onPress={onMore} />}
      />
      {action ? (
        <View style={styles.act}>
          <Button label={action.label} size="sm" block={false} onPress={() => safePush(action.href)} style={styles.actBtn} />
        </View>
      ) : null}
      <RowDivider />
    </View>
  );
}

/** The ⋯ sheet: only the actions that fit the row's state, in the design's order. */
function ActionsBody({
  item: x,
  go,
  change,
  activeStatus,
  askDelete,
}: {
  item: Item;
  go: (href: string) => void;
  change: (l: Listing, next: ListingStatus, msg: string) => void;
  activeStatus: (x: Item) => ListingStatus;
  askDelete: () => void;
}) {
  const l = x.listing;
  const st = l?.status;
  const isDraft = !!x.draft || st === 'DRAFT';
  const ongoing = !!st && (ONGOING_STATUSES.includes(st) || !!x.deal);
  const ended = x.tab === 'avsluttet';
  const active = !!st && x.tab === 'aktive';
  const paused = st === 'PAUSED';
  const pending = !!l?.moderation?.pendingReview;

  const editHref = x.draft
    ? `/legg-ut?utkast=${x.draft.id}`
    : l && x.kind === 'offer'
      ? `/legg-ut/tilbyr?rediger=${l.id}`
      : l
        ? editListingHref(l.id, '/mine')
        : '';

  if (isDraft) {
    return (
      <View>
        <OptionRow icon="edit" title={t.resumeDraft} onPress={() => go(editHref)} />
        <OptionRow icon="trash" title={t.discardDraft} sub={t.discardSub} danger last onPress={askDelete} />
      </View>
    );
  }
  if (!l) return null;

  if (ended) {
    return (
      <View>
        <OptionRow icon="eye" title={t.seeListing} onPress={() => go(`/oppdrag/${l.id}`)} />
        <OptionRow icon="refresh" title={t.activateAgain} sub={t.activateAgainSub} onPress={() => change(l, activeStatus(x), t.toastActive)} />
        {/* «Legg ut igjen» copies the oppdrag with everything filled in (kept from before the final design) */}
        {x.kind === 'need' ? <OptionRow icon="repeat" title={t.repost} sub={t.repostSub} onPress={() => go(`/legg-ut?kopier=${l.id}`)} /> : null}
        <OptionRow icon="trash" title={t.delListing} sub={t.delSub} danger last onPress={askDelete} />
      </View>
    );
  }

  return (
    <View>
      {pending && active ? (
        <View style={styles.pendNote}>
          <Icon name="hourglass" size={16} color={colors.mute} />
          <Text style={[text.cap, styles.flex]}>{t.pendingNote}</Text>
        </View>
      ) : null}
      {/* hidden by moderation: the reason and what to do, as on the oppdrag page */}
      {l.moderation?.hidden ? <ModerationBanner listing={l} style={styles.mb12} /> : null}
      {canEditListing(l.status) ? <OptionRow icon="edit" title={t.edit} onPress={() => go(editHref)} /> : null}
      {/* calling an avtale off can't be undone with «Angre», so «Ledig igjen» opens the avtale, where it is done */}
      {ongoing && x.deal ? <OptionRow icon="refresh" title={t.free} onPress={() => go(`/avtale/${x.deal!.proposalId}`)} /> : null}
      {paused ? (
        <OptionRow icon="play" title={t.activate} sub={t.activateSub} onPress={() => change(l, activeStatus(x), t.toastFree)} />
      ) : !ongoing && !pending ? (
        <OptionRow icon="pause" title={t.pause} sub={t.pauseSub} onPress={() => change(l, 'PAUSED', t.toastPaused)} />
      ) : null}
      {!ongoing ? (
        <OptionRow
          icon="archive"
          title={t.end}
          sub={x.kind === 'need' ? t.endSubNeed : t.endSubOffer}
          onPress={() => change(l, 'ARCHIVED', t.toastEnded)}
        />
      ) : null}
      {/* an avtale must be called off before the oppdrag can go */}
      {!ongoing ? <OptionRow icon="trash" title={t.del} sub={t.delSub} danger last onPress={askDelete} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  // `.xfl{padding:14px 20px 4px;gap:8px}`
  // a sideways row must not grow: next to a flex:1 empty state RN-web stretched the chips tall
  filterRow: { flexGrow: 0, flexShrink: 0 },
  filters: { gap: 8, paddingHorizontal: screenPadding, paddingTop: 14, paddingBottom: 4, alignItems: 'center' },
  youth: { paddingHorizontal: screenPadding, paddingTop: 14, paddingBottom: 4 },
  skel: { paddingHorizontal: screenPadding, paddingTop: 12 },
  state: { paddingTop: 8 },
  // `.mo-act{padding:0 20px 12px 98px}` – lined up under the text, past the 64 photo
  act: { flexDirection: 'row', paddingLeft: screenPadding + sizes.lrPhoto + 14, paddingRight: screenPadding, paddingBottom: 12 },
  actBtn: { minHeight: sizes.moAction, height: sizes.moAction, paddingHorizontal: 14 },
  note: { marginTop: 16, marginHorizontal: screenPadding },
  bottom: { height: 60 },
  pendNote: { flexDirection: 'row', gap: 8, paddingBottom: 12 },
  mb12: { marginBottom: 12 },
});

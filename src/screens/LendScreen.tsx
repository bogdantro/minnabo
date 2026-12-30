import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { LendCategory, LendItem } from '@/domain/types';
import nb from '@/i18n/nb';
import { useDeleteLendItem, useLendBusyDays, useLendItems, useLendRequests, useSaveLendItem } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { LEND_ART, LEND_CATEGORIES, dateOf } from '@/domain/lend';
import { dayMonth } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { HomeTabBar } from '@/components/HomeTabBar';
import { LendItemCard } from '@/components/lend/LendItemCard';
import { LendItemSheet } from '@/components/lend/LendItemSheet';
import { LendItemForm } from '@/components/lend/LendItemForm';
import { LendRequestCard } from '@/components/lend/LendRequestCard';
import { colors, fonts, radius, screenPadding, text } from '@/theme/theme';
import {
  Button,
  Chip,
  ConfirmSheet,
  EmptyState,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  Note,
  OptionRow,
  RowGroupSkeleton,
  RowSkeleton,
  Screen,
  Sheet,
  Skeleton,
  SubHeader,
  Tabs,
  Toggle,
} from '@/components/ui';
import { Image } from '@/components/ui/Image';

type Tab = 'all' | 'mine' | 'asks';

/** «Æ, ø, å» as typed, case ignored; the title and the line about it. */
export function matchesLendSearch(item: Pick<LendItem, 'title' | 'note'>, q: string): boolean {
  const needle = q.trim().toLocaleLowerCase('nb-NO');
  if (!needle) return true;
  return `${item.title} ${item.note ?? ''}`.toLocaleLowerCase('nb-NO').includes(needle);
}

/** The grid shows this many things, then «Vis alle N» (as drawn). */
const PAGE = 6;

/**
 * Utlån (final 2027, Ny-Utlan): «Utlån» with «+» (Lån ut noe); tabs Lån · Mine ting · Forespørsler (a count of
 * requests waiting for my answer). Lån: the kinds as chips and a two-column grid of square photos with «Ledig»,
 * «Utlånt» or «Du har spurt»; a thing opens in one sheet (details, the next 14 days, ask). Mine ting: my things
 * with the «Synlig for naboene» switch. Forespørsler: «Til deg» and «Du har spurt». Youth may borrow and lend out
 * one thing (0107; the backend holds the limit). `ownerId` = one person's shelf (from a profile).
 */
export function LendScreen({ ownerId, startTab }: { ownerId?: string; startTab?: Tab }) {
  const router = useRouter();
  const me = useCurrentUser();
  const { municipality } = useLocationScope();
  const kommune = me.municipality || municipality || '';
  const canLend = !!me.id;
  const [pickedTab, setTab] = useState<Tab>(startTab ?? 'all');
  // «fane=mine» from a link: the profile may still be loading, so fall back while there is no user, not for good
  const tab: Tab = pickedTab === 'mine' && !canLend ? 'all' : pickedTab;
  const [cat, setCat] = useState<LendCategory | 'ALL'>('ALL');
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<LendItem | null>(null);
  const [form, setForm] = useState<{ item?: LendItem } | null>(null);
  const t = nb.lend;
  const t27 = nb.felles27.lend;
  const x = nb.xFelles2.lend;

  const all = useLendItems(ownerId ? { ownerId } : { municipality: kommune });
  const mine = useLendItems({ ownerId: me.id }, canLend && !!me.id);
  const asks = useLendRequests();

  const others = useMemo(() => (all.data ?? []).filter((i) => i.active && i.ownerId !== me.id), [all.data, me.id]);
  const matching = useMemo(() => others.filter((i) => cat === 'ALL' || i.category === cat), [others, cat]);
  const shown = showAll ? matching : matching.slice(0, PAGE);
  const incoming = (asks.data ?? []).filter((r) => r.ownerId === me.id);
  const outgoing = (asks.data ?? []).filter((r) => r.borrowerId === me.id);
  // «Du har spurt» on a thing I have an open request for
  const askedIds = new Set(outgoing.filter((r) => r.status === 'PENDING' || r.status === 'ACCEPTED').map((r) => r.itemId));
  const waiting = incoming.filter((r) => r.status === 'PENDING').length;
  const myItems = mine.data ?? [];
  // a youth lends out one thing at a time (0107); the button goes when it is used
  const canAdd = canLend && !(me.isYouth && myItems.length >= 1);
  const filtered = cat !== 'ALL';

  const tabs = [
    { value: 'all' as const, label: t.tabAll },
    ...(canLend && !ownerId ? [{ value: 'mine' as const, label: t.tabMine }] : []),
    { value: 'asks' as const, label: t.tabAsks, count: waiting || undefined },
  ];
  const back = () => (router.canGoBack() ? router.back() : router.replace(me.isYouth ? '/ung' : '/fellesskap'));
  const pickCat = (c: LendCategory | 'ALL') => {
    setCat(c);
    setShowAll(false);
  };

  return (
    <View style={styles.flex}>
      <Screen
        scroll
        white
        spacer="nav"
        header={
          <SubHeader
            title={x.title}
            onBack={back}
            right={canAdd ? <IconButton icon="plus" variant="flat" accessibilityLabel={x.addA11y} onPress={() => setForm({})} testID="lend-add" /> : undefined}
          />
        }
        footer={me.isYouth ? undefined : <HomeTabBar active="fellesskap" />}
      >
        {tabs.length > 1 ? <Tabs tabs={tabs} value={tab} onChange={setTab} /> : null}

        {tab === 'all' ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipScroll}
              contentContainerStyle={styles.chips}
              accessibilityRole="radiogroup"
            >
              <Chip role="radio" size="sm" label={t.all} selected={cat === 'ALL'} onPress={() => pickCat('ALL')} style={styles.chip} />
              {LEND_CATEGORIES.map((c) => (
                <Chip key={c} role="radio" size="sm" label={t.cats[c]} selected={cat === c} onPress={() => pickCat(c)} style={styles.chip} testID={`lend-cat-${c}`} />
              ))}
            </ScrollView>

            {all.isLoading ? (
              <View style={styles.grid}>
                {[0, 1, 2, 3].map((n) => (
                  <View key={n} style={styles.cell}>
                    <Skeleton width="100%" height={150} radius={radius.m} />
                    <Skeleton width="80%" height={14} style={styles.mt10} />
                    <Skeleton width="55%" height={12} style={styles.mt6} />
                  </View>
                ))}
              </View>
            ) : all.isError ? (
              <ErrorState onRetry={() => void all.refetch()} />
            ) : shown.length ? (
              <>
                <View style={styles.grid}>
                  {shown.map((i, n) => (
                    <FadeUp key={i.id} delay={Math.min(n, 8) * 40} style={styles.cell}>
                      <LendItemCard item={i} asked={askedIds.has(i.id)} onOpen={() => setOpen(i)} />
                    </FadeUp>
                  ))}
                </View>
                {matching.length > shown.length ? (
                  <View style={styles.pad}>
                    <Button label={t27.showAll(matching.length)} variant="outline" onPress={() => setShowAll(true)} style={styles.mt16} />
                  </View>
                ) : null}
              </>
            ) : filtered ? (
              <EmptyState icon="search" title={x.emptyFilterTitle} body={x.emptyFilterBody} />
            ) : (
              <EmptyState
                icon="repeat"
                title={t.emptyTitle}
                body={t27.emptyBody(kommune)}
                actionLabel={canAdd ? t.addCta : undefined}
                onAction={canAdd ? () => setForm({}) : undefined}
              />
            )}
          </>
        ) : null}

        {tab === 'mine' ? (
          <MineTab
            items={myItems}
            loading={mine.isLoading}
            error={mine.isError}
            onRetry={() => void mine.refetch()}
            waiting={waiting}
            youth={me.isYouth}
            canAdd={canAdd}
            onAdd={() => setForm({})}
            onEdit={(i) => setForm({ item: i })}
            onOpen={setOpen}
            onAsks={() => setTab('asks')}
          />
        ) : null}

        {tab === 'asks' ? (
          asks.isLoading ? (
            <View style={styles.pad}>
              <RowSkeleton />
            </View>
          ) : asks.isError ? (
            <ErrorState onRetry={() => void asks.refetch()} />
          ) : incoming.length || outgoing.length ? (
            <>
              {incoming.length ? (
                <>
                  <Text style={styles.gh}>{t.toYou}</Text>
                  {incoming.map((r) => (
                    <LendRequestCard key={r.id} r={r} meId={me.id} />
                  ))}
                </>
              ) : null}
              {outgoing.length ? (
                <>
                  <Text style={[styles.gh, styles.gh2]}>{t.fromYou}</Text>
                  {outgoing.map((r) => (
                    <LendRequestCard key={r.id} r={r} meId={me.id} />
                  ))}
                </>
              ) : null}
            </>
          ) : (
            <EmptyState icon="msg" title={t.emptyAsksTitle} body={t27.noAsksBody} />
          )
        ) : null}

        <View style={styles.note}>
          <Note icon="info">{x.note}</Note>
        </View>
      </Screen>

      <LendItemSheet item={open} onClose={() => setOpen(null)} onOpenItem={setOpen} onSeeRequests={() => setTab('asks')} />
      {form ? <LendItemForm item={form.item} userId={me.id} kommune={kommune} onClose={() => setForm(null)} /> : null}
    </View>
  );
}

function MineTab({
  items,
  loading,
  error,
  onRetry,
  waiting,
  youth,
  canAdd,
  onAdd,
  onEdit,
  onOpen,
  onAsks,
}: {
  items: LendItem[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  waiting: number;
  youth: boolean;
  canAdd: boolean;
  onAdd: () => void;
  onEdit: (i: LendItem) => void;
  onOpen: (i: LendItem) => void;
  onAsks: () => void;
}) {
  const t = nb.lend;
  const t27 = nb.felles27.lend;
  const x = nb.xFelles2.lend;
  const [menu, setMenu] = useState<LendItem | null>(null);
  const [removing, setRemoving] = useState<LendItem | null>(null);
  const del = useDeleteLendItem();
  const confirmRemove = () => {
    if (!removing) return;
    del.mutate(removing.id, {
      onSuccess: () => {
        haptics.warning();
        toast.info(t.removed, { icon: 'trash' });
        setRemoving(null);
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };
  const fromMenu = (then: (i: LendItem) => void) => () => {
    const i = menu;
    setMenu(null);
    if (i) then(i);
  };
  if (loading) return <View style={styles.pad}><RowGroupSkeleton count={3} /></View>;
  if (error) return <ErrorState onRetry={onRetry} />;
  return (
    <View>
      {waiting ? (
        <View style={styles.mineNote}>
          <ListGroup>
            <ListRow icon="msg" title={t27.waiting(waiting)} subtitle={t27.waitingSub} onPress={onAsks} />
          </ListGroup>
        </View>
      ) : null}
      {youth ? (
        <View style={styles.youthNote}>
          <Icon name="info" size={16} color={colors.mute} />
          <Text style={styles.youthText}>{canAdd ? t27.youthOne : t27.youthFull}</Text>
        </View>
      ) : null}
      {items.map((i) => (
        <MineRow key={i.id} item={i} onMenu={() => setMenu(i)} />
      ))}
      {!items.length ? <EmptyState icon="repeat" title={x.mineEmptyTitle} body={x.mineEmptyBody} /> : null}
      {canAdd ? (
        <View style={styles.addPad}>
          <Button label={t.addCta} icon="plus" variant="outline" accessibilityLabel={x.addA11y} onPress={onAdd} testID="lend-mine-add" />
        </View>
      ) : null}

      <Sheet visible={!!menu} onClose={() => setMenu(null)} kind="menu">
        {menu ? (
          <>
            <OptionRow icon="eye" title={t27.view} onPress={fromMenu(onOpen)} />
            <OptionRow icon="edit" title={t.edit} onPress={fromMenu(onEdit)} />
            <OptionRow icon="trash" danger title={t.remove} onPress={fromMenu(setRemoving)} last />
          </>
        ) : null}
      </Sheet>
      <ConfirmSheet
        visible={!!removing}
        onClose={() => !del.isPending && setRemoving(null)}
        title={removing ? t.removeTitle(removing.title) : ''}
        body={t.removeBody}
        confirmLabel={t.remove}
        cancelLabel={nb.xFelles2.lend.cancelSheet}
        loading={del.isPending}
        onConfirm={confirmRemove}
      />
    </View>
  );
}

/** One of my things (`.ul-mine`): the photo, the name, «Ledig» / «Utlånt 2.–3. jan» / «Skjult – …», the switch. */
function MineRow({ item, onMenu }: { item: LendItem; onMenu: () => void }) {
  const t = nb.lend;
  const x = nb.xFelles2.lend;
  const save = useSaveLendItem();
  const busy = useLendBusyDays(item.id).data ?? [];
  const next = busy[0];
  const toggle = (on: boolean) =>
    save.mutate(
      { id: item.id, title: item.title, category: item.category, note: item.note, active: on },
      {
        onSuccess: () => toast.success(on ? x.shownToast : x.hiddenToast, { icon: on ? 'eye' : 'eyeoff' }),
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  const meta = !item.active
    ? x.hiddenSub
    : next
      ? nb.felles27.lend.lentFrom(dayMonth(dateOf(next.fromDate).toISOString()), dayMonth(dateOf(next.toDate).toISOString()))
      : t.visible;
  return (
    <View style={styles.mineRow} testID={`lend-mine-${item.id}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={nb.felles27.lend.menuA11y(item.title)}
        onPress={onMenu}
        style={({ pressed }) => [styles.mineMain, pressed && styles.pressed]}
      >
        <View style={styles.minePh}>
          {item.imageUrl ? (
            <Image source={{ uri: item.imageUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
          ) : (
            <Icon name={LEND_ART[item.category]} size={24} color={colors.ink2} />
          )}
        </View>
        <View style={styles.flex}>
          <Text style={styles.mineB} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.mineS}>{meta}</Text>
        </View>
      </Pressable>
      <Toggle value={item.active} onValueChange={toggle} accessibilityLabel={x.visibleA11y} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pad: { paddingHorizontal: screenPadding },
  // `.xfl`
  chipScroll: { flexGrow: 0 },
  chips: { gap: 8, paddingTop: 14, paddingBottom: 4, paddingHorizontal: screenPadding },
  chip: { minHeight: 34 },
  // `.ul-g`: two columns, 12 apart
  grid: { paddingTop: 14, paddingHorizontal: screenPadding, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cell: { width: '47%', flexGrow: 1 },
  mt6: { marginTop: 6 },
  mt10: { marginTop: 10 },
  mt16: { marginTop: 16 },
  pressed: { opacity: 0.8 },
  // `.xgh`
  gh: { marginTop: 16, marginHorizontal: screenPadding, fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', color: colors.mute },
  gh2: { marginTop: 20 },
  note: { marginTop: 18, paddingHorizontal: screenPadding },
  mineNote: { paddingHorizontal: screenPadding, paddingTop: 12 },
  youthNote: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: screenPadding, paddingTop: 12 },
  youthText: { ...text.cap, flex: 1, color: colors.mute },
  addPad: { paddingHorizontal: screenPadding, paddingTop: 16 },
  // `.ul-mine`
  mineRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: screenPadding, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  mineMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  minePh: { width: 56, height: 56, borderRadius: radius.s, backgroundColor: colors.warm, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  mineB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  mineS: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
});

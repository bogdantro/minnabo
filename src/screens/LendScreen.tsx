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
import { LendItemCard } from '@/components/lend/LendItemCard';
import { LendItemSheet } from '@/components/lend/LendItemSheet';
import { LendItemForm } from '@/components/lend/LendItemForm';
import { LendRequestCard } from '@/components/lend/LendRequestCard';
import { colors, radius, screenPadding, shadow, text } from '@/theme/theme';
import {
  Button,
  CategoryArt,
  Chip,
  Dialog,
  EmptyState,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  PaymentNote,
  RowGroupSkeleton,
  RowSkeleton,
  Screen,
  SearchField,
  Sheet,
  Skeleton,
  SubHeader,
  Tabs,
  Tile,
  Toggle,
} from '@/components/ui';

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
 * Utlån (2027): what neighbours in the kommune lend out – search, kinds as chips and a two-column grid; a thing
 * opens in one sheet (details, the next 14 days, ask, sent). «Mine ting» and «Forespørsler» for what I lend out
 * and the requests both ways. Youth may borrow and lend out one thing (0107; the backend holds the limit).
 * `ownerId` = one person's shelf (from a profile).
 */
export function LendScreen({ ownerId, startTab }: { ownerId?: string; startTab?: Tab }) {
  const router = useRouter();
  const me = useCurrentUser();
  const { municipality } = useLocationScope();
  const kommune = me.municipality || municipality || '';
  const canLend = !!me.id;
  const [tab, setTab] = useState<Tab>(startTab === 'mine' && !canLend ? 'all' : (startTab ?? 'all'));
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<LendCategory | 'ALL'>('ALL');
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<LendItem | null>(null);
  const [form, setForm] = useState<{ item?: LendItem } | null>(null);
  const t = nb.lend;
  const t27 = nb.felles27.lend;

  const all = useLendItems(ownerId ? { ownerId } : { municipality: kommune });
  const mine = useLendItems({ ownerId: me.id }, canLend && !!me.id);
  const asks = useLendRequests();

  const others = useMemo(() => (all.data ?? []).filter((i) => i.active && i.ownerId !== me.id), [all.data, me.id]);
  const matching = useMemo(() => others.filter((i) => (cat === 'ALL' || i.category === cat) && matchesLendSearch(i, q)), [others, cat, q]);
  const shown = showAll ? matching : matching.slice(0, PAGE);
  const incoming = (asks.data ?? []).filter((r) => r.ownerId === me.id);
  const outgoing = (asks.data ?? []).filter((r) => r.borrowerId === me.id);
  const waiting = incoming.filter((r) => r.status === 'PENDING').length;
  const myItems = mine.data ?? [];
  // a youth lends out one thing at a time (0107); the button goes when it is used
  const canAdd = canLend && !(me.isYouth && myItems.length >= 1);
  const filtered = !!q || cat !== 'ALL';

  const tabs = [
    { value: 'all' as const, label: t.tabAll },
    ...(canLend && !ownerId ? [{ value: 'mine' as const, label: t.tabMine }] : []),
    { value: 'asks' as const, label: t.tabAsks },
  ];
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));
  const pickCat = (c: LendCategory | 'ALL') => {
    setCat(c);
    setShowAll(false);
  };

  return (
    <View style={styles.flex}>
      <Screen
        scroll
        header={
          <SubHeader
            title={t.title}
            subtitle={kommune || undefined}
            onBack={back}
            right={canAdd ? <IconButton icon="plus" variant="ghost" accessibilityLabel={t.addA11y} onPress={() => setForm({})} /> : undefined}
          />
        }
      >
        {tabs.length > 1 ? (
          <Tabs tabs={tabs} value={tab} onChange={setTab} badges={waiting ? { asks: String(waiting) } : undefined} style={styles.tabs} />
        ) : null}

        {tab === 'all' ? (
          <>
            <View style={styles.searchWrap}>
              <SearchField
                placeholder={t27.searchPh}
                accessibilityLabel={t.searchA11y}
                value={q}
                onChangeText={(v) => {
                  setQ(v);
                  setShowAll(false);
                }}
                onClear={() => setQ('')}
              />
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipScroll}
              contentContainerStyle={styles.chips}
              accessibilityRole="radiogroup"
            >
              <Chip role="radio" label={t.all} selected={cat === 'ALL'} onPress={() => pickCat('ALL')} />
              {LEND_CATEGORIES.map((c) => (
                <Chip key={c} role="radio" label={t.cats[c]} selected={cat === c} onPress={() => pickCat(c)} />
              ))}
            </ScrollView>

            {all.isLoading ? (
              <View style={styles.grid}>
                {[0, 1, 2, 3].map((n) => (
                  <View key={n} style={[styles.cell, styles.skCard, shadow.card]}>
                    <Skeleton width={48} height={48} radius={radius.tile} />
                    <Skeleton width="80%" height={14} style={styles.mt18} />
                    <Skeleton width="55%" height={12} style={styles.mt10} />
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
                      <LendItemCard item={i} onOpen={() => setOpen(i)} />
                    </FadeUp>
                  ))}
                </View>
                {matching.length > shown.length ? (
                  <View style={styles.pad}>
                    <Button label={t27.showAll(matching.length)} variant="white" onPress={() => setShowAll(true)} style={styles.mt16} />
                  </View>
                ) : null}
              </>
            ) : (
              <EmptyState
                icon="package"
                title={filtered ? t.emptySearchTitle : t.emptyTitle}
                body={filtered ? t.emptySearch : t27.emptyBody(kommune)}
                actionLabel={canAdd && !filtered ? t.addCta : undefined}
                onAction={canAdd && !filtered ? () => setForm({}) : undefined}
              >
                {filtered ? (
                  <Button
                    label={t27.showAllKinds}
                    variant="white"
                    size="sm"
                    block={false}
                    align="center"
                    onPress={() => {
                      setQ('');
                      pickCat('ALL');
                    }}
                  />
                ) : null}
              </EmptyState>
            )}
            <View style={[styles.pad, styles.mt26]}>
              <PaymentNote />
            </View>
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
          <View style={styles.pad}>
            {asks.isLoading ? (
              <RowSkeleton />
            ) : asks.isError ? (
              <ErrorState onRetry={() => void asks.refetch()} />
            ) : incoming.length || outgoing.length ? (
              <>
                {incoming.length ? (
                  <Section title={t.toYou}>
                    {incoming.map((r) => (
                      <LendRequestCard key={r.id} r={r} meId={me.id} item={myItems.find((i) => i.id === r.itemId)} />
                    ))}
                  </Section>
                ) : null}
                {outgoing.length ? (
                  <Section title={t.fromYou}>
                    {outgoing.map((r) => (
                      <LendRequestCard key={r.id} r={r} meId={me.id} item={(all.data ?? []).find((i) => i.id === r.itemId)} />
                    ))}
                  </Section>
                ) : null}
              </>
            ) : (
              <EmptyState icon="msg" title={t.emptyAsksTitle} body={t27.noAsksBody} />
            )}
          </View>
        ) : null}
        <View style={styles.bottom} />
      </Screen>

      <LendItemSheet item={open} onClose={() => setOpen(null)} onOpenItem={setOpen} onSeeRequests={() => setTab('asks')} />
      {form ? <LendItemForm item={form.item} userId={me.id} kommune={kommune} onClose={() => setForm(null)} /> : null}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.gap12}>{children}</View>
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
  const fromMenu = (then: (i: LendItem) => void) => {
    const i = menu;
    setMenu(null);
    if (i) then(i);
  };
  if (loading) return <View style={styles.pad}><RowGroupSkeleton count={3} /></View>;
  if (error) return <ErrorState onRetry={onRetry} />;
  return (
    <View style={[styles.pad, styles.mineWrap]}>
      {waiting ? (
        <ListGroup>
          <ListRow icon="msg" title={t27.waiting(waiting)} subtitle={t27.waitingSub} onPress={onAsks} />
        </ListGroup>
      ) : null}
      {youth ? (
        <View style={styles.youthNote}>
          <Icon name="info" size={16} color={colors.mute} />
          <Text style={styles.youthText}>{t27.youthOne}</Text>
        </View>
      ) : null}
      <Text style={styles.mineTitle}>{t.mineTitle(items.length)}</Text>
      {items.length ? (
        <ListGroup>
          {items.map((i) => (
            <MineRow key={i.id} item={i} onMenu={() => setMenu(i)} />
          ))}
        </ListGroup>
      ) : null}
      {canAdd ? <Button label={t.addCta} icon="plus" variant="white" accessibilityLabel={t.addA11y} onPress={onAdd} style={styles.mt4} /> : null}
      {youth && !canAdd ? (
        <View style={styles.youthNote}>
          <Icon name="lock" size={18} color={colors.mute} />
          <Text style={styles.youthText}>{t27.youthFull}</Text>
        </View>
      ) : null}

      <Sheet visible={!!menu} onClose={() => setMenu(null)} hideClose>
        {menu ? (
          <>
            <Text style={styles.menuTitle} numberOfLines={1}>
              {menu.title}
            </Text>
            <ListGroup>
              <ListRow icon="eye" title={t27.view} chevron={false} onPress={() => fromMenu(onOpen)} />
              <ListRow icon="edit" title={t.edit} chevron={false} onPress={() => fromMenu(onEdit)} />
              <ListRow icon="trash" danger title={t.remove} chevron={false} onPress={() => fromMenu(setRemoving)} />
            </ListGroup>
          </>
        ) : null}
      </Sheet>
      <Dialog
        visible={!!removing}
        onClose={() => !del.isPending && setRemoving(null)}
        icon="trash"
        tone="danger"
        title={removing ? t.removeTitle(removing.title) : ''}
        body={t.removeBody}
        actions={
          <View style={styles.dlg}>
            <Button label={t.remove} variant="danger" loading={del.isPending} onPress={confirmRemove} />
            <Button label={t.keep} variant="white" onPress={() => setRemoving(null)} />
          </View>
        }
      />
    </View>
  );
}

/** One of my things: the tile, «Synlig for naboene» / «Skjult» / «Utlånt 2.–3. jan», and the switch. */
function MineRow({ item, onMenu }: { item: LendItem; onMenu: () => void }) {
  const t = nb.lend;
  const save = useSaveLendItem();
  const busy = useLendBusyDays(item.id).data ?? [];
  const next = busy[0];
  const toggle = (on: boolean) =>
    save.mutate({ id: item.id, title: item.title, category: item.category, note: item.note, active: on }, { onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)) });
  const meta = next
    ? nb.felles27.lend.lentFrom(dayMonth(dateOf(next.fromDate).toISOString()), dayMonth(dateOf(next.toDate).toISOString()))
    : item.active
      ? t.visible
      : t.hidden;
  return (
    <View style={[styles.mineRow, !item.active && styles.dim]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={nb.felles27.lend.menuA11y(item.title)}
        onPress={onMenu}
        style={({ pressed }) => [styles.mineMain, pressed && styles.pressed]}
      >
        {item.imageUrl ? (
          <CategoryArt category={LEND_ART[item.category]} uri={item.imageUrl} width={40} height={40} radius={radius.tileRow} iconSize={20} />
        ) : (
          <Tile icon={LEND_ART[item.category]} size={40} />
        )}
        <View style={styles.flex}>
          <Text style={text.rowTitle} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={text.rowSub}>{meta}</Text>
        </View>
      </Pressable>
      <Toggle value={item.active} onValueChange={toggle} accessibilityLabel={t.visibleA11y(item.title)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 2 },
  pad: { paddingHorizontal: screenPadding },
  tabs: { marginTop: 4 },
  searchWrap: { paddingHorizontal: screenPadding, paddingTop: 18 },
  chipScroll: { marginTop: 14, flexGrow: 0 },
  chips: { gap: 8, paddingHorizontal: screenPadding },
  grid: { marginTop: 20, paddingHorizontal: screenPadding, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cell: { width: '47.5%', flexGrow: 1 },
  skCard: { height: 178, padding: 16, borderRadius: radius.card, backgroundColor: colors.card },
  mt4: { marginTop: 4 },
  mt10: { marginTop: 10 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mt26: { marginTop: 26 },
  gap12: { gap: 12 },
  pressed: { opacity: 0.8 },
  section: { paddingTop: 22 },
  sectionTitle: { ...text.label, marginHorizontal: 2, marginBottom: 12 },
  mineWrap: { paddingTop: 20, gap: 12 },
  youthNote: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2 },
  youthText: { ...text.cap, flex: 1, color: colors.mute },
  mineTitle: { ...text.label, marginTop: 10, marginHorizontal: 2 },
  mineRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 10 },
  mineMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  dim: { opacity: 0.6 },
  menuTitle: { ...text.cap, color: colors.mute, textAlign: 'center', marginBottom: 12 },
  dlg: { gap: 10, alignSelf: 'stretch' },
  bottom: { height: 80 },
});

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { AppNotification, NotificationKind } from '@/domain/types';
import nb from '@/i18n/nb';
import { useMarkAllNotificationsRead, useNotifications, useSetNotificationsRead } from '@/api/queries';
import { daysAgo, dayMonth, formatTime } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, screenPadding, sizes } from '@/theme/theme';
import {
  Button,
  Chip,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  LIST_PAGE,
  PaymentNote,
  Screen,
  SectionHeader,
  Sheet,
  Skeleton,
  StateView,
  SubHeader,
  pullRefreshControl,
  usePullRefresh,
  type IconName,
} from '@/components/ui';

const t = nb.hjem27.varsler;

type Cat = 'offer' | 'msg' | 'deal' | 'other';
type Filter = 'all' | 'unread' | Cat;

/** Which «Vis» filter a kind belongs to, and the icon in its round tile. */
const KIND: Record<NotificationKind, { cat: Cat; icon: IconName }> = {
  NEW_MESSAGE: { cat: 'msg', icon: 'msg' },
  NOTICE_REPLY: { cat: 'msg', icon: 'reply' },
  NEW_OFFER: { cat: 'offer', icon: 'tag' },
  OFFER_CHANGED: { cat: 'offer', icon: 'edit' },
  OFFER_WITHDRAWN: { cat: 'offer', icon: 'undo' },
  OFFER_ACCEPTED: { cat: 'offer', icon: 'check' },
  OFFER_DECLINED: { cat: 'offer', icon: 'x' },
  AGREED_TIME: { cat: 'deal', icon: 'cal' },
  COMPLETION_REQUESTED: { cat: 'deal', icon: 'hourglass' },
  AGREEMENT_CANCELLED: { cat: 'deal', icon: 'ban' },
  JOB_DAY: { cat: 'deal', icon: 'clock' },
  NO_SHOW: { cat: 'deal', icon: 'alert' },
  NEW_MATCH: { cat: 'other', icon: 'sparkle' },
  NABOLAG_POST: { cat: 'other', icon: 'home' },
  REVIEW_RECEIVED: { cat: 'other', icon: 'star' },
  MODERATION: { cat: 'other', icon: 'shield' },
};
const kindOf = (k: NotificationKind) => KIND[k] ?? { cat: 'other' as const, icon: 'bell' as const };

const FILTERS: Filter[] = ['all', 'unread', 'offer', 'msg', 'deal', 'other'];
/** «Tidligere» shows this many rows before «Vis eldre». */
const OLDER_FIRST = 4;
const SKELETON_ROWS = [1, 2, 3, 4, 5];

/** today «13:48», yesterday «I går 21:10», older «22. des» */
const timeOf = (iso: string) => {
  const d = daysAgo(iso);
  return d <= 0 ? formatTime(iso) : d === 1 ? t.yesterday(formatTime(iso)) : dayMonth(iso);
};

/** A notification is a heading and a sentence; drawn as one line of text with the heading in bold. */
const sentence = (n: AppNotification) => (n.body ? `${n.title}: ${n.body}` : n.title);

/** Varsler (design/2027/screens/Varsler.dc.html). */
export function NotificationsScreen() {
  const router = useRouter();
  const { data, isLoading, isError, isFetching, refetch } = useNotifications();
  const pull = usePullRefresh();
  const markAll = useMarkAllNotificationsRead();
  const setRead = useSetNotificationsRead();
  const [filter, setFilter] = useState<Filter>('all');
  const [sheet, setSheet] = useState<'filter' | 'row' | null>(null);
  // kept while the row sheet slides away, so it doesn't empty out on the way down
  const [rowId, setRowId] = useState<string | null>(null);
  const [olderShown, setOlderShown] = useState(OLDER_FIRST);

  const items = data ?? [];
  const unread = items.filter((n) => !n.read);
  const inFilter = (n: AppNotification) =>
    filter === 'all' || (filter === 'unread' ? !n.read : kindOf(n.kind).cat === filter);
  const visible = items.filter(inFilter);
  const fresh = visible.filter((n) => daysAgo(n.createdAt) <= 0);
  const older = visible.filter((n) => daysAgo(n.createdAt) > 0);
  const olderRows = older.slice(0, olderShown);
  const filterName = t.filters[filter];
  const filtered = filter !== 'all';
  const ready = !isLoading && !isError;
  const picked = rowId ? items.find((n) => n.id === rowId) : undefined;
  const moreOf = (n: AppNotification) => () => {
    setRowId(n.id);
    setSheet('row');
  };

  const pick = (f: Filter) => {
    setFilter(f);
    setOlderShown(OLDER_FIRST);
    setSheet(null);
  };

  const failed = () => toast.error(t.failed);

  const onMarkAll = () => {
    const before = unread.map((n) => n.id);
    setRead.mutate({ ids: before, read: true }, { onError: failed });
    markAll.mutate();
    toast.success(t.allMarked, {
      icon: 'checks',
      action: { label: t.undo, onPress: () => setRead.mutate({ ids: before, read: false }, { onError: failed }) },
    });
  };

  const open = (n: AppNotification) => {
    if (!n.read) setRead.mutate({ ids: [n.id], read: true });
    if (n.route) safePush(n.route);
  };

  const toggle = (n: AppNotification) => {
    setSheet(null);
    const read = !n.read;
    setRead.mutate({ ids: [n.id], read }, { onError: failed });
    toast.success(read ? t.markedRead : t.markedUnread, { icon: read ? 'checks' : 'undo' });
  };

  const prefs = () => {
    setSheet(null);
    safePush('/varslinger');
  };

  // «Merk alle som lest» sits on the first section shown, so an unread «Tidligere» row can still be cleared
  // when nothing came today (the design only has it on «Nye»)
  const markAllAction = unread.length > 0 ? { actionLabel: t.markAll, onAction: onMarkAll, actionChevron: false } : {};

  return (
    <Screen
      scroll
      header={
        <SubHeader
          title={t.title}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          right={
            <IconButton
              icon="sliders"
              variant="ghost"
              accessibilityLabel={t.filterA11y(filtered ? filterName : null)}
              onPress={() => setSheet('filter')}
            />
          }
        />
      }
      scrollProps={{ refreshControl: pullRefreshControl(pull) }}
    >
      {filtered ? (
        <View style={styles.filterRow}>
          <Chip
            label={filterName}
            selected
            onPress={() => pick('all')}
            accessibilityLabel={t.clearA11y(filterName)}
            trailing={<Icon name="x" size={16} color={colors.white} />}
          />
        </View>
      ) : null}

      {isLoading ? (
        <View style={styles.skelWrap}>
          <ListGroup>
            {SKELETON_ROWS.map((k) => (
              <View key={k} style={styles.row}>
                <Skeleton width={sizes.minTouch} height={sizes.minTouch} radius={sizes.minTouch / 2} />
                <View style={styles.skelText}>
                  <Skeleton height={13} />
                  <Skeleton width="40%" height={11} />
                </View>
              </View>
            ))}
          </ListGroup>
        </View>
      ) : null}

      {isError ? (
        <StateView
          icon="wifioff"
          tone="neutral"
          title={t.errorTitle}
          body={t.errorBody}
          actionLabel={isFetching ? t.retrying : t.retry}
          onAction={() => void refetch()}
          actionLoading={isFetching}
          style={styles.stateTop}
        />
      ) : null}

      {ready && fresh.length > 0 ? (
        <FadeUp>
          <SectionHeader title={t.fresh} style={styles.secFresh} {...markAllAction} />
          <View style={styles.px}>
            <ListGroup>
              {fresh.map((n) => (
                <NotificationRow key={n.id} n={n} onPress={() => open(n)} onMore={moreOf(n)} />
              ))}
            </ListGroup>
          </View>
        </FadeUp>
      ) : null}

      {ready && older.length > 0 ? (
        <FadeUp>
          <SectionHeader
            title={t.older}
            style={fresh.length ? styles.secOlder : styles.secFresh}
            {...(fresh.length ? {} : markAllAction)}
          />
          <View style={styles.px}>
            <ListGroup>
              {olderRows.map((n) => (
                <NotificationRow key={n.id} n={n} onPress={() => open(n)} onMore={moreOf(n)} />
              ))}
            </ListGroup>
            {older.length > olderShown ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setOlderShown((s) => s + LIST_PAGE)}
                style={styles.more}
              >
                <Text style={styles.moreText}>{t.showOlder(older.length - olderShown)}</Text>
                <Icon name="down" size={16} color={colors.mute} />
              </Pressable>
            ) : null}
          </View>
        </FadeUp>
      ) : null}

      {ready && visible.length === 0 ? (
        <StateView
          icon="bell"
          tone="neutral"
          title={filter === 'unread' ? t.emptyRead : t.emptyTitle}
          body={t.emptyBody}
          style={styles.stateTop}
        >
          {filtered ? (
            <Button label={t.showAll} variant="white" size="sm" block={false} onPress={() => pick('all')} style={styles.emptyBtn} />
          ) : null}
        </StateView>
      ) : null}

      {ready && visible.length > 0 ? <PaymentNote style={styles.note} /> : null}
      <View style={styles.bottom} />

      <Sheet visible={sheet === 'filter'} onClose={() => setSheet(null)} title={t.sheetTitle} testID="varsler-filter">
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t.sheetTitle}>
          {FILTERS.map((f) => (
            <Chip
              key={f}
              role="radio"
              label={f === 'unread' && unread.length ? t.unreadCount(t.filters[f], unread.length) : t.filters[f]}
              selected={filter === f}
              onPress={() => pick(f)}
            />
          ))}
        </View>
        <View style={styles.hr} />
        <SheetLink icon="gear" label={t.prefs} onPress={prefs} />
      </Sheet>

      <Sheet visible={sheet === 'row' && !!picked} onClose={() => setSheet(null)} testID="varsler-row">
        {picked ? (
          <View accessibilityLabel={t.rowSheetA11y}>
            <Text style={styles.rowText} numberOfLines={2}>
              {sentence(picked)}
            </Text>
            <SheetLink
              icon={picked.read ? 'undo' : 'checks'}
              label={picked.read ? t.markUnread : t.markRead}
              onPress={() => toggle(picked)}
              chevron={false}
            />
            <SheetLink icon="bell" label={t.likeThis} onPress={prefs} />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

/** `.li.vs-li` – round kind tile, the sentence (two lines at most) and the time; «…» opens the row's sheet. */
function NotificationRow({ n, onPress, onMore }: { n: AppNotification; onPress: () => void; onMore: () => void }) {
  const unread = !n.read;
  const time = timeOf(n.createdAt);
  return (
    <View style={styles.rowWrap}>
      {/* the «…» is a sibling of the row's button: a button inside a button is invalid on the web */}
      <Pressable
        accessibilityRole={n.route ? 'link' : 'button'}
        accessibilityLabel={`${unread ? t.unreadPrefix : ''}${sentence(n)}. ${time}`}
        onPress={onPress}
        style={({ pressed }) => [styles.row, styles.rowMain, pressed && styles.pressed]}
      >
        <View style={styles.tile}>
          <Icon name={kindOf(n.kind).icon} size={22} color={colors.ink} />
        </View>
        <View style={styles.lb}>
          {n.body ? (
            <Text style={[styles.text, unread && styles.textUnread]} numberOfLines={2}>
              <Text style={styles.who}>{n.title}</Text>
              {`: ${n.body}`}
            </Text>
          ) : (
            <Text style={[styles.text, styles.who]} numberOfLines={2}>
              {n.title}
            </Text>
          )}
          <View style={styles.timeRow}>
            {unread ? <View style={styles.dot} /> : null}
            <Text style={[styles.time, unread && styles.timeUnread]}>{time}</Text>
          </View>
        </View>
      </Pressable>
      <IconButton icon="more" variant="ghost" iconSize={20} iconColor={colors.mute} accessibilityLabel={t.moreA11y} onPress={onMore} style={styles.moreBtn} />
    </View>
  );
}

/** `.sheet .r` – a sheet row flush with the sheet's padding. */
function SheetLink({ icon, label, onPress, chevron = true }: { icon: IconName; label: string; onPress: () => void; chevron?: boolean }) {
  return (
    <Pressable
      accessibilityRole={chevron ? 'link' : 'button'}
      onPress={onPress}
      style={({ pressed }) => [styles.sheetRow, pressed && styles.pressed]}
    >
      <Icon name={icon} size={21} color={colors.ink} />
      <Text style={styles.sheetLabel}>{label}</Text>
      {chevron ? <Icon name="right" size={18} color={colors.soft} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding },
  filterRow: { paddingHorizontal: screenPadding, marginTop: 6, flexDirection: 'row' },
  skelWrap: { paddingHorizontal: screenPadding, marginTop: 24 },
  skelText: { flex: 1, gap: 8 },
  stateTop: { flex: 0, paddingTop: 90 },
  secFresh: { marginTop: 18 },
  secOlder: { marginTop: 30 },
  rowWrap: { flexDirection: 'row', alignItems: 'center', paddingRight: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingLeft: 16 },
  rowMain: { flex: 1, minWidth: 0, paddingRight: 4 },
  pressed: { backgroundColor: colors.fill },
  tile: {
    width: sizes.minTouch,
    height: sizes.minTouch,
    borderRadius: sizes.minTouch / 2,
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lb: { flex: 1, minWidth: 0, gap: 3 },
  // `.vs-t`
  text: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink2 },
  textUnread: { fontFamily: fonts.bodyMedium, color: colors.ink },
  who: { fontFamily: fonts.bodySemi, color: colors.ink },
  // `.vs-tm`
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  time: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  timeUnread: { fontFamily: fonts.bodyMedium, color: colors.ink },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink },
  moreBtn: { marginRight: -10 },
  more: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 4, alignSelf: 'flex-start' },
  moreText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.mute },
  emptyBtn: { marginTop: 6, alignSelf: 'center' },
  note: { paddingHorizontal: screenPadding, marginTop: 24 },
  bottom: { height: 48 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hr: { height: 1, backgroundColor: colors.line, marginTop: 20, marginBottom: 4 },
  rowText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.mute, marginBottom: 8 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: sizes.rowMin, paddingVertical: 12 },
  sheetLabel: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15.5, lineHeight: 20, color: colors.ink },
});

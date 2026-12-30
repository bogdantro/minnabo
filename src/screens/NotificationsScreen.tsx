import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { AppNotification, NotificationKind } from '@/domain/types';
import nb from '@/i18n/nb';
import {
  useMarkAllNotificationsRead,
  useNotifications,
  useRemoveNotification,
  useRestoreNotification,
  useSetNotificationsRead,
} from '@/api/queries';
import { daysAgo, dayMonth, formatTime } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, screenPadding, text } from '@/theme/theme';
import { HomeTabBar } from '@/components/HomeTabBar';
import {
  Avatar,
  Button,
  Chip,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  OptionRow,
  PaymentNote,
  Screen,
  Sheet,
  Skeleton,
  StateView,
  SubHeader,
  pullRefreshControl,
  usePullRefresh,
  type IconName,
} from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

const t = nb.xUtforsk.varsler;
const logo = require('../../assets/logo-icon.png');

type Filter = 'all' | 'un';
/** `.ic-*` – the small badge on the avatar: what kind of thing happened, in one colour each. */
type Badge = 'msg' | 'tag' | 'cal' | 'ok' | 'spark' | 'users';

const BADGE: Record<Badge, { bg: string; fg: string }> = {
  msg: { bg: colors.blue, fg: colors.white },
  tag: { bg: colors.lime, fg: colors.ink },
  cal: { bg: colors.ink, fg: colors.white },
  ok: { bg: colors.ok, fg: colors.white },
  spark: { bg: colors.warn, fg: colors.white },
  users: { bg: colors.vsUsers, fg: colors.white },
};

/** Which badge (colour) and icon a kind gets. */
const KIND: Record<NotificationKind, { badge: Badge; icon: IconName }> = {
  NEW_MESSAGE: { badge: 'msg', icon: 'msg' },
  NOTICE_REPLY: { badge: 'users', icon: 'users' },
  NABOLAG_POST: { badge: 'users', icon: 'users' },
  NEW_OFFER: { badge: 'tag', icon: 'tag' },
  OFFER_CHANGED: { badge: 'tag', icon: 'tag' },
  OFFER_WITHDRAWN: { badge: 'tag', icon: 'undo' },
  OFFER_DECLINED: { badge: 'tag', icon: 'x' },
  OFFER_ACCEPTED: { badge: 'ok', icon: 'check' },
  COMPLETION_REQUESTED: { badge: 'ok', icon: 'check' },
  MODERATION: { badge: 'ok', icon: 'check' },
  AGREED_TIME: { badge: 'cal', icon: 'cal' },
  JOB_DAY: { badge: 'cal', icon: 'cal' },
  AGREEMENT_CANCELLED: { badge: 'cal', icon: 'ban' },
  NEW_MATCH: { badge: 'spark', icon: 'sparkle' },
  REVIEW_RECEIVED: { badge: 'spark', icon: 'star' },
  NO_SHOW: { badge: 'spark', icon: 'alert' },
};
const kindOf = (k: NotificationKind) => KIND[k] ?? { badge: 'cal' as const, icon: 'bell' as const };

/** An unread new or changed offer gets «Se tilbudet» under the text. */
const OFFER_ACTION: NotificationKind[] = ['NEW_OFFER', 'OFFER_CHANGED'];
/** Kinds about an offer: the list then ends with the payment note (product rule 4). */
const OFFER_KINDS: NotificationKind[] = ['NEW_OFFER', 'OFFER_CHANGED', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'OFFER_WITHDRAWN'];
/** «Tidligere» shows this many rows before «Vis eldre (n)». */
const OLDER_FIRST = 4;
const SKELETON_ROWS = [1, 2, 3, 4, 5];
/** `.vs-row .xav` and its badge. */
const AVATAR = 48;
const BADGE_SIZE = 24;

/** today «13:48», yesterday «I går 21:10», older «22. des» */
const timeOf = (iso: string) => {
  const d = daysAgo(iso);
  return d <= 0 ? formatTime(iso) : d === 1 ? t.yesterday(formatTime(iso)) : dayMonth(iso);
};

/** A notification is a heading and a sentence; drawn as one paragraph with the heading in bold. */
const sentence = (n: AppNotification) => (n.body ? `${n.title}: ${n.body}` : n.title);

/** Varsler (design/final-2027/source/Ny-Varsler.html). */
export function NotificationsScreen() {
  const router = useRouter();
  const { data, isLoading, isError, isFetching, refetch } = useNotifications();
  const pull = usePullRefresh();
  const markAll = useMarkAllNotificationsRead();
  const setRead = useSetNotificationsRead();
  const remove = useRemoveNotification();
  const restore = useRestoreNotification();
  const [filter, setFilter] = useState<Filter>('all');
  const [sheet, setSheet] = useState<'more' | 'row' | null>(null);
  // kept while the row sheet slides away, so it doesn't empty out on the way down
  const [rowId, setRowId] = useState<string | null>(null);
  const [olderAll, setOlderAll] = useState(false);

  const items = data ?? [];
  // the same count as the bell dot and Enkel visning: one query, unread rows (change log §3)
  const unreadIds = items.filter((n) => !n.read).map((n) => n.id);
  const visible = items.filter((n) => filter === 'all' || !n.read);
  const fresh = visible.filter((n) => daysAgo(n.createdAt) <= 0);
  const older = visible.filter((n) => daysAgo(n.createdAt) > 0);
  const olderRows = olderAll || filter === 'un' ? older : older.slice(0, OLDER_FIRST);
  const hiddenOlder = older.length - olderRows.length;
  const ready = !isLoading && !isError;
  const picked = rowId ? items.find((n) => n.id === rowId) : undefined;
  const aboutOffers = visible.some((n) => OFFER_KINDS.includes(n.kind));

  const failed = () => toast.error(t.failed);

  const onMarkAll = () => {
    setSheet(null);
    const before = unreadIds;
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

  const menuOf = (n: AppNotification) => () => {
    setRowId(n.id);
    setSheet('row');
  };

  const toggle = (n: AppNotification) => {
    setSheet(null);
    const read = !n.read;
    setRead.mutate({ ids: [n.id], read }, { onError: failed });
    toast.success(read ? t.markedRead : t.markedUnread, { icon: read ? 'checks' : 'undo' });
  };

  const onRemove = (n: AppNotification) => {
    setSheet(null);
    remove.mutate(n, { onError: failed });
    toast.success(t.removed, { action: { label: t.undo, onPress: () => restore.mutate(n, { onError: failed }) } });
  };

  const prefs = () => {
    setSheet(null);
    safePush('/varslinger');
  };

  const row = (n: AppNotification) => (
    <NotificationRow key={n.id} n={n} onPress={() => open(n)} onMenu={menuOf(n)} onOffer={() => open(n)} />
  );

  return (
    <Screen
      scroll
      spacer="nav"
      header={
        <SubHeader
          title={t.title}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          right={<IconButton icon="more" variant="flat" accessibilityLabel={t.more} onPress={() => setSheet('more')} />}
        />
      }
      footer={<HomeTabBar />}
      scrollProps={{ refreshControl: pullRefreshControl(pull) }}
    >
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t.filterA11y}>
        <Chip role="radio" label={t.all} selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip role="radio" label={t.unread(unreadIds.length)} selected={filter === 'un'} onPress={() => setFilter('un')} />
      </View>

      {isLoading ? (
        <View testID="varsler-loading" style={styles.skelWrap}>
          {SKELETON_ROWS.map((k) => (
            <View key={k} style={styles.row}>
              <Skeleton width={AVATAR} height={AVATAR} radius={AVATAR / 2} />
              <View style={styles.skelText}>
                <Skeleton height={13} />
                <Skeleton width="40%" height={11} />
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {isError ? (
        <ErrorState title={t.errorTitle} body={t.errorBody} onRetry={() => void refetch()} retrying={isFetching} />
      ) : null}

      {ready && fresh.length > 0 ? (
        <FadeUp>
          <Text style={[text.eyebrow, styles.gh, styles.ghFirst]} {...HEADING_2}>{t.fresh}</Text>
          {fresh.map(row)}
        </FadeUp>
      ) : null}

      {ready && older.length > 0 ? (
        <FadeUp>
          <Text style={[text.eyebrow, styles.gh, !fresh.length && styles.ghFirst]} {...HEADING_2}>{t.older}</Text>
          {olderRows.map(row)}
          {hiddenOlder > 0 ? (
            <View style={styles.olderWrap}>
              <Button label={t.showOlder(hiddenOlder)} variant="outline" onPress={() => setOlderAll(true)} />
            </View>
          ) : null}
        </FadeUp>
      ) : null}

      {ready && visible.length === 0 ? <StateView icon="checks" tone="neutral" title={t.emptyTitle} body={t.emptyBody} style={styles.empty} /> : null}

      {ready && aboutOffers ? <PaymentNote short style={styles.note} /> : null}

      <Sheet visible={sheet === 'more'} onClose={() => setSheet(null)} kind="menu" testID="varsler-more">
        <View accessibilityLabel={t.menuA11y}>
          <OptionRow icon="checks" title={t.markAll} onPress={onMarkAll} />
          <OptionRow icon="gear" title={t.prefs} sub={t.prefsSub} onPress={prefs} last />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'row' && !!picked} onClose={() => setSheet(null)} kind="menu" testID="varsler-row">
        {picked ? (
          <View accessibilityLabel={t.rowMenuA11y}>
            <OptionRow icon="check" title={picked.read ? t.markUnread : t.markRead} onPress={() => toggle(picked)} />
            <OptionRow icon="trash" title={t.remove} onPress={() => onRemove(picked)} />
            <OptionRow icon="bell" title={t.fewer} sub={t.fewerSub} onPress={prefs} last />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

/**
 * `.vs-row` – avatar with the kind badge, the sentence with the heading in bold, the time and, for an unread offer,
 * «Se tilbudet». Unread rows are warm with a red dot. Tap opens it; hold (or the screen reader's long-press action)
 * opens the row's menu.
 */
function NotificationRow({ n, onPress, onMenu, onOffer }: { n: AppNotification; onPress: () => void; onMenu: () => void; onOffer: () => void }) {
  const unread = !n.read;
  const time = timeOf(n.createdAt);
  const k = kindOf(n.kind);
  const badge = BADGE[k.badge];
  const offer = unread && OFFER_ACTION.includes(n.kind) && !!n.route;
  return (
    <View style={[styles.rowWrap, unread && styles.rowUnread]}>
      <Pressable
        accessibilityRole={n.route ? 'link' : 'button'}
        accessibilityLabel={t.rowA11y(sentence(n), time, unread)}
        accessibilityActions={[{ name: 'longpress', label: t.rowMenuA11y }]}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && onMenu()}
        onPress={onPress}
        onLongPress={onMenu}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.av}>
          {n.actor ? (
            <Avatar uri={n.actor.avatarUrl} initials={n.actor.initials} seed={n.actor.id} size={AVATAR} />
          ) : (
            <View style={styles.logoAv}>
              <Image source={logo} style={styles.logo} accessibilityIgnoresInvertColors />
            </View>
          )}
          <View style={[styles.badge, { backgroundColor: badge.bg }, unread ? styles.badgeRingUnread : styles.badgeRing]}>
            <Icon name={k.icon} size={12} color={badge.fg} strokeWidth={2.4} />
          </View>
        </View>
        <View style={styles.tx}>
          <Text style={styles.text}>
            <Text style={styles.b}>{n.title}</Text>
            {n.body ? `: ${n.body}` : ''}
          </Text>
          <Text style={styles.time}>{time}</Text>
          {/* keeps room for «Se tilbudet», which sits on top as a sibling so no button is inside another */}
          {offer ? <View style={styles.actSpace} /> : null}
        </View>
        {unread ? <View style={styles.dot} /> : null}
      </Pressable>
      {offer ? (
        <View style={styles.act} pointerEvents="box-none">
          <Button label={t.seeOffer} size="sm" block={false} onPress={onOffer} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: screenPadding, paddingTop: 6, paddingBottom: 8 },
  skelWrap: { marginTop: 14 },
  skelText: { flex: 1, gap: 8, paddingTop: 6 },
  // `.xgh`
  gh: { marginTop: 28, marginBottom: 4, marginHorizontal: screenPadding },
  ghFirst: { marginTop: 14 },
  rowWrap: { position: 'relative' },
  rowUnread: { backgroundColor: colors.warm },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 14, paddingHorizontal: screenPadding },
  pressed: { backgroundColor: colors.fill },
  av: { width: AVATAR, height: AVATAR },
  logoAv: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  logo: { width: '58%', height: '58%', resizeMode: 'contain' },
  badge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
  },
  badgeRing: { borderColor: colors.white },
  badgeRingUnread: { borderColor: colors.warm },
  tx: { flex: 1, minWidth: 0 },
  text: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20.3, color: colors.ink },
  b: { fontFamily: fonts.bodySemi },
  time: { marginTop: 4, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  actSpace: { height: 50 },
  act: { position: 'absolute', left: screenPadding + AVATAR + 14, bottom: 14, flexDirection: 'row' },
  dot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.danger, marginTop: 8 },
  olderWrap: { paddingHorizontal: screenPadding, paddingTop: 10 },
  empty: { flex: 0, paddingTop: 36 },
  note: { paddingHorizontal: screenPadding, marginTop: 24 },
});

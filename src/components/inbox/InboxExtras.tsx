/**
 * The sheets and bars of Meldinger (design/2027/screens/Meldinger.dc.html): the row menu with its «Demp
 * varsler» and «Minn meg på» pages, quick reply, the «…» sheet with Mapper and Innstillinger, «Ny samtale»
 * and the bar for «Velg samtaler».
 */
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { useChatSettings, useSetChatSettings } from '@/api/inboxQueries';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, shadow, sizes, text } from '@/theme/theme';
import { Avatar, Button, Field, Icon, IconButton, Input, ListGroup, ListRow, Radio, Sheet, Tile, Toggle, type IconName } from '@/components/ui';
import { DateField } from '@/components/ui/DateField';
import { Image } from '@/components/ui/Image';

const t = nb.meld27.meldinger;
const logo = require('../../../assets/logo-icon.png');
const HOUR = 3_600_000;
const tomorrowAt = (h: number) => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(h, 0, 0, 0);
  return d.toISOString();
};

/** `.sheet-h` without a close button: the scrim closes these sheets; a page below the first has a back arrow. */
function SheetHead({ title, onBack, children }: { title?: string; onBack?: () => void; children?: ReactNode }) {
  return (
    <View style={styles.head}>
      {onBack ? <IconButton icon="back" variant="ghost" accessibilityLabel={t.menu.back} onPress={onBack} style={styles.backBtn} /> : null}
      {title ? (
        <Text style={[text.sheetTitle, styles.flex]} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

// ------------------------------------------------------------
// The row menu (long press, swipe or «…»)
// ------------------------------------------------------------
export type RowMenu = {
  key: string;
  name: string;
  /** the oppdrag, the arrangement's day, or «Offisiell konto» */
  sub: string;
  head: { kind: 'person'; initials: string; uri?: string; seed: string } | { kind: 'group'; icon: IconName } | { kind: 'official' };
  unread: boolean;
  /** pin, snooze, archive, report, block and delete: conversations only */
  full: boolean;
  canReply: boolean;
  pinned?: boolean;
  archived?: boolean;
  muted?: boolean;
  snoozed?: boolean;
  /** the number of tilbud on the same oppdrag: «Sammenlign tilbud» with two or more */
  compare?: number;
};

export type RowMenuActions = {
  onReply: () => void;
  onRead: () => void;
  onPin: () => void;
  onMute: (until: string | 'always' | 'off') => void;
  onSnooze: (until: string | null) => void;
  onCompare: () => void;
  onArchive: () => void;
  onReport: () => void;
  onBlock: () => void;
  onDelete: () => void;
};

export function RowMenuSheet({ menu, onClose, ...a }: { menu: RowMenu | null; onClose: () => void } & RowMenuActions) {
  const [page, setPage] = useState<'menu' | 'mute' | 'snooze'>('menu');
  const close = () => {
    setPage('menu');
    onClose();
  };
  const m = menu;
  return (
    <Sheet visible={!!m} onClose={close} scroll testID="row-menu">
      {!m ? null : page === 'menu' ? (
        <View>
          <SheetHead>
            {m.head.kind === 'official' ? (
              <View style={styles.logoBox}>
                <Image source={logo} style={styles.logo} accessibilityIgnoresInvertColors />
              </View>
            ) : m.head.kind === 'group' ? (
              <Tile icon={m.head.icon} size={48} />
            ) : (
              <Avatar initials={m.head.initials} uri={m.head.uri} seed={m.head.seed} size={48} />
            )}
            <View style={styles.flex}>
              <Text style={styles.menuName} numberOfLines={1} accessibilityRole="header">
                {m.name}
              </Text>
              <Text style={text.meta} numberOfLines={1}>
                {m.sub}
              </Text>
            </View>
          </SheetHead>
          <ListGroup tone="page">
            {m.canReply ? <ListRow icon="reply" title={t.menu.reply} chevron={false} onPress={a.onReply} /> : null}
            <ListRow icon={m.unread ? 'checks' : 'mail'} title={m.unread ? t.menu.read : t.menu.unread} chevron={false} onPress={a.onRead} />
            {m.full ? <ListRow icon="pinned" title={m.pinned ? t.menu.unpin : t.menu.pin} chevron={false} onPress={a.onPin} /> : null}
            {m.full ? <ListRow icon="belloff" title={m.muted ? t.menu.muted : t.menu.mute} onPress={() => setPage('mute')} /> : null}
            {m.full ? <ListRow icon="clock" title={t.menu.snooze} onPress={() => setPage('snooze')} /> : null}
            {m.compare && m.compare > 1 ? <ListRow icon="list" title={t.menu.compare} value={String(m.compare)} onPress={a.onCompare} /> : null}
            {m.full ? <ListRow icon="archive" title={m.archived ? t.menu.unarchive : t.menu.archive} chevron={false} onPress={a.onArchive} /> : null}
          </ListGroup>
          {m.full ? (
            <ListGroup tone="page" style={styles.mt12}>
              <ListRow icon="flag" title={t.menu.report} onPress={a.onReport} />
              {m.head.kind === 'person' ? <ListRow icon="ban" title={t.menu.block} danger chevron={false} onPress={a.onBlock} /> : null}
              <ListRow icon="trash" title={t.menu.delete} subtitle={t.menu.deleteSub} danger chevron={false} onPress={a.onDelete} />
            </ListGroup>
          ) : null}
        </View>
      ) : (
        <View>
          <SheetHead title={page === 'mute' ? t.menu.mute : t.menu.snooze} onBack={() => setPage('menu')} />
          <ListGroup tone="page">
            {page === 'mute'
              ? m.muted
                ? [<ListRow key="off" icon="bell" title={t.menu.unmute} chevron={false} onPress={() => (setPage('menu'), a.onMute('off'))} />]
                : [
                    <ListRow key="h" icon="clock" title={t.menu.muteOptions.hour} chevron={false} onPress={() => (setPage('menu'), a.onMute(new Date(Date.now() + HOUR).toISOString()))} />,
                    <ListRow key="t" icon="sun" title={t.menu.muteOptions.tomorrow} chevron={false} onPress={() => (setPage('menu'), a.onMute(tomorrowAt(8)))} />,
                    <ListRow key="a" icon="moon" title={t.menu.muteOptions.always} chevron={false} onPress={() => (setPage('menu'), a.onMute('always'))} />,
                  ]
              : m.snoozed
                ? [<ListRow key="off" icon="undo" title={t.menu.unsnooze} chevron={false} onPress={() => (setPage('menu'), a.onSnooze(null))} />]
                : [
                    <ListRow key="h" icon="clock" title={t.menu.snoozeOptions.hour} chevron={false} onPress={() => (setPage('menu'), a.onSnooze(new Date(Date.now() + HOUR).toISOString()))} />,
                    <ListRow key="t" icon="sun" title={t.menu.snoozeOptions.tomorrow} chevron={false} onPress={() => (setPage('menu'), a.onSnooze(tomorrowAt(8)))} />,
                    <ListRow key="w" icon="cal" title={t.menu.snoozeOptions.week} chevron={false} onPress={() => (setPage('menu'), a.onSnooze(new Date(Date.now() + 7 * 24 * HOUR).toISOString()))} />,
                  ]}
          </ListGroup>
        </View>
      )}
    </Sheet>
  );
}

// ------------------------------------------------------------
// Quick reply from the row
// ------------------------------------------------------------
export function QuickReplySheet({
  target,
  onClose,
  onSend,
}: {
  /** who the reply goes to, and their last message */
  target: { title: string; sub: string } | null;
  onClose: () => void;
  onSend: (text: string) => Promise<unknown>;
}) {
  const [value, setValue] = useState('');
  const [sending, setSending] = useState(false);
  const submit = async () => {
    const body = value.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await onSend(body);
      setValue('');
      onClose();
      toast.success(t.toast.sent, { icon: 'send' });
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError));
    } finally {
      setSending(false);
    }
  };
  return (
    <Sheet visible={!!target} onClose={onClose} testID="quick-reply">
      <View style={styles.quickHead}>
        <Text style={text.sheetTitle} accessibilityRole="header">
          {target?.title}
        </Text>
        <Text style={text.meta} numberOfLines={1}>
          {target?.sub}
        </Text>
      </View>
      <Input value={value} onChangeText={setValue} multiline autoFocus placeholder={t.quick.ph} accessibilityLabel={t.quick.ph} style={styles.quickInput} />
      <Button label={t.quick.send} disabled={!value.trim()} loading={sending} onPress={submit} style={styles.mt16} />
    </Sheet>
  );
}

// ------------------------------------------------------------
// «…»: Velg, Merk alle som lest, Mapper, Arkivert, Innstillinger
// ------------------------------------------------------------
export type FolderKey = keyof typeof t.folders;
const FOLDERS: { f: FolderKey; icon: IconName }[] = [
  { f: 'waitingMe', icon: 'hourglass' },
  { f: 'waitingThem', icon: 'clock' },
  { f: 'client', icon: 'clip' },
  { f: 'helper', icon: 'hand' },
  { f: 'requests', icon: 'mail' },
  { f: 'suspicious', icon: 'alert' },
  { f: 'agreed', icon: 'check' },
  { f: 'done', icon: 'award' },
  { f: 'snoozed', icon: 'moon' },
];

export function MoreSheet({
  page,
  onPage,
  onClose,
  canMarkAll,
  onSelect,
  onMarkAll,
  folder,
  folderCount,
  onFolder,
  archivedCount,
  onArchive,
}: {
  page: 'more' | 'folders' | 'settings' | null;
  onPage: (p: 'more' | 'folders' | 'settings') => void;
  onClose: () => void;
  canMarkAll: boolean;
  onSelect: () => void;
  onMarkAll: () => void;
  folder: FolderKey | null;
  folderCount: (f: FolderKey) => number;
  onFolder: (f: FolderKey) => void;
  archivedCount: number;
  onArchive: () => void;
}) {
  return (
    <Sheet visible={!!page} onClose={onClose} scroll testID="more-sheet">
      {page === 'more' ? (
        <View>
          <SheetHead title={t.title} />
          <ListGroup tone="page">
            <ListRow icon="list" title={t.moreSheet.select} chevron={false} onPress={onSelect} />
            {canMarkAll ? <ListRow icon="checks" title={t.moreSheet.markAll} chevron={false} onPress={onMarkAll} /> : null}
            <ListRow icon="filter" title={t.moreSheet.folders} value={folder ? t.folders[folder] : undefined} onPress={() => onPage('folders')} />
            <ListRow icon="archive" title={t.moreSheet.archived} value={String(archivedCount)} onPress={onArchive} />
            <ListRow icon="gear" title={t.moreSheet.settings} onPress={() => onPage('settings')} />
          </ListGroup>
        </View>
      ) : page === 'folders' ? (
        <View>
          <SheetHead title={t.moreSheet.folders} onBack={() => onPage('more')} />
          <View accessibilityRole="radiogroup" accessibilityLabel={t.folderLabel}>
            <ListGroup tone="page">
              {FOLDERS.map(({ f, icon }) => {
                const n = folderCount(f);
                return (
                  <Pressable
                    key={f}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: folder === f }}
                    accessibilityLabel={n ? `${t.folders[f]}, ${n}` : t.folders[f]}
                    onPress={() => onFolder(f)}
                    style={({ pressed }) => [styles.r, pressed && styles.pressed]}
                  >
                    <Icon name={icon} size={21} color={colors.ink} />
                    <Text style={[text.rowTitle, styles.flex]}>{t.folders[f]}</Text>
                    {n ? <Text style={styles.rv}>{n}</Text> : null}
                    <Radio selected={folder === f} />
                  </Pressable>
                );
              })}
            </ListGroup>
          </View>
        </View>
      ) : page === 'settings' ? (
        <View>
          <SheetHead title={t.moreSheet.settings} onBack={() => onPage('more')} />
          <ChatSettings />
        </View>
      ) : null}
    </Sheet>
  );
}

/** Borte-modus with its form, then three switches; every change is saved at once (`Lagret`). */
function ChatSettings() {
  const settings = useChatSettings(true).data;
  const set = useSetChatSettings();
  const [form, setForm] = useState(false);
  const [day, setDay] = useState<Date | null>(null);
  const [message, setMessage] = useState('');
  const save = (patch: Parameters<typeof set.mutate>[0], ok: string = t.toast.saved, icon: IconName = 'check') =>
    set.mutate(patch, { onSuccess: () => toast.success(ok, { icon }), onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)) });
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (!settings) return null;
  const awayOn = !!settings.awayUntil && settings.awayUntil >= iso(new Date());
  const rows: { key: string; icon: IconName; title: string; sub: string; value: boolean; onChange: (v: boolean) => void }[] = [
    { key: 'receipts', icon: 'checks', title: t.settings.receipts, sub: t.settings.receiptsSub, value: settings.readReceipts, onChange: (v) => save({ readReceipts: v }) },
    { key: 'online', icon: 'eye', title: t.settings.online, sub: t.settings.onlineSub, value: !settings.hideOnline, onChange: (v) => save({ hideOnline: !v }) },
    { key: 'archive', icon: 'archive', title: t.settings.archive, sub: t.settings.archiveSub, value: settings.autoArchive, onChange: (v) => save({ autoArchive: v }) },
  ];
  return (
    <ListGroup tone="page">
      <View>
        <ListRow
          icon="moon"
          title={t.settings.away}
          subtitle={awayOn ? t.settings.awayOn(new Date(settings.awayUntil!).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' }).replace('.', '')) : t.settings.awaySub}
          right={
            <Toggle
              value={awayOn || form}
              accessibilityLabel={t.settings.away}
              onValueChange={() => {
                if (awayOn) {
                  setForm(false);
                  save({ clearAway: true }, t.toast.awayOff);
                } else setForm((f) => !f);
              }}
            />
          }
          chevron={false}
        />
        {form && !awayOn ? (
          <View style={styles.awayForm}>
            <DateField label={t.settings.awayUntil} value={day} onChange={setDay} minToday />
            <Field label={t.settings.awayMessage}>
              <Input value={message} onChangeText={setMessage} maxLength={300} multiline placeholder={t.settings.awayMessagePh} accessibilityLabel={t.settings.awayMessage} />
            </Field>
            <Button
              label={t.settings.awaySave}
              size="sm"
              block={false}
              disabled={!day}
              onPress={() => {
                if (!day) return;
                setForm(false);
                save({ awayUntil: iso(day), awayMessage: message }, t.toast.awayOn, 'moon');
              }}
            />
          </View>
        ) : null}
      </View>
      {rows.map((r) => (
        <ListRow key={r.key} icon={r.icon} title={r.title} subtitle={r.sub} chevron={false} right={<Toggle value={r.value} onValueChange={r.onChange} accessibilityLabel={r.title} />} />
      ))}
    </ListGroup>
  );
}

// ------------------------------------------------------------
// «Ny samtale»: a samtale starts on an oppdrag, so this offers the people I already talk with and «Finn oppdrag»
// ------------------------------------------------------------
export function NewChatSheet({
  visible,
  onClose,
  people,
  onOpen,
  onFind,
}: {
  visible: boolean;
  onClose: () => void;
  people: { id: string; name: string; initials: string; uri?: string; seed: string; about: string; online?: boolean }[];
  onOpen: (id: string) => void;
  onFind: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={t.newChat} subtitle={t.newChatSub} scroll testID="new-chat">
      {people.length ? (
        <ListGroup tone="page">
          {people.map((p) => (
            <ListRow
              key={p.id}
              title={p.name}
              subtitle={p.about}
              leading={<Avatar initials={p.initials} uri={p.uri} seed={p.seed} size={40} online={p.online} />}
              onPress={() => onOpen(p.id)}
            />
          ))}
        </ListGroup>
      ) : null}
      <Button label={t.findJob} onPress={onFind} style={styles.mt16} />
    </Sheet>
  );
}

// ------------------------------------------------------------
// «Velg samtaler»: the ink bar above the tab bar
// ------------------------------------------------------------
export function BulkBar({ count, onRead, onArchive, onMute, onDone }: { count: number; onRead: () => void; onArchive: () => void; onMute: () => void; onDone: () => void }) {
  // above the tab bar and its raised «+», on top of the phone's own bottom area
  const insets = useSafeAreaInsets();
  const bottom = insets.bottom + sizes.navBottom + sizes.navHeight + 14;
  const none = count === 0;
  return (
    <View style={[styles.bulk, shadow.sh3, { bottom }]} testID="bulk-bar" accessibilityRole="toolbar" accessibilityLabel={t.bulk.label}>
      <Text style={styles.bulkCount}>{none ? t.bulk.none : t.bulk.count(count)}</Text>
      <BulkBtn icon="checks" label={t.bulk.read} disabled={none} onPress={onRead} />
      <BulkBtn icon="belloff" label={t.bulk.mute} disabled={none} onPress={onMute} />
      <BulkBtn icon="archive" label={t.bulk.archive} disabled={none} onPress={onArchive} />
      <Pressable accessibilityRole="button" onPress={onDone} style={styles.bulkDone}>
        <Text style={styles.bulkDoneText}>{t.bulk.done}</Text>
      </Pressable>
    </View>
  );
}

function BulkBtn({ icon, label, disabled, onPress }: { icon: IconName; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.bulkBtn, disabled && styles.dim]}
    >
      <Icon name={icon} size={22} color={colors.white} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  dim: { opacity: 0.4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16, minHeight: 44 },
  backBtn: { marginLeft: -12, marginRight: -10 },
  logoBox: { width: 48, height: 48, borderRadius: radius.tile, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  logo: { width: '60%', height: '60%' },
  menuName: { ...text.h3 },
  quickHead: { gap: 4, marginBottom: 16 },
  quickInput: { minHeight: 104 },
  r: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: sizes.rowMin, paddingVertical: 12, paddingHorizontal: 18 },
  pressed: { backgroundColor: colors.pressTint },
  rv: { fontFamily: fonts.body, fontSize: 14.5, color: colors.mute },
  awayForm: { paddingHorizontal: 18, paddingBottom: 18, paddingTop: 4, gap: 12 },
  bulk: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 31,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    padding: 6,
    paddingLeft: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  bulkCount: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 15, color: colors.white },
  bulkBtn: { width: sizes.minTouch, height: sizes.minTouch, borderRadius: sizes.minTouch / 2, alignItems: 'center', justifyContent: 'center' },
  bulkDone: { height: sizes.buttonSm, paddingHorizontal: 18, marginLeft: 4, borderRadius: radius.pill, backgroundColor: colors.lime, justifyContent: 'center' },
  bulkDoneText: { ...text.buttonSm, color: colors.ink },
});


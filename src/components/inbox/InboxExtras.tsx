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
import { useSubmitReport } from '@/api/queries';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, shadow, sizes, text } from '@/theme/theme';
import { Avatar, Button, ErrorText, Field, Icon, IconButton, Input, ListGroup, ListRow, OptionRow, Radio, Sheet, Toggle, type IconName } from '@/components/ui';
import type { MessageTone } from '@/components/inbox/MessageRow';
import { DateField } from '@/components/ui/DateField';
import { Image } from '@/components/ui/Image';
import { HEADING_2 } from '@/lib/a11yLevel';

const t = nb.meld27.meldinger;
const x = nb.main.meld;
/** the status line's colour, as on the row (`.st-*`) */
const TONE_COLOR: Record<MessageTone, string> = { ok: colors.ok, new: colors.limeD, wait: colors.warn, mute: colors.mute, bad: colors.danger, blue: colors.blue };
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
        <Text style={[text.sheetTitle, styles.flex]} {...HEADING_2}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

// ------------------------------------------------------------
// The row's sheet (Ny-Meldinger-Valg: long press, swipe or «…»)
// ------------------------------------------------------------
export type RowMenu = {
  key: string;
  name: string;
  /** the coloured status line under the name (`.ms-mh small`) */
  status: { label: string; tone: MessageTone };
  head: { kind: 'person'; initials: string; uri?: string; seed: string } | { kind: 'icon'; icon: IconName; uri?: string } | { kind: 'official' };
  unread: boolean;
  /** pin, archive, mute, snooze and delete: conversations only */
  full: boolean;
  canReply: boolean;
  /** report and block: a real person (not a group, MinNabo or a deleted user) */
  canBlock: boolean;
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

const firstName = (name: string) => name.split(' ')[0];

/** `.ms-qa` – one of the four warm tiles: a white disc with the icon, the label under it (never wraps). */
function QuickAction({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} testID={testID} style={({ pressed }) => [styles.qa, pressed && styles.qaPressed]}>
      <View style={styles.qaC}>
        <Icon name={icon} size={20} color={colors.ink} />
      </View>
      <Text style={styles.qaT} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
    </Pressable>
  );
}

export function RowMenuSheet({ menu, onClose, ...a }: { menu: RowMenu | null; onClose: () => void } & RowMenuActions) {
  const [page, setPage] = useState<'menu' | 'more' | 'mute' | 'snooze'>('menu');
  const close = () => {
    setPage('menu');
    onClose();
  };
  const m = menu;
  const chevron = <Icon name="right" size={16} color={colors.mute} />;
  const back = (p: 'menu' | 'more') => () => setPage(p);
  return (
    <Sheet visible={!!m} onClose={close} kind="menu" scroll testID="row-menu">
      {!m ? null : page === 'menu' ? (
        <View accessibilityLabel={x.menuA11y(m.name)}>
          <View style={styles.mh}>
            {m.head.kind === 'official' ? (
              <View style={styles.logoBox}>
                <Image source={logo} style={styles.logo} accessibilityIgnoresInvertColors />
              </View>
            ) : m.head.kind === 'icon' ? (
              m.head.uri ? (
                <Image source={{ uri: m.head.uri }} style={styles.mhAv} accessibilityIgnoresInvertColors />
              ) : (
                <View style={[styles.mhAv, styles.mhIc]}>
                  <Icon name={m.head.icon} size={22} color={colors.mute} />
                </View>
              )
            ) : (
              <Avatar initials={m.head.initials} uri={m.head.uri} seed={m.head.seed} size={48} />
            )}
            <View style={styles.flex}>
              <Text style={styles.mhName} numberOfLines={1} accessibilityRole="header">
                {m.name}
              </Text>
              <View style={styles.mhSt}>
                <View style={[styles.dot, { backgroundColor: TONE_COLOR[m.status.tone] }]} />
                <Text style={[styles.mhStText, { color: TONE_COLOR[m.status.tone] }]} numberOfLines={1}>
                  {m.status.label}
                </Text>
              </View>
            </View>
            <IconButton icon="x" variant="ghost" accessibilityLabel={x.close} onPress={close} testID="row-menu-close" />
          </View>
          <View style={styles.qaRow}>
            {m.canReply ? <QuickAction icon="reply" label={x.reply} onPress={a.onReply} testID="qa-reply" /> : null}
            <QuickAction icon={m.unread ? 'checks' : 'msg'} label={m.unread ? x.read : x.unread} onPress={a.onRead} testID="qa-read" />
            {m.full ? <QuickAction icon="pinned" label={m.pinned ? x.unpin : x.pin} onPress={a.onPin} testID="qa-pin" /> : null}
            {m.full ? <QuickAction icon="archive" label={m.archived ? x.unarchive : x.archive} onPress={a.onArchive} testID="qa-archive" /> : null}
          </View>
          {m.full ? (
            // kept from the 2027 menu: dempe, minn meg på, sammenlign tilbud and slett live one step further in
            <View style={styles.dz}>
              <OptionRow icon="more" title={x.more} sub={x.moreSub} right={chevron} onPress={() => setPage('more')} last={!m.canBlock} testID="row-more" />
            </View>
          ) : null}
          {m.canBlock ? (
            <View style={m.full ? null : styles.dz}>
              <OptionRow icon="flag" title={x.report} sub={x.reportSub} right={chevron} onPress={a.onReport} testID="row-report" />
              <OptionRow icon="ban" title={x.block(firstName(m.name))} sub={x.blockSub(firstName(m.name))} danger right={chevron} onPress={a.onBlock} last testID="row-block" />
            </View>
          ) : null}
        </View>
      ) : page === 'more' ? (
        <View>
          <SheetHead title={x.more} onBack={back('menu')} />
          <OptionRow icon="belloff" title={m.muted ? t.menu.muted : t.menu.mute} right={chevron} onPress={() => setPage('mute')} />
          <OptionRow icon="clock" title={t.menu.snooze} right={chevron} onPress={() => setPage('snooze')} />
          {m.compare && m.compare > 1 ? <OptionRow icon="list" title={t.menu.compare} sub={String(m.compare)} onPress={a.onCompare} /> : null}
          <OptionRow icon="trash" title={t.menu.delete} sub={t.menu.deleteSub} danger last onPress={a.onDelete} testID="row-delete" />
        </View>
      ) : (
        <View>
          <SheetHead title={page === 'mute' ? t.menu.mute : t.menu.snooze} onBack={back('more')} />
          {page === 'mute'
            ? m.muted
              ? [<OptionRow key="off" icon="bell" title={t.menu.unmute} last onPress={() => (setPage('menu'), a.onMute('off'))} />]
              : [
                  <OptionRow key="h" icon="clock" title={t.menu.muteOptions.hour} onPress={() => (setPage('menu'), a.onMute(new Date(Date.now() + HOUR).toISOString()))} />,
                  <OptionRow key="t" icon="sun" title={t.menu.muteOptions.tomorrow} onPress={() => (setPage('menu'), a.onMute(tomorrowAt(8)))} />,
                  <OptionRow key="a" icon="moon" title={t.menu.muteOptions.always} last onPress={() => (setPage('menu'), a.onMute('always'))} />,
                ]
            : m.snoozed
              ? [<OptionRow key="off" icon="undo" title={t.menu.unsnooze} last onPress={() => (setPage('menu'), a.onSnooze(null))} />]
              : [
                  <OptionRow key="h" icon="clock" title={t.menu.snoozeOptions.hour} onPress={() => (setPage('menu'), a.onSnooze(new Date(Date.now() + HOUR).toISOString()))} />,
                  <OptionRow key="t" icon="sun" title={t.menu.snoozeOptions.tomorrow} onPress={() => (setPage('menu'), a.onSnooze(tomorrowAt(8)))} />,
                  <OptionRow key="w" icon="cal" title={t.menu.snoozeOptions.week} last onPress={() => (setPage('menu'), a.onSnooze(new Date(Date.now() + 7 * 24 * HOUR).toISOString()))} />,
                ]}
        </View>
      )}
    </Sheet>
  );
}

// ------------------------------------------------------------
// «Blokkere …?» – the confirm sheet, with «Rapporter også»
// ------------------------------------------------------------
export function BlockSheet({ name, onClose, onBlock }: { name: string | null; onClose: () => void; onBlock: (reportToo: boolean) => void }) {
  const [reportToo, setReportToo] = useState(false);
  const [forName, setForName] = useState(name);
  if (name !== forName) {
    setForName(name);
    setReportToo(false);
  }
  const first = name ? firstName(name) : '';
  return (
    <Sheet visible={!!name} onClose={onClose} kind="menu" title={x.blockTitle(first)} testID="block-sheet">
      <Text style={styles.blockBody}>{x.blockBody(first)}</Text>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: reportToo }}
        accessibilityLabel={`${x.reportToo}, ${x.reportTooSub}`}
        onPress={() => setReportToo((v) => !v)}
        style={({ pressed }) => [styles.ckRow, pressed && styles.pressed]}
        testID="block-report-too"
      >
        <View style={styles.flex}>
          <Text style={text.optTitle}>{x.reportToo}</Text>
          <Text style={[text.optSub, styles.ckSub]}>{x.reportTooSub}</Text>
        </View>
        <View style={[styles.ckb, reportToo && styles.ckbOn]}>{reportToo ? <Icon name="check" size={14} color={colors.white} strokeWidth={3} /> : null}</View>
      </Pressable>
      <View style={styles.btnRow}>
        <Button label={x.cancel} variant="outline" onPress={onClose} style={styles.flex} />
        <Button label={x.blockBtn} variant="danger" onPress={() => onBlock(reportToo)} style={styles.flex} testID="block-confirm" />
      </View>
    </Sheet>
  );
}

// ------------------------------------------------------------
// «Hva skjedde?» – report the conversation
// ------------------------------------------------------------
export function ReportChatSheet({
  target,
  onClose,
}: {
  /** the other person in the conversation, and the conversation */
  target: { profileId: string; name: string; conversationId: string } | null;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const [forKey, setForKey] = useState<string | null>(null);
  const submit = useSubmitReport();
  // a new conversation starts the form from the top
  const key = target?.conversationId ?? null;
  if (key !== forKey) {
    setForKey(key);
    setReason('');
    setTried(false);
    setDone(false);
    setFailed(false);
  }
  const send = () => {
    if (!target) return;
    if (!reason) {
      setTried(true);
      return;
    }
    setFailed(false);
    // reported as the person; the conversation id tells the moderator which messages to read
    submit.mutate(
      { targetType: 'USER', targetId: target.profileId, reason, details: `Samtale ${target.conversationId}` },
      { onSuccess: () => setDone(true), onError: () => setFailed(true) },
    );
  };
  const first = target ? firstName(target.name) : '';
  return (
    <Sheet visible={!!target} onClose={onClose} title={done ? undefined : x.reportTitle} testID="report-chat-sheet">
      {done ? (
        <View style={styles.ok}>
          <View style={styles.okC}>
            <Icon name="check" size={30} color={colors.ok} />
          </View>
          <Text style={styles.okTitle}>{x.reportDoneTitle}</Text>
          <Text style={styles.okBody}>{x.reportDoneBody}</Text>
          <Button label={x.reportDone} onPress={onClose} style={styles.okBtn} />
        </View>
      ) : (
        <>
          <Text style={styles.repIntro}>{x.reportIntro(first)}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={x.reportReasonLabel}>
            {x.reportReasons.map((r, i) => (
              <OptionRow key={r} title={r} selected={reason === r} onPress={() => setReason(r)} last={i === x.reportReasons.length - 1} />
            ))}
          </View>
          {tried && !reason ? <ErrorText>{x.reportPick}</ErrorText> : null}
          {failed ? <ErrorText>{x.reportFailed}</ErrorText> : null}
          <Button label={x.reportSend} variant="danger" loading={submit.isPending} onPress={send} style={styles.mt16} testID="report-chat-send" />
        </>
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
        <Text style={text.sheetTitle} {...HEADING_2}>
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
  onBlocked,
  onNotifications,
  onNewChat,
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
  onBlocked: () => void;
  onNotifications: () => void;
  onNewChat: () => void;
}) {
  return (
    <Sheet visible={!!page} onClose={onClose} kind="menu" scroll testID="more-sheet">
      {page === 'more' ? (
        // Ny-Meldinger «Flere valg»: the design's five rows first, then what the 2027 inbox had (ny samtale, mapper, innstillinger)
        <View>
          <OptionRow icon="list" title={t.moreSheet.select} sub={x.selectSub} onPress={onSelect} testID="more-select" />
          {canMarkAll ? <OptionRow icon="checks" title={t.moreSheet.markAll} onPress={onMarkAll} testID="more-mark-all" /> : null}
          <OptionRow icon="archive" title={t.moreSheet.archived} sub={x.archivedSub(archivedCount)} onPress={onArchive} testID="more-archived" />
          <OptionRow icon="ban" title={x.blocked} onPress={onBlocked} />
          <OptionRow icon="bell" title={x.notifications} onPress={onNotifications} />
          <OptionRow icon="edit" title={t.newChat} onPress={onNewChat} testID="more-new-chat" />
          <OptionRow icon="filter" title={t.moreSheet.folders} sub={folder ? t.folders[folder] : undefined} onPress={() => onPage('folders')} />
          <OptionRow icon="gear" title={t.moreSheet.settings} onPress={() => onPage('settings')} last />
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
  logoBox: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 26, height: 26 },
  // `.ms-mh`: face 48, name 17/700, coloured status, flat ✕
  mh: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  mhAv: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.sand },
  mhIc: { alignItems: 'center', justifyContent: 'center' },
  mhName: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 20.4, color: colors.ink },
  mhSt: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  mhStText: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 15 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  // `.ms-qa`: four equal warm tiles
  qaRow: { flexDirection: 'row', gap: 8 },
  qa: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 2,
    borderRadius: radius.m,
    backgroundColor: colors.warm,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  qaPressed: { backgroundColor: colors.sand },
  qaC: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  qaT: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 14.4, color: colors.ink, textAlign: 'center' },
  // `.ms-dz`: the line above report / block
  dz: { marginTop: 14, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.line },
  blockBody: { marginBottom: 12, fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink2 },
  ckRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, paddingHorizontal: 2, minHeight: sizes.minTouch },
  ckSub: { marginTop: 3 },
  ckb: { width: 24, height: 24, borderRadius: radius.checkbox, borderWidth: 2, borderColor: colors.control, alignItems: 'center', justifyContent: 'center' },
  ckbOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  repIntro: { marginBottom: 6, fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.mute },
  ok: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  okC: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.okTint, alignItems: 'center', justifyContent: 'center' },
  okTitle: { ...text.h2, textAlign: 'center' },
  okBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.mute, textAlign: 'center' },
  okBtn: { alignSelf: 'stretch', marginTop: 10 },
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
  bulkDone: { minHeight: sizes.buttonSm, paddingHorizontal: 18, marginLeft: 4, borderRadius: radius.pill, backgroundColor: colors.lime, justifyContent: 'center' },
  bulkDoneText: { ...text.buttonSm, color: colors.ink },
});


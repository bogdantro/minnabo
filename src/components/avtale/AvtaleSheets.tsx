import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import { formatTime, shortDate } from '@/lib/datetime';
import type { TrustedContact } from '@/lib/trustedContacts';
import { colors, radius, text } from '@/theme/theme';
import { Avatar, Button, Checkbox, Chip, OptionRow, Sheet } from '@/components/ui';

/**
 * The sheets behind the Avtale tiles «Ny tid» and «Del trygt» (design/final-2027/source/Ny-Avtale.html `sMove`, `sShare`).
 * Both are forms, so they keep the ✕.
 */

/** Days offered in «Foreslå nytt tidspunkt» (`.od-days`, four in a row). */
const DAY_COUNT = 4;
/** Times offered (`times` in the design). */
const TIMES = ['08:00', '09:00', '10:00', '12:00', '16:00'];
const DEFAULT_TIME = '09:00';

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

// ------------------------------------------------------------------
// Ny tid
// ------------------------------------------------------------------

/**
 * Four days from tomorrow and five times; the day after the current one (and the current time) are picked
 * at the start, as in the design. Sends «man 28. des kl. 10:00» + the same moment as a timestamp.
 */
export function MoveSheet({
  visible,
  onClose,
  first,
  current,
  busy,
  onSend,
}: {
  visible: boolean;
  onClose: () => void;
  first: string;
  /** the avtale's time now (ISO), to start one day later at the same time */
  current?: string;
  busy: boolean;
  onSend: (whenText: string, iso: string) => void;
}) {
  const t = nb.xa.ag;
  const days = useMemo(() => {
    const now = new Date();
    return Array.from({ length: DAY_COUNT }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i + 1));
  }, []);
  const startDay = () => {
    if (!current) return 0;
    const c = new Date(current);
    const after = new Date(c.getFullYear(), c.getMonth(), c.getDate() + 1).getTime();
    const next = days.findIndex((d) => d.getTime() === after);
    return next >= 0 ? next : 0;
  };
  const startTime = () => {
    const now = current ? formatTime(current) : '';
    return TIMES.includes(now) ? now : DEFAULT_TIME;
  };
  const [day, setDay] = useState(startDay);
  const [time, setTime] = useState(startTime);

  const send = () => {
    const at = new Date(days[day]);
    const [h, m] = time.split(':').map(Number);
    at.setHours(h, m, 0, 0);
    onSend(`${lowerFirst(shortDate(at.toISOString()))} kl. ${time}`, at.toISOString());
  };

  return (
    <Sheet visible={visible} onClose={() => !busy && onClose()} title={t.moveTitle} testID="move-sheet">
      <Text style={[text.meta, styles.mb12]}>{t.moveSub(first)}</Text>
      <Text style={[text.xaFactB, styles.lab]}>{t.moveDay}</Text>
      <View style={styles.days}>
        {days.map((d, i) => {
          const [dow, ...rest] = shortDate(d.toISOString()).split(' ');
          const on = i === day;
          return (
            <Pressable
              key={d.toISOString()}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={lowerFirst(shortDate(d.toISOString()))}
              onPress={() => setDay(i)}
              style={[styles.day, on && styles.dayOn]}
            >
              <Text style={[text.xaFactB, on && styles.onText]}>{dow}</Text>
              <Text style={[text.xaSmSub, on ? styles.onSub : null]}>{rest.join(' ')}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[text.xaFactB, styles.lab, styles.mt16]}>{t.moveTime}</Text>
      <View style={styles.chips}>
        {TIMES.map((tm) => (
          <Chip key={tm} label={tm} selected={time === tm} onPress={() => setTime(tm)} />
        ))}
      </View>
      <Button label={t.moveSend(first)} loading={busy} onPress={send} style={styles.mt18} testID="move-send" />
    </Sheet>
  );
}

// ------------------------------------------------------------------
// Del trygt – the same saved list as Trygghetssenter › Trygge kontakter
// ------------------------------------------------------------------

const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

export function ShareSheet({
  visible,
  onClose,
  contacts,
  shared,
  onShare,
  onAddContact,
}: {
  visible: boolean;
  onClose: () => void;
  contacts: TrustedContact[];
  /** contacts it is already shared with: the sheet starts from them */
  shared: string[];
  onShare: (ids: string[]) => void;
  onAddContact: () => void;
}) {
  const t = nb.xa.ag;
  const [picked, setPicked] = useState<string[]>(shared);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const n = picked.filter((id) => contacts.some((c) => c.id === id)).length;
  return (
    <Sheet visible={visible} onClose={onClose} title={t.shareTitle} scroll testID="share-sheet">
      <Text style={[text.meta, styles.mb6]}>{t.shareSub}</Text>
      {contacts.map((c) => {
        const on = picked.includes(c.id);
        return (
          <Pressable
            key={c.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={c.name}
            onPress={() => toggle(c.id)}
            style={({ pressed }) => [styles.ct, pressed && styles.dim]}
          >
            <Avatar initials={initialsOf(c.name)} seed={c.id} size={40} />
            <View style={styles.flex}>
              <Text style={text.xaCtB} numberOfLines={1}>
                {c.name}
              </Text>
              <Text style={[text.xaCtSmall, styles.mt2]}>{t.contactSub(c.relation)}</Text>
            </View>
            <Checkbox checked={on} />
          </Pressable>
        );
      })}
      <OptionRow icon="plus" title={t.addContact} onPress={onAddContact} last />
      <Button label={t.shareBtn(n)} onPress={() => onShare(picked.filter((id) => contacts.some((c) => c.id === id)))} style={styles.mt14} testID="share-go" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.7 },
  mt2: { marginTop: 2 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mb6: { marginBottom: 6 },
  mb12: { marginBottom: 12 },
  lab: { marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  days: { flexDirection: 'row', gap: 8 },
  // the day buttons: 58 high, radius 14, chip ring; on = ink
  day: {
    flex: 1,
    minWidth: 0,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
    borderRadius: radius.xaDay,
    borderWidth: 1,
    borderColor: colors.ringChip,
    backgroundColor: colors.white,
  },
  dayOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  onText: { color: colors.white },
  onSub: { color: colors.onInk70 },
  // `.av-ct`: gap 12, padding 12 0, line2 under
  ct: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line2 },
});

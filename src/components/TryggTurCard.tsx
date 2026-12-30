import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import { formatTime } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { useSafeTrip } from '@/lib/safeTrip';
import { toast } from '@/lib/toast';
import { useTrustedContacts, type TrustedContact } from '@/lib/trustedContacts';
import { colors, hitSlopFor, radius, sizes, text } from '@/theme/theme';
import { Avatar, Button, FadeUp, Icon, IconButton, ScaleIn, Spinner } from '@/components/ui';

export type TryggTurContext = {
  proposalId: string;
  /** "Klippe plen og rake løv" */
  title: string;
  /** counterpart name */
  who?: string;
  /** approximate area only (rule 6) */
  place?: string;
};

const first = (name: string) => name.split(' ')[0] || name;
const initialsOf = (name: string) =>
  name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Three end-time choices: 2, 4 and 6 hours after the next full hour. */
export function endOptions(now: Date): Date[] {
  const base = new Date(now);
  base.setMinutes(0, 0, 0);
  base.setHours(base.getHours() + 1);
  return [2, 4, 6].map((h) => new Date(base.getTime() + h * 3600_000));
}

/** Opens the SMS app with the message pre-filled to the trusted contacts. */
export async function openSms(contacts: TrustedContact[], body: string): Promise<void> {
  const to = contacts.map((c) => c.phone.replace(/\s/g, '')).join(',');
  const sep = Platform.OS === 'ios' ? '&' : '?';
  try {
    await Linking.openURL(`sms:${to}${sep}body=${encodeURIComponent(body)}`);
  } catch {
    /* no SMS app (web/simulator) – the trip still runs */
  }
}

/**
 * `.sk-tt` – the ink Trygg tur card on Trygghetssenter (design/final-2027/source/Ny-Sikkerhet.html):
 * pick «Ferdig senest» → «Start trygg tur» → live strip with «+1 time» / «Jeg er trygg».
 * The trip itself is kept on the device (lib/safeTrip); contacts get the message through the phone's SMS app.
 * The trusted contacts are the one list from Trygge kontakter (change log §3).
 */
export function TryggTurCard({ context, onAbout }: { context?: TryggTurContext; onAbout: () => void }) {
  const t = nb.xTrygg.sk.tt;
  const { trip, overdue, start, extend, checkIn } = useSafeTrip();
  const { contacts } = useTrustedContacts();
  const [now] = useState(() => new Date());
  const options = endOptions(now);
  const [until, setUntil] = useState(options[1].toISOString());
  const [starting, setStarting] = useState(false);
  const names = contacts.map((c) => c.name);
  const otherTrip = trip && context && trip.proposalId && trip.proposalId !== context.proposalId;

  const begin = async () => {
    if (!contacts.length) return;
    setStarting(true);
    const job = context ? nb.tryggTur.job(context.title, context.who ?? '') : '';
    await openSms(contacts, nb.tryggTur.smsStart(job, context?.place ?? '', formatTime(until)));
    start({
      proposalId: context?.proposalId ?? '',
      label: context?.who ?? names.map(first).join(', '),
      startedAt: new Date().toISOString(),
      dueAt: until,
      contactNames: contacts.map((c) => first(c.name)),
      job: job || undefined,
      place: context?.place,
    });
    setStarting(false);
    haptics.success();
    toast.success(t.started, { icon: 'route' });
  };

  const head = (
    <View style={styles.head}>
      <View style={styles.ic}>
        <Icon name="route" size={22} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={text.skCardTitle}>{t.title}</Text>
        <Text style={[text.skCardSub, styles.mt2]}>{t.sub}</Text>
      </View>
      <IconButton icon="info" variant="flat" iconColor={colors.white} accessibilityLabel={t.about} onPress={onAbout} />
    </View>
  );

  if (otherTrip) return null; // a trip for another agreement is already running

  if (starting) {
    return (
      <FadeUp style={styles.card}>
        {head}
        <View style={styles.sending}>
          <Spinner size={28} color={colors.lime} />
          <Text style={text.skLive}>{t.sending(names)}</Text>
        </View>
      </FadeUp>
    );
  }

  if (trip) {
    const due = formatTime(trip.dueAt);
    return (
      <ScaleIn style={styles.card}>
        {head}
        <View style={styles.live} accessibilityRole="summary">
          <View style={styles.dot} />
          <Text style={[text.skLive, styles.flex]}>{overdue ? t.overdue(due) : t.live(trip.contactNames, due)}</Text>
        </View>
        <View style={styles.acts}>
          <Button
            label={t.extend}
            variant="ink"
            style={[styles.flex, styles.extendBtn]}
            onPress={() => {
              const next = new Date(Date.parse(trip.dueAt) + 3600_000).toISOString();
              extend(next);
              void openSms(contacts, nb.tryggTur.smsExtend(formatTime(next)));
              toast.success(t.extended(formatTime(next)), { icon: 'clock' });
            }}
          />
          <Button
            label={t.safe}
            variant="lime"
            style={styles.flex}
            onPress={() => {
              checkIn();
              void openSms(contacts, nb.tryggTur.smsStop);
              haptics.success();
              toast.success(t.stopped);
            }}
          />
        </View>
      </ScaleIn>
    );
  }

  return (
    <View style={styles.card}>
      {head}
      <Text style={styles.lb}>{t.doneBy}</Text>
      <View style={styles.times} accessibilityRole="radiogroup" accessibilityLabel={t.doneBy}>
        {options.map((d) => {
          const on = d.toISOString() === until;
          return (
            <Pressable
              key={d.toISOString()}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => setUntil(d.toISOString())}
              style={[styles.time, on && styles.timeOn]}
            >
              <Text style={[text.skTime, on && styles.inkText]} numberOfLines={1}>
                {t.at(hhmm(d))}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {contacts.length ? (
        <View style={styles.who}>
          <View style={styles.faces}>
            {contacts.slice(0, 3).map((c, i) => (
              <View key={c.id} style={[styles.face, i > 0 && styles.overlap]}>
                <Avatar initials={initialsOf(c.name)} colorKey="a" size={sizes.skFace} ring={false} />
              </View>
            ))}
          </View>
          <Text style={[text.skWho, styles.flex]}>{t.willGet(names)}</Text>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t.changeA11y}
            hitSlop={hitSlopFor(44, 30)}
            onPress={() => safePush('/trygge-kontakter')}
          >
            <Text style={styles.change}>{t.change}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.who}>
          <Icon name="users" size={18} color={colors.onInk75} />
          <Text style={[text.skWho, styles.flex]}>{t.noContacts}</Text>
        </View>
      )}
      {contacts.length ? (
        <Button label={t.start} variant="lime" onPress={begin} style={styles.mt14} />
      ) : (
        <Button label={t.addContacts} variant="lime" onPress={() => safePush('/trygge-kontakter')} style={styles.mt14} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 4, marginHorizontal: 20, padding: 18, borderRadius: radius.hero, backgroundColor: colors.ink },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ic: {
    width: sizes.skIcon,
    height: sizes.skIcon,
    borderRadius: radius.skIcon,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1, minWidth: 0 },
  mt2: { marginTop: 2 },
  mt14: { marginTop: 14 },
  lb: { ...text.skLabel, marginTop: 16, marginBottom: 8 },
  times: { flexDirection: 'row', gap: 6 },
  time: {
    flex: 1,
    minHeight: sizes.skTime,
    borderRadius: radius.s,
    backgroundColor: colors.onInk10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  timeOn: { backgroundColor: colors.white },
  inkText: { color: colors.ink },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  faces: { flexDirection: 'row' },
  face: { borderRadius: sizes.skFace, borderWidth: 2, borderColor: colors.ink },
  overlap: { marginLeft: -8 },
  change: { ...text.skWho, fontFamily: text.skTile.fontFamily, color: colors.lime, textDecorationLine: 'underline', paddingVertical: 8 },
  sending: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, padding: 12, borderRadius: radius.skLive, backgroundColor: colors.skLive },
  dot: {
    width: sizes.skDot,
    height: sizes.skDot,
    borderRadius: sizes.skDot,
    backgroundColor: colors.lime,
    boxShadow: `0 0 0 4px ${colors.liveHalo}`,
  },
  acts: { flexDirection: 'row', gap: 8, marginTop: 10 },
  extendBtn: { backgroundColor: colors.onInk10 },
});

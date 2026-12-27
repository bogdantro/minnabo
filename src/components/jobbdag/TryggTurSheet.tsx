import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import { formatTime } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { useSafeTrip } from '@/lib/safeTrip';
import { toast } from '@/lib/toast';
import { useTrustedContacts } from '@/lib/trustedContacts';
import { colors, text } from '@/theme/theme';
import { endOptions, openSms, type TryggTurContext } from '@/components/TryggTurCard';
import { Avatar, Button, Chip, Icon, ListRow, Sheet, Spinner, StatusTag, TextLink } from '@/components/ui';

const firstOf = (name: string) => name.split(' ')[0] || name;
const namesOf = (names: string[]) => {
  const n = names.map(firstOf);
  return n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} ${nb.tryggTur.and} ${n[n.length - 1]}`;
};
const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

/** The «Trygg tur» row on Jobbdag 2027: its subtitle follows the trip on this device. */
export function TryggTurRow({ onPress }: { onPress: () => void }) {
  const t = nb.tb27.jd;
  const { trip } = useSafeTrip();
  return (
    <ListRow
      icon="nav"
      title={t.trip}
      subtitle={trip ? t.tripLive(formatTime(trip.dueAt)) : t.tripSub}
      right={trip ? <StatusTag label={t.tripActive} tone="ok" /> : undefined}
      onPress={onPress}
    />
  );
}

/**
 * «Trygg tur» (Jobbdag 2027 sheet): idle → sending → live. The trip is kept on the device
 * (lib/safeTrip); the contacts get the SMS through the phone's own SMS app, as on Sikkerhet.
 * Under it: the way out when the other one doesn't come, and 112.
 */
export function TryggTurSheet({
  visible,
  onClose,
  context,
  iAmHelper,
  onWrong,
}: {
  visible: boolean;
  onClose: () => void;
  context: TryggTurContext;
  iAmHelper: boolean;
  /** «Kan du ikke komme?» / «Kom ikke hjelperen?» – left out when there is nothing to do */
  onWrong?: () => void;
}) {
  const t = nb.tb27.jd;
  const { trip, start, extend, checkIn } = useSafeTrip();
  const { contacts } = useTrustedContacts();
  const [now] = useState(() => new Date());
  const options = endOptions(now);
  const [until, setUntil] = useState(options[1].toISOString());
  const [starting, setStarting] = useState(false);
  // a trip for another avtale is already running: show that one, it is the one to stop
  const names = namesOf(contacts.map((c) => c.name));

  const begin = async () => {
    if (!contacts.length || starting) return;
    setStarting(true);
    const job = nb.tryggTur.job(context.title, context.who ?? '');
    await openSms(contacts, nb.tryggTur.smsStart(job, context.place ?? '', formatTime(until)));
    start({
      proposalId: context.proposalId,
      label: context.who ?? names,
      startedAt: new Date().toISOString(),
      dueAt: until,
      contactNames: contacts.map((c) => firstOf(c.name)),
      job: job || undefined,
      place: context.place,
    });
    setStarting(false);
    haptics.success();
    toast.success(nb.tryggTur.started, { icon: 'nav', bottom: 150 });
  };
  const doExtend = () => {
    if (!trip) return;
    const next = new Date(Date.parse(trip.dueAt) + 3600_000).toISOString();
    extend(next);
    void openSms(contacts, nb.tryggTur.smsExtend(formatTime(next)));
    toast.success(nb.tryggTur.extended(formatTime(next)), { icon: 'clock', bottom: 150 });
  };
  const doStop = () => {
    checkIn();
    void openSms(contacts, nb.tryggTur.smsStop);
    haptics.success();
    onClose();
    toast.success(nb.tryggTur.stopped, { icon: 'check', bottom: 150 });
  };
  const manage = () => {
    onClose();
    safePush('/trygge-kontakter');
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t.trip}>
      {starting ? (
        <View style={styles.starting}>
          <Spinner size={30} color={colors.ink} />
          <Text style={text.title}>{t.tripSending}</Text>
        </View>
      ) : trip ? (
        <>
          <View style={styles.liveRow}>
            <View style={styles.beacon}>
              <Icon name="nav" size={22} color={colors.ink} />
            </View>
            <View style={styles.grow}>
              <Text style={text.title}>{t.activeUntil(formatTime(trip.dueAt))}</Text>
              <Text style={text.tSmall}>{t.sharingWith(namesOf(trip.contactNames))}</Text>
            </View>
          </View>
          <View style={styles.btns}>
            <Button label={t.extend} variant="white" block={false} onPress={doExtend} style={styles.grow} />
            <Button label={t.safe} block={false} onPress={doStop} style={styles.grow} />
          </View>
        </>
      ) : (
        <>
          <Text style={text.tSmall}>{t.tripBody}</Text>
          <Text style={[text.tLabel, styles.label]}>{t.shareUntil}</Text>
          <View style={styles.btns0}>
            {options.map((d) => (
              <Chip
                key={d.toISOString()}
                label={nb.tryggTur.at(formatTime(d.toISOString()))}
                selected={d.toISOString() === until}
                onPress={() => setUntil(d.toISOString())}
                style={styles.grow}
              />
            ))}
          </View>
          {contacts.length ? (
            <View style={styles.who}>
              <View style={styles.stack}>
                {contacts.slice(0, 3).map((c, i) => (
                  <Avatar key={c.id} initials={initialsOf(c.name)} seed={c.id} size={32} ring style={i > 0 ? styles.overlap : undefined} />
                ))}
              </View>
              <Text style={[text.tSmall, styles.grow]}>{names}</Text>
              <TextLink label={t.change} icon={null} onPress={manage} />
            </View>
          ) : (
            <Text style={[text.tSmall, styles.mt16]}>{t.noContacts}</Text>
          )}
          {contacts.length ? (
            <Button label={t.tripStart} onPress={() => void begin()} style={styles.mt16} />
          ) : (
            <Button label={t.addContacts} variant="white" onPress={manage} style={styles.mt16} />
          )}
        </>
      )}
      <View style={styles.more}>
        {onWrong ? (
          <ListRow
            icon="alert"
            title={iAmHelper ? t.wrongHelper : t.wrongClient}
            onPress={() => {
              onClose();
              onWrong();
            }}
          />
        ) : null}
        {onWrong ? <View style={styles.line} /> : null}
        <ListRow icon="phone" title={t.call112} danger chevron={false} onPress={() => void Linking.openURL('tel:112')} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  label: { marginTop: 20, marginBottom: 10, marginHorizontal: 2 },
  btns0: { flexDirection: 'row', gap: 8 },
  btns: { flexDirection: 'row', gap: 8, marginTop: 18 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  stack: { flexDirection: 'row' },
  overlap: { marginLeft: -10 },
  mt16: { marginTop: 16 },
  starting: { alignItems: 'center', gap: 14, paddingVertical: 28 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  beacon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  more: { marginTop: 20, marginHorizontal: -18, borderTopWidth: 1, borderTopColor: colors.line2 },
  line: { height: 1, marginHorizontal: 18, backgroundColor: colors.line2 },
});

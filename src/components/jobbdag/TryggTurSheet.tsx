import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import { formatTime } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { useSafeTrip } from '@/lib/safeTrip';
import { toast } from '@/lib/toast';
import { useTrustedContacts } from '@/lib/trustedContacts';
import { colors, text } from '@/theme/theme';
import { endOptions, openSms, type TryggTurContext } from '@/components/TryggTurCard';
import { Button, Chip, OptionRow, Sheet, Spinner } from '@/components/ui';
import { Row } from '@/components/avtale/Xa';

const firstOf = (name: string) => name.split(' ')[0] || name;

/** The «Trygg tur» row on Jobbdag (`.xrow`): its line follows the trip on this device. */
export function TryggTurRow({ onPress }: { onPress: () => void }) {
  const t = nb.xa.jd;
  const { trip } = useSafeTrip();
  return (
    <Row
      icon="shield"
      title={t.tripTitle}
      sub={trip ? t.tripLive(trip.contactNames.join(', '), formatTime(trip.dueAt)) : t.tripSub}
      onPress={onPress}
      testID="jd-trip"
    />
  );
}

/**
 * «Trygg tur» (Ny-Jobbdag sheet): pick who to share with and until when, then start. The trip is kept on
 * the device (lib/safeTrip); the contact gets the SMS through the phone's own SMS app, as on Sikkerhet.
 * The contacts are the saved trusted contacts (Trygghetssenter › Trygge kontakter), one list everywhere.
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
  const t = nb.xa.jd;
  const old = nb.tb27.jd;
  const { trip, start, extend, checkIn } = useSafeTrip();
  const { contacts } = useTrustedContacts();
  const [now] = useState(() => new Date());
  const options = endOptions(now);
  const [until, setUntil] = useState(options[1].toISOString());
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  // the first saved contact until another is picked
  const picked = contacts.find((c) => c.id === pickedId) ?? contacts[0];
  // the contacts of the running trip get the follow-up texts
  const tripContacts = trip ? contacts.filter((c) => trip.contactNames.includes(firstOf(c.name))) : [];

  const begin = async () => {
    if (!picked || starting) return;
    setStarting(true);
    const job = nb.tryggTur.job(context.title, context.who ?? '');
    await openSms([picked], nb.tryggTur.smsStart(job, context.place ?? '', formatTime(until)));
    start({
      proposalId: context.proposalId,
      label: context.who ?? picked.name,
      startedAt: new Date().toISOString(),
      dueAt: until,
      contactNames: [firstOf(picked.name)],
      job: job || undefined,
      place: context.place,
    });
    setStarting(false);
    haptics.success();
    onClose();
    toast.success(t.tripStarted, { icon: 'shield' });
  };
  const doExtend = () => {
    if (!trip) return;
    const next = new Date(Date.parse(trip.dueAt) + 3600_000).toISOString();
    extend(next);
    void openSms(tripContacts, nb.tryggTur.smsExtend(formatTime(next)));
    toast.success(nb.tryggTur.extended(formatTime(next)), { icon: 'clock' });
  };
  const doStop = () => {
    checkIn();
    void openSms(tripContacts, nb.tryggTur.smsStop);
    haptics.success();
    onClose();
    toast.success(t.tripStopped, { icon: 'check' });
  };
  const manage = () => {
    onClose();
    safePush('/trygge-kontakter');
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t.tripTitle} testID="trip-sheet">
      {starting ? (
        <View style={styles.starting}>
          <Spinner size={30} color={colors.ink} />
          <Text style={text.title}>{old.tripSending}</Text>
        </View>
      ) : trip ? (
        <>
          <Text style={text.xaRowSmall}>{t.tripLive(trip.contactNames.join(', '), formatTime(trip.dueAt))}</Text>
          <View style={styles.btns}>
            <Button label={old.extend} variant="fill" block={false} onPress={doExtend} style={styles.grow} />
            <Button label={t.tripStop} variant="outline" block={false} onPress={doStop} style={styles.grow} />
          </View>
        </>
      ) : (
        <>
          <Text style={text.xaRowSmall}>{t.tripBody}</Text>
          <Text style={[text.label, styles.label]}>{t.tripWith}</Text>
          {contacts.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {contacts.map((c) => (
                <Chip key={c.id} label={c.name} selected={c.id === picked?.id} onPress={() => setPickedId(c.id)} />
              ))}
            </ScrollView>
          ) : (
            <Text style={text.xaRowSmall}>{old.noContacts}</Text>
          )}
          <Text style={[text.label, styles.label, styles.mt14]}>{t.tripUntil}</Text>
          <View style={styles.chips}>
            {options.map((d) => (
              <Chip key={d.toISOString()} label={formatTime(d.toISOString())} selected={d.toISOString() === until} onPress={() => setUntil(d.toISOString())} />
            ))}
          </View>
          {contacts.length ? (
            <Button label={t.tripStart} onPress={() => void begin()} style={styles.mt18} testID="trip-start" />
          ) : (
            <Button label={t.addContact} icon="plus" variant="outline" onPress={manage} style={styles.mt18} />
          )}
        </>
      )}
      <View style={styles.more}>
        {onWrong ? (
          <OptionRow
            icon="alert"
            title={iAmHelper ? old.wrongHelper : old.wrongClient}
            onPress={() => {
              onClose();
              onWrong();
            }}
          />
        ) : null}
        <OptionRow icon="phone" title={old.call112} danger last onPress={() => void Linking.openURL('tel:112')} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  // `.xlab`: 600 14, margin-bottom 8
  label: { marginTop: 10, marginBottom: 8 },
  chips: { flexDirection: 'row', gap: 8 },
  btns: { flexDirection: 'row', gap: 8, marginTop: 18 },
  mt14: { marginTop: 14 },
  mt18: { marginTop: 18 },
  starting: { alignItems: 'center', gap: 14, paddingVertical: 28 },
  more: { marginTop: 18, borderTopWidth: 1, borderTopColor: colors.line2 },
});

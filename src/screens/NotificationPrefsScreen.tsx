import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { DEFAULT_NOTIFICATION_PREFS, type NotifKey, type NotificationPrefs } from '@/api/ApiClient';
import nb from '@/i18n/nb';
import { useMySettings, useUpdateNotificationPrefs } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { haptics } from '@/lib/haptics';
import { sendTestNotification } from '@/lib/notifications';
import { toast } from '@/lib/toast';
import { colors, radius, screenPadding, shadow, sizes, text } from '@/theme/theme';
import { TimeField } from '@/components/ui/TimeField';
import { Button, Icon, ListGroup, ListRow, Note, Screen, Sheet, SubHeader, Toggle } from '@/components/ui';

type Channel = 'both' | 'push' | 'mail';
type Group = (typeof nb.xTrygg.vs.groups)[number];

const keysOf = (g: Group) => g.rows.map((r) => r.key as NotifKey);
const isOn = (p: NotificationPrefs, k: NotifKey) => p.push[k] || p.email[k];

/** The group's channel, read from the switches that are on: both / only push / only e-post. */
function channelOf(p: NotificationPrefs, g: Group): Channel {
  const on = keysOf(g).filter((k) => isOn(p, k));
  if (!on.length || on.some((k) => p.push[k] && p.email[k])) return 'both';
  return on.every((k) => p.push[k]) ? 'push' : 'mail';
}

/** Writes one type's push/e-post pair for a channel; `on` false turns both off. */
function setType(p: NotificationPrefs, k: NotifKey, on: boolean, ch: Channel): NotificationPrefs {
  return {
    ...p,
    push: { ...p.push, [k]: on && ch !== 'mail' },
    email: { ...p.email, [k]: on && ch !== 'push' },
  };
}

/**
 * Varslinger (design/final-2027/source/Ny-Varslinger.html): «Alle varsler», one accordion per group with a
 * Begge / Push / E-post channel and a switch per type, «Stille timer» in a sheet with time pickers, and a test push.
 * Everything is the same per-type push/e-post matrix in profile_settings as before, saved on every change.
 */
export function NotificationPrefsScreen() {
  const t = nb.xTrygg.vs;
  const router = useRouter();
  const me = useCurrentUser();
  const { data: settings } = useMySettings();
  const save = useUpdateNotificationPrefs();
  const [open, setOpen] = useState<string>('chat');
  const [quietSheet, setQuietSheet] = useState(false);
  const prefs = settings?.notificationPrefs ?? DEFAULT_NOTIFICATION_PREFS;
  const ready = !!settings;

  const back = () => (router.canGoBack() ? router.back() : router.replace('/innstillinger'));
  const commit = (next: NotificationPrefs, msg: string = t.saved) =>
    save.mutate(next, {
      onSuccess: () => toast.success(msg, { icon: 'check' }),
      onError: () => toast.error(nb.toast.genericError),
    });

  const groupsOn = t.groups.filter((g) => keysOf(g).some((k) => isOn(prefs, k))).length;

  const pickChannel = (g: Group, ch: Channel) => {
    haptics.light();
    // switches that are on move to the new channel; the ones that are off stay off
    let next = prefs;
    for (const k of keysOf(g)) next = setType(next, k, isOn(prefs, k), ch);
    commit(next);
  };
  const flipType = (g: Group, k: NotifKey) => {
    haptics.light();
    commit(setType(prefs, k, !isOn(prefs, k), channelOf(prefs, g)));
  };
  const setQuiet = (patch: Partial<NotificationPrefs['quiet']>) => {
    const quiet = { ...prefs.quiet, ...patch };
    commit({ ...prefs, quiet }, patch.on === undefined ? t.quietSaved(quiet.from, quiet.to) : t.saved);
  };

  const test = async () => {
    const ok = await sendTestNotification(t.testTitle, t.testBody);
    if (ok) toast.success(t.testSent, { icon: 'check' });
    else toast.info(t.testUnavailable, { icon: 'info' });
  };

  return (
    <Screen scroll spacer="none" header={<SubHeader title={t.title} onBack={back} />}>
      <View style={styles.all}>
        <View style={styles.flex}>
          <Text style={text.vsAll}>{t.all}</Text>
          <Text style={[text.vsAllSub, styles.mt2]}>{prefs.master ? t.allSub(groupsOn, t.groups.length) : t.paused}</Text>
        </View>
        <Toggle
          value={prefs.master}
          disabled={!ready}
          onValueChange={(v) => commit({ ...prefs, master: v }, v ? t.allOn : t.allOff)}
          accessibilityLabel={t.all}
        />
      </View>
      {!prefs.master ? (
        <View style={[styles.px, styles.mt10]}>
          <Note icon="shield">{t.pausedNote}</Note>
        </View>
      ) : null}

      {/* `.vs-dis`: everything below is faded and can't be touched while «Alle varsler» is off */}
      <View style={!prefs.master && styles.dis} pointerEvents={prefs.master ? 'auto' : 'none'}>
        <Text style={[text.groupHead, styles.head]}>{t.what.toUpperCase()}</Text>
        <View style={styles.list}>
          {t.groups.map((g) => {
            const expanded = open === g.key;
            const allOff = keysOf(g).every((k) => !isOn(prefs, k));
            const ch = channelOf(prefs, g);
            return (
              <View key={g.key} style={styles.group}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  accessibilityLabel={`${g.title}, ${allOff ? t.off : t.channels[ch]}`}
                  onPress={() => setOpen(expanded ? '' : g.key)}
                  style={({ pressed }) => [styles.groupHead, pressed && styles.pressed]}
                >
                  <View style={styles.flex}>
                    <Text style={text.vsGroup}>{g.title}</Text>
                    <Text style={[text.rowSub, styles.mt2]}>{allOff ? t.off : t.channels[ch]}</Text>
                  </View>
                  <Icon name={expanded ? 'up' : 'down'} size={16} color={colors.mute} />
                </Pressable>
                {expanded ? (
                  <View style={styles.body}>
                    <ChannelPicker label={t.channel} value={ch} onChange={(v) => pickChannel(g, v)} />
                    <View style={styles.mt8}>
                      {g.rows.map((r, i) => {
                        const k = r.key as NotifKey;
                        const sub = k === 'board' && me.place ? t.boardSub(me.place) : r.d;
                        return (
                          <View key={r.key} style={[styles.sub, i === g.rows.length - 1 && g.key !== 'nab' && styles.subLast]}>
                            <View style={styles.flex}>
                              <Text style={text.vsSub}>{r.t}</Text>
                              <Text style={[text.vsSubSmall, styles.mt2]}>{sub}</Text>
                            </View>
                            <Toggle value={isOn(prefs, k)} onValueChange={() => flipType(g, k)} disabled={!ready} accessibilityLabel={r.t} />
                          </View>
                        );
                      })}
                      {/* 0110: one evening push with the number of new oppdrag instead of one push each */}
                      {g.key === 'nab' ? (
                        <View style={[styles.sub, styles.subLast]} testID="match-daily">
                          <View style={styles.flex}>
                            <Text style={text.vsSub}>{nb.op.dailyPush}</Text>
                            <Text style={[text.vsSubSmall, styles.mt2]}>{nb.op.dailyPushSub}</Text>
                          </View>
                          <Toggle
                            value={!!prefs.matchDaily}
                            onValueChange={(v) => commit({ ...prefs, matchDaily: v })}
                            disabled={!ready}
                            accessibilityLabel={nb.op.dailyPush}
                          />
                        </View>
                      ) : null}
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>

        <Text style={[text.groupHead, styles.head]}>{t.when.toUpperCase()}</Text>
        <ListGroup tone="flat" style={styles.flatGroup}>
          <ListRow
            tile
            icon="moon"
            title={t.quiet}
            subtitle={prefs.quiet.on ? t.quietRange(prefs.quiet.from, prefs.quiet.to) : t.quietOff}
            onPress={() => setQuietSheet(true)}
          />
        </ListGroup>
        <View style={[styles.px, styles.mt18]}>
          <Button label={t.test} variant="outline" onPress={test} />
        </View>
      </View>
      <View style={styles.bottom} />

      <Sheet visible={quietSheet} onClose={() => setQuietSheet(false)} title={t.quiet}>
        <View style={[styles.sub, styles.subLast, styles.pt0]}>
          <View style={styles.flex}>
            <Text style={text.vsSub}>{t.quiet}</Text>
            <Text style={[text.vsSubSmall, styles.mt2]}>{t.quietSub}</Text>
          </View>
          <Toggle value={prefs.quiet.on} onValueChange={(v) => setQuiet({ on: v })} disabled={!ready} accessibilityLabel={t.quiet} />
        </View>
        <View style={[styles.times, !prefs.quiet.on && styles.dis]} pointerEvents={prefs.quiet.on ? 'auto' : 'none'}>
          <View style={styles.flex}>
            <TimeField label={t.quietFrom} value={prefs.quiet.from} onChange={(v) => setQuiet({ from: v })} />
          </View>
          <View style={styles.flex}>
            <TimeField label={t.quietTo} value={prefs.quiet.to} onChange={(v) => setQuiet({ to: v })} />
          </View>
        </View>
        <Note icon="info" style={styles.mt14}>
          {t.quietNote}
        </Note>
        <Button label={t.done} onPress={() => setQuietSheet(false)} style={styles.mt16} />
      </Sheet>
    </Screen>
  );
}

/** `.vs-ch` – Begge / Push / E-post as a radio group: line2 track, the picked one a white chip. */
function ChannelPicker({ label, value, onChange }: { label: string; value: Channel; onChange: (v: Channel) => void }) {
  const t = nb.xTrygg.vs;
  return (
    <View style={styles.ch} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {(['both', 'push', 'mail'] as const).map((k) => {
        const on = value === k;
        return (
          <Pressable
            key={k}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={t.chips[k]}
            onPress={() => onChange(k)}
            // 36 pt chip + the track's 4 pt padding = a 44 pt target
            hitSlop={{ top: 4, bottom: 4 }}
            style={[styles.chItem, on && styles.chOn]}
          >
            <Text style={[text.vsCh, on && styles.chOnText]} numberOfLines={1}>
              {t.chips[k]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  ch: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.vsCh, backgroundColor: colors.line2 },
  chItem: { flex: 1, minWidth: 0, minHeight: sizes.vsCh, borderRadius: radius.vsChItem, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  chOn: { backgroundColor: colors.white, ...shadow.vsCh },
  chOnText: { color: colors.ink },
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  mt2: { marginTop: 2 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  pt0: { paddingTop: 0 },
  bottom: { height: 40 },
  pressed: { backgroundColor: colors.pressTint },
  dis: { opacity: 0.45 },
  all: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
    marginHorizontal: screenPadding,
    padding: 16,
    borderRadius: radius.vsAll,
    backgroundColor: colors.warm,
  },
  head: { marginTop: 32, marginHorizontal: screenPadding }, // each group apart from the one above (TestFlight, 2027-01-01)
  list: { marginTop: 8, borderTopWidth: 1, borderTopColor: colors.line2 },
  group: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: screenPadding, minHeight: 56 },
  body: { paddingHorizontal: screenPadding, paddingBottom: 14 },
  sub: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  subLast: { borderBottomWidth: 0 },
  flatGroup: { marginTop: 8, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  times: { flexDirection: 'row', gap: 10, marginTop: 14 },
});

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import { useMyNabolag, useNoticeboard } from '@/api/queries';
import { useMyWaves, useNabolagDetails, useSetNabolagIntro, useSetNabolagRules, useWave } from '@/api/communityQueries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { HEADING_2 } from '@/lib/a11yLevel';
import { monthYear, postedAgo } from '@/lib/datetime';
import { HomeTabBar } from '@/components/HomeTabBar';
import { colors, fonts, radius, screenPadding, shadow, text } from '@/theme/theme';
import { Avatar, Button, Icon, Input, Note, OptionRow, Screen, Sheet, SubHeader } from '@/components/ui';

/** The database keeps an introduction to 140 characters (0108); the design's field allows 160. */
const INTRO_MAX = 140;
/** «Lagre» waits for a real sentence. */
const INTRO_MIN = 10;

const initials = (n: string) => n.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'N';
const firstName = (n: string) => n.split(' ')[0] || n;
/** Husregler are stored as one text; each line is a numbered rule. 'A\nB' -> ['A', 'B']. */
const ruleLines = (rules: string) => rules.split('\n').map((r) => r.replace(/^\s*(\d+[.)]|[-•])\s*/, '').trim()).filter(Boolean);

/**
 * «Nabolaget» (Ny-NabolagInfo): the members, verter and new neighbours of this month, the husregler (verter edit
 * them), new neighbours to say hi to, my introduction and the pinned oppslag.
 */
export function NabolagInfoScreen({ nabolagId }: { nabolagId: string }) {
  const router = useRouter();
  const me = useCurrentUser();
  const x = nb.xFelles2.info;
  const hood = (useMyNabolag().data ?? []).find((n) => n.id === nabolagId);
  const details = useNabolagDetails(nabolagId).data;
  const posts = useNoticeboard().data ?? [];
  const pinned = posts.filter((p) => p.neighbourhoodId === nabolagId && p.pinnedAt);
  const saveRules = useSetNabolagRules(nabolagId);
  const saveIntro = useSetNabolagIntro(nabolagId);
  const waves = useMyWaves().data ?? [];
  const wave = useWave();
  const [sheet, setSheet] = useState<'hosts' | 'area' | 'intro' | 'rules' | null>(null);
  const [rules, setRules] = useState('');
  const [intro, setIntro] = useState('');
  const [now] = useState(() => new Date());

  const place = hood?.place ?? '';
  const kommune = hood?.municipality ?? me.municipality ?? '';
  const hosts = details?.hosts ?? [];
  const newMembers = details?.newMembers ?? [];
  const month = monthYear(now.toISOString()).split(' ')[0];
  const newThisMonth = newMembers.filter((p) => {
    const d = new Date(p.joinedAt);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;
  const presented = !!details?.myIntro && !!details?.myShowAsNew;
  const lines = ruleLines(details?.rules ?? '');
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));

  const openIntro = () => {
    setIntro(details?.myIntro ?? '');
    setSheet('intro');
  };
  const openRules = () => {
    setRules(details?.rules ?? '');
    setSheet('rules');
  };

  return (
    <Screen scroll white spacer="nav" header={<SubHeader title={x.title} onBack={back} />} footer={me.isYouth ? undefined : <HomeTabBar active="fellesskap" />} testID="nabolag-info">
      <View style={styles.top}>
        <Text style={text.sectionTitle} {...HEADING_2}>
          {place}
        </Text>
        <Pressable accessibilityRole="button" onPress={() => setSheet('area')} hitSlop={{ top: 10, bottom: 10 }} style={styles.areaBtn} testID="nabolag-info-area">
          <Text style={styles.areaText}>{x.area(kommune)}</Text>
        </Pressable>
      </View>

      {/* `.ni-st`: three warm tiles */}
      <View style={styles.stats}>
        <View style={styles.stat}>
          <Text style={styles.statN}>{String(hood?.memberCount ?? 0)}</Text>
          <Text style={styles.statL}>{x.members}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={x.hostsA11y(hosts.length)}
          onPress={() => setSheet('hosts')}
          style={({ pressed }) => [styles.stat, pressed && styles.pressed]}
          testID="nabolag-info-hosts"
        >
          <Text style={styles.statN}>{String(hosts.length)}</Text>
          <Text style={styles.statL}>{x.hosts(hosts.length)}</Text>
        </Pressable>
        <View style={styles.stat}>
          <Text style={styles.statN}>{String(newThisMonth)}</Text>
          <Text style={styles.statL}>{x.newIn(month)}</Text>
        </View>
      </View>

      <Section title={x.rules} />
      {lines.length ? (
        lines.map((r, i) => (
          <View key={`${i}-${r}`} style={styles.rule}>
            <View style={styles.ruleN}>
              <Text style={styles.ruleNText}>{String(i + 1)}</Text>
            </View>
            <Text style={styles.ruleText}>{r}</Text>
          </View>
        ))
      ) : (
        <Text style={[text.meta, styles.px]}>{nb.felles.nabolag.rulesEmpty}</Text>
      )}
      {details?.iAmHost ? (
        <View style={[styles.px, styles.mt8]}>
          <Button label={x.editRules} variant="white" size="sm" block={false} icon="edit" onPress={openRules} testID="nabolag-info-edit-rules" />
        </View>
      ) : null}

      <Section title={x.newTitle} />
      {newMembers.length ? (
        newMembers.map((p) => {
          const said = waves.includes(p.id);
          return (
            <View key={p.id} style={styles.nw}>
              <Avatar initials={initials(p.name)} seed={p.id} size={44} ring={false} />
              <View style={styles.flex}>
                <Text style={styles.nwName} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={styles.nwSub} numberOfLines={2}>
                  {p.intro || nb.felles.nabolag.joined(postedAgo(p.joinedAt))}
                </Text>
              </View>
              <Button
                label={said ? x.sent : x.sayHi}
                variant={said ? 'white' : 'soft'}
                size="sm"
                block={false}
                disabled={said}
                accessibilityLabel={said ? `${x.sent}, ${p.name}` : nb.felles.nabolag.sayHiA11y(p.name)}
                onPress={() =>
                  wave.mutate(
                    { nabolagId, profileId: p.id },
                    {
                      onSuccess: () => {
                        haptics.success();
                        toast.success(x.hiSent(firstName(p.name)), { icon: 'check' });
                      },
                      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
                    },
                  )
                }
                testID={`nabolag-info-hi-${p.id}`}
              />
            </View>
          );
        })
      ) : (
        <View style={styles.px}>
          <Note icon="users">{nb.felles.nabolag.newNone}</Note>
        </View>
      )}

      {/* `.ni-me`: my own introduction */}
      <View style={styles.me}>
        <View style={styles.flex}>
          <Text style={styles.nwName}>{presented ? x.meDone : x.meTitle}</Text>
          <Text style={styles.meSub}>{presented ? x.meDoneSub : x.meSub}</Text>
        </View>
        <Button label={presented ? x.change : x.write} variant="soft" size="sm" block={false} onPress={openIntro} testID="nabolag-info-intro" />
      </View>

      {pinned.length ? (
        <>
          <Section title={x.pinned} />
          <Pressable
            accessibilityRole="link"
            onPress={() => safePush(pinned.length === 1 ? `/oppslagstavle?oppslag=${pinned[0].id}` : '/oppslagstavle')}
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}
            testID="nabolag-info-pinned"
          >
            <Icon name="pinned" size={18} color={colors.ink} />
            <Text style={styles.linkText} numberOfLines={1}>
              {x.pinnedLink(pinned[0].title, pinned.length - 1)}
            </Text>
            <Icon name="right" size={16} color={colors.ink} />
          </Pressable>
        </>
      ) : null}

      <Sheet visible={sheet === 'hosts'} onClose={() => setSheet(null)} title={x.hostsTitle} subtitle={x.hostsSub}>
        {hosts.length ? (
          hosts.map((h, i) => (
            <OptionRow key={h.id} title={h.name} sub={x.host} last={i === hosts.length - 1} onPress={() => { setSheet(null); safePush(`/profil/${h.id}`); }} />
          ))
        ) : (
          <Text style={text.meta}>{nb.felles.nabolag.hostsNone}</Text>
        )}
      </Sheet>

      <Sheet visible={sheet === 'area'} onClose={() => setSheet(null)} title={x.areaTitle}>
        <Text style={styles.areaBody}>{x.areaBody(place)}</Text>
      </Sheet>

      <Sheet visible={sheet === 'intro'} onClose={() => setSheet(null)} title={x.meTitle}>
        <Input
          value={intro}
          onChangeText={setIntro}
          maxLength={INTRO_MAX}
          multiline
          placeholder={x.introPh(place)}
          accessibilityLabel={x.meTitle}
          testID="nabolag-info-intro-input"
        />
        <Text style={[text.meta, styles.mt6]}>{x.introNote}</Text>
        <Button
          label={nb.common.save}
          block
          disabled={intro.trim().length < INTRO_MIN}
          loading={saveIntro.isPending}
          style={styles.mt16}
          onPress={() =>
            saveIntro.mutate(
              { intro: intro.trim(), showAsNew: true },
              {
                onSuccess: () => {
                  setSheet(null);
                  toast.success(x.introSaved, { icon: 'check' });
                },
                onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
              },
            )
          }
          testID="nabolag-info-intro-save"
        />
      </Sheet>

      <Sheet visible={sheet === 'rules'} onClose={() => setSheet(null)} title={x.rules}>
        <Input value={rules} onChangeText={setRules} maxLength={1200} multiline placeholder={nb.felles.nabolag.rulesPh} accessibilityLabel={x.rules} />
        <Button
          label={nb.common.save}
          block
          loading={saveRules.isPending}
          style={styles.mt16}
          onPress={() =>
            saveRules.mutate(rules, {
              onSuccess: () => {
                setSheet(null);
                toast.success(nb.felles.nabolag.rulesSaved, { icon: 'check' });
              },
              onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
            })
          }
        />
      </Sheet>
    </Screen>
  );
}

/** `.xsec h2.xh2` */
function Section({ title }: { title: string }) {
  return (
    <View style={styles.sec}>
      <Text style={text.sectionTitle} {...HEADING_2}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding },
  flex: { flex: 1, minWidth: 0 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
  pressed: { opacity: 0.85 },
  top: { paddingTop: 4, paddingHorizontal: screenPadding },
  areaBtn: { alignSelf: 'flex-start', paddingVertical: 4 },
  areaText: { ...text.meta, textDecorationLine: 'underline' },
  // `.ni-st`
  stats: { flexDirection: 'row', gap: 8, paddingTop: 14, paddingHorizontal: screenPadding },
  stat: { flex: 1, minWidth: 0, paddingVertical: 14, paddingHorizontal: 10, borderRadius: radius.thumb, backgroundColor: colors.warm, alignItems: 'center' },
  statN: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, color: colors.ink },
  statL: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15.6, color: colors.ink2, marginTop: 6, textAlign: 'center' },
  sec: { paddingTop: 28, paddingBottom: 8, paddingHorizontal: screenPadding },
  // `.ni-r`
  rule: { flexDirection: 'row', gap: 12, paddingVertical: 10, paddingHorizontal: screenPadding },
  ruleN: { width: 26, height: 26, borderRadius: radius.pill, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  ruleNText: { fontFamily: fonts.display, fontSize: 13, lineHeight: 15, color: colors.ink },
  ruleText: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 15, lineHeight: 21.75, color: colors.ink, marginTop: 2 },
  // `.ni-nw`
  nw: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: screenPadding, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  nwName: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  nwSub: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.ink2, marginTop: 3 },
  // `.ni-me`
  me: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, marginHorizontal: screenPadding, padding: 14, borderRadius: radius.card, ...shadow.ringPoll },
  meSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute, marginTop: 2 },
  // `.xlink`
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 12, marginHorizontal: screenPadding, borderRadius: radius.thumb, ...shadow.ringInput },
  linkText: { flex: 1, minWidth: 0, fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  areaBody: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute },
});

import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import type { BuddyProgram, BuddyRole } from '@/domain/community';
import { useBuddySignup, useBuddySignups, useLeaveBuddy } from '@/api/communityQueries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { HEADING_2 } from '@/lib/a11yLevel';
import { HomeTabBar } from '@/components/HomeTabBar';
import { colors, fonts, radius, screenPadding, shadow, text } from '@/theme/theme';
import { Button, Icon, IconButton, Note, OptionRow, Screen, Sheet, SubHeader, type IconName } from '@/components/ui';

type Program = { id: BuddyProgram; title: string; body: string; icon: IconName; tint: string; fg: string; roles: Record<BuddyRole, string> };

/**
 * «Naboskap» (Ny-Naboskap): Språkvenn (everyone) and Vennetjeneste (adults). «Meld meg på» asks which side you are
 * on; MinNabo pairs people by hand, so nobody can browse who signed up.
 */
export function BuddiesScreen() {
  const router = useRouter();
  const me = useCurrentUser();
  const x = nb.xFelles2.buddies;
  const old = nb.felles.buddies;
  const mine = useBuddySignups().data ?? [];
  const join = useBuddySignup();
  const leave = useLeaveBuddy();
  const [sheet, setSheet] = useState<'role' | 'how' | null>(null);
  const [cur, setCur] = useState<BuddyProgram>('SPRAKVENN');
  const [role, setRole] = useState<BuddyRole | null>(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));

  const programs: Program[] = [
    { id: 'SPRAKVENN', title: x.sprakTitle, body: x.sprakBody, icon: 'comment', tint: colors.blueT, fg: colors.blue, roles: old.roleSprak },
    // the vennetjeneste sends an adult into someone's home, so a youth account only sees the note below
    ...(me.isYouth ? [] : [{ id: 'VENNETJENESTE' as const, title: x.vennTitle, body: x.vennBody, icon: 'home' as const, tint: colors.limeTint, fg: colors.ink, roles: old.roleVenn }]),
  ];
  const current = programs.find((p) => p.id === cur) ?? programs[0];

  const open = (p: BuddyProgram) => {
    setCur(p);
    setRole(null);
    setSheet('role');
  };
  const signup = () => {
    if (!role) return;
    join.mutate(
      // the design has no note field; the column stays for MinNabo's own notes
      { program: cur, role, note: '' },
      {
        onSuccess: () => {
          haptics.success();
          setSheet(null);
          toast.success(x.signed, { icon: 'check' });
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  };
  const off = (p: BuddyProgram) =>
    leave.mutate(p, {
      onSuccess: () => toast.success(x.left, { icon: 'check' }),
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });

  return (
    <Screen
      scroll
      white
      spacer="nav"
      header={<SubHeader title={x.title} onBack={back} right={<IconButton icon="info" variant="flat" accessibilityLabel={x.howA11y} onPress={() => setSheet('how')} testID="buddies-how" />} />}
      footer={me.isYouth ? undefined : <HomeTabBar active="fellesskap" />}
      testID="buddies"
    >
      <View style={styles.intro}>
        <Text style={text.sectionTitle} {...HEADING_2}>
          {x.heading}
        </Text>
        <Text style={styles.lead}>{x.lead}</Text>
      </View>

      {programs.map((p) => {
        const s = mine.find((m) => m.program === p.id);
        return (
          // `.ns-c`
          <View key={p.id} style={styles.card} testID={`buddy-${p.id}`}>
            <View style={styles.top}>
              <View style={[styles.ic, { backgroundColor: p.tint }]}>
                <Icon name={p.icon} size={26} color={p.fg} />
              </View>
              <Text style={styles.title}>{p.title}</Text>
            </View>
            <Text style={styles.body}>{p.body}</Text>
            {s ? (
              <View style={styles.status} testID={`buddy-status-${p.id}`}>
                <Icon name={s.pairedAt ? 'check' : 'hourglass'} size={18} color={colors.ink} />
                <Text style={styles.statusText}>{s.pairedAt ? x.paired : x.waiting}</Text>
                <Button label={x.leave} variant="white" size="sm" block={false} accessibilityLabel={x.leaveA11y(p.title)} onPress={() => off(p.id)} testID={`buddy-leave-${p.id}`} />
              </View>
            ) : (
              <Button label={x.signup} block accessibilityLabel={x.signupA11y(p.title)} onPress={() => open(p.id)} style={styles.mt14} testID={`buddy-open-${p.id}`} />
            )}
          </View>
        );
      })}
      {me.isYouth ? <Note icon="info" style={styles.youth}>{old.adultsOnly}</Note> : null}

      <Note icon="shield" divider style={styles.note}>
        {x.safety}
      </Note>

      <Sheet visible={sheet === 'role'} onClose={() => setSheet(null)} title={current.title}>
        <View accessibilityRole="radiogroup">
          {(['WANTS', 'GIVES'] as BuddyRole[]).map((r, i) => (
            <OptionRow key={r} title={current.roles[r]} selected={role === r} last={i === 1} onPress={() => setRole(r)} testID={`buddy-role-${r}`} />
          ))}
        </View>
        <Button label={x.signup} block disabled={!role} loading={join.isPending} onPress={signup} style={styles.mt16} testID="buddy-signup" />
      </Sheet>

      <Sheet visible={sheet === 'how'} onClose={() => setSheet(null)} title={x.howTitle}>
        <Text style={styles.howBody}>{x.howBody}</Text>
        <Button label={x.ok} block onPress={() => setSheet(null)} style={styles.mt16} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  intro: { paddingTop: 4, paddingHorizontal: screenPadding },
  lead: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute, marginTop: 6 },
  // `.ns-c`
  card: { marginTop: 14, marginHorizontal: screenPadding, padding: 18, borderRadius: radius.card, backgroundColor: colors.surface, ...shadow.ringIb },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ic: { width: 52, height: 52, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 19, lineHeight: 23, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21.75, color: colors.ink2, marginTop: 10 },
  // `.ns-st`: wraps so «Meld av» drops below the text with large text on a narrow phone
  status: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 14, padding: 12, borderRadius: radius.startTrust, backgroundColor: colors.limeTint },
  statusText: { flex: 1, minWidth: 140, fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 18, color: colors.ink },
  youth: { marginTop: 14, marginHorizontal: screenPadding },
  note: { marginTop: 18 },
  howBody: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute },
});

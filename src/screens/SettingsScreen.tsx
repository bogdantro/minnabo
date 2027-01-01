import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import type { NotificationPrefs } from '@/api/ApiClient';
import { useSeniorMode } from '@/lib/seniorMode';
import nb from '@/i18n/nb';
import { useGuardianLinks, useMyListings, useMySettings, useProfile, useUpdateNotificationPrefs, useUpdateProfile } from '@/api/queries';
import { signOut } from '@/auth/session';
import { apiClient } from '@/api/client';
import { useFeatureFlags } from '@/config/featureFlags';
import { useMyAccount } from '@/auth/identity';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { haptics } from '@/lib/haptics';
import { useLocationScope, type Reach } from '@/lib/locationScope';
import { safePush } from '@/lib/nav';
import { useShakeSetting } from '@/lib/shake';
import { toast } from '@/lib/toast';
import { colors, meaningIcons, radius, screenPadding, sizes, text } from '@/theme/theme';
import { GuardianSheet } from '@/components/GuardianSheet';
import { LocationSheet } from '@/components/LocationSheet';
import { Avatar, Button, ConfirmSheet, Icon, ListGroup, ListRow, RangeSlider, Screen, Sheet, SubHeader, Toggle } from '@/components/ui';

const ENDED = ['PAUSED', 'ARCHIVED', 'REMOVED', 'COMPLETED', 'REVIEWED', 'CANCELLED', 'EXPIRED'];
const PREVIEW_SIZES = sizes.inPreviewSizes;

/** The phone's text size as one of the four steps (1 = Standard). */
function stepFor(fontScale: number): number {
  if (fontScale < 0.95) return 0;
  if (fontScale < 1.12) return 1;
  if (fontScale < 1.3) return 2;
  return 3;
}

/**
 * Innstillinger (design/final-2027/source/Ny-Innstillinger.html): the profile card, then flat `.xsetg` groups –
 * Konto, Varsler, Visning, Mer, Personvern og hjelp – and Logg ut / Logg ut på alle enheter / Slett konto.
 */
export function SettingsScreen() {
  const t = nb.xTrygg.in;
  const router = useRouter();
  const me = useCurrentUser();
  const { data: profile } = useProfile(me.id);
  const account = useMyAccount().data;
  const { data: settings } = useMySettings();
  const savePrefs = useUpdateNotificationPrefs();
  const update = useUpdateProfile();
  const { data: myListings } = useMyListings('TASK_REQUEST');
  const guardians = useGuardianLinks(!!me.id).data;
  const { municipality, reach, setKommune, setReach } = useLocationScope();
  const flags = useFeatureFlags();
  const { fontScale } = useWindowDimensions();

  const [sheet, setSheet] = useState<'area' | 'ts' | 'guardian' | 'out' | 'outAll' | null>(null);
  const [tsPreview, setTsPreview] = useState<number | null>(null);

  const version = Constants.expoConfig?.version ?? '';
  const shake = useShakeSetting();
  const [senior, setSenior] = useSeniorMode();
  const paused = !!profile?.paused;
  const hidden = (myListings ?? []).filter((l) => !ENDED.includes(l.status)).length;
  const tsStep = stepFor(fontScale);
  const close = () => setSheet(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/meg'));

  const linked = guardians ? (guardians.youth ? guardians.guardians : guardians.youths).map((p) => p.name.split(' ')[0]) : [];
  const guardianSub = !linked.length ? t.guardianNone : guardians?.youth ? t.guardianYouth(linked.join(', ')) : t.guardianFor(linked.join(', '));

  const setChannel = (key: 'push' | 'email', on: boolean) => {
    if (!settings) return;
    const prefs: NotificationPrefs = { ...settings.notificationPrefs, channels: { ...settings.notificationPrefs.channels, [key]: on } };
    const label = key === 'push' ? t.push : t.mail;
    savePrefs.mutate(prefs, {
      onSuccess: () => toast.success(on ? t.on(label) : t.off(label), { icon: 'check' }),
      onError: () => toast.error(nb.toast.genericError),
    });
  };

  const setFerie = (on: boolean) =>
    update.mutate(
      { paused: on },
      {
        onSuccess: () => {
          haptics.light();
          toast.success(on ? t.ferieOnToast : t.ferieOffToast, { icon: on ? 'umbrella' : 'check' });
        },
        onError: () => toast.error(nb.toast.genericError),
      },
    );

  // Enkel visning is the simple start page itself, so turning it on goes there (change log: switch opens SeniorHome)
  const setSimple = (on: boolean) => {
    setSenior(on);
    toast.success(on ? nb.senior.on : nb.senior.off, { icon: 'check' });
    if (on) router.replace('/');
  };

  const applyLocation = (k: string, r: Reach, place?: string) => {
    close();
    setKommune(k, place);
    setReach(r);
    toast.success(nb.oppdrag.showing(nb.oppdrag.reach[r].name, k), { icon: 'check' });
  };

  const doLogout = async () => {
    close();
    await signOut();
    router.replace('/velkommen');
  };
  // every phone with this account has to log in with Vipps again, this one included
  const doLogoutAll = async () => {
    close();
    try {
      await apiClient.signOutEverywhere();
    } catch {
      toast.error(nb.toast.genericError);
      return;
    }
    await signOut();
    router.replace('/velkommen');
  };

  const preview = tsPreview ?? tsStep;

  return (
    <Screen scroll spacer="none" header={<SubHeader title={t.title} onBack={back} />}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t.meA11y(me.displayName)}
        onPress={() => safePush('/profil/rediger')}
        style={({ pressed }) => [styles.me, pressed && styles.pressed]}
      >
        <Avatar initials={me.initials} uri={me.avatarUrl} size={sizes.inAvatar} style={styles.face} />
        <View style={styles.flex}>
          <Text style={text.inName} numberOfLines={2}>
            {me.displayName}
          </Text>
          <View style={styles.ver}>
            <Icon name="verified" size={14} color={colors.ok} filled={false} />
            <Text style={text.inVerified}>{t.verified}</Text>
          </View>
        </View>
        <Icon name="right" size={16} color={colors.mute} />
      </Pressable>

      <Head>{t.account}</Head>
      <ListGroup tone="flat" style={styles.group}>
        <ListRow tile icon="phone" title={t.phone} subtitle={t.fromVipps} value={account?.phoneMasked ?? t.notSet} />
        <ListRow tile icon="mail" title={t.email} subtitle={settings?.email ?? t.notSet} />
        <ListRow tile icon="mappin" title={t.area} subtitle={t.areaSub} value={municipality ?? t.pickArea} onPress={() => setSheet('area')} />
      </ListGroup>

      <Head>{t.notifs}</Head>
      <ListGroup tone="flat" style={styles.group}>
        <ListRow
          tile
          icon="bell"
          title={t.push}
          right={
            <Toggle
              value={!!settings?.notificationPrefs.channels.push}
              onValueChange={(v) => setChannel('push', v)}
              disabled={!settings}
              accessibilityLabel={t.push}
            />
          }
        />
        <ListRow
          tile
          icon="mail"
          title={t.mail}
          right={
            <Toggle
              value={!!settings?.notificationPrefs.channels.email}
              onValueChange={(v) => setChannel('email', v)}
              disabled={!settings}
              accessibilityLabel={t.mail}
            />
          }
        />
        <ListRow tile icon="sliders" title={t.tune} onPress={() => safePush('/varslinger')} />
      </ListGroup>

      <Head>{t.view}</Head>
      <ListGroup tone="flat" style={styles.group}>
        <ListRow tile icon={meaningIcons.textSize} title={t.textSize} value={t.sizes[tsStep]} onPress={() => setSheet('ts')} />
        {/* «Enkel visning» (0101) is for adults; a youth account keeps the normal start */}
        {!me.isYouth ? (
          <ListRow
            tile
            icon="grid"
            title={t.simple}
            subtitle={t.simpleSub}
            right={<Toggle value={senior} onValueChange={setSimple} accessibilityLabel={t.simple} />}
          />
        ) : null}
        <ListRow tile icon="globe" title={t.language} value={t.bokmal} />
      </ListGroup>

      <Head>{t.more}</Head>
      <ListGroup tone="flat" style={styles.group}>
        <ListRow
          tile
          icon="umbrella"
          title={t.ferie}
          subtitle={paused ? t.ferieActive(hidden) : t.ferieSub}
          right={<Toggle value={paused} onValueChange={setFerie} disabled={update.isPending || !profile} accessibilityLabel={t.ferie} />}
        />
        {/* shaking only exists on a phone */}
        {Platform.OS !== 'web' ? (
          <ListRow
            tile
            icon="phone"
            title={t.shake}
            subtitle={t.shakeSub}
            right={<Toggle value={shake.on} onValueChange={shake.set} accessibilityLabel={t.shake} />}
          />
        ) : null}
        <ListRow tile icon={meaningIcons.trustedContacts} title={t.guardian} subtitle={guardianSub} onPress={() => setSheet('guardian')} />
        <ListRow tile icon="home" title={t.household} onPress={() => safePush('/husstand')} />
        {flags.businessRegistration && !me.isYouth ? <ListRow tile icon="brief" title={t.business} onPress={() => safePush('/bedrift')} /> : null}
      </ListGroup>

      <Head>{t.privacyHelp}</Head>
      <ListGroup tone="flat" style={styles.group}>
        <ListRow tile icon="lock" title={t.privacy} onPress={() => safePush('/personvern')} />
        <ListRow tile icon="shield" title={t.safety} onPress={() => safePush('/sikkerhet')} />
        <ListRow tile icon="info" title={t.help} onPress={() => safePush('/hjelp')} />
        <ListRow tile icon="file" title={t.terms} onPress={() => safePush('/vilkar')} />
      </ListGroup>

      <ListGroup tone="flat" style={styles.groupEnd}>
        <ListRow tile icon="logout" title={t.logout} chevron={false} onPress={() => setSheet('out')} />
        <ListRow tile icon="logout" title={t.logoutAll} chevron={false} onPress={() => setSheet('outAll')} />
        <ListRow tile danger icon="trash" title={t.deleteAccount} onPress={() => safePush('/slett-konto')} />
      </ListGroup>
      <Text style={[text.inVersion, styles.version]}>{t.version(version)}</Text>
      <View style={styles.bottom} />

      <GuardianSheet visible={sheet === 'guardian'} onClose={close} />
      <LocationSheet visible={sheet === 'area'} onClose={close} kommune={municipality} reach={reach} onApply={applyLocation} />

      <Sheet
        visible={sheet === 'ts'}
        onClose={() => {
          close();
          setTsPreview(null);
        }}
        title={t.textSize}
      >
        <View style={styles.prev}>
          <Text style={[text.inPreview, { fontSize: PREVIEW_SIZES[preview], lineHeight: PREVIEW_SIZES[preview] * 1.35 }]}>
            {t.preview}
            {'\n'}
            <Text style={styles.mute}>{t.previewMeta}</Text>
          </Text>
        </View>
        <View style={styles.aa} importantForAccessibility="no-hide-descendants">
          <Text style={text.inAaSmall}>A</Text>
          <Text style={text.inAaBig}>A</Text>
        </View>
        <RangeSlider
          value={preview}
          min={0}
          max={3}
          step={1}
          onChange={setTsPreview}
          accessibilityLabel={t.textSize}
          formatValue={(v) => t.sizes[v]}
        />
        <Text style={[text.meta, styles.mt14]}>{t.textNote}</Text>
        {Platform.OS !== 'web' ? (
          <Button
            label={t.openPhone}
            variant="outline"
            onPress={() => Linking.openSettings().catch(() => undefined)}
            style={styles.mt12}
          />
        ) : null}
        <Button
          label={t.done}
          onPress={() => {
            close();
            setTsPreview(null);
          }}
          style={styles.mt16}
        />
      </Sheet>

      <ConfirmSheet
        visible={sheet === 'out' || sheet === 'outAll'}
        onClose={close}
        title={sheet === 'outAll' ? t.logoutAllTitle : t.logoutTitle}
        body={sheet === 'outAll' ? t.logoutAllBody : t.logoutBody}
        confirmLabel={t.logout}
        confirmVariant="ink"
        onConfirm={sheet === 'outAll' ? doLogoutAll : doLogout}
      />
    </Screen>
  );
}

/** `.xseth` – the uppercase group label. */
function Head({ children }: { children: string }) {
  return <Text style={[text.groupHead, styles.head]}>{children.toUpperCase()}</Text>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  bottom: { height: 40 },
  pressed: { opacity: 0.85 },
  me: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 4,
    marginHorizontal: screenPadding,
    padding: 14,
    borderRadius: radius.inMe,
    backgroundColor: colors.warm,
  },
  face: { backgroundColor: colors.limeT },
  ver: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  head: { marginTop: 32, marginHorizontal: screenPadding }, // each group apart from the one above (TestFlight, 2027-01-01)
  group: { marginTop: 8, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  groupEnd: { marginTop: 22, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  version: { textAlign: 'center', marginTop: 20 },
  prev: { padding: 14, borderRadius: radius.inPrev, backgroundColor: colors.line2, marginBottom: 12 },
  mute: { color: colors.mute },
  aa: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 6, marginBottom: 14, paddingHorizontal: 6 },
});

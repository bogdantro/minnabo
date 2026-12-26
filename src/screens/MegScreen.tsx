/**
 * Meg – the fifth tab (design/2027/screens/Meg.dc.html). Replaces the Meny sheet: profile card with
 * «Fullfør profilen», «Tilgjengelig for småjobber», four shortcut tiles and the account, trust and
 * settings rows. Adults only; a youth account has its own Meg inside /ung.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import nb from '@/i18n/nb';
import { signOut } from '@/auth/session';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { shareInvite } from '@/lib/share';
import { useSeniorMode } from '@/lib/seniorMode';
import { useTrustedContacts } from '@/lib/trustedContacts';
import { completenessPct, completenessSteps } from '@/domain/profileCompleteness';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import {
  useGuardianLinks,
  useMyAgreements,
  useMyListings,
  usePortfolio,
  useProfile,
  useReceivedProposals,
  useSavedListingIds,
  useUnreadNotificationCount,
  useUpdateProfile,
} from '@/api/queries';
import { colors, fonts, radius, shadow, text } from '@/theme/theme';
import { Avatar, Dialog, FadeUp, Icon, IconButton, LargeHeader, ListGroup, ListRow, Screen, Toggle, type IconName } from '@/components/ui';

const ACTIVE = new Set(['PUBLISHED', 'RECEIVING_OFFERS']);

/** «Året ditt» is ready from December until the end of January, as in the old Meny. */
const recapSeason = (d: Date) => d.getMonth() === 11 || d.getMonth() === 0;

function GroupLabel({ children }: { children: string }) {
  return (
    <Text style={styles.glabel} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** `.mg-tile` – white shortcut card: icon, title and a short status line (bold when something waits). */
function MegTile({ icon, title, sub, hot = false, onPress }: { icon: IconName; title: string; sub: string; hot?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${sub}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, shadow.sh1, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} color={colors.ink} />
      <View>
        <Text style={styles.tileTitle}>{title}</Text>
        <Text style={[styles.tileSub, hot && styles.tileHot]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

export function MegScreen() {
  const me = useCurrentUser();
  const profile = useProfile(me.id).data;
  const portfolio = usePortfolio(me.id).data ?? [];
  const { contacts } = useTrustedContacts();
  const notifUnread = useUnreadNotificationCount();
  const agreements = useMyAgreements().data ?? [];
  const myTasks = useMyListings('TASK_REQUEST').data ?? [];
  // «Tilgjengelig for småjobber» only means something to someone who has said they can help
  const canHelp = (useMyListings('SERVICE_OFFER').data ?? []).some((l) => ACTIVE.has(l.status) || l.status === 'PAUSED');
  const received = useReceivedProposals().data ?? [];
  const savedIds = useSavedListingIds().data ?? [];
  const followedYouths = (useGuardianLinks(!!me.id).data?.youths ?? []).length;
  const updateProfile = useUpdateProfile();
  const [, setSenior] = useSeniorMode();

  // optimistic: the switches move at once and fall back if saving fails
  const [availLocal, setAvailLocal] = useState<boolean | null>(null);
  const [vacLocal, setVacLocal] = useState<boolean | null>(null);
  const avail = availLocal ?? profile?.availableForJobs ?? true;
  const vacation = vacLocal ?? !!profile?.paused;
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const save = (patch: { availableForJobs?: boolean; paused?: boolean }, undo: () => void, done: () => void) =>
    updateProfile.mutate(patch, {
      onSuccess: done,
      onError: () => {
        undo();
        toast.error(nb.meg.saveError);
      },
    });

  const toggleAvail = (on: boolean) => {
    setAvailLocal(on);
    save({ availableForJobs: on }, () => setAvailLocal(null), () => toast.success(on ? nb.meg.availOnToast : nb.meg.availOffToast, { icon: on ? 'check' : 'eye' }));
  };
  const toggleVacation = (on: boolean) => {
    setVacLocal(on);
    save({ paused: on }, () => setVacLocal(null), () => {
      haptics.success();
      toast.success(on ? nb.meg.vacationOnToast : nb.meg.vacationOffToast, { icon: on ? 'moon' : 'sun' });
    });
  };

  const logout = async () => {
    setLoggingOut(true);
    try {
      await signOut();
      setLogoutOpen(false);
      router.replace('/velkommen');
    } finally {
      setLoggingOut(false);
    }
  };

  const go = (route: string) => router.push(route as never);
  const pending = received.filter((p) => p.status === 'SENT').length;
  const next = agreements.find((a) => !a.fullyCompleted && a.scheduledText);
  const activeTasks = myTasks.filter((l) => ACTIVE.has(l.status)).length;
  const verified = !!me.id; // every account is verified with Vipps (rule 3)
  const rating = profile?.rating?.count ? profile.rating.average.toFixed(1).replace('.', ',') : null;
  const pct = profile ? completenessPct(completenessSteps(profile, portfolio.length, contacts.length > 0)) : 100;
  const now = new Date();
  const version = Constants.expoConfig?.version ?? '';

  return (
    <Screen scroll spacer="nav" testID="meg">
      <LargeHeader
        title={nb.meg.title}
        actions={
          <IconButton variant="card" icon="bell" accessibilityLabel={nb.meg.bell(notifUnread)} dot={notifUnread > 0} onPress={() => go('/varsler')} />
        }
      />

      <FadeUp delay={50} style={styles.px}>
        <View style={[styles.group, shadow.sh1]}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={nb.meg.profileA11y(me.displayName, verified)}
            onPress={() => go('/profil')}
            style={({ pressed }) => [styles.pro, pressed && styles.pressed]}
          >
            <Avatar initials={me.initials} uri={me.avatarUrl} me size={56} />
            <View style={styles.proText}>
              <View style={styles.nameRow}>
                <Text style={styles.name} numberOfLines={1}>
                  {me.displayName}
                </Text>
                {verified ? <Icon name="verified" size={16} /> : null}
              </View>
              <View style={styles.metaRow}>
                {rating ? <Icon name="star" size={14} color={colors.ink} filled /> : null}
                <Text style={styles.meta} numberOfLines={1}>
                  {nb.meg.meta(rating, profile?.completedTasks ?? 0, vacation)}
                </Text>
              </View>
            </View>
            <Icon name="right" size={18} color={colors.soft} />
          </Pressable>
          {pct < 100 ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={nb.meg.finishA11y(pct)}
              onPress={() => go('/profil/rediger')}
              style={({ pressed }) => [styles.done, pressed && styles.pressed]}
            >
              <Text style={styles.doneText}>{nb.meg.finish}</Text>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${pct}%` }]} />
              </View>
              <Text style={styles.pct}>{nb.meg.pct(pct)}</Text>
              <Icon name="right" size={18} color={colors.soft} />
            </Pressable>
          ) : null}
        </View>
      </FadeUp>

      {canHelp ? (
        <FadeUp delay={100} style={[styles.px, styles.mt12]}>
          <ListGroup>
            <ListRow
              icon="hand"
              title={nb.meg.avail}
              subtitle={avail ? undefined : nb.meg.availOff}
              chevron={false}
              right={<Toggle value={avail} onValueChange={toggleAvail} accessibilityLabel={nb.meg.avail} />}
            />
          </ListGroup>
        </FadeUp>
      ) : null}

      <FadeUp delay={150} style={styles.tiles}>
        <View style={styles.tileRow}>
          <MegTile
            icon="clip"
            title={nb.meg.tiles.listings}
            sub={nb.meg.tiles.listingsSub(pending, activeTasks)}
            hot={pending > 0}
            onPress={() => go('/mine')}
          />
          <MegTile icon="cal" title={nb.meg.tiles.agreements} sub={nb.meg.tiles.agreementsSub(next?.scheduledText)} onPress={() => go('/avtaler')} />
        </View>
        <View style={styles.tileRow}>
          <MegTile icon="heart" title={nb.meg.tiles.saved} sub={nb.meg.tiles.savedSub(savedIds.length)} onPress={() => go('/lagrede')} />
          {recapSeason(now) ? (
            <MegTile
              icon="sparkle"
              title={nb.meg.tiles.recap}
              // in January the recap is still last year's
              sub={nb.meg.tiles.recapSub(now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear())}
              onPress={() => go('/aret-ditt')}
            />
          ) : (
            <MegTile icon="tag" title={nb.meg.tiles.offers} sub={nb.meg.tiles.offersSub(pending)} hot={pending > 0} onPress={() => go('/tilbud')} />
          )}
        </View>
      </FadeUp>

      <GroupLabel>{nb.meg.homeGroup}</GroupLabel>
      <View style={styles.px}>
        <ListGroup>
          <ListRow icon="home" title={nb.meg.household} onPress={() => go('/husstand')} />
          <ListRow icon="chart" title={nb.meg.agreedSum} onPress={() => go('/avtalt-sum')} />
          <ListRow icon="package" title={nb.meg.lend} onPress={() => go('/utlan')} />
          {followedYouths ? (
            <ListRow icon="users" title={nb.meg.followed} value={String(followedYouths)} onPress={() => go('/foresatt')} />
          ) : null}
          {me.id ? <ListRow icon="gift" title={nb.meg.invite} right={<Icon name="share" size={18} color={colors.soft} />} chevron={false} onPress={() => void shareInvite(me.id)} /> : null}
        </ListGroup>
      </View>

      <GroupLabel>{nb.meg.trustGroup}</GroupLabel>
      <View style={styles.px}>
        <ListGroup>
          <ListRow icon="verified" title={nb.meg.verify} value={nb.meg.verifyValue} onPress={() => go('/verifisering')} />
          <ListRow icon="shield" title={nb.meg.safety} onPress={() => go('/sikkerhet')} />
          <ListRow icon="users" title={nb.meg.contacts} onPress={() => go('/trygge-kontakter')} />
          <ListRow icon="ban" title={nb.meg.blocked} onPress={() => go('/blokkerte')} />
          <ListRow icon="lock" title={nb.meg.privacy} onPress={() => go('/personvern')} />
        </ListGroup>
      </View>

      <GroupLabel>{nb.meg.settingsGroup}</GroupLabel>
      <View style={styles.px}>
        <ListGroup>
          <ListRow icon="bell" title={nb.meg.notifPrefs} onPress={() => go('/varslinger')} />
          <ListRow
            icon="moon"
            title={nb.meg.vacation}
            subtitle={vacation ? nb.meg.vacationOn : undefined}
            chevron={false}
            right={<Toggle value={vacation} onValueChange={toggleVacation} accessibilityLabel={nb.meg.vacation} disabled={updateProfile.isPending} />}
          />
          {/* Enkel visning is the simple start page itself (EnkelVisning.dc.html): this turns it on and goes there */}
          <ListRow
            icon="eye"
            title={nb.meg.simple}
            onPress={() => {
              setSenior(true);
              router.replace('/');
            }}
          />
          <ListRow icon="gear" title={nb.meg.account} onPress={() => go('/innstillinger')} />
          <ListRow icon="info" title={nb.meg.help} onPress={() => go('/hjelp')} />
          <ListRow icon="file" title={nb.meg.terms} onPress={() => go('/vilkar')} />
        </ListGroup>
      </View>

      <View style={[styles.px, styles.mt28]}>
        <ListGroup>
          <ListRow icon="logout" title={nb.meg.logout} danger chevron={false} onPress={() => setLogoutOpen(true)} />
        </ListGroup>
        {version ? <Text style={styles.version}>{nb.meg.version(version)}</Text> : null}
      </View>

      <Dialog
        visible={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        title={nb.meg.logoutTitle}
        body={nb.meg.logoutBody}
        cancelLabel={nb.meg.cancel}
        confirmLabel={nb.meg.logout}
        confirmVariant="danger"
        onConfirm={logout}
        loading={loggingOut}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: 20 },
  mt12: { marginTop: 12 },
  mt28: { marginTop: 28 },
  pressed: { backgroundColor: colors.fill },
  group: { backgroundColor: colors.white, borderRadius: radius.l, overflow: 'hidden', marginTop: 6 },
  pro: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18 },
  proText: { flex: 1, minWidth: 0, gap: 5 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  name: { fontFamily: fonts.bodySemi, fontSize: 19, lineHeight: 22.8, letterSpacing: -0.38, color: colors.ink, flexShrink: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  meta: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18.2, color: colors.mute, flexShrink: 1 },
  done: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 18, borderTopWidth: 1, borderTopColor: colors.line2 },
  doneText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14.5, color: colors.ink },
  bar: { width: 64, height: 6, borderRadius: 3, backgroundColor: colors.fill2, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: colors.ink },
  pct: { fontFamily: fonts.body, fontSize: 13.5, color: colors.mute },
  tiles: { paddingHorizontal: 20, marginTop: 24, gap: 10 },
  tileRow: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, minWidth: 0, gap: 14, padding: 16, borderRadius: radius.l, backgroundColor: colors.white },
  tileTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, letterSpacing: -0.16, color: colors.ink },
  tileSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute, marginTop: 3 },
  tileHot: { fontFamily: fonts.bodySemi, color: colors.ink },
  glabel: { ...text.glabel, paddingHorizontal: 22, marginTop: 28, marginBottom: 10 },
  version: { ...text.cap, color: colors.mute, textAlign: 'center', marginTop: 18 },
});

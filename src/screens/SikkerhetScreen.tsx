import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import { appLock, lockAvailable, unlock, useAppLockEnabled } from '@/lib/appLock';
import { useBlockedProfileIds, useListing, useMyAgreements, useProfile, useReports } from '@/api/queries';
import { reportStage, type ReportStage } from '@/domain/reports';
import { dayMonth } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { useTrustedContacts } from '@/lib/trustedContacts';
import { colors, meaningIcons, radius, screenPadding, sizes, text } from '@/theme/theme';
import { TryggTurCard, type TryggTurContext } from '@/components/TryggTurCard';
import { Button, Icon, IconButton, OptionRow, Pill, Screen, SectionHeader, Sheet, SubHeader, type IconName, type PillTone } from '@/components/ui';

/**
 * Trygghetssenter (design/final-2027/source/Ny-Sikkerhet.html): the Trygg tur card, six tool tiles, tips that open
 * one at a time and «Akutt fare? Ring 112». The flag in the top bar opens «Mine rapporter».
 */

const STAGE_TONE: Record<ReportStage, PillTone> = { received: 'sand', processing: 'warn', resolved: 'green' };

type SheetName = 'about' | 'mine' | 'sos' | null;

export function SikkerhetScreen() {
  const router = useRouter();
  const t = nb.xTrygg.sk;
  const { contacts } = useTrustedContacts();
  const { data: blockedIds = [] } = useBlockedProfileIds();
  const { data: myReports = [] } = useReports();
  const [lockOn] = useAppLockEnabled();
  const [canLock, setCanLock] = useState(false);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [open, setOpen] = useState('');
  useEffect(() => {
    let alive = true;
    void lockAvailable().then((v) => alive && setCanLock(v));
    return () => {
      alive = false;
    };
  }, []);

  // Turning the lock on needs one Face ID first – so it can't lock out someone it doesn't recognise.
  // The tile is shown on every phone (the board has six tiles); without Face ID / fingerprint it explains why.
  const toggleLock = async () => {
    if (!lockOn && !canLock) {
      toast.error(t.lockMissing);
      return;
    }
    if (!lockOn && !(await unlock())) {
      toast.error(nb.appLock.notConfirmed);
      return;
    }
    await appLock.setEnabled(!lockOn);
    haptics.light();
    toast.success(lockOn ? t.lockOffToast : t.lockOnToast, { icon: 'lock' });
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/meg'));
  const tiles: { key: string; icon: IconName; label: string; count?: number; href: string }[] = [
    { key: 'report', icon: 'flag', label: t.tiles.report, href: '/rapporter' },
    { key: 'contacts', icon: meaningIcons.trustedContacts, label: t.tiles.contacts, count: contacts.length, href: '/trygge-kontakter' },
    { key: 'blocked', icon: 'ban', label: t.tiles.blocked, count: blockedIds.length, href: '/blokkerte' },
    { key: 'privacy', icon: 'lock', label: t.tiles.privacy, href: '/personvern' },
    { key: 'verify', icon: 'verified', label: t.tiles.verify, href: '/verifisering' },
  ];

  return (
    <Screen
      scroll
      spacer="none"
      header={
        <SubHeader
          title={t.title}
          onBack={back}
          right={<IconButton icon="flag" variant="flat" accessibilityLabel={t.mine} onPress={() => setSheet('mine')} />}
        />
      }
    >
      <Text style={[text.meta, styles.lead]}>{t.lead}</Text>
      <NextJobTrip onAbout={() => setSheet('about')} />

      <SectionHeader title={t.tools} />
      <View style={styles.grid}>
        {tiles.map((tile) => (
          <Pressable
            key={tile.key}
            accessibilityRole="button"
            accessibilityLabel={tile.count ? t.countA11y(tile.label, tile.count) : tile.label}
            onPress={() => safePush(tile.href)}
            style={styles.tile}
          >
            <Icon name={tile.icon} size={22} color={colors.ink} filled={tile.icon === 'verified' ? false : undefined} />
            <Text style={text.skTile}>{tile.label}</Text>
            {tile.count ? (
              <View style={styles.badge}>
                <Text style={text.skBadge}>{tile.count}</Text>
              </View>
            ) : null}
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: lockOn }}
          accessibilityLabel={t.tiles.lockOff}
          onPress={() => void toggleLock()}
          style={styles.tile}
          testID="lock-tile"
        >
          <Icon name="key" size={22} color={colors.ink} />
          <Text style={text.skTile}>{lockOn ? t.tiles.lockOn : t.tiles.lockOff}</Text>
        </Pressable>
      </View>

      <SectionHeader title={t.tipsTitle} />
      <View style={styles.tips}>
        {t.tips.map((tip) => {
          const on = open === tip.key;
          return (
            <View key={tip.key}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: on }}
                onPress={() => setOpen(on ? '' : tip.key)}
                style={styles.tip}
              >
                <View style={styles.tipIc}>
                  <Icon name={tip.icon as IconName} size={18} color={colors.ink} />
                </View>
                <Text style={[text.skTipTitle, styles.flex]}>{tip.t}</Text>
                <Icon name={on ? 'up' : 'down'} size={16} color={colors.mute} />
              </Pressable>
              {on ? <Text style={styles.tipBody}>{tip.d}</Text> : null}
            </View>
          );
        })}
      </View>

      <Pressable accessibilityRole="button" onPress={() => setSheet('sos')} style={styles.sos}>
        <Icon name="phone" size={20} color={colors.danger} />
        <Text style={text.skSos}>{t.sos}</Text>
      </Pressable>
      <View style={styles.bottom} />

      <Sheet visible={sheet === 'about'} onClose={() => setSheet(null)} title={t.tt.about}>
        <Text style={[text.meta, styles.sheetText]}>{t.tt.aboutBody}</Text>
        <Button label={t.tt.gotIt} onPress={() => setSheet(null)} style={styles.mt16} />
      </Sheet>

      <Sheet visible={sheet === 'mine'} onClose={() => setSheet(null)} title={t.mine}>
        {myReports.length ? (
          myReports.map((r, i) => {
            const stage = reportStage(r);
            return (
              <View key={r.id} style={[styles.rep, i < myReports.length - 1 && styles.repLine]} accessibilityLabel={`${r.reason}, ${t.reportStage[stage]}`}>
                <View style={styles.repIc}>
                  <Icon name="flag" size={20} color={colors.ink} />
                </View>
                <View style={styles.flex}>
                  <Text style={text.optTitle}>{r.reason}</Text>
                  <Text style={[text.optSub, styles.mt2]}>{t.reportSub(nb.rapporter.types[r.targetType], dayMonth(r.createdAt))}</Text>
                </View>
                <Pill label={t.reportStage[stage]} tone={STAGE_TONE[stage]} />
              </View>
            );
          })
        ) : (
          <Text style={[text.meta, styles.sheetText]}>{t.noReports}</Text>
        )}
      </Sheet>

      <Sheet visible={sheet === 'sos'} onClose={() => setSheet(null)} title={t.sosTitle}>
        {t.sosRows.map((row, i) => (
          <OptionRow
            key={row.tel}
            icon="phone"
            iconDanger={row.red}
            title={row.t}
            sub={row.s}
            last={i === t.sosRows.length - 1}
            onPress={() => Linking.openURL(`tel:${row.tel}`).catch(() => undefined)}
          />
        ))}
      </Sheet>
    </Screen>
  );
}

/** Trygg tur tied to my next job as helper, when there is one (so the SMS can name the job and the area). */
function NextJobTrip({ onAbout }: { onAbout: () => void }) {
  const { data: agreements } = useMyAgreements();
  const next = (agreements ?? []).find((a) => a.role === 'HELPER' && !a.fullyCompleted && !a.cancelled);
  const { data: listing } = useListing(next?.listingId ?? '');
  const { data: who } = useProfile(next?.counterpartId ?? '');
  const context: TryggTurContext | undefined = next
    ? {
        proposalId: next.proposalId,
        title: next.listingTitle,
        who: who?.displayName,
        place: listing ? [listing.location.place, listing.location.municipality].filter((s, i, a) => s && a.indexOf(s) === i).join(', ') : undefined,
      }
    : undefined;
  return <TryggTurCard context={context} onAbout={onAbout} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt2: { marginTop: 2 },
  mt16: { marginTop: 16 },
  lead: { marginHorizontal: screenPadding, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: screenPadding, marginTop: 14 },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    gap: 10,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.warm,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  badge: {
    position: 'absolute',
    right: 12,
    top: 12,
    minWidth: sizes.skBadge,
    minHeight: sizes.skBadge,
    paddingHorizontal: 7,
    borderRadius: sizes.skBadge / 2,
    backgroundColor: colors.white,
    alignItems: 'center',
  },
  tips: { marginTop: 8 },
  tip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 12,
    paddingHorizontal: screenPadding,
    borderBottomWidth: 1,
    borderBottomColor: colors.line2,
  },
  tipIc: {
    width: sizes.skTip,
    height: sizes.skTip,
    borderRadius: radius.skTip,
    backgroundColor: colors.limeT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipBody: {
    ...text.skTipBody,
    paddingRight: screenPadding,
    paddingBottom: 12,
    paddingLeft: 68,
    borderBottomWidth: 1,
    borderBottomColor: colors.line2,
  },
  sos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 18,
    marginHorizontal: screenPadding,
    padding: 14,
    borderRadius: radius.note,
    backgroundColor: colors.dangerT,
  },
  bottom: { height: 40 },
  sheetText: { fontSize: 15, lineHeight: 21 },
  rep: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15 },
  repLine: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  repIc: {
    width: sizes.optIcon,
    height: sizes.optIcon,
    borderRadius: radius.rowIcon,
    backgroundColor: colors.warm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { BusinessProfile } from '@/api/ApiClient';
import nb from '@/i18n/nb';
import { useFeatureFlags } from '@/config/featureFlags';
import { openWebsite } from '@/config/links';
import { useMyBusinessProfile, useMySettings, useSubmitBusinessProfile } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { colors, radius, screenPadding, sizes, text } from '@/theme/theme';
import { isValidOrgNr, lookupOrgNr, type BrregCompany } from '@/lib/brreg';
import { dayMonth } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { Button, ErrorText, Field, Icon, Input, Note, RowSkeleton, Screen, SubHeader, type IconName } from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

const t = nb.xTrygg.bd;

type Lookup = { state: 'idle' } | { state: 'looking' } | { state: 'found'; company: BrregCompany } | { state: 'notFound' } | { state: 'error' };
type Stage = 'pend' | 'ok' | 'no';

const STAGE: Record<BusinessProfile['status'], Stage> = { PENDING: 'pend', APPROVED: 'ok', REJECTED: 'no' };
// the status card (`.bd-st`): icon and tinted background per stage
const STAGE_LOOK: Record<Stage, { icon: IconName; bg: string }> = {
  pend: { icon: 'hourglass', bg: colors.warnT },
  ok: { icon: 'verified', bg: colors.okT },
  no: { icon: 'alert', bg: colors.dangerT },
};

/** The org.nr field takes digits and spaces, at most 11 characters ("923 609 016"), as the design's input does. */
const ORG_MAX = 11;

/**
 * For bedrifter (design/final-2027/source/Ny-Bedrift.html, with the Venter / Godkjent / Avvist variants).
 * The registration is the org.nr only: it is looked up in Enhetsregisteret and sent to MinNabo's admin,
 * who verifies it. The form shows when nothing is sent yet or the last try was rejected, and only while
 * `businessForm` is on – otherwise the screen is the information card.
 */
export function BedriftRegistreringScreen() {
  const router = useRouter();
  const { data: existing, isLoading } = useMyBusinessProfile();
  const formOpen = useFeatureFlags().businessForm;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/innstillinger'));
  const stage = existing ? STAGE[existing.status] : null;

  return (
    <Screen scroll header={<SubHeader title={t.title} onBack={back} />}>
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Icon name="brief" size={24} color={colors.ink} />
        </View>
        <Text style={[text.bdHeroTitle, styles.heroTitle]} {...HEADING_2}>{t.heroTitle}</Text>
        <Text style={text.bdHeroBody}>{t.heroBody}</Text>
      </View>

      {existing && stage ? <StatusCard biz={existing} stage={stage} /> : null}

      <Text style={[text.groupHead, styles.head]}>{t.get.toUpperCase()}</Text>
      <View style={styles.group}>
        {t.features.map((f) => (
          <View key={f.title} style={styles.feature}>
            <View style={styles.featureIcon}>
              <Icon name={f.icon as IconName} size={19} color={colors.ink} filled={f.icon === 'verified' ? false : undefined} />
            </View>
            <View style={styles.flex}>
              <Text style={text.bdFeature}>{f.title}</Text>
              <Text style={[text.bdFeatureSub, styles.mt2]}>{f.sub}</Text>
            </View>
          </View>
        ))}
      </View>

      {isLoading ? (
        <View style={styles.form}>
          <RowSkeleton />
        </View>
      ) : formOpen && (!stage || stage === 'no') ? (
        <OrgForm />
      ) : null}
    </Screen>
  );
}

function StatusCard({ biz, stage }: { biz: BusinessProfile; stage: Stage }) {
  const look = STAGE_LOOK[stage];
  const title = stage === 'no' && biz.decidedAt ? t.rejectedOn(dayMonth(biz.decidedAt)) : t.status[stage].title;
  return (
    <View style={[styles.status, { backgroundColor: look.bg }]} accessible accessibilityRole="text">
      <View style={styles.statusIcon}>
        <Icon name={look.icon} size={20} color={colors.ink} filled={look.icon === 'verified' ? false : undefined} />
      </View>
      <View style={styles.flex}>
        <Text style={text.bdStatus}>{title}</Text>
        <Text style={[text.bdStatusSub, styles.mt2]}>{t.status[stage].sub}</Text>
        {stage === 'no' && biz.rejectionReason ? <Text style={[text.bdStatusSub, styles.mt2]}>{t.reason(biz.rejectionReason)}</Text> : null}
      </View>
    </View>
  );
}

function OrgForm() {
  const me = useCurrentUser();
  const { data: settings } = useMySettings();
  const submit = useSubmitBusinessProfile();
  const [org, setOrg] = useState('');
  const [tried, setTried] = useState(false);
  const [lookup, setLookup] = useState<Lookup>({ state: 'idle' });
  // a slower lookup for an older number must not overwrite the newest one
  const seq = useRef(0);
  const digits = org.replace(/\D/g, '');

  const runLookup = async (d: string) => {
    const mine = ++seq.current;
    setLookup({ state: 'looking' });
    try {
      const company = await lookupOrgNr(d);
      if (mine !== seq.current) return;
      setLookup(company ? { state: 'found', company } : { state: 'notFound' });
    } catch {
      if (mine === seq.current) setLookup({ state: 'error' });
    }
  };

  const onOrg = (v: string) => {
    const next = v.replace(/[^\d ]/g, '').slice(0, ORG_MAX);
    setOrg(next);
    const d = next.replace(/\D/g, '');
    if (d.length === 9 && isValidOrgNr(d)) void runLookup(d);
    else {
      seq.current++;
      setLookup({ state: 'idle' });
    }
  };

  // the design's one rule is the length (shown after a try); a full number is also checked against
  // the org.nr checksum and Enhetsregisteret, so nobody sends a number that can't be verified
  const error = (() => {
    if (digits.length === 9 && !/^[89]/.test(digits)) return t.errOrgStart;
    if (digits.length === 9 && !isValidOrgNr(digits)) return t.errOrgInvalid;
    if (lookup.state === 'notFound') return t.errOrgNotFound;
    if (lookup.state === 'error') return t.errOrgLookup;
    if (tried && digits.length !== 9) return t.errOrgLength;
    return null;
  })();

  const send = () => {
    if (submit.isPending) return;
    if (lookup.state !== 'found') {
      setTried(true);
      haptics.warning();
      return;
    }
    submit.mutate(
      {
        orgNr: digits,
        companyName: lookup.company.name,
        // the admin reaches the business through the account: name and e-mail from the profile
        contactPerson: me.displayName,
        email: settings?.email ?? '',
        phone: '',
        categorySlugs: [],
      },
      {
        onSuccess: () => {
          haptics.success();
          toast.success(t.sent, { icon: 'check' });
        },
        onError: () => toast.error(t.failed),
      },
    );
  };

  return (
    <View style={styles.form}>
      <Field label={t.orgNr}>
        <Input
          value={org}
          onChangeText={onOrg}
          placeholder={t.orgNrPh}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={ORG_MAX}
          autoComplete="off"
          autoCorrect={false}
          textContentType="none"
          error={!!error}
          accessibilityLabel={t.orgNr}
        />
        {error ? <ErrorText>{error}</ErrorText> : null}
      </Field>
      {lookup.state === 'looking' ? <Note icon="search" style={styles.mt10}>{t.looking}</Note> : null}
      {lookup.state === 'found' ? <Note icon="check" style={styles.mt10}>{t.found(lookup.company.name, lookup.company.city)}</Note> : null}
      <Button label={t.send} variant="ink" block loading={submit.isPending} onPress={send} style={styles.mt16} />
      <Text style={[text.meta, styles.mt10]}>
        {t.small}
        <Text accessibilityRole="link" onPress={() => openWebsite('bedrifter')} style={styles.link}>
          {t.partner}
        </Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt2: { marginTop: 2 },
  mt10: { marginTop: 10 },
  mt16: { marginTop: 16 },
  hero: { marginTop: 4, marginHorizontal: screenPadding, padding: 20, borderRadius: radius.bdHero, backgroundColor: colors.ink },
  heroIcon: { width: sizes.bdHeroIcon, height: sizes.bdHeroIcon, borderRadius: radius.bdHeroIcon, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { marginTop: 14, marginBottom: 4 },
  status: { flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 16, marginHorizontal: screenPadding, padding: 14, borderRadius: radius.bdStatus },
  statusIcon: { width: sizes.bdStatusIcon, height: sizes.bdStatusIcon, borderRadius: sizes.bdStatusIcon / 2, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  head: { marginTop: 22, marginBottom: 8, paddingHorizontal: screenPadding },
  group: { borderTopWidth: 1, borderTopColor: colors.line2 },
  feature: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 12, paddingHorizontal: screenPadding, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  featureIcon: { width: sizes.bdTile, height: sizes.bdTile, borderRadius: radius.bdTile, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  form: { paddingHorizontal: screenPadding, paddingTop: 20, paddingBottom: 24 },
  link: { color: colors.ink2, textDecorationLine: 'underline' },
});

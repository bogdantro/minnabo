import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { PublicProfile, Review } from '@/domain/types';
import nb from '@/i18n/nb';
import { PoliceCertificateCard } from '@/components/PoliceCertificateCard';
import { completenessSteps } from '@/domain/profileCompleteness';
import { useListingsByIds, usePortfolio, useProfile, useProfilesByIds, useReviews, useVerify } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { monthShort, monthYear } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { useFeatureFlags } from '@/config/featureFlags';
import { toast } from '@/lib/toast';
import { useTrustedContacts } from '@/lib/trustedContacts';
import { ratingText, shortName } from '@/components/oppdrag/Home27';
import { colors, hitSlopFor, radius, screenPadding, shadow, sizes, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import { Avatar, Button, Icon, Screen, SectionHeader, Sheet, SubHeader } from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

/** "+47 934 56 789" → "+47 9•• •• 789" */
function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, '').replace(/^47(?=\d{8}$)/, '');
  return d.length < 4 ? phone : `+47 ${d[0]}•• •• ${d.slice(-3)}`;
}

/** Only reviews others may see count here – a youth review waiting for a moderator (0094) isn't shown yet. */
const visible = (r: Review) => r.approval !== 'PENDING' && r.approval !== 'REJECTED';

type SheetName = 'see' | 'rev' | 'how' | null;

/**
 * Verifisering (design/final-2027/source/Ny-Verifisering.html): who you are according to Vipps, what was checked,
 * your rating and the «Profilen din» checklist. Phone and e-mail that aren't confirmed yet get a «Bekreft» button.
 */
export function VerifiseringssenterScreen() {
  const t = nb.xTrygg.vf;
  const router = useRouter();
  const me = useCurrentUser();
  const { policeCertificate: policeOn } = useFeatureFlags();
  const { data: profile, isLoading, isError, refetch } = useProfile(me.id);
  const reviews = (useReviews(me.id).data ?? []).filter(visible);
  const verify = useVerify();
  const [sheet, setSheet] = useState<SheetName>(null);

  if (!profile) {
    return <FallbackScreen status={isError ? 'error' : isLoading ? 'loading' : 'empty'} onRetry={() => refetch()} title={t.title} />;
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/meg'));
  const v = (k: 'PHONE' | 'EMAIL') => profile.verifications.find((x) => x.kind === k);
  const doVerify = (k: 'PHONE' | 'EMAIL') =>
    verify.mutate(k, {
      onSuccess: () => {
        haptics.success();
        toast.success(t.confirmed, { icon: 'check' });
      },
      onError: () => toast.error(nb.toast.genericError),
    });

  const avg = ratingText(profile);
  const deals = profile.completedTasks ?? 0;
  const close = () => setSheet(null);
  const rows: { key: string; title: string; sub: string; ok: boolean; kind?: 'PHONE' | 'EMAIL' }[] = [
    { key: 'vipps', title: t.vipps, sub: t.vippsSub(profile.displayName), ok: true },
    me.isYouth ? { key: 'age', title: t.ageYouth, sub: t.ageYouthSub, ok: true } : { key: 'age', title: t.age, sub: t.ageSub, ok: true },
    { key: 'phone', title: t.phone, sub: profile.phone ? t.phoneSub(maskPhone(profile.phone)) : t.phoneNone, ok: !!v('PHONE')?.verified, kind: 'PHONE' },
    { key: 'email', title: t.email, sub: t.emailSub, ok: !!v('EMAIL')?.verified, kind: 'EMAIL' },
  ];

  return (
    <Screen scroll spacer="none" header={<SubHeader title={t.title} onBack={back} />}>
      <View style={styles.hero}>
        <View>
          <Avatar initials={profile.initials} uri={profile.avatarUrl} size={sizes.vfAvatar} style={styles.face} />
          <View style={styles.badge} accessible accessibilityLabel={t.verifiedA11y}>
            <Icon name="verified" size={16} color={colors.white} filled={false} />
          </View>
        </View>
        <Text style={[text.vfName, styles.mt12]} {...HEADING_2}>{t.youAre}</Text>
        <Text style={text.meta}>{profile.memberSinceDate ? t.since(monthYear(profile.memberSinceDate)) : t.sinceNoDate}</Text>
        <Button label={t.seeHow} variant="outline" size="sm" block={false} onPress={() => setSheet('see')} style={styles.seeBtn} />
      </View>

      <SectionHeader title={t.checked} />
      <View style={styles.topLine}>
        {rows.map((r) => (
          <View key={r.key} style={styles.row}>
            <View style={[styles.ic, !r.ok && styles.icTodo]}>{r.ok ? <Icon name="check" size={17} color={colors.ok} /> : null}</View>
            <View style={styles.flex}>
              <Text style={text.pvRowTitle}>{r.title}</Text>
              <Text style={[text.rowSub, styles.mt2]}>{r.ok ? r.sub : t.notYet}</Text>
            </View>
            {!r.ok && r.kind ? (
              <Button
                label={t.confirm}
                variant="outline"
                size="sm"
                block={false}
                accessibilityLabel={t.confirmA11y(r.title)}
                loading={verify.isPending && verify.variables === r.kind}
                onPress={() => doVerify(r.kind!)}
              />
            ) : null}
          </View>
        ))}
      </View>

      <SectionHeader title={t.ratings} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={avg ? t.ratingsA11y(avg, t.ratingsLine(reviews.length, deals)) : t.myReviews}
        onPress={() => setSheet('rev')}
        style={({ pressed }) => [styles.rate, pressed && styles.pressed]}
      >
        <Text style={text.vfScore}>{avg ?? '–'}</Text>
        <View style={styles.flex}>
          <Stars value={profile.rating?.average ?? 0} />
          <Text style={[text.vfRateSub, styles.mt4]}>{reviews.length ? t.ratingsLine(reviews.length, deals) : t.noRatings}</Text>
        </View>
        <Icon name="right" size={16} color={colors.ink} />
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => setSheet('how')} hitSlop={hitSlopFor(28)} style={styles.howLink}>
        <Text style={[text.meta, styles.underline]}>{t.how}</Text>
      </Pressable>

      <SectionHeader title={t.build} />
      <Checklist profile={profile} />
      {policeOn ? (
        <View style={[styles.px, styles.mt14]}>
          <PoliceCertificateCard />
        </View>
      ) : null}
      <View style={styles.bottom} />

      <Sheet visible={sheet === 'see'} onClose={close} title={t.seeTitle}>
        <View style={styles.seeCard}>
          <Avatar initials={profile.initials} uri={profile.avatarUrl} size={48} style={styles.face} />
          <View style={styles.flex}>
            <View style={styles.nameRow}>
              <Text style={text.vfSeeName}>{shortName(profile.displayName)}</Text>
              <Icon name="verified" size={15} color={colors.blue} filled={false} />
            </View>
            <Text style={text.meta}>{t.seeMeta(me.place, avg, deals)}</Text>
          </View>
        </View>
        <Text style={[text.meta, styles.mt12]}>{me.isYouth ? t.seeBodyYouth : t.seeBody}</Text>
        <Button
          label={t.seeProfile}
          variant="outline"
          onPress={() => {
            close();
            safePush('/profil');
          }}
          style={styles.mt14}
        />
      </Sheet>

      <ReviewsSheet visible={sheet === 'rev'} onClose={close} reviews={reviews} />

      <Sheet visible={sheet === 'how'} onClose={close} title={t.how}>
        <Text style={[text.meta, styles.howBody]}>{t.howBody}</Text>
        <Text style={[text.meta, styles.mt12]}>
          {t.reportPre}
          <Text
            style={styles.reportLink}
            accessibilityRole="link"
            onPress={() => {
              close();
              safePush('/rapporter');
            }}
          >
            {t.reportLink}
          </Text>
        </Text>
        <Button label={t.gotIt} onPress={close} style={styles.mt16} />
      </Sheet>
    </Screen>
  );
}

/** `.vf-tr` «Profilen din»: Vipps (always done) + the six profile steps; an open step is an empty circle with a link. */
function Checklist({ profile }: { profile: PublicProfile }) {
  const t = nb.xTrygg.vf;
  const { contacts } = useTrustedContacts();
  // the before/after portfolio lives in portfolio_items, not the old photo list on the profile
  const portN = usePortfolio(profile.id).data?.length ?? 0;
  const steps = [
    { id: 'vipps', label: t.vippsStep, done: true, href: '' },
    ...completenessSteps(profile, portN, contacts.length > 0),
  ];
  const done = steps.filter((s) => s.done).length;
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={text.vfCardTitle}>{t.card}</Text>
        <Text style={text.vfCardTitle}>{t.count(done, steps.length)}</Text>
      </View>
      <View style={styles.bar} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: steps.length, now: done }}>
        <View style={[styles.barFill, { width: `${Math.round((done / steps.length) * 100)}%` }]} />
      </View>
      <View style={styles.mt8}>
        {steps.map((s, i) => (
          <View key={s.id} style={[styles.item, i === steps.length - 1 && styles.itemLast]}>
            <View
              style={[styles.check, s.done && styles.checkOn]}
              accessible
              accessibilityLabel={s.done ? t.stepDone : t.stepTodo}
            >
              {s.done ? <Icon name="check" size={12} color={colors.white} /> : null}
            </View>
            <Text style={[text.vfItem, styles.flex]}>{s.label}</Text>
            {!s.done ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`${t.todo[s.id] ?? ''}: ${s.label}`}
                hitSlop={hitSlopFor(28)}
                onPress={() => safePush(s.href)}
                style={styles.todo}
              >
                <Text style={text.vfTodo}>{t.todo[s.id]}</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

function ReviewsSheet({ visible: open, onClose, reviews }: { visible: boolean; onClose: () => void; reviews: Review[] }) {
  const t = nb.xTrygg.vf;
  const people = useProfilesByIds(open ? Array.from(new Set(reviews.map((r) => r.fromProfileId))) : []);
  const listings = useListingsByIds(open ? Array.from(new Set(reviews.map((r) => r.listingId))) : []);
  return (
    <Sheet visible={open} onClose={onClose} title={t.myReviews} scroll heightRatio={0.88}>
      {reviews.length ? (
        reviews.map((r, i) => {
          const who = people[r.fromProfileId];
          const job = listings[r.listingId];
          const stars = '★★★★★'.slice(0, Math.round(r.rating)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(r.rating));
          return (
            <View key={r.id} style={[styles.rev, i < reviews.length - 1 && styles.revLine]}>
              <Text style={text.vfRevHead}>{`${who ? shortName(who.displayName) : '…'} · ${stars}`}</Text>
              <Text style={text.meta}>{[job?.title, monthShort(r.createdAt)].filter(Boolean).join(' · ')}</Text>
              {r.comment ? <Text style={[text.vfRevBody, styles.mt6]}>{r.comment}</Text> : null}
            </View>
          );
        })
      ) : (
        <Text style={text.meta}>{t.reviewsEmpty}</Text>
      )}
    </Sheet>
  );
}

/** Five ink stars (change log §2: stars are ink, not yellow); a star not reached is drawn faint. */
function Stars({ value }: { value: number }) {
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" size={14} color={i <= Math.round(value) ? colors.ink : colors.faint} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  bottom: { height: 40 },
  underline: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.85 },
  seeBtn: { marginTop: 12, alignSelf: 'center' },
  hero: { alignItems: 'center', paddingTop: 4, paddingHorizontal: screenPadding },
  face: { backgroundColor: colors.limeT },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: sizes.vfBadge,
    height: sizes.vfBadge,
    borderRadius: sizes.vfBadge / 2,
    backgroundColor: colors.ok,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.white,
  },
  topLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: screenPadding,
    borderBottomWidth: 1,
    borderBottomColor: colors.line2,
  },
  ic: { width: sizes.vfIcon, height: sizes.vfIcon, borderRadius: sizes.vfIcon / 2, backgroundColor: colors.okT, alignItems: 'center', justifyContent: 'center' },
  icTodo: { backgroundColor: 'transparent', borderWidth: 2, borderColor: colors.ringInput },
  rate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: screenPadding,
    padding: 16,
    borderRadius: radius.vfCard,
    backgroundColor: colors.warm,
  },
  stars: { flexDirection: 'row', gap: 2 },
  howLink: { alignSelf: 'flex-start', marginTop: 10, marginHorizontal: screenPadding, paddingVertical: 6 },
  howBody: { fontSize: 15 },
  reportLink: { color: colors.ink, textDecorationLine: 'underline' },
  card: { marginHorizontal: screenPadding, padding: 16, borderRadius: radius.vfCard, ...shadow.ringIb },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  bar: { height: sizes.vfBar, borderRadius: radius.vfBar, backgroundColor: colors.line, marginTop: 10, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.limeD },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  itemLast: { borderBottomWidth: 0, paddingBottom: 0 },
  check: {
    width: sizes.vfCheck,
    height: sizes.vfCheck,
    borderRadius: sizes.vfCheck / 2,
    borderWidth: 2,
    borderColor: colors.ringInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.ok, borderColor: colors.ok },
  todo: { paddingVertical: 6 },
  seeCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.vfSee, backgroundColor: colors.warm },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rev: { paddingVertical: 12 },
  revLine: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
});

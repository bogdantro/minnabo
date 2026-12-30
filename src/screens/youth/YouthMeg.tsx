import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import type { PublicProfile, Review, ReviewAwaitingCheck } from '@/domain/types';
import {
  useCategoryJobs,
  useGuardianActions,
  useGuardianLinks,
  useListing,
  useMyPendingReviews,
  useProfile,
  useReliability,
  useReviews,
} from '@/api/queries';
import { attestInput } from '@/components/profile/AttestCard';
import { attestPdfHtml } from '@/lib/attestPdf';
import { sharePdf } from '@/lib/pdf';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { signOut } from '@/auth/session';
import { YouthBadge } from '@/components/youth/YouthParts';
import { colors, fonts, meaningIcons, radius, safeTopExtra, screenPadding, text } from '@/theme/theme';
import { Button, ConfirmSheet, ListGroup, ListRow, Note, OptionRow, Pill, Sheet, Spinner } from '@/components/ui';
import { YouthPhoto } from './YouthPhoto';

const t = nb.xUng.meg;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 'i dag', 'i går' or '19. des' – when a review was written. */
export function reviewWhen(iso: string, now: Date): string {
  const d = new Date(iso);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, now)) return nb.xUng.home.today;
  if (same(d, new Date(now.getTime() - DAY_MS))) return 'i går';
  return d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' }).replace(/\.$/, '');
}

const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

export type YouthMegProps = {
  userId: string;
  name: string;
  initials: string;
  age: number;
  place: string;
  profile?: PublicProfile;
  /** all tilbud sent («{n} tilbud») and the waiting ones («{n} venter») – the same rows as Mine tilbud */
  offersSent: number;
  waiting: number;
  activeOffers: number;
  onMyOffers: () => void;
  onIOffer: () => void;
  onLocked: () => void;
};

/**
 * Ung · Meg (design/final-2027/source/Ny-UngProfil.html): the face with the camera, name, age and kommune, the badge,
 * three numbers, «Mitt» (Mine tilbud, Det jeg tilbyr, Vurderinger, Lagrede søk, Utlån, Attest) and «Trygghet»
 * (Foresatt, Sikkerhet, Personvern, Låst til 18), then Logg ut. The name is the screen's header.
 */
export function YouthMeg(p: YouthMegProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState<'reviews' | 'guardian' | null>(null);
  const [confirm, setConfirm] = useState<'unlink' | 'logout' | null>(null);
  const [unlinkId, setUnlinkId] = useState<{ id: string; name: string } | null>(null);
  const [pdf, setPdf] = useState<'idle' | 'busy' | 'ok'>('idle');
  const [leaving, setLeaving] = useState(false);
  const pending = useMyPendingReviews(!!p.userId);
  const links = useGuardianLinks(!!p.userId);
  const { createCode, unlink } = useGuardianActions();
  const reviews = useReviews(p.userId);
  const jobs = useCategoryJobs(p.userId, !!p.userId);
  const reliability = useReliability(p.userId || undefined);

  const done = p.profile?.completedTasks ?? 0;
  const rating = p.profile?.rating?.count ? p.profile.rating.average.toFixed(1).replace('.', ',') : '–';
  const toCheck = pending.data?.length ?? 0;
  const guardians = links.data?.guardians ?? [];

  const makeAttest = async () => {
    if (pdf === 'busy' || !p.profile) return;
    if (!done) {
      toast.info(t.attestNoJobs);
      return;
    }
    setPdf('busy');
    try {
      const html = attestPdfHtml(attestInput(p.profile, reviews.data ?? [], jobs.data ?? [], reliability.data?.showsUp, new Date()));
      await sharePdf(html, nb.attest.filename(p.profile.displayName));
      setPdf('ok');
      toast.success(t.attestReady, { icon: 'check' });
    } catch {
      setPdf('idle');
      toast.error(nb.attest.failed);
    }
  };

  const doUnlink = () => {
    if (!unlinkId) return;
    unlink.mutate(unlinkId.id, {
      onSuccess: () => {
        setConfirm(null);
        setUnlinkId(null);
        toast.success(t.removed, { icon: 'check' });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };

  const logout = async () => {
    setLeaving(true);
    await signOut();
    setLeaving(false);
    setConfirm(null);
    router.replace('/velkommen');
  };

  return (
    <View style={{ paddingTop: insets.top + safeTopExtra }}>
      {/* `.up-h` */}
      <View style={styles.head}>
        <YouthPhoto userId={p.userId} initials={p.initials} uri={p.profile?.avatarUrl} />
        <Text style={styles.name} accessibilityRole="header">
          {p.name}
        </Text>
        <Text style={text.meta}>{t.ageLine(p.age, p.place)}</Text>
        <YouthBadge style={styles.badge} />
      </View>

      {/* `.up-st` */}
      <View style={styles.stats}>
        <Stat value={String(done)} label={t.jobs} onPress={() => router.push('/avtaler')} />
        <Stat value={rating} label={t.rating} onPress={() => setSheet('reviews')} line />
        <Stat value={String(p.offersSent)} label={t.offers} onPress={p.onMyOffers} line />
      </View>

      <Text style={styles.seth}>{t.mine}</Text>
      <ListGroup tone="flat" style={styles.setg}>
        <ListRow tile icon="tag" title={t.myOffers} subtitle={p.waiting ? t.waiting(p.waiting) : t.noneWaiting} onPress={p.onMyOffers} />
        <ListRow tile icon="sparkle" title={t.iOffer} subtitle={p.activeOffers ? t.active(p.activeOffers) : t.noneActive} onPress={p.onIOffer} />
        <ListRow
          tile
          icon="star"
          title={t.reviews}
          subtitle={toCheck ? t.toCheck(toCheck) : t.reviewsCount(p.profile?.rating?.count ?? 0)}
          onPress={() => setSheet('reviews')}
        />
        <ListRow tile icon="bookmark" title={t.savedSearches} onPress={() => router.push('/lagrede')} />
        <ListRow tile icon={meaningIcons.lend} title={t.lend} subtitle={t.lendSub} onPress={() => router.push('/utlan')} />
        <ListRow
          tile
          icon={pdf === 'ok' ? 'check' : 'file'}
          title={t.attest}
          subtitle={pdf === 'busy' ? t.attestBusy : t.attestSub}
          right={pdf === 'busy' ? <Spinner size={16} color={colors.mute} /> : undefined}
          onPress={() => void makeAttest()}
          testID="youth-attest"
        />
      </ListGroup>

      <Text style={styles.seth}>{t.safety}</Text>
      <ListGroup tone="flat" style={styles.setg}>
        <ListRow
          tile
          icon="users"
          title={t.guardian}
          subtitle={guardians.length ? t.guardianSub(guardians.map((g) => g.name).join(', ')) : t.guardianNone}
          onPress={() => setSheet('guardian')}
          testID="youth-guardian-row"
        />
        <ListRow tile icon="shield" title={t.safetyRow} onPress={() => router.push('/sikkerhet')} />
        <ListRow tile icon="lock" title={t.privacy} onPress={() => router.push('/personvern')} />
        <ListRow tile icon="lock" title={t.locked} subtitle={t.lockedSub} onPress={p.onLocked} />
      </ListGroup>

      <ListGroup tone="flat" style={styles.logout}>
        <ListRow tile icon="logout" title={t.logout} chevron={false} onPress={() => setConfirm('logout')} />
      </ListGroup>

      {/* Vurderinger: an information sheet, full height */}
      <Sheet visible={sheet === 'reviews'} onClose={() => setSheet(null)} title={t.reviews} scroll testID="youth-reviews-sheet">
        <Note icon="shield" style={styles.revNote}>
          {t.reviewsNote}
        </Note>
        {(pending.data ?? []).map((r) => (
          <PendingRow key={r.id} review={r} />
        ))}
        {(reviews.data ?? []).map((r) => (
          <ReviewRow key={r.id} review={r} />
        ))}
        {!toCheck && !(reviews.data ?? []).length ? <Text style={styles.noRev}>{t.noReviews}</Text> : null}
      </Sheet>

      {/* Foresatt: information sheet with the ✕ */}
      <Sheet visible={sheet === 'guardian'} onClose={() => setSheet(null)} title={t.guardianTitle} testID="youth-guardian-sheet">
        {links.isLoading ? (
          <View style={styles.loading}>
            <Spinner size={22} color={colors.ink} />
          </View>
        ) : guardians.length ? (
          guardians.map((g) => (
            <View key={g.id}>
              <OptionRow
                title={g.name}
                sub={t.guardianGets}
                leading={
                  <View style={styles.gIni}>
                    <Text style={styles.gIniText} maxFontSizeMultiplier={1.2}>
                      {initialsOf(g.name)}
                    </Text>
                  </View>
                }
                last
              />
              <Button
                label={t.removeLink}
                variant="outline"
                onPress={() => {
                  setSheet(null);
                  setUnlinkId({ id: g.id, name: g.name });
                  setConfirm('unlink');
                }}
                style={styles.mt12}
                testID={`youth-unlink-${g.id}`}
              />
            </View>
          ))
        ) : (
          <>
            <Text style={styles.noFor}>{t.noGuardian}</Text>
            {links.data?.code ? (
              <View style={styles.code} accessible accessibilityLabel={t.codeA11y(links.data.code.code.split('').join(' '))}>
                <Text style={styles.codeText} maxFontSizeMultiplier={1.2}>{`${links.data.code.code.slice(0, 3)} ${links.data.code.code.slice(3)}`}</Text>
              </View>
            ) : null}
            <Button
              label={links.data?.code ? t.newCode : t.makeCode}
              loading={createCode.isPending}
              onPress={() =>
                createCode.mutate(undefined, {
                  onSuccess: () => toast.success(t.codeReady, { icon: 'check' }),
                  onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
                })
              }
              style={styles.mt12}
            />
          </>
        )}
      </Sheet>

      <ConfirmSheet
        visible={confirm === 'unlink'}
        onClose={() => setConfirm(null)}
        title={t.rmTitle}
        body={t.rmBody(unlinkId?.name ?? '')}
        cancelLabel={nb.xUng.cancel}
        confirmLabel={t.rmConfirm}
        confirmVariant="danger"
        loading={unlink.isPending}
        onConfirm={doUnlink}
      />
      <ConfirmSheet
        visible={confirm === 'logout'}
        onClose={() => setConfirm(null)}
        title={t.logoutTitle}
        body={t.logoutBody}
        cancelLabel={nb.xUng.cancel}
        confirmLabel={t.logout}
        loading={leaving}
        onConfirm={() => void logout()}
      />
    </View>
  );
}

/** One of the three numbers; split from its neighbour by a sand line. */
function Stat({ value, label, onPress, line = false }: { value: string; label: string; onPress: () => void; line?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.statA11y(value, label)}
      onPress={onPress}
      style={({ pressed }) => [styles.stat, line && styles.statLine, pressed && styles.pressed]}
    >
      <Text style={styles.statNum} maxFontSizeMultiplier={1.2}>
        {value}
      </Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A review waiting for a moderator: who, which job and when – never the words or stars until it is checked. */
function PendingRow({ review: r }: { review: ReviewAwaitingCheck }) {
  const from = useProfile(r.fromProfileId).data;
  const job = useListing(r.listingId).data;
  const [now] = useState(() => new Date());
  return (
    <View style={styles.rev}>
      <View style={styles.revTop}>
        <Text style={styles.revName} numberOfLines={1}>
          {from?.displayName ?? ''}
        </Text>
        <Pill label={t.checking} tone="warn" />
      </View>
      <Text style={text.meta}>{t.reviewJob(job?.title ?? '', reviewWhen(r.createdAt, now))}</Text>
      <Text style={[styles.revText, styles.mute]}>{t.checkingBody}</Text>
    </View>
  );
}

function ReviewRow({ review: r }: { review: Review }) {
  const from = useProfile(r.fromProfileId).data;
  const job = useListing(r.listingId).data;
  const [now] = useState(() => new Date());
  return (
    <View style={styles.rev}>
      <View style={styles.revTop}>
        <Text style={styles.revName} numberOfLines={1}>
          {from?.displayName ?? ''}
        </Text>
        <Pill label={t.stars(r.rating)} tone="green" />
      </View>
      <Text style={text.meta}>{t.reviewJob(job?.title ?? '', reviewWhen(r.createdAt, now))}</Text>
      {r.comment ? <Text style={styles.revText}>{r.comment}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  mute: { color: colors.mute },
  pressed: { opacity: 0.7 },
  mt12: { marginTop: 12 },
  // `.up-h`
  head: { alignItems: 'center', paddingTop: 8, paddingHorizontal: screenPadding },
  name: { ...text.flowTitle, marginTop: 12, marginBottom: 2, textAlign: 'center' },
  badge: { marginTop: 8, alignSelf: 'center' },
  // `.up-st`
  stats: { flexDirection: 'row', marginTop: 16, marginHorizontal: screenPadding, paddingVertical: 14, borderRadius: radius.card, backgroundColor: colors.warm },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  statLine: { borderLeftWidth: 1, borderLeftColor: colors.sand },
  statNum: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, color: colors.ink },
  statLabel: { marginTop: 5, fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 14, color: colors.ink2 },
  // `.xseth` + `.xsetg`
  seth: { ...text.eyebrow, marginTop: 22, marginHorizontal: screenPadding },
  setg: { marginTop: 8 },
  logout: { marginTop: 22 },
  // sheets
  revNote: { marginBottom: 8 },
  rev: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  revTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  revName: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink },
  revText: { marginTop: 6, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: colors.ink },
  noRev: { ...text.meta, paddingVertical: 12 },
  loading: { height: 120, alignItems: 'center', justifyContent: 'center' },
  gIni: { width: 40, height: 40, borderRadius: radius.rowIcon, backgroundColor: colors.limeT, alignItems: 'center', justifyContent: 'center' },
  gIniText: { fontFamily: fonts.display, fontSize: 14, color: colors.ink2 },
  noFor: { ...text.meta, marginBottom: 12 },
  code: { alignItems: 'center', padding: 14, borderRadius: radius.toast, backgroundColor: colors.warm },
  codeText: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30, letterSpacing: 5.6, color: colors.ink },
});

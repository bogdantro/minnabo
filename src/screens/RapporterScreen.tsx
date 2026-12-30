import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import type { ReportTargetType } from '@/domain/types';
import nb from '@/i18n/nb';
import { useBlockedProfileIds, useListing, useProfile, useProposal, useReviews, useSubmitReport, useToggleBlock } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { pickAndUpload } from '@/lib/uploads';
import { colors, radius, shadow, sizes, text } from '@/theme/theme';
import { Avatar, Button, ErrorText, Icon, IconButton, Input, Note, OptionCard, Radio, Spinner, type IconName } from '@/components/ui';

type Step = 1 | 2 | 3;
const TYPE_ICON: Record<ReportTargetType, IconName> = { USER: 'user', LISTING: 'list', PROPOSAL: 'tag', MESSAGE: 'msg', REVIEW: 'star', COMMENT: 'reply' };
const GENERAL_ORDER: ReportTargetType[] = ['LISTING', 'MESSAGE', 'USER', 'PROPOSAL', 'REVIEW'];
const MAX = 500;
// A general report names no one: the moderator finds the person or thing from the text, so it needs a little.
const MIN_GENERAL = 10;
// the toast sits above the wizard's footer button (`.xtoast` bottom 120 in the board)
const TOAST_BOTTOM = 120;

/**
 * Rapporter (design/final-2027/source/Ny-Rapporter.html) – a three-step wizard: «Hva gjelder det?» →
 * «Hva skjedde?» → «Fortell litt mer», then «Rapport sendt» with «Blokker …».
 * Opened with the thing to report: `?profil=` (a user), `?listing=` (an oppdrag), `?melding=` (+ `profil` = sender),
 * `?kommentar=` (a comment under an oppslag, + `profil` = who wrote it), `?tilbud=` (+ `profil` = sender),
 * `?vurdering=` (a review of me, + `profil` = reviewer). Without any of them it is a general report.
 */
export function RapporterScreen({
  profileId,
  listingId,
  messageId,
  commentId,
  proposalId,
  reviewId,
}: {
  profileId?: string;
  listingId?: string;
  messageId?: string;
  commentId?: string;
  proposalId?: string;
  reviewId?: string;
}) {
  const t = nb.xTrygg.rp;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const { data: listing } = useListing(listingId ?? '');
  const { data: proposal } = useProposal(proposalId);
  const { data: proposalListing } = useListing(proposal?.listingId ?? '');
  // a review can only be reported by the person it is about – it is among my reviews
  const { data: myReviews } = useReviews(reviewId ? me.id : '');
  const review = reviewId ? (myReviews ?? []).find((r) => r.id === reviewId) : undefined;
  const personId = profileId ?? listing?.owner.id ?? proposal?.fromProfileId ?? review?.fromProfileId ?? '';
  const { data: person } = useProfile(personId);
  const { data: blockedIds = [] } = useBlockedProfileIds();
  const report = useSubmitReport();
  const toggleBlock = useToggleBlock();

  const general = !profileId && !listingId && !messageId && !commentId && !proposalId && !reviewId;
  const types: ReportTargetType[] = general
    ? GENERAL_ORDER
    : [
        ...(listingId ? (['LISTING'] as const) : []),
        ...(messageId ? (['MESSAGE'] as const) : []),
        ...(commentId ? (['COMMENT'] as const) : []),
        ...(personId ? (['USER'] as const) : []),
        ...(proposalId ? (['PROPOSAL'] as const) : []),
        ...(reviewId ? (['REVIEW'] as const) : []),
      ];

  const [step, setStep] = useState<Step>(1);
  // with only one thing to report there is nothing to choose, so it is picked already
  const [type, setType] = useState<ReportTargetType | null>(types.length === 1 ? types[0] : null);
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [shot, setShot] = useState<{ path: string } | null>(null);
  const [shotBusy, setShotBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const [blockedNow, setBlockedNow] = useState(false);

  const name = person?.displayName ?? '';
  const verified = !!person?.verifications.some((v) => v.verified);
  const canBlock = !!personId && personId !== me.id && (!blockedIds.includes(personId) || blockedNow);
  const reasonItem = t.reasons.find((r) => r.id === reason);
  const detailsOk = !general || details.trim().length >= MIN_GENERAL;
  const err = step === 1 ? !type : step === 2 ? !reason : !detailsOk;

  const subFor = (k: ReportTargetType): string => {
    if (general) return t.generalSub[k];
    if (k === 'LISTING') return t.whatSub.LISTING(listing?.owner.displayName ?? name, listing?.location.place ?? '');
    if (k === 'MESSAGE') return t.whatSub.MESSAGE(name);
    if (k === 'USER') return t.whatSub.USER(verified);
    if (k === 'PROPOSAL') return t.whatSub.PROPOSAL(proposalListing?.title ?? '');
    if (k === 'REVIEW') return t.whatSub.REVIEW(name);
    return t.whatSub.COMMENT(name);
  };
  // `.rp-ctx` small line: what was said or posted, else the name
  const quoteFor = (k: ReportTargetType): string => {
    if (k === 'LISTING' && listing) return `«${listing.title}»`;
    if (k === 'PROPOSAL' && proposal?.message) return `«${proposal.message}»`;
    if (k === 'REVIEW' && review?.comment) return `«${review.comment}»`;
    return name;
  };
  const targetId = (k: ReportTargetType) =>
    ({ COMMENT: commentId, LISTING: listingId, MESSAGE: messageId, PROPOSAL: proposalId, REVIEW: reviewId, USER: personId })[k] ?? '';

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/sikkerhet'));
  const back = () => {
    if (step === 1) return leave();
    setTried(false);
    setStep((step - 1) as Step);
  };

  const addShot = async () => {
    if (shotBusy || !me.id) return;
    setShotBusy(true);
    try {
      const res = await pickAndUpload({ bucket: 'report-attachments', folder: me.id, source: 'library' });
      if (res) setShot({ path: res.path });
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError));
    } finally {
      setShotBusy(false);
    }
  };

  const next = () => {
    if (err) {
      setTried(true);
      haptics.warning();
      return;
    }
    if (step < 3) {
      setTried(false);
      setStep((step + 1) as Step);
      return;
    }
    if (!type || !reasonItem) return;
    report.mutate(
      { targetType: type, targetId: targetId(type), reason: reasonItem.t, details: details.trim() || undefined, attachmentPath: shot?.path },
      {
        onSuccess: () => {
          haptics.success();
          setDone(true);
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM + insets.bottom }),
      },
    );
  };

  const block = () => {
    if (blockedNow) return;
    toggleBlock.mutate(personId, {
      onSuccess: () => {
        setBlockedNow(true);
        toast.success(t.blocked(name), { icon: 'ban', bottom: TOAST_BOTTOM + insets.bottom });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };

  if (done) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <ScrollView contentContainerStyle={styles.ok}>
          <View style={styles.okCircle}>
            <Icon name="check" size={sizes.rpDoneIcon} color={colors.ink} />
          </View>
          <Text style={[text.flowTitle, styles.okTitle]} accessibilityRole="header">
            {t.doneTitle}
          </Text>
          <Text style={[text.meta, styles.okBody]}>{t.doneBody + (canBlock ? t.doneBlockHint(name) : '')}</Text>
        </ScrollView>
        <View style={[styles.okFoot, { paddingBottom: 34 + insets.bottom / 2 }]}>
          {canBlock ? (
            <Button label={blockedNow ? t.blocked(name) : t.block(name)} variant="outline" disabled={blockedNow} loading={toggleBlock.isPending} onPress={block} />
          ) : null}
          <Button label={t.done} onPress={() => router.replace('/sikkerhet')} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* `.wz-hd` */}
      <View style={styles.head}>
        <IconButton icon={step === 1 ? 'x' : 'left'} variant="flat" accessibilityLabel={step === 1 ? t.close : t.back} onPress={back} />
        <View style={styles.headMid}>
          <Text style={text.wzHeadTitle} accessibilityRole="header" numberOfLines={1}>
            {t.title}
          </Text>
          <Text style={[text.wzHeadStep, styles.mt1]} numberOfLines={1}>
            {t.step(step)}
          </Text>
        </View>
        <View style={styles.headSide} />
      </View>
      <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[1, 2, 3].map((n) => (
          <View key={n} style={[styles.bar, n <= step && styles.barOn]} />
        ))}
      </View>

      <ScrollView style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {step === 1 ? (
          <>
            <Text style={text.flowTitle}>{t.s1Title}</Text>
            <Text style={[text.wzSub, styles.mt6]}>{t.s1Sub}</Text>
            <View style={styles.sec} accessibilityRole="radiogroup">
              {types.map((k) => {
                const on = type === k;
                return (
                  <OptionCard
                    key={k}
                    selected={on}
                    accessibilityLabel={`${t.what[k]}, ${subFor(k)}`}
                    onPress={() => {
                      setType(k);
                      setTried(false);
                    }}
                    style={styles.opt}
                  >
                    <View style={[styles.optIc, on && styles.optIcOn]}>
                      <Icon name={TYPE_ICON[k]} size={20} color={colors.ink} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={text.optTitle}>{t.what[k]}</Text>
                      <Text style={[text.luOptSub, styles.mt2]}>{subFor(k)}</Text>
                    </View>
                    <Radio selected={on} />
                  </OptionCard>
                );
              })}
            </View>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={text.flowTitle}>{t.s2Title}</Text>
            {!general && type ? (
              <View style={styles.ctx}>
                <Avatar initials={person?.initials ?? '?'} uri={person?.avatarUrl} size={40} ring={false} />
                <View style={styles.flex}>
                  <Text style={text.rpCtxTitle}>{subFor(type)}</Text>
                  <Text style={[text.rpCtxSub, styles.mt2]} numberOfLines={2}>
                    {quoteFor(type)}
                  </Text>
                </View>
              </View>
            ) : null}
            <View style={styles.sec} accessibilityRole="radiogroup">
              {t.reasons.map((r) => {
                const on = reason === r.id;
                return (
                  <OptionCard
                    key={r.id}
                    selected={on}
                    accessibilityLabel={r.t}
                    onPress={() => {
                      setReason(r.id);
                      setTried(false);
                    }}
                    style={styles.opt}
                  >
                    <View style={styles.flex}>
                      <Text style={text.optTitle}>{r.t}</Text>
                      <Text style={[text.luOptSub, styles.mt2]}>{r.d}</Text>
                    </View>
                    <Radio selected={on} />
                  </OptionCard>
                );
              })}
            </View>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={text.flowTitle}>{t.s3Title}</Text>
            <Text style={[text.wzSub, styles.mt6]}>{general ? t.s3SubGeneral : t.s3Sub}</Text>
            <View style={styles.sec}>
              <Input
                value={details}
                onChangeText={(v) => setDetails(v.slice(0, MAX))}
                placeholder={general ? t.txtPhGeneral : t.txtPh}
                multiline
                maxLength={MAX}
                error={tried && !detailsOk}
                accessibilityLabel={t.txtLabel}
                style={styles.txt}
              />
              {tried && !detailsOk ? <ErrorText>{t.txtErr}</ErrorText> : null}
              <View style={styles.shotRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ busy: shotBusy }}
                  onPress={() => void addShot()}
                  disabled={!!shot}
                  style={styles.shot}
                >
                  {shotBusy ? <Spinner size={18} color={colors.ink} /> : <Icon name={shot ? 'check' : 'image'} size={20} color={colors.ink} />}
                  <Text style={[text.skTile, styles.flex]} numberOfLines={1}>
                    {shotBusy ? t.shotBusy : shot ? t.shotDone(1) : t.shotAdd}
                  </Text>
                </Pressable>
                {shot ? <IconButton icon="x" variant="flat" accessibilityLabel={t.shotRemove} onPress={() => setShot(null)} /> : null}
              </View>
            </View>
            <View style={styles.sec}>
              <Note icon="shield">{t.sos}</Note>
            </View>
          </>
        ) : null}

        {tried && err && step < 3 ? (
          <View style={styles.err}>
            <ErrorText>{t.pickOne}</ErrorText>
          </View>
        ) : null}
      </ScrollView>

      {/* `.wz-f` */}
      <View style={[styles.foot, { paddingBottom: 34 + insets.bottom / 2 }]}>
        <Button label={step === 3 ? t.send : t.next} onPress={next} loading={report.isPending} style={styles.flex} />
      </View>

      {report.isPending ? (
        <View style={styles.busy} accessibilityRole="progressbar" accessibilityLabel={t.sending}>
          <Text style={text.bodySemi}>{t.sending}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, minWidth: 0 },
  mt1: { marginTop: 1 },
  mt2: { marginTop: 2 },
  mt6: { marginTop: 6 },
  // `.wz-hd`
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 56, paddingHorizontal: 8 },
  headMid: { flex: 1, minWidth: 0, alignItems: 'center' },
  headSide: { width: 48 },
  // `.wz-pg`
  bars: { flexDirection: 'row', gap: 4, paddingHorizontal: 16, paddingBottom: 4 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.line },
  barOn: { backgroundColor: colors.ink },
  // `.wz-b`
  body: { paddingTop: 16, paddingHorizontal: 20, paddingBottom: 28 },
  sec: { marginTop: 24 },
  opt: { marginBottom: 10 },
  optIc: { width: sizes.optIcon, height: sizes.optIcon, borderRadius: radius.rowIcon, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
  optIcOn: { backgroundColor: colors.white },
  ctx: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, padding: 12, borderRadius: radius.note, backgroundColor: colors.line2 },
  txt: { minHeight: 132 },
  shotRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  shot: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: sizes.rpShot,
    paddingHorizontal: 16,
    borderRadius: radius.rpShot,
    backgroundColor: colors.white,
    ...shadow.ringChip,
  },
  err: { marginTop: 6 },
  // `.wz-f`
  foot: { flexDirection: 'row', gap: 8, paddingTop: 12, paddingHorizontal: 16, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line },
  busy: { ...StyleSheet.absoluteFill, backgroundColor: colors.rpBusy, alignItems: 'center', justifyContent: 'center', gap: 14 },
  // `.rp-ok`
  ok: { flexGrow: 1, alignItems: 'center', gap: 10, paddingTop: 60, paddingHorizontal: 24 },
  okCircle: { width: sizes.rpDone, height: sizes.rpDone, borderRadius: sizes.rpDone / 2, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  okTitle: { marginTop: 8, textAlign: 'center' },
  okBody: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
  okFoot: { gap: 8, paddingTop: 16, paddingHorizontal: 16 },
});

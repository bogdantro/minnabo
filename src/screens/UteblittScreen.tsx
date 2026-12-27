import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import {
  useAgreementByProposal,
  useConversation,
  useExplainNoShow,
  useListing,
  useNoShowReport,
  useProfile,
  useProposal,
  useProposalsForListing,
  useReportHelperNoShow,
  useRespondToProposal,
  useTilbudPause,
} from '@/api/queries';
import { formatPrice } from '@/domain/price';
import { OWNER_REASONS, canExplain, hoursLeft } from '@/domain/noShow';
import { isUrgent } from '@/domain/urgent';
import type { NoShowReason, NoShowReport, NoShowStatus, Proposal } from '@/domain/types';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { dayMonth } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, screenPadding, shadow, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import {
  ActionBar,
  Avatar,
  Button,
  Card,
  ErrorText,
  FadeUp,
  Field,
  Icon,
  IconButton,
  Input,
  ListGroup,
  ListRow,
  NoteBox,
  OptionCard,
  PaymentNote,
  Pill,
  Radio,
  ScaleIn,
  Screen,
  SectionHeader,
  Sheet,
  StatusTag,
  SubHeader,
  Toggle,
  type IconName,
} from '@/components/ui';

const t = nb.etter.ub;
const MIN = 10;
const MAX = 600;
const TOAST_BOTTOM = 112;
type OwnerReason = (typeof OWNER_REASONS)[number];

const STATUS_ICON: Record<NoShowStatus, IconName> = { PENDING: 'clock', DISPUTED: 'shield', COUNTED: 'alert', DISMISSED: 'check' };
const reasonTitle = (r: NoShowReason) => nb.rescue.reasons[r].title;
const firstOf = (name?: string) => (name ?? '').split(' ')[0];

/**
 * Uteblitt (design/2027/screens/Uteblitt.dc.html, 0074). Three views on one route:
 * - `proposalId` (/uteblitt/ny?avtale=…): the oppdragsgiver says what happened and calls the avtale off;
 * - a report I sent: «Avtalen er avlyst», the neighbours who can help today and how the case stands;
 * - a report about me: how it counts, and my 48 hours to explain.
 */
export function UteblittScreen({ reportId, proposalId }: { reportId?: string; proposalId?: string }) {
  if (proposalId) return <OwnerForm proposalId={proposalId} />;
  return <ReportView reportId={reportId ?? ''} />;
}

// ------------------------------------------------------------
// The oppdragsgiver: «Hva skjedde?»
// ------------------------------------------------------------
function OwnerForm({ proposalId }: { proposalId: string }) {
  const router = useRouter();
  const { data: proposal, isLoading, isError, refetch } = useProposal(proposalId);
  const { data: agreement } = useAgreementByProposal(proposalId);
  const { data: listing } = useListing(proposal?.listingId ?? '');
  const { data: conv } = useConversation(proposal?.conversationId ?? '');
  const { data: helper } = useProfile(proposal?.fromProfileId ?? '');
  const report = useReportHelperNoShow(proposalId);
  const [reason, setReason] = useState<OwnerReason | null>(null);
  const [reasonErr, setReasonErr] = useState(false);
  const [urgent, setUrgent] = useState(true);
  const [help, setHelp] = useState(false);

  if (!proposal) {
    return <FallbackScreen status={isError ? 'error' : isLoading ? 'loading' : 'empty'} onRetry={() => refetch()} title={t.titleOwner} />;
  }
  const first = firstOf(helper?.displayName);
  // an avtale from a «Tilbyr hjelp» post: nothing to reopen, no haste (0076)
  const offerPost = listing?.type === 'SERVICE_OFFER';
  const sub = [helper?.displayName, listing?.title ?? conv?.listing.title, agreement?.scheduledText ?? proposal.scheduledText].filter(Boolean).join(' · ');

  const confirm = () => {
    if (report.isPending) return;
    if (!reason) {
      setReasonErr(true);
      return;
    }
    report.mutate(
      { reason, makeUrgent: !offerPost && urgent },
      {
        onSuccess: (r) => {
          haptics.success();
          if (r.reportId) router.replace(`/uteblitt/${r.reportId}`);
          else router.replace(`/avtale/${proposalId}`);
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM }),
      },
    );
  };

  return (
    <View style={styles.flex}>
      <Screen
        scroll
        header={
          <SubHeader
            title={t.titleOwner}
            onBack={() => (router.canGoBack() ? router.back() : router.replace(`/avtale/${proposalId}`))}
            right={<IconButton icon="more" variant="ghost" accessibilityLabel={t.help} onPress={() => setHelp(true)} />}
          />
        }
      >
        <FadeUp style={[styles.px, styles.top]}>
          <Text style={text.h1} accessibilityRole="header">
            {t.question}
          </Text>
          {sub ? <Text style={[text.body, styles.muted, styles.mt8]}>{sub}</Text> : null}
        </FadeUp>

        <FadeUp delay={50} style={[styles.px, styles.mt24]}>
          <View style={styles.gap8} accessibilityRole="radiogroup" accessibilityLabel={t.question}>
            {OWNER_REASONS.map((r) => (
              <OptionCard
                key={r}
                selected={reason === r}
                accessibilityLabel={reasonTitle(r)}
                onPress={() => {
                  setReason(r);
                  setReasonErr(false);
                }}
              >
                <View style={styles.optRow}>
                  <Radio selected={reason === r} />
                  <Text style={styles.optTitle}>{reasonTitle(r)}</Text>
                </View>
              </OptionCard>
            ))}
          </View>
          {reasonErr ? (
            <View style={styles.mt12}>
              <ErrorText>{t.pickFirst}</ErrorText>
            </View>
          ) : null}
        </FadeUp>

        <FadeUp delay={100} style={styles.mt32}>
          <SectionHeader title={t.nextTitle} />
          <View style={styles.px}>
            {[t.step1(first), offerPost ? t.step2Offer : t.step2, t.step3(first)].map((s, i, all) => (
              <View key={s} style={[styles.step, i === all.length - 1 && styles.stepLast]}>
                {i < all.length - 1 ? <View style={styles.stepLine} /> : null}
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText}>{i + 1}</Text>
                </View>
                <Text style={styles.stepText}>{s}</Text>
              </View>
            ))}
          </View>
        </FadeUp>

        {offerPost ? null : (
          <FadeUp delay={150} style={[styles.px, styles.mt28]}>
            <ListGroup>
              <ListRow
                icon="zap"
                title={t.urgent}
                subtitle={t.urgentSub}
                right={<Toggle value={urgent} onValueChange={setUrgent} accessibilityLabel={t.urgent} />}
              />
            </ListGroup>
          </FadeUp>
        )}
        <View style={styles.bottom} />
      </Screen>

      <ActionBar>
        <View style={styles.flex}>
          <Button label={t.cancel} size="lg" loading={report.isPending} loadingLabel={t.cancelling} onPress={confirm} />
        </View>
      </ActionBar>

      <HelpSheet visible={help} onClose={() => setHelp(false)} first={first} otherId={proposal.fromProfileId} conversationId={proposal.conversationId} />
    </View>
  );
}

// ------------------------------------------------------------
// A report: mine (sent) or about me
// ------------------------------------------------------------
function ReportView({ reportId }: { reportId: string }) {
  const router = useRouter();
  const me = useCurrentUser();
  const { data: r, isLoading, isError, refetch } = useNoShowReport(reportId);
  const { data: proposal } = useProposal(r?.proposalId ?? '');
  const explain = useExplainNoShow(reportId);
  const [help, setHelp] = useState(false);
  const [rules, setRules] = useState(false);
  const [value, setValue] = useState('');
  const [err, setErr] = useState<string | null>(null);

  if (!r) {
    return <FallbackScreen status={isError ? 'error' : isLoading ? 'loading' : 'empty'} onRetry={() => refetch()} title={t.titleReported} />;
  }
  const otherId = proposal ? (proposal.fromProfileId === me.id ? proposal.toProfileId : proposal.fromProfileId) : '';
  const otherFirst = firstOf(r.iAmReported ? r.reporterName : r.reportedName);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/varsler'));
  const len = value.trim().length;
  const send = () => {
    if (explain.isPending || len === 0) return;
    if (len < MIN) {
      setErr(t.tooShort);
      return;
    }
    explain.mutate(value.trim(), {
      onSuccess: () => {
        haptics.success();
        setValue('');
        toast.success(t.sent, { icon: 'check', bottom: TOAST_BOTTOM });
      },
      onError: (e) => setErr(serverMessage(e, nb.toast.genericError)),
    });
  };

  return (
    <View style={styles.flex}>
      <Screen
        scroll
        header={
          <SubHeader
            title={r.iAmReported ? t.titleReported : t.titleOwner}
            onBack={back}
            right={<IconButton icon="more" variant="ghost" accessibilityLabel={t.help} onPress={() => setHelp(true)} />}
          />
        }
      >
        {r.iAmReported ? (
          <Reported
            report={r}
            conversationId={proposal?.conversationId}
            onRules={() => setRules(true)}
            value={value}
            err={err}
            onChange={(v) => {
              setValue(v.slice(0, MAX));
              setErr(null);
            }}
          />
        ) : (
          <OwnerDone report={r} proposal={proposal} />
        )}
        <View style={styles.bottom} />
      </Screen>

      {r.iAmReported ? (
        <ActionBar>
          <View style={styles.flex}>
            {canExplain(r) ? (
              <Button label={t.send} size="lg" inactive={len === 0} loading={explain.isPending} loadingLabel={t.sending} onPress={send} />
            ) : (
              <Button label={t.toOppdrag} size="lg" onPress={() => safePush('/')} />
            )}
          </View>
        </ActionBar>
      ) : (
        <ActionBar>
          <View style={styles.flex}>
            <Button label={t.seeOppdrag} size="lg" onPress={() => safePush(proposal ? `/oppdrag/${proposal.listingId}` : '/')} />
          </View>
        </ActionBar>
      )}

      <HelpSheet visible={help} onClose={() => setHelp(false)} first={otherFirst} otherId={otherId} conversationId={proposal?.conversationId} />

      <Sheet visible={rules} onClose={() => setRules(false)} title={t.rulesTitle}>
        <View style={styles.rules}>
          {t.rules.map((line, i) => (
            <View key={line} style={styles.rule}>
              <View style={styles.ruleNum}>
                <Text style={styles.ruleNumText}>{i + 1}</Text>
              </View>
              <Text style={styles.ruleText}>{line}</Text>
            </View>
          ))}
        </View>
        <Button label={t.gotIt} onPress={() => setRules(false)} />
      </Sheet>
    </View>
  );
}

/** The one reported: status, the note, my explanation (or the field to write it). */
function Reported({
  report: r,
  conversationId,
  onRules,
  value,
  err,
  onChange,
}: {
  report: NoShowReport;
  conversationId?: string;
  onRules: () => void;
  value: string;
  err: string | null;
  onChange: (v: string) => void;
}) {
  const open = canExplain(r);
  const status: NoShowStatus = r.status === 'PENDING' && !open ? 'COUNTED' : r.status;
  const pause = useTilbudPause(status === 'COUNTED');
  const len = value.trim().length;
  const reporter = firstOf(r.reporterName);
  const note =
    status === 'PENDING'
      ? { tone: 'warn' as const, icon: 'hourglass' as const, text: t.countsIn(hoursLeft(r.countsAt)) }
      : status === 'COUNTED' && pause.data
        ? { tone: 'warn' as const, icon: 'pause' as const, text: t.pauseUntil(dayMonth(pause.data)) }
        : status === 'DISMISSED'
          ? { tone: 'ok' as const, icon: 'check' as const, text: t.closed }
          : null;

  return (
    <>
      <FadeUp style={[styles.px, styles.top]}>
        <Text style={text.h1} accessibilityRole="header">
          {reasonTitle(r.reason)}
        </Text>
        <Text style={[text.body, styles.muted, styles.mt8]}>{[t.reportedBy(reporter), r.listingTitle, dayMonth(r.createdAt)].filter(Boolean).join(' · ')}</Text>
      </FadeUp>

      <FadeUp delay={50} style={[styles.px, styles.mt22]}>
        <ListGroup>
          <ListRow
            icon={STATUS_ICON[status]}
            title={t.status[status]}
            subtitle={t.weight[status]}
            right={<IconButton icon="info" variant="ghost" accessibilityLabel={t.rulesA11y} onPress={onRules} style={styles.infoBtn} />}
          />
        </ListGroup>
      </FadeUp>

      {note ? (
        <FadeUp delay={100} style={[styles.px, styles.mt12]}>
          <NoteBox tone={note.tone} icon={note.icon}>
            {note.text}
          </NoteBox>
        </FadeUp>
      ) : null}

      {r.explanation ? (
        <FadeUp delay={100} style={styles.mt30}>
          <SectionHeader title={t.yourExplanation} />
          <View style={styles.px}>
            <Card pad>
              <Text style={text.body}>{r.explanation}</Text>
            </Card>
          </View>
        </FadeUp>
      ) : null}

      {open ? (
        <FadeUp delay={150} style={[styles.px, styles.mt30]}>
          <Field label={t.explainLabel}>
            <Input
              multiline
              value={value}
              onChangeText={onChange}
              maxLength={MAX}
              placeholder={t.explainPh}
              accessibilityLabel={t.explainLabel}
              error={!!err}
            />
            <View style={styles.fieldFoot}>
              {err ? (
                <View style={styles.flex}>
                  <ErrorText>{err}</ErrorText>
                </View>
              ) : <Text style={[text.hint, styles.flex]}>{t.whoSees(reporter)}</Text>}
              <Text style={text.hint}>{`${len}/${MAX}`}</Text>
            </View>
          </Field>
        </FadeUp>
      ) : null}

      <FadeUp delay={200} style={[styles.px, styles.mt24]}>
        <ListGroup>
          {conversationId ? <ListRow icon="msg" title={t.write(reporter)} onPress={() => safePush(`/chat/${conversationId}`)} /> : null}
          <ListRow icon="info" title={t.wrong} subtitle={t.contact} onPress={() => safePush('/hjelp')} />
        </ListGroup>
      </FadeUp>

    </>
  );
}

/** The oppdragsgiver after reporting: the avtale is off, these neighbours can help today. */
function OwnerDone({ report: r, proposal }: { report: NoShowReport; proposal?: Proposal }) {
  const { data: listing } = useListing(proposal?.listingId ?? '');
  const offers = useProposalsForListing(proposal?.listingId ?? '');
  const reported = firstOf(r.reportedName);
  const others = (offers.data ?? [])
    .filter((p) => p.id !== r.proposalId && (p.status === 'SENT' || p.status === 'REVISION_PENDING'))
    // whoever answered «Kan i dag» first, then the lowest price
    .sort((a, b) => Number(!!b.availableTodayAt) - Number(!!a.availableTodayAt) || a.price.amountMinor - b.price.amountMinor);
  const offerPost = listing?.type === 'SERVICE_OFFER';

  return (
    <>
      <View style={[styles.px, styles.doneHero]}>
        <ScaleIn>
          <View style={[styles.doneIc, shadow.card]}>
            <Icon name="check" size={30} color={colors.ink} />
          </View>
        </ScaleIn>
        <FadeUp delay={100}>
          <Text style={[text.h1, styles.center, styles.mt20]} accessibilityRole="header">
            {t.doneTitle}
          </Text>
        </FadeUp>
        <FadeUp delay={150}>
          <Text style={[text.body, styles.muted, styles.center, styles.mt8]}>{t.doneSub}</Text>
        </FadeUp>
      </View>

      {offerPost ? null : (
        <FadeUp delay={200} style={styles.mt32}>
          <View style={styles.secRow}>
            <SectionHeader title={t.canToday} style={styles.flex} />
            {listing && isUrgent(listing) ? <StatusTag label={t.urgentTag} tone="urgent" style={styles.secTag} /> : null}
          </View>
          <View style={styles.px}>
            {others.length ? (
              <ListGroup>
                {others.map((p) => (
                  <OfferRow key={p.id} proposal={p} />
                ))}
              </ListGroup>
            ) : (
              <Text style={text.meta}>{t.noOffers}</Text>
            )}
            <PaymentNote style={styles.mt14} />
          </View>
        </FadeUp>
      )}

      <FadeUp delay={250} style={[styles.px, styles.mt22]}>
        <ListGroup>
          <ListRow icon="hourglass" title={t.caseLine(reasonTitle(r.reason))} subtitle={r.explanation ? undefined : t.step3(reported)} />
        </ListGroup>
      </FadeUp>

      {r.explanation ? (
        <FadeUp delay={300} style={styles.mt30}>
          <SectionHeader title={t.theirExplanation(reported)} />
          <View style={styles.px}>
            <Card pad>
              <Text style={text.body}>{r.explanation}</Text>
            </Card>
          </View>
        </FadeUp>
      ) : null}
    </>
  );
}

/** `.li` – avatar, name, «ca. 400 kr · kan nå»; «Godta» sits next to the row, never inside it. */
function OfferRow({ proposal }: { proposal: Proposal }) {
  const router = useRouter();
  const { data: who } = useProfile(proposal.fromProfileId);
  const respond = useRespondToProposal(proposal.conversationId);
  const [accepted, setAccepted] = useState(false);
  const today = !!proposal.availableTodayAt;
  const name = who?.displayName ?? '';
  const accept = async () => {
    if (respond.isPending || accepted) return;
    try {
      await respond.mutateAsync({ proposalId: proposal.id, event: 'ACCEPT', actor: 'RECIPIENT' });
      haptics.success();
      setAccepted(true);
      toast.success(t.acceptedToast(firstOf(name)), { icon: 'check', bottom: TOAST_BOTTOM });
      router.push(`/avtale/${proposal.id}`);
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM });
    }
  };
  return (
    <View style={styles.offer}>
      <View style={styles.flex}>
        <ListRow
          leading={<Avatar initials={who?.initials ?? '·'} uri={who?.avatarUrl} seed={proposal.fromProfileId} size={48} verified={!!who?.verifications?.length} />}
          title={name}
          subtitle={t.offerLine(formatPrice(proposal.price), today)}
          chevron={!today}
          accessibilityLabel={t.seeOfferA11y(name)}
          onPress={() => safePush(`/tilbud/${proposal.id}`)}
        />
      </View>
      {today ? (
        <View style={styles.offerBtn}>
          {accepted ? (
            <Pill label={t.accepted} tone="ok" />
          ) : (
            <Button label={t.accept} size="sm" block={false} loading={respond.isPending} onPress={() => void accept()} />
          )}
        </View>
      ) : null}
    </View>
  );
}

function HelpSheet({ visible, onClose, first, otherId, conversationId }: { visible: boolean; onClose: () => void; first: string; otherId: string; conversationId?: string }) {
  const go = (path: string) => {
    onClose();
    safePush(path);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t.help}>
      <ListGroup style={styles.sheetGroup}>
        {conversationId ? <ListRow icon="msg" title={t.write(first)} subtitle={t.writeSub} onPress={() => go(`/chat/${conversationId}`)} /> : null}
        <ListRow icon="info" title={t.contact} subtitle={t.contactSub} onPress={() => go('/hjelp')} />
        <ListRow icon="flag" title={t.report} subtitle={t.reportSub} onPress={() => go(otherId ? `/rapporter?profil=${otherId}` : '/rapporter')} />
      </ListGroup>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  center: { textAlign: 'center' },
  muted: { color: colors.mute },
  top: { paddingTop: 14 },
  gap8: { gap: 8 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt20: { marginTop: 20 },
  mt22: { marginTop: 22 },
  mt24: { marginTop: 24 },
  mt28: { marginTop: 28 },
  mt30: { marginTop: 30 },
  mt32: { marginTop: 32 },
  optRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  optTitle: { ...text.title },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingBottom: 18 },
  stepLast: { paddingBottom: 0 },
  stepLine: { position: 'absolute', left: 14, top: 28, bottom: 0, width: 1, backgroundColor: colors.line },
  stepNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { ...text.tLabel, color: colors.ink },
  stepText: { ...text.body, flex: 1, paddingTop: 3 },
  doneHero: { paddingTop: 20, alignItems: 'center' },
  doneIc: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  secRow: { flexDirection: 'row', alignItems: 'center' },
  secTag: { marginRight: screenPadding },
  offer: { flexDirection: 'row', alignItems: 'center' },
  offerBtn: { paddingRight: 18 },
  infoBtn: { marginRight: -10 },
  fieldFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rules: { gap: 14, marginBottom: 22 },
  rule: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  ruleNum: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  ruleNumText: { ...text.tLabel, color: colors.ink },
  ruleText: { ...text.body, flex: 1 },
  sheetGroup: { borderWidth: 1, borderColor: colors.line, ...shadow.none },
  bottom: { height: 140 },
});

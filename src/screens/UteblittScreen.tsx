import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
  useReportHelperNoShow,
  useTilbudPause,
} from '@/api/queries';
import { OWNER_REASONS, canExplain, hoursLeft } from '@/domain/noShow';
import type { NoShowReason, NoShowReport, NoShowStatus, PublicProfile } from '@/domain/types';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { agreedDate } from '@/lib/deviceCalendar';
import { dayMonth } from '@/lib/datetime';
import { dayWord, hhmm } from '@/lib/dayWord';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, hitSlopFor, radius, screenPadding, sizes, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import { Sec2 } from '@/components/etter/Sec2';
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
  OptionRow,
  ScaleIn,
  Screen,
  Sheet,
  SubHeader,
  Toggle,
  type IconName,
} from '@/components/ui';

const t = nb.xEtter.ub;
const MIN = 10;
const MAX = 600;
const TOAST_BOTTOM = 112;

const REASON_ICON: Record<NoShowReason, IconName> = { NO_SHOW: 'x', NO_REPLY: 'msg', LATE: 'clock', HELPER_CANCELLED: 'alert' };
const STATUS_ICON: Record<NoShowStatus, IconName> = { PENDING: 'clock', DISPUTED: 'shield', COUNTED: 'alert', DISMISSED: 'check' };
const HOW_TONE = {
  danger: { bg: colors.dangerTint, fg: colors.danger },
  warn: { bg: colors.warnTint, fg: colors.warn },
  ok: { bg: colors.okTint, fg: colors.ok },
} as const;
const firstOf = (name?: string) => (name ?? '').split(' ')[0];

/**
 * Noe gikk galt (design/final-2027/source/Ny-Uteblitt.html, 0074 + 0156). Three views on one route:
 * - `proposalId` (/uteblitt/ny?avtale=…): the oppdragsgiver says what happened and calls the avtale off;
 * - a report I sent: «Avtalen er avlyst» and how the case stands (`urgent`: the oppdrag was made a hasteoppdrag);
 * - a report about me: how it counts, and my 48 hours to explain.
 */
export function UteblittScreen({ reportId, proposalId, urgent }: { reportId?: string; proposalId?: string; urgent?: boolean }) {
  if (proposalId) return <OwnerForm proposalId={proposalId} />;
  return <ReportView reportId={reportId ?? ''} urgent={!!urgent} />;
}

/** `.ub-ctx` – who and which job: «Jonas Lie · Måke gangvei · i dag 08:00». */
function Context({ person, personId, title, at }: { person?: PublicProfile | null; personId: string; title: string; at: Date | null }) {
  const when = at ? [dayWord(at), hhmm(at)].join(' ') : '';
  return (
    <View style={styles.ctx}>
      <Avatar initials={person?.initials ?? '·'} uri={person?.avatarUrl} seed={personId} size={44} />
      <View style={styles.flex}>
        <Text style={text.ffName} numberOfLines={1}>
          {person?.displayName ?? ''}
        </Text>
        <Text style={[text.ubCtxSmall, styles.mt2]} numberOfLines={1}>
          {[title, when].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </View>
  );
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
  const [reason, setReason] = useState<NoShowReason | null>(null);
  const [tried, setTried] = useState(false);
  const [urgent, setUrgent] = useState(true);
  const [sheet, setSheet] = useState<'none' | 'help' | 'how'>('none');

  if (!proposal) {
    return <FallbackScreen status={isError ? 'error' : isLoading ? 'loading' : 'empty'} onRetry={() => refetch()} title={t.title} />;
  }
  const first = firstOf(helper?.displayName);
  // an avtale from a «Tilbyr hjelp» post: nothing to reopen, no haste (0076)
  const offerPost = listing?.type === 'SERVICE_OFFER';
  const title = listing?.title ?? conv?.listing.title ?? '';

  const confirm = () => {
    if (report.isPending) return;
    if (!reason) {
      setTried(true);
      return;
    }
    const makeUrgent = !offerPost && urgent;
    report.mutate(
      { reason, makeUrgent },
      {
        onSuccess: (r) => {
          haptics.success();
          if (r.reportId) router.replace(`/uteblitt/${r.reportId}${r.urgent ? '?haste=1' : ''}`);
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
            title={t.title}
            // a deep link has no history: back goes to the avtale (change log: back targets)
            onBack={() => (router.canGoBack() ? router.back() : router.replace(`/avtale/${proposalId}`))}
            right={<IconButton icon="info" variant="flat" accessibilityLabel={t.help} onPress={() => setSheet('help')} />}
          />
        }
      >
        <Context person={helper} personId={proposal.fromProfileId} title={title} at={agreedDate(agreement ?? proposal)} />

        <View style={styles.px}>
          {/* the plain way out, before anything is picked: «Hjelperen kom ikke» is a report, not the ordinary cancel */}
          <View style={styles.only}>
            <Text style={text.meta}>{t.reportNote(first)}</Text>
            <Text style={[text.meta, styles.mt2]}>
              {t.onlyCancelQ}{' '}
              <Text style={text.odLink} accessibilityRole="link" onPress={() => router.replace(`/avtale/${proposalId}?avlys=1`)}>
                {t.onlyCancel}
              </Text>
            </Text>
          </View>
          <Sec2 title={t.question} help={t.pickHelp} heading />
          {/* tall rows (≥ 48 pt): the row is the target, no extra hit area (change log: tap areas) */}
          <View accessibilityRole="radiogroup" accessibilityLabel={t.question}>
            {OWNER_REASONS.map((r, i) => (
              <OptionRow
                key={r}
                icon={REASON_ICON[r]}
                title={t.reasons[r].title}
                sub={t.reasons[r].sub(first)}
                selected={reason === r}
                last={i === OWNER_REASONS.length - 1}
                onPress={() => {
                  haptics.select();
                  setReason(r);
                }}
              />
            ))}
          </View>
          {tried && !reason ? <ErrorText>{t.pickErr}</ErrorText> : null}

          <Sec2 title={t.nextTitle} heading />
          <View style={styles.steps}>
            <Step n={1} title={t.step1(first)} />
            {offerPost ? <Step n={2} title={t.step2Offer} /> : <Step n={2} title={t.step2} sub={t.step2Sub} />}
            <Step n={3} title={t.step3(first)} sub={t.step3Sub} />
          </View>
          <Pressable accessibilityRole="button" onPress={() => setSheet('how')} hitSlop={hitSlopFor(100, 22)} style={styles.howLink}>
            <Text style={text.odLink}>{t.howLink}</Text>
          </Pressable>

          {offerPost ? null : (
            <View style={styles.tg}>
              <View style={styles.flex}>
                <Text style={text.ffName}>{t.urgent}</Text>
                <Text style={[text.ubTgSmall, styles.mt2]}>{t.urgentSub}</Text>
              </View>
              <Toggle value={urgent} onValueChange={setUrgent} accessibilityLabel={t.urgent} />
            </View>
          )}
        </View>
        <View style={styles.end} />
      </Screen>

      <ActionBar>
        <View style={styles.flex}>
          <Button label={t.cancel} variant="danger" loading={report.isPending} loadingLabel={t.cancelling} onPress={confirm} />
        </View>
      </ActionBar>

      <HelpSheet visible={sheet === 'help'} onClose={() => setSheet('none')} first={first} otherId={proposal.fromProfileId} conversationId={proposal.conversationId} />
      <HowSheet visible={sheet === 'how'} onClose={() => setSheet('none')} />
    </View>
  );
}

/** `.ub-steps div` – an ink number, the line and a muted sub-line. */
function Step({ n, title, sub }: { n: number; title: string; sub?: string }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepNum}>
        <Text style={text.ubStepNum}>{n}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={text.ubStep}>{title}</Text>
        {sub ? <Text style={[text.ubCtxSmall, styles.mt2]}>{sub}</Text> : null}
      </View>
    </View>
  );
}

// ------------------------------------------------------------
// A report: mine (sent) or about me
// ------------------------------------------------------------
function ReportView({ reportId, urgent }: { reportId: string; urgent: boolean }) {
  const router = useRouter();
  const me = useCurrentUser();
  const { data: r, isLoading, isError, refetch } = useNoShowReport(reportId);
  const { data: proposal } = useProposal(r?.proposalId ?? '');
  const explain = useExplainNoShow(reportId);
  const [sheet, setSheet] = useState<'none' | 'help' | 'how'>('none');
  const [value, setValue] = useState('');
  const [err, setErr] = useState<string | null>(null);

  if (!r) {
    return <FallbackScreen status={isError ? 'error' : isLoading ? 'loading' : 'empty'} onRetry={() => refetch()} title={t.title} />;
  }
  const otherId = proposal ? (proposal.fromProfileId === me.id ? proposal.toProfileId : proposal.fromProfileId) : '';
  const otherFirst = firstOf(r.iAmReported ? r.reporterName : r.reportedName);
  // the oppdragsgiver's back goes to the avtale, like the form; the helper came from a varsel
  const back = () => (router.canGoBack() ? router.back() : router.replace(r.iAmReported ? '/varsler' : `/avtale/${r.proposalId}`));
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
            title={r.iAmReported ? t.titleReported : t.title}
            onBack={back}
            right={<IconButton icon="info" variant="flat" accessibilityLabel={t.help} onPress={() => setSheet('help')} />}
          />
        }
      >
        {r.iAmReported ? (
          <Reported
            report={r}
            conversationId={proposal?.conversationId}
            onRules={() => setSheet('how')}
            value={value}
            err={err}
            onChange={(v) => {
              setValue(v.slice(0, MAX));
              setErr(null);
            }}
          />
        ) : (
          <OwnerDone report={r} urgent={urgent} />
        )}
        <View style={r.iAmReported ? styles.end : styles.endDone} />
      </Screen>

      {r.iAmReported ? (
        <ActionBar>
          <View style={styles.flex}>
            {canExplain(r) ? (
              <Button label={t.send} inactive={len === 0} loading={explain.isPending} loadingLabel={t.sending} onPress={send} />
            ) : (
              <Button label={t.toOppdrag} onPress={() => safePush('/')} />
            )}
          </View>
        </ActionBar>
      ) : null}

      <HelpSheet visible={sheet === 'help'} onClose={() => setSheet('none')} first={otherFirst} otherId={otherId} conversationId={proposal?.conversationId} />
      <HowSheet visible={sheet === 'how'} onClose={() => setSheet('none')} />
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
    <View style={styles.px}>
      <FadeUp style={styles.top}>
        <Text style={text.flowTitle}>{t.reasons[r.reason].title}</Text>
        <Text style={[text.ffLead, styles.mt6]}>{[t.reportedBy(reporter), r.listingTitle, dayMonth(r.createdAt)].filter(Boolean).join(' · ')}</Text>
      </FadeUp>

      <FadeUp delay={50} style={styles.mt20}>
        <ListGroup>
          <ListRow
            icon={STATUS_ICON[status]}
            title={t.status[status]}
            subtitle={t.weight[status]}
            right={<IconButton icon="info" variant="ghost" accessibilityLabel={t.howTitle} onPress={onRules} style={styles.infoBtn} />}
          />
        </ListGroup>
      </FadeUp>

      {note ? (
        <FadeUp delay={100} style={styles.mt12}>
          <NoteBox tone={note.tone} icon={note.icon}>
            {note.text}
          </NoteBox>
        </FadeUp>
      ) : null}

      {r.explanation ? (
        <FadeUp delay={100}>
          <Sec2 title={t.yourExplanation} />
          <Card pad>
            <Text style={text.body}>{r.explanation}</Text>
          </Card>
        </FadeUp>
      ) : null}

      {open ? (
        <FadeUp delay={150} style={styles.mt24}>
          <Field label={t.explainLabel}>
            <Input multiline value={value} onChangeText={onChange} maxLength={MAX} placeholder={t.explainPh} accessibilityLabel={t.explainLabel} error={!!err} />
            <View style={styles.fieldFoot}>
              {err ? (
                <View style={styles.flex}>
                  <ErrorText>{err}</ErrorText>
                </View>
              ) : (
                <Text style={[text.hint, styles.flex]}>{t.whoSees(reporter)}</Text>
              )}
              <Text style={text.hint}>{`${len}/${MAX}`}</Text>
            </View>
          </Field>
        </FadeUp>
      ) : null}

      <FadeUp delay={200} style={styles.mt24}>
        <ListGroup>
          {conversationId ? <ListRow icon="msg" title={t.write(reporter)} onPress={() => safePush(`/chat/${conversationId}`)} /> : null}
          <ListRow icon="info" title={t.wrong} subtitle={t.contact} onPress={() => safePush('/hjelp')} />
        </ListGroup>
      </FadeUp>
    </View>
  );
}

/** The oppdragsgiver after reporting (`.ub-ok`, `.ub-line`): the avtale is off and how the case stands. */
function OwnerDone({ report: r, urgent }: { report: NoShowReport; urgent: boolean }) {
  const { data: proposal } = useProposal(r.proposalId);
  const { data: agreement } = useAgreementByProposal(r.proposalId);
  const { data: listing } = useListing(proposal?.listingId ?? '');
  const { data: helper } = useProfile(proposal?.fromProfileId ?? '');
  const reported = firstOf(r.reportedName);
  const offerPost = listing?.type === 'SERVICE_OFFER';
  const status: NoShowStatus = r.status === 'PENDING' && hoursLeft(r.countsAt) === 0 ? 'COUNTED' : r.status;
  const stateLine = status === 'PENDING' ? t.waitLine(hoursLeft(r.countsAt), reported) : `${t.status[status]} · ${t.weight[status].toLowerCase()}`;

  return (
    <>
      <Context person={helper} personId={proposal?.fromProfileId ?? ''} title={r.listingTitle} at={agreedDate(agreement ?? proposal)} />
      <View style={styles.ok}>
        <ScaleIn>
          <View style={styles.okIcon}>
            <Icon name="alert" size={36} color={colors.warn} />
          </View>
        </ScaleIn>
        <FadeUp delay={100}>
          <Text style={[text.heroTitle, styles.center, styles.mt16]}>{t.doneTitle}</Text>
        </FadeUp>
        <FadeUp delay={150}>
          <Text style={[text.ffLead, styles.center, styles.mt8]}>{t.doneSub(reported, urgent)}</Text>
        </FadeUp>
      </View>

      <FadeUp delay={200} style={styles.line}>
        <LineRow icon="check" color={colors.ok} label={t.caseLine(t.reasons[r.reason].title)} />
        <LineRow icon={STATUS_ICON[status] === 'clock' ? 'hourglass' : STATUS_ICON[status]} color={colors.warn} label={stateLine} last={offerPost} />
        {offerPost ? null : <LineRow icon="zap" color={colors.ink} label={t.reopened} last />}
      </FadeUp>

      {r.explanation ? (
        <FadeUp delay={250} style={styles.px}>
          <Sec2 title={t.theirExplanation(reported)} />
          <Card pad>
            <Text style={text.body}>{r.explanation}</Text>
          </Card>
        </FadeUp>
      ) : null}

      <FadeUp delay={250} style={styles.okBtns}>
        {proposal && !offerPost ? <Button label={t.seeOffers} onPress={() => safePush(`/tilbud?oppdrag=${proposal.listingId}`)} /> : null}
        {proposal && offerPost ? <Button label={t.seeOppdrag} onPress={() => safePush(`/oppdrag/${proposal.listingId}`)} /> : null}
        {proposal ? <Button label={t.write(reported)} variant="fill" onPress={() => safePush(`/chat/${proposal.conversationId}`)} /> : null}
      </FadeUp>
    </>
  );
}

function LineRow({ icon, color, label, last = false }: { icon: IconName; color: string; label: string; last?: boolean }) {
  return (
    <View style={[styles.lineRow, last && styles.lineRowLast]}>
      <Icon name={icon} size={18} color={color} />
      <Text style={[text.ubLine, styles.flex]}>{label}</Text>
    </View>
  );
}

/** «Få hjelp» – a menu (no ✕): the design's two rows, then the chat and a report. */
function HelpSheet({ visible, onClose, first, otherId, conversationId }: { visible: boolean; onClose: () => void; first: string; otherId: string; conversationId?: string }) {
  const go = (path: string) => {
    onClose();
    safePush(path);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t.help} kind="menu">
      <OptionRow icon="msg" title={t.contact} sub={t.contactSub} onPress={() => go('/hjelp')} />
      <OptionRow icon="shield" title={t.unsafe} sub={t.unsafeSub} onPress={() => go('/sikkerhet')} />
      {conversationId && first ? <OptionRow icon="msg" title={t.write(first)} onPress={() => go(`/chat/${conversationId}`)} /> : null}
      <OptionRow icon="flag" title={t.report} sub={t.reportSub} onPress={() => go(otherId ? `/rapporter?profil=${otherId}` : '/rapporter')} last />
    </Sheet>
  );
}

/** «Slik teller det» – an information sheet, so it has the ✕ (change log: sheets). */
function HowSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={t.howTitle}>
      {t.how.map((row, i) => (
        <View key={row.title} style={[styles.howRow, i === t.how.length - 1 && styles.howRowLast]}>
          <View style={[styles.howIcon, { backgroundColor: HOW_TONE[row.tone].bg }]}>
            <Icon name={row.icon} size={20} color={HOW_TONE[row.tone].fg} />
          </View>
          <View style={styles.flex}>
            <Text style={text.optTitle}>{row.title}</Text>
            <Text style={text.optSub}>{row.sub}</Text>
          </View>
        </View>
      ))}
      <Text style={[text.meta, styles.mt10]}>{t.howNote}</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  center: { textAlign: 'center' },
  top: { paddingTop: 14 },
  mt2: { marginTop: 2 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  mt20: { marginTop: 20 },
  mt24: { marginTop: 24 },
  // `.ub-ctx`
  ctx: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
    marginHorizontal: screenPadding,
    padding: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.ringCard,
  },
  // `.ub-steps`
  steps: { gap: 14, marginTop: 4 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  stepNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  howLink: { alignSelf: 'flex-start', marginTop: 10, paddingVertical: 4 },
  only: { marginTop: 16, padding: 14, borderRadius: radius.m, backgroundColor: colors.warnTint },
  // `.ub-tg`
  tg: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: radius.card,
    backgroundColor: colors.limeTint,
  },
  // `.ub-ok`
  ok: { alignItems: 'center', paddingTop: 24, paddingHorizontal: screenPadding },
  okIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.warnTint, alignItems: 'center', justifyContent: 'center' },
  // `.ub-line`
  line: { marginTop: 20, marginHorizontal: screenPadding, borderRadius: radius.ubLine, borderWidth: 1, borderColor: colors.ringCard, overflow: 'hidden' },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  lineRowLast: { borderBottomWidth: 0 },
  okBtns: { gap: 10, paddingTop: 20, paddingHorizontal: screenPadding },
  infoBtn: { marginRight: -10 },
  fieldFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  // «Slik teller det» rows (`.xopt` without a press)
  howRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  howRowLast: { borderBottomWidth: 0 },
  howIcon: { width: sizes.optIcon, height: sizes.optIcon, borderRadius: radius.rowIcon, alignItems: 'center', justifyContent: 'center' },
  end: { height: 130 },
  endDone: { height: 40 },
});

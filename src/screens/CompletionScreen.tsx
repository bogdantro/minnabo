import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { categoryArtId } from '@/domain/categories';
import { groupThousands } from '@/domain/price';
import { canReportNoShow } from '@/domain/noShow';
import nb from '@/i18n/nb';
import { ThankCardSheet } from '@/components/ThankCards';
import {
  useAddPortfolioItem,
  useAgreementByProposal,
  useCompletion,
  useConfirmCompletion,
  useJobWorkspace,
  useConversation,
  useListing,
  useMyAgreedSum,
  useMyAgreements,
  usePortfolio,
  useProfile,
  useProposal,
  useThankCards,
} from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { agreedDate } from '@/lib/deviceCalendar';
import { dayWord } from '@/lib/dayWord';
import { midLine } from '@/lib/midLine';
import { formatTime } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, radius, screenPadding, shadow, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import {
  ActionBar,
  Avatar,
  Button,
  CategoryArt,
  DrawnCheck,
  ErrorText,
  FadeUp,
  IconButton,
  ListGroup,
  ListRow,
  OptionRow,
  PaymentNote,
  Pill,
  Screen,
  Sheet,
  SubHeader,
} from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

const t = nb.xEtter.ff;
// the action bar sits over the bottom of the page: toasts go above it
const TOAST_BOTTOM = 112;
/** «Avtalt sum»: whole kroner, six digits at most (`.ff-sum`, same rule as set_my_agreed_sum in 0155). */
const SUM_PATTERN = /^\d{1,6}$/;

/** Bekreft jobben (design/final-2027/source/Ny-Fullforing.html). */
export function CompletionScreen({ proposalId }: { proposalId: string }) {
  const router = useRouter();
  const me = useCurrentUser();
  const { data: proposal, isLoading, isError, refetch } = useProposal(proposalId);
  const { data: agreement } = useAgreementByProposal(proposalId);
  const { data: listing } = useListing(proposal?.listingId ?? '');
  // a closed oppdrag may no longer load: the chat keeps its title
  const { data: conv } = useConversation(proposal?.conversationId ?? '');
  const otherId = proposal ? (proposal.fromProfileId === me.id ? proposal.toProfileId : proposal.fromProfileId) : '';
  const { data: other } = useProfile(otherId);
  const { data: confirmations } = useCompletion(proposalId);
  const { data: storedSum } = useMyAgreedSum(proposalId);
  const { data: ws } = useJobWorkspace(proposalId);
  const agenda = useMyAgreements();
  const thanks = useThankCards(otherId);
  const confirm = useConfirmCompletion(proposalId);
  const addPortfolio = useAddPortfolioItem();
  const [inPortfolio, setInPortfolio] = useState(false);
  const { data: myPortfolio } = usePortfolio(me.id);
  const [sheet, setSheet] = useState<'none' | 'issue' | 'more' | 'card'>('none');
  // null until the person types: until then the field shows the saved sum or the agreed price
  const [typed, setTyped] = useState<string | null>(null);
  const close = () => setSheet('none');

  if (!proposal) {
    return <FallbackScreen status={isError ? 'error' : isLoading ? 'loading' : 'empty'} onRetry={() => refetch()} title={t.title} />;
  }

  const list = confirmations ?? [];
  const mine = list.find((c) => c.byProfileId === me.id);
  const theirs = list.find((c) => c.byProfileId === otherId);
  const done = !!mine && !!theirs;
  const helper = proposal.fromProfileId === me.id;
  const first = (other?.displayName ?? '').split(' ')[0];
  const jobTitle = listing?.title ?? conv?.listing.title ?? '';
  const at = agreedDate(agreement ?? proposal);
  const when = at ? dayWord(at) : midLine(agreement?.scheduledText ?? proposal.scheduledText);
  const sub = [jobTitle, first ? (helper ? t.atOther(first) : t.withOther(first)) : '', when].filter(Boolean).join(' · ');
  const price = agreement?.price ?? proposal.price;
  const priceKr = price.amountMinor > 0 ? String(Math.round(price.amountMinor / 100)) : '';
  const sum = typed ?? (storedSum != null ? String(Math.round(storedSum / 100)) : priceKr);
  const sumBad = sum !== '' && !SUM_PATTERN.test(sum);
  const myRating = agenda.data?.find((a) => a.proposalId === proposalId)?.myRating;
  const photos = ws?.photos ?? [];
  const thanksSent = (thanks.data ?? []).some((c) => c.proposalId === proposalId && c.fromProfileId === me.id);
  // takkekort is not one of the things a youth account can do (rule 5)
  const canThank = done && !me.isYouth && !!otherId;

  // «Noe gikk galt» – the oppdragsgiver only, inside the no-show window (0074)
  const finished = listing?.status === 'COMPLETED' || listing?.status === 'REVIEWED';
  const canNoShow = canReportNoShow(proposal, agreement, me.id, done || finished);

  // the helper can put the job's photos in the portfolio with one tap
  const afterPhoto = [...photos].reverse().find((p) => p.phase === 'AFTER');
  const beforePhoto = photos.find((p) => p.phase === 'BEFORE');
  const canPortfolio = done && helper && !!afterPhoto && !!listing;
  // read from the real portfolio too, so coming back to this screen never adds the same photos twice
  const savedInPortfolio = inPortfolio || (!!afterPhoto && !!myPortfolio?.some((p) => p.afterUrl === afterPhoto.url));
  const toPortfolio = () => {
    if (!afterPhoto || !listing || addPortfolio.isPending || savedInPortfolio) return;
    addPortfolio.mutate(
      {
        beforePath: beforePhoto?.url,
        afterPath: afterPhoto.url,
        title: listing.title,
        place: listing.location.place || listing.location.municipality,
        categorySlug: listing.category.slug,
      },
      {
        onSuccess: () => {
          setInPortfolio(true);
          toast.success(t.pfToast, { icon: 'image', bottom: TOAST_BOTTOM });
        },
        onError: () => toast.error(nb.toast.genericError, { bottom: TOAST_BOTTOM }),
      },
    );
  };

  const doConfirm = () => {
    if (!me.id || confirm.isPending || mine || sumBad) return;
    confirm.mutate(
      // the typed sum only feeds «Avtalt sum i år» (0155); an empty field clears it
      { byProfileId: me.id, agreedSumMinor: sum === '' ? null : Number(sum) * 100 },
      {
        onSuccess: (next) => {
          haptics.success();
          if (next.length < 2) toast.success(t.confirmedToast(first), { icon: 'check', bottom: TOAST_BOTTOM });
        },
        onError: () => toast.error(nb.toast.genericError, { bottom: TOAST_BOTTOM }),
      },
    );
  };

  const go = (path: string) => {
    close();
    safePush(path);
  };
  const toChat = () => go(`/chat/${proposal.conversationId}`);
  // the design opens «Noe gikk galt» straight away; when that isn't open (the helper, or before the job day)
  // the older sheet with the chat and a report is shown instead
  const notRight = () => (canNoShow ? go(`/uteblitt/ny?avtale=${proposalId}`) : setSheet('issue'));
  // «Pågår» → Jobbdag → Bekreft jobben → Gi vurdering is one job (change log round 14)
  const back = () => (router.canGoBack() ? router.back() : router.replace(`/jobbdag/${proposalId}`));
  const savedKr = mine ? (storedSum != null ? Math.round(storedSum / 100) : null) : sum ? Number(sum) : null;

  return (
    <View style={styles.flex}>
      <Screen
        scroll
        header={<SubHeader title={t.title} onBack={back} right={<IconButton icon="more" variant="flat" accessibilityLabel={t.more} onPress={() => setSheet('more')} />} />}
      >
        {done ? (
          <View>
            <View style={styles.ok}>
              <DrawnCheck size={84} bg={colors.lime} tickColor={colors.ink} ring={shadow.none} tickSize={40} />
              <FadeUp delay={100}>
                <Text style={[text.flowTitle, styles.center, styles.mt18]} {...HEADING_2}>{t.doneTitle}</Text>
              </FadeUp>
              <FadeUp delay={150}>
                <Text style={[text.ffLead, styles.center, styles.mt8]}>
                  {helper && savedKr != null ? `${t.doneSub} ${t.sumSaved(`${groupThousands(savedKr)} kr`)}` : t.doneSub}
                </Text>
              </FadeUp>
            </View>
            <FadeUp delay={200} style={styles.next}>
              {myRating == null ? <Button label={t.review(first)} icon="star" onPress={() => safePush(`/vurder/${proposalId}`)} /> : null}
              {canThank ? (
                <Button label={thanksSent ? t.thanksSent : t.thanks} icon="heart" variant="outline" disabled={thanksSent} onPress={() => setSheet('card')} />
              ) : null}
              {canPortfolio ? (
                <Button
                  label={addPortfolio.isPending ? t.pfBusy : savedInPortfolio ? t.pfDone : t.pfAdd}
                  icon={savedInPortfolio ? 'check' : 'image'}
                  variant="outline"
                  disabled={savedInPortfolio}
                  onPress={toPortfolio}
                />
              ) : null}
              <Button label={t.toAgreements} variant="fill" onPress={() => router.replace(me.isYouth ? '/ung' : '/avtaler')} />
            </FadeUp>
          </View>
        ) : (
          <View>
            <FadeUp style={styles.hd}>
              <CategoryArt
                category={categoryArtId(listing?.category.slug ?? 'annet')}
                uri={listing?.images[0]?.url}
                width={88}
                height={88}
                radius={radius.ffPhoto}
                iconSize={36}
                style={styles.photo}
              />
              <Text style={[text.flowTitle, styles.center, styles.mt16]} {...HEADING_2}>{t.question}</Text>
              {sub ? <Text style={[text.ffLead, styles.center, styles.mt6]}>{sub}</Text> : null}
            </FadeUp>

            {/* both sides */}
            <FadeUp delay={50} style={styles.pp}>
              <Party
                name={t.you}
                initials={me.initials}
                uri={me.avatarUrl}
                me
                status={mine ? t.confirmedAt(formatTime(mine.confirmedAt)) : t.waitingYou}
                ok={!!mine}
              />
              <Party
                name={first}
                initials={other?.initials ?? '·'}
                uri={other?.avatarUrl}
                seed={otherId}
                status={theirs ? t.confirmedAt(formatTime(theirs.confirmedAt)) : t.waitingOther(first)}
                ok={!!theirs}
              />
            </FadeUp>

            {/* «Avtalt sum» is only for my own overview: it feeds «Avtalt sum i år», never a payment (rule 4) */}
            <FadeUp delay={100} style={styles.sumCard}>
              <View style={styles.sumRow}>
                <View style={styles.flex1}>
                  <Text style={text.ffName}>{t.sumTitle}</Text>
                  <Text style={[text.ffSumSmall, styles.mt2]}>{t.sumSub}</Text>
                </View>
                <View style={[styles.sumBox, sumBad && styles.sumBoxErr]}>
                  <TextInput
                    value={sum}
                    onChangeText={(v) => setTyped(v.trim())}
                    editable={!mine}
                    inputMode="numeric"
                    keyboardType="number-pad"
                    maxLength={7}
                    accessibilityLabel={t.sumA11y}
                    style={[text.ffSumInput, styles.sumInput]}
                    testID="agreed-sum"
                  />
                  <Text style={[text.meta, styles.kr]}>{t.kr}</Text>
                </View>
              </View>
              {sumBad ? <ErrorText>{t.sumErr}</ErrorText> : null}
            </FadeUp>

            <View style={styles.issue}>
              <Button label={t.issue} icon="alert" variant="outline" onPress={notRight} />
            </View>
          </View>
        )}

        <PaymentNote divider />
        <View style={done ? styles.endDone : styles.end} />
      </Screen>

      {done ? null : (
        <ActionBar>
          <View style={styles.flex}>
            {mine ? (
              <Button label={t.waitFor(first)} icon="hourglass" variant="fill" disabled onPress={() => undefined} />
            ) : (
              <Button label={t.confirm} loading={confirm.isPending} loadingLabel={t.confirming} onPress={doConfirm} />
            )}
          </View>
        </ActionBar>
      )}

      {/* «Flere valg»: the design's two rows first, then the older ones */}
      <Sheet visible={sheet === 'more'} onClose={close} kind="menu">
        <OptionRow icon="msg" title={t.chat(first)} onPress={toChat} />
        {!done ? <OptionRow icon="alert" title={t.notRight} sub={t.notRightSub} onPress={notRight} /> : null}
        <OptionRow icon="file" title={t.seeAgreement} onPress={() => go(`/avtale/${proposalId}`)} />
        {/* «Før og etter» and the job-day record live on Jobbdagen */}
        <OptionRow
          icon="image"
          title={t.photos}
          sub={photos.length ? t.photosSub(photos.length) : undefined}
          onPress={() => go(`/jobbdag/${proposalId}`)}
          last
        />
      </Sheet>

      <Sheet visible={sheet === 'issue'} onClose={close} title={t.issue} subtitle={t.issueSub}>
        <ListGroup style={styles.sheetGroup}>
          <ListRow icon="msg" title={t.chat(first)} subtitle={t.chatSub} onPress={toChat} />
          <ListRow icon="flag" title={t.report} subtitle={t.reportSub} onPress={() => go(`/rapporter?profil=${otherId}`)} />
        </ListGroup>
        <Text style={[text.cap, styles.issueNote]}>{t.issueNote}</Text>
      </Sheet>

      {canThank ? (
        <ThankCardSheet
          visible={sheet === 'card'}
          onClose={close}
          proposalId={proposalId}
          toProfileId={otherId}
          first={first}
          fromFirst={me.displayName.split(' ')[0] ?? ''}
          onSent={() => {
            close();
            toast.success(t.sentToast, { icon: 'check', bottom: TOAST_BOTTOM });
          }}
        />
      ) : null}
    </View>
  );
}

/** `.ff-pp > div` – avatar, name and a status pill. */
function Party({ name, initials, uri, seed, me, status, ok }: { name: string; initials: string; uri?: string | null; seed?: string; me?: boolean; status: string; ok: boolean }) {
  return (
    <View style={styles.party} accessible accessibilityLabel={t.partyA11y(name, status)}>
      <Avatar initials={initials} uri={uri} seed={seed} me={me} size={48} />
      <Text style={[text.ffName, styles.center]} numberOfLines={1}>
        {name}
      </Text>
      <Pill label={status} tone={ok ? 'green' : 'warn'} icon={ok ? 'check' : undefined} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flex1: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  mt2: { marginTop: 2 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  // `.ff-hd`
  hd: { paddingTop: 4, paddingHorizontal: screenPadding, alignItems: 'center' },
  photo: { marginTop: 6 },
  // `.ff-pp`
  pp: { flexDirection: 'row', gap: 10, marginTop: 22, marginHorizontal: screenPadding },
  party: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.ringCard,
  },
  // `.ff-sum`
  sumCard: {
    marginTop: 16,
    marginHorizontal: screenPadding,
    padding: 16,
    borderRadius: radius.card,
    backgroundColor: colors.warm,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  sumRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sumBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: radius.input,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.ringInput,
  },
  sumBoxErr: { borderColor: colors.danger },
  // «kr» sits on the number's baseline (`.in` align-items: baseline)
  kr: { marginTop: 5 },
  sumInput: { width: 70, minWidth: 0, textAlign: 'right', padding: 0 },
  issue: { paddingTop: 16, paddingHorizontal: screenPadding },
  // `.ff-ok`
  ok: { alignItems: 'center', paddingTop: 30, paddingHorizontal: screenPadding },
  // `.ff-next`
  next: { gap: 10, marginTop: 24, marginHorizontal: screenPadding },
  sheetGroup: { borderWidth: 1, borderColor: colors.line, ...shadow.none },
  issueNote: { marginTop: 14, marginHorizontal: 2 },
  end: { height: 130 },
  endDone: { height: 40 },
});

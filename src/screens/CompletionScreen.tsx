import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatPrice } from '@/domain/price';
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
  useMyAgreements,
  usePortfolio,
  useProfile,
  useProposal,
  useThankCards,
} from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { formatTime } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, screenPadding, shadow, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import {
  ActionBar,
  Avatar,
  Button,
  DrawnCheck,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  PaymentNote,
  ScaleIn,
  Screen,
  Sheet,
  StatusTag,
  SubHeader,
} from '@/components/ui';

const t = nb.etter.ff;
// the action bar sits over the bottom of the page: toasts go above it
const TOAST_BOTTOM = 112;

/** Bekreft fullført jobb (design/2027/screens/Fullforing.dc.html). */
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
  const { data: ws } = useJobWorkspace(proposalId);
  const agenda = useMyAgreements();
  const thanks = useThankCards(otherId);
  const confirm = useConfirmCompletion(proposalId);
  const addPortfolio = useAddPortfolioItem();
  const [inPortfolio, setInPortfolio] = useState(false);
  const { data: myPortfolio } = usePortfolio(me.id);
  const [sheet, setSheet] = useState<'none' | 'issue' | 'more' | 'sum' | 'thanks'>('none');
  const close = () => setSheet('none');

  if (!proposal) {
    return <FallbackScreen status={isError ? 'error' : isLoading ? 'loading' : 'empty'} onRetry={() => refetch()} title={t.navConfirm} />;
  }

  const list = confirmations ?? [];
  const mine = list.find((c) => c.byProfileId === me.id);
  const theirs = list.find((c) => c.byProfileId === otherId);
  const done = !!mine && !!theirs;
  const helper = proposal.fromProfileId === me.id;
  const first = (other?.displayName ?? '').split(' ')[0];
  const jobTitle = listing?.title ?? conv?.listing.title ?? '';
  const when = agreement?.scheduledText ?? proposal.scheduledText;
  const sub = [jobTitle, first ? (helper ? t.atOther(first) : t.withOther(first)) : '', when].filter(Boolean).join(' · ');
  const price = agreement?.price ?? proposal.price;
  const sumValue = price.amountMinor > 0 ? formatPrice(price) : '';
  const myRating = agenda.data?.find((a) => a.proposalId === proposalId)?.myRating;
  const photos = ws?.photos ?? [];
  const thanksSent = (thanks.data ?? []).some((c) => c.proposalId === proposalId && c.fromProfileId === me.id);
  // takkekort is not one of the things a youth account can do (rule 5)
  const canThank = done && !me.isYouth && !!otherId;

  // «Hjelperen kom ikke» – the oppdragsgiver only, inside the no-show window (0074)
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
    if (!me.id || confirm.isPending || mine) return;
    confirm.mutate(me.id, {
      onSuccess: (next) => {
        haptics.success();
        if (next.length < 2) toast.success(t.confirmedToast(first), { icon: 'check', bottom: TOAST_BOTTOM });
      },
      onError: () => toast.error(nb.toast.genericError, { bottom: TOAST_BOTTOM }),
    });
  };

  const go = (path: string) => {
    close();
    safePush(path);
  };
  const toChat = () => go(`/chat/${proposal.conversationId}`);
  const toAgreement = () => go(`/avtale/${proposalId}`);

  return (
    <View style={styles.flex}>
      <Screen
        scroll
        header={
          <SubHeader
            title={done ? t.navDone : t.navConfirm}
            onBack={() => (router.canGoBack() ? router.back() : router.replace(`/avtale/${proposalId}`))}
            right={<IconButton icon="more" variant="ghost" accessibilityLabel={t.more} onPress={() => setSheet('more')} />}
          />
        }
      >
        {done ? (
          <View style={[styles.px, styles.doneHero]}>
            <DrawnCheck size={80} bg={colors.lime} tickColor={colors.ink} ring={shadow.none} tickSize={44} />
            <FadeUp delay={100}>
              <Text style={[text.h1, styles.center, styles.mt22]} accessibilityRole="header">
                {t.doneTitle}
              </Text>
            </FadeUp>
            <FadeUp delay={150}>
              <Text style={[text.body, styles.muted, styles.center, styles.mt8]}>{t.doneSub}</Text>
            </FadeUp>
          </View>
        ) : (
          <FadeUp style={[styles.px, styles.hero]}>
            <Text style={text.h1} accessibilityRole="header">
              {t.question}
            </Text>
            {sub ? <Text style={[text.body, styles.muted, styles.mt8]}>{sub}</Text> : null}
          </FadeUp>
        )}

        {/* both sides */}
        <FadeUp delay={50} style={[styles.px, styles.mt26]}>
          <ListGroup>
            <View style={styles.duo}>
                <Party
                  name={t.you}
                  initials={me.initials}
                  uri={me.avatarUrl}
                  me
                  ok={!!mine}
                  status={mine ? t.confirmed : t.waitingYou}
                  tone={mine ? 'ok' : 'warn'}
                />
                <View style={styles.link} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <View style={[styles.linkLine, done && styles.linkLineOk]} />
                  <View style={[styles.linkDot, done && styles.linkDotOk]}>
                    <Icon name="check" size={14} color={done ? colors.lime : colors.mute} />
                  </View>
                </View>
                <Party
                  name={first}
                  initials={other?.initials ?? '·'}
                  uri={other?.avatarUrl}
                  seed={otherId}
                  ok={!!theirs}
                  status={theirs ? t.confirmedAt(formatTime(theirs.confirmedAt)) : t.waiting}
                  tone={theirs ? 'ok' : 'plain'}
                />
            </View>
            <ListRow
              icon="tag"
              title={t.sumTitle}
              subtitle={t.sumSub}
              value={sumValue || undefined}
              accessibilityLabel={t.sumAria(sumValue)}
              onPress={() => setSheet('sum')}
            />
          </ListGroup>
        </FadeUp>

        {done ? (
          <FadeUp delay={200} style={[styles.px, styles.mt12]}>
            <ListGroup>
              {canThank ? (
                <ListRow
                  icon="heart"
                  title={thanksSent ? t.thanksSent : t.thanks}
                  subtitle={thanksSent ? t.thanksSentSub(first) : t.thanksSub}
                  onPress={() => (thanksSent ? toast.info(t.alreadySent, { bottom: TOAST_BOTTOM }) : setSheet('thanks'))}
                />
              ) : null}
              {canPortfolio ? (
                <ListRow
                  icon="image"
                  title={addPortfolio.isPending ? t.pfBusy : savedInPortfolio ? t.pfDone : t.pfAdd}
                  subtitle={t.pfSub}
                  chevron={false}
                  right={<Icon name={savedInPortfolio ? 'check' : 'right'} size={18} color={colors.soft} />}
                  onPress={toPortfolio}
                />
              ) : null}
              <ListRow icon="file" title={t.seeAgreement} onPress={toAgreement} />
            </ListGroup>
          </FadeUp>
        ) : null}

        <PaymentNote style={[styles.px, styles.mt22]} />

        {!done ? (
          <View style={styles.issueWrap}>
            <Button label={t.issue} variant="ghost" block={false} onPress={() => setSheet('issue')} />
          </View>
        ) : null}
        <View style={styles.bottom} />
      </Screen>

      <ActionBar>
        <View style={styles.flex}>
          {done ? (
            myRating == null ? (
              <Button label={t.giveReview} size="lg" onPress={() => router.replace(`/vurder/${proposalId}`)} />
            ) : (
              <Button label={t.toAgreements} size="lg" onPress={() => router.replace(me.isYouth ? '/ung' : '/avtaler')} />
            )
          ) : mine ? (
            <Button label={t.waitFor(first)} icon="hourglass" variant="fill" size="lg" disabled onPress={() => undefined} />
          ) : (
            <Button label={t.confirm} size="lg" loading={confirm.isPending} loadingLabel={t.confirming} onPress={doConfirm} />
          )}
        </View>
      </ActionBar>

      {/* «Avtalt sum» is the agreed price: it is what «Avtalt sum i år» adds up (my_agreed_sum), never a payment */}
      <Sheet visible={sheet === 'sum'} onClose={close} title={t.sumTitle}>
        <View style={styles.gap8}>
          <Text style={text.label}>{t.sumLabel}</Text>
          <Text style={text.display34}>{sumValue || t.sumNone}</Text>
          <Text style={text.hint}>{t.sumHint}</Text>
        </View>
        {helper ? <Button label={t.sumYear} style={styles.mt22} onPress={() => go('/avtalt-sum')} /> : null}
      </Sheet>

      <Sheet visible={sheet === 'issue'} onClose={close} title={t.issue} subtitle={t.issueSub}>
        <ListGroup style={styles.sheetGroup}>
          <ListRow icon="msg" title={t.chat(first)} subtitle={t.chatSub} onPress={toChat} />
          {canNoShow ? <ListRow icon="clock" title={t.noShow(first)} subtitle={t.noShowSub} onPress={() => go(`/uteblitt/ny?avtale=${proposalId}`)} /> : null}
          <ListRow icon="flag" title={t.report} subtitle={t.reportSub} onPress={() => go(`/rapporter?profil=${otherId}`)} />
        </ListGroup>
        <Text style={[text.cap, styles.issueNote]}>{t.issueNote}</Text>
      </Sheet>

      <Sheet visible={sheet === 'more'} onClose={close}>
        <ListGroup style={styles.sheetGroup}>
          <ListRow icon="file" title={t.seeAgreement} onPress={toAgreement} />
          {/* «Før og etter» and the job-day record live on Jobbdagen */}
          <ListRow icon="image" title={t.photos} subtitle={photos.length ? t.photosSub(photos.length) : undefined} onPress={() => go(`/jobbdag/${proposalId}`)} />
          <ListRow icon="msg" title={t.chat(first)} onPress={toChat} />
          {!done ? <ListRow icon="alert" title={t.issue} onPress={() => setSheet('issue')} /> : null}
        </ListGroup>
      </Sheet>

      {canThank ? (
        <ThankCardSheet
          visible={sheet === 'thanks'}
          onClose={close}
          proposalId={proposalId}
          toProfileId={otherId}
          first={first}
          onSent={() => {
            close();
            toast.success(t.sentToast, { icon: 'check', bottom: TOAST_BOTTOM });
          }}
        />
      ) : null}

    </View>
  );
}

function Party({
  name,
  initials,
  uri,
  seed,
  me,
  ok,
  status,
  tone,
}: {
  name: string;
  initials: string;
  uri?: string | null;
  seed?: string;
  me?: boolean;
  ok: boolean;
  status: string;
  tone: 'ok' | 'warn' | 'plain';
}) {
  return (
    <View style={styles.node} accessible accessibilityLabel={`${name}: ${status}`}>
      <View>
        <Avatar initials={initials} uri={uri} seed={seed} me={me} size={64} />
        <ScaleIn key={ok ? 'ok' : 'wait'} style={[styles.mark, ok && styles.markOk]}>
          <Icon name={ok ? 'check' : 'hourglass'} size={11} color={ok ? colors.lime : colors.mute} />
        </ScaleIn>
      </View>
      <View style={styles.nodeText}>
        <Text style={styles.nodeName} numberOfLines={1}>
          {name}
        </Text>
        <StatusTag label={status} tone={tone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  px: { paddingHorizontal: screenPadding },
  center: { textAlign: 'center' },
  muted: { color: colors.mute },
  gap8: { gap: 8 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mt22: { marginTop: 22 },
  mt26: { marginTop: 26 },
  hero: { paddingTop: 14 },
  doneHero: { paddingTop: 20, alignItems: 'center' },
  duo: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: 22, paddingHorizontal: 12, paddingBottom: 20 },
  node: { flex: 1, minWidth: 0, alignItems: 'center', gap: 10 },
  nodeText: { alignItems: 'center', gap: 6, alignSelf: 'stretch' },
  nodeName: { ...text.title, textAlign: 'center' },
  mark: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.white,
    backgroundColor: colors.fill2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markOk: { backgroundColor: colors.ink },
  link: { width: 56, height: 64, alignItems: 'center', justifyContent: 'center' },
  linkLine: { position: 'absolute', left: -26, right: -26, top: 32, height: 1, backgroundColor: colors.line },
  linkLineOk: { backgroundColor: colors.ink },
  linkDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkDotOk: { backgroundColor: colors.ink, borderColor: colors.ink },
  issueWrap: { alignItems: 'center', marginTop: 18 },
  sheetGroup: { borderWidth: 1, borderColor: colors.line, ...shadow.none },
  issueNote: { marginTop: 14, marginHorizontal: 2 },
  bottom: { height: 140 },
});

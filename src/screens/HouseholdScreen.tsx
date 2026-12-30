/**
 * Husstand (design/final-2027/source/Ny-Husstand.html, variant Ny-Husstand-Sammen = together; data from 0101 + 0105):
 * two adults in one home see each other's oppdrag and avtaler.
 * Alone: hero, members (me + «Ledig plass»), the invitation code card once a code is made, «Lag invitasjonskode» /
 * «Jeg har en kode». Together: hero «Du og Emma», members, Alle / Mine / «Emma sine» avtaler, the partner's oppdrag,
 * «Gå ut av husstanden». The code is typed in a sheet. Youth: locked (the backend refuses too).
 */
import { useState, type ReactNode } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import nb from '@/i18n/nb';
import { useHousehold, useHouseholdActions, useProfile } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { cleanCode, filterWho, HOUSEHOLD_CODE_LEN, whoOf, type HouseholdAgreement, type WhoFilter } from '@/domain/household';
import { categoryArtId } from '@/domain/categories';
import type { Household, HouseholdWho } from '@/domain/types';
import { dayMonth } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, radius, screenPadding, shadow, sizes, text } from '@/theme/theme';
import {
  Avatar,
  Button,
  ConfirmSheet,
  EmptyState,
  ErrorState,
  ErrorText,
  FadeUp,
  Icon,
  Input,
  RowGroupSkeleton,
  Screen,
  Sheet,
  Skeleton,
  SubHeader,
  Tabs,
} from '@/components/ui';
import { LrRow, RowDivider, StatusDot } from '@/components/meg/MegRows';

const t = nb.xMeg.house;
/** `.hs-row .dt small` – the weekday in caps. */
const WD = ['SØN', 'MAN', 'TIR', 'ONS', 'TOR', 'FRE', 'LØR'];
/** Up to this many hours left the code card counts hours (design: «gjelder i 48 timer»); longer, it counts days. */
const HOURS_UNTIL = 48;
const HOUR = 60 * 60 * 1000;
/** Toasts sit low: the page has no sticky footer (design `bottom: 30px`). */
const TOAST_BOTTOM = 30;

type Together = Household & { partner: { id: string; name: string } };

const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export function HouseholdScreen() {
  const router = useRouter();
  const me = useCurrentUser();
  const { data, isLoading, isError, refetch, isRefetching } = useHousehold(!me.isYouth);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/meg'));

  return (
    <Screen scroll header={<SubHeader title={t.title} onBack={back} />}>
      {me.isYouth ? (
        <View style={styles.statePad}>
          <EmptyState icon="lock" title={t.youthTitle} body={t.youthBody} actionLabel={t.back} onAction={back} />
        </View>
      ) : isLoading ? (
        <View style={styles.skel} accessibilityLabel={t.loading} accessibilityRole="progressbar">
          <Skeleton height={92} radius={radius.xl} />
          <Skeleton width="30%" height={13} style={styles.mt8} />
          <RowGroupSkeleton count={2} />
        </View>
      ) : isError || !data ? (
        <View style={styles.statePad}>
          <ErrorState title={t.errorTitle} body={t.errorBody} onRetry={() => void refetch()} retrying={isRefetching} />
        </View>
      ) : data.partner ? (
        <TogetherView data={data as Together} />
      ) : (
        <Alone data={data} refetch={() => refetch().then((r) => r.data)} />
      )}
      <View style={styles.bottom} />
    </Screen>
  );
}

// ------------------------------------------------------------
// Shared parts: the hero card and the member rows
// ------------------------------------------------------------

/** `.hs-hero` – warm with a lime icon tile alone; lime tint with a white tile together. */
function Hero({ title, sub, together = false }: { title: string; sub: string; together?: boolean }) {
  return (
    <FadeUp style={[styles.hero, together && styles.heroTogether]}>
      <View style={[styles.heroIcon, together && styles.heroIconTogether]}>
        <Icon name={together ? 'users' : 'home'} size={26} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={text.hsHeroTitle}>{title}</Text>
        <Text style={[text.hsHeroSub, styles.mt3]}>{sub}</Text>
      </View>
    </FadeUp>
  );
}

/** `.hs-m` – a 48 pt avatar, the name, one quiet line. */
function MemberRow({ title, sub, avatar, onPress }: { title: string; sub: string; avatar: ReactNode; onPress?: () => void }) {
  const body = (
    <>
      {avatar}
      <View style={styles.flex}>
        <Text style={styles.memberName} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.memberSub, styles.mt2]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.member} accessible accessibilityLabel={`${title}, ${sub}`}>
        {body}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${title}, ${sub}`} onPress={onPress} style={({ pressed }) => [styles.member, pressed && styles.pressed]}>
      {body}
    </Pressable>
  );
}

function Members({ partner, since, waiting }: { partner?: { id: string; name: string }; since?: string; waiting?: boolean }) {
  const me = useCurrentUser();
  const { data: p } = useProfile(partner?.id ?? '');
  return (
    <>
      <Text style={[text.xaGh, styles.gh]}>{t.members}</Text>
      <MemberRow title={me.displayName} sub={t.you} avatar={<Avatar initials={me.initials} uri={me.avatarUrl} me size={sizes.hsAvatar} />} />
      {partner ? (
        <MemberRow
          title={partner.name}
          sub={since ? t.memberSince(dayMonth(since)) : t.together(partner.name.split(' ')[0])}
          avatar={<Avatar initials={initialsOf(partner.name)} uri={p?.avatarUrl} seed={partner.id} size={sizes.hsAvatar} />}
          onPress={() => safePush(`/profil/${partner.id}`)}
        />
      ) : (
        <MemberRow
          title={t.freeSlot}
          sub={waiting ? t.waitingSub : t.freeSlotSub}
          avatar={
            <View style={styles.emptyAv}>
              <Icon name="plus" size={20} color={colors.mute} />
            </View>
          }
        />
      )}
    </>
  );
}

// ------------------------------------------------------------
// Alone: make a code, or type the one you got
// ------------------------------------------------------------
function Alone({ data, refetch }: { data: Household; refetch: () => Promise<Household | undefined> }) {
  const { invite, join, leave } = useHouseholdActions();
  const [joinOpen, setJoinOpen] = useState(false);
  const [code, setCode] = useState('');
  const [codeBad, setCodeBad] = useState(false);

  const makeCode = (again = false) =>
    invite.mutate(undefined, {
      onSuccess: () => {
        haptics.success();
        toast.success(again ? t.newCodeToast : t.codeReady, { bottom: TOAST_BOTTOM });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM }),
    });
  const takeBack = () =>
    leave.mutate(undefined, {
      onSuccess: () => {
        haptics.select();
        toast.success(t.takenBack, { bottom: TOAST_BOTTOM });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM }),
    });
  const openJoin = () => {
    setCode('');
    setCodeBad(false);
    setJoinOpen(true);
  };
  const doJoin = () => {
    if (code.length < HOUSEHOLD_CODE_LEN || join.isPending) return;
    join.mutate(code, {
      onSuccess: () => {
        haptics.success();
        setJoinOpen(false);
        // the join answer has no name; the fresh household does
        void refetch().then((d) => toast.success(t.joined((d?.partner?.name ?? '').split(' ')[0]), { bottom: TOAST_BOTTOM }));
      },
      onError: () => {
        haptics.warning();
        setCodeBad(true);
      },
    });
  };

  const c = data.code;
  return (
    <>
      <Hero title={t.heroTitle} sub={t.heroLead} />
      <Members waiting={!!c} />

      {c ? <CodeCard code={c.code} expiresAt={c.expiresAt} onNewCode={() => makeCode(true)} onTakeBack={takeBack} busy={invite.isPending || leave.isPending} /> : null}

      <View style={styles.btns}>
        {c ? null : <Button label={t.makeCode} loading={invite.isPending} onPress={() => makeCode()} />}
        <Button label={t.haveCode} variant="outline" onPress={openJoin} />
      </View>
      <Text style={[text.meta, styles.foot]}>{t.footNote}</Text>

      <Sheet visible={joinOpen} onClose={() => !join.isPending && setJoinOpen(false)} title={t.joinTitle}>
        <Text style={[text.meta, styles.mb16]}>{t.joinSub}</Text>
        <Input
          value={code}
          onChangeText={(v) => {
            setCode(cleanCode(v));
            setCodeBad(false);
          }}
          onSubmitEditing={doJoin}
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          maxLength={HOUSEHOLD_CODE_LEN}
          placeholder={t.codePh}
          accessibilityLabel={t.codeField}
          error={codeBad}
          style={styles.codeInput}
        />
        {codeBad ? <ErrorText>{t.codeErr}</ErrorText> : null}
        <Button label={t.join} disabled={code.length < HOUSEHOLD_CODE_LEN} loading={join.isPending} onPress={doJoin} style={styles.mt16} />
      </Sheet>
    </>
  );
}

/** «gjelder i 48 timer» while it is two days or less, then whole days. */
function validFor(expiresAt: string, now = Date.now()): string {
  const hours = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / HOUR));
  return hours <= HOURS_UNTIL ? t.codeLabel(hours) : t.codeLabelDays(Math.round(hours / 24));
}

/** `.xcard` – «Invitasjonskode · gjelder i …», the six letters, Kopier / Del koden, «Lag ny kode» / «Trekk tilbake». */
function CodeCard({ code, expiresAt, onNewCode, onTakeBack, busy }: { code: string; expiresAt: string; onNewCode: () => void; onTakeBack: () => void; busy: boolean }) {
  const share = () => void Share.share({ message: nb.household.shareText(code) }).catch(() => undefined);
  const copy = async () => {
    await Clipboard.setStringAsync(code);
    haptics.select();
    toast.success(t.copied, { bottom: TOAST_BOTTOM });
  };
  return (
    <FadeUp delay={60} style={styles.codeCard}>
      <Text style={[text.meta, styles.center]}>{validFor(expiresAt)}</Text>
      <View style={styles.cells} accessible accessibilityLabel={t.codeA11y(code)}>
        {code.split('').map((ch, i) => (
          <View key={i} style={styles.cell}>
            <Text style={text.hsCode} selectable>
              {ch}
            </Text>
          </View>
        ))}
      </View>
      <Text style={[text.meta, styles.center, styles.codeHelp]}>{t.codeHelp}</Text>
      <View style={styles.codeBtns}>
        <Button label={t.copy} icon="copy" variant="fill" size="sm" onPress={() => void copy()} style={styles.flex} />
        <Button label={t.share} icon="share" size="sm" onPress={share} style={styles.flex} />
      </View>
      <View style={styles.links}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onNewCode} hitSlop={8} style={styles.textLink}>
          <Text style={styles.textLinkLabel}>{t.newCode}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onTakeBack} hitSlop={8} style={styles.textLink}>
          <Text style={[styles.textLinkLabel, styles.danger]}>{t.takeBack}</Text>
        </Pressable>
      </View>
    </FadeUp>
  );
}

// ------------------------------------------------------------
// Together
// ------------------------------------------------------------

/** `.hs-who` – me on lime tint, the partner on blue tint, both on sand. */
const WHO_BG: Record<HouseholdWho, string> = { me: colors.limeTint, partner: colors.blueT, both: colors.sand };

function dateTile(a: HouseholdAgreement): { day: string; date: string } {
  if (!a.scheduledAt) return { day: t.later, date: '' };
  const d = new Date(a.scheduledAt);
  return { day: WD[d.getDay()], date: String(d.getDate()) };
}

function TogetherView({ data }: { data: Together }) {
  const { leave } = useHouseholdActions();
  const [leaving, setLeaving] = useState(false);
  const [who, setWho] = useState<WhoFilter>('all');
  const partner = data.partner;
  const first = partner.name.split(' ')[0];
  // the next ones first; the ones without a fixed time last
  const sorted = [...data.agreements].sort((a, b) => (a.scheduledAt ?? '9').localeCompare(b.scheduledAt ?? '9'));
  const shown = filterWho(sorted, who);

  const doLeave = () =>
    leave.mutate(undefined, {
      onSuccess: () => {
        haptics.warning();
        setLeaving(false);
        toast.success(t.left, { bottom: TOAST_BOTTOM });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: TOAST_BOTTOM }),
    });

  return (
    <>
      <Hero together title={t.together(first)} sub={data.since ? t.since(dayMonth(data.since)) : t.togetherLead} />
      <Members partner={partner} since={data.since} />

      <View style={styles.mt18}>
        <Tabs
          value={who}
          onChange={setWho}
          tabs={[
            { value: 'all', label: t.all },
            { value: 'me', label: t.mine },
            { value: 'partner', label: t.theirs(first) },
          ]}
        />
      </View>
      {shown.length ? (
        shown.map((a) => {
          const w = whoOf(a);
          const { day, date } = dateTile(a);
          const whoName = w === 'me' ? t.you : w === 'both' ? t.both : first;
          const meta = t.whoMeta(whoName, a.with);
          const when = a.scheduledAt ? `${day} ${date}` : (a.scheduledText ?? day);
          return (
            <Pressable
              key={a.proposalId}
              accessibilityRole="link"
              accessibilityLabel={`${a.title}, ${when}, ${meta}`}
              // the partner's own avtale isn't mine to open; Mine avtaler shows what I can see
              onPress={() => safePush(w === 'partner' ? '/avtaler' : `/avtale/${a.proposalId}`)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={styles.dateTile}>
                <Text style={text.hsDay}>{day}</Text>
                {date ? <Text style={[text.hsDate, styles.mt3]}>{date}</Text> : null}
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle} numberOfLines={2}>
                  {a.title}
                </Text>
                <View style={[styles.who, { backgroundColor: WHO_BG[w] }]}>
                  <Text style={text.hsWho} numberOfLines={1}>
                    {meta}
                  </Text>
                </View>
              </View>
              <Icon name="chevron-right" size={16} color={colors.mute} />
            </Pressable>
          );
        })
      ) : (
        <Text style={[text.meta, styles.none]}>{t.noneHere}</Text>
      )}

      {/* not in the board, kept from 0101: what the partner has out now, read-only */}
      {data.listings.length ? (
        <>
          <Text style={[text.xaGh, styles.gh, styles.mt18]}>{t.theirListings(first)}</Text>
          {data.listings.map((l) => (
            <View key={l.id}>
              <LrRow
                title={l.title}
                sub={dayMonth(l.createdAt)}
                status={<StatusDot color={colors.lime} label={nb.household.listingStatus[l.status] ?? l.status} />}
                photoUri={l.imageUrl}
                icon={categoryArtId(l.categorySlug ?? 'annet')}
                accessibilityLabel={`${l.title}, ${nb.household.listingStatus[l.status] ?? ''}`}
                onPress={() => safePush(`/oppdrag/${l.id}`)}
              />
              <RowDivider />
            </View>
          ))}
          <Text style={[text.meta, styles.readOnly]}>{t.readOnly(first)}</Text>
        </>
      ) : null}

      <View style={styles.leaveWrap}>
        <Button label={t.leave} variant="dline" onPress={() => setLeaving(true)} />
      </View>

      <ConfirmSheet
        visible={leaving}
        onClose={() => !leave.isPending && setLeaving(false)}
        title={t.leaveQ}
        body={t.leaveBody(first)}
        cancelLabel={t.cancel}
        confirmLabel={t.leaveOk}
        confirmVariant="danger"
        loading={leave.isPending}
        onConfirm={doLeave}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  mt2: { marginTop: 2 },
  mt3: { marginTop: 3 },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mb16: { marginBottom: 16 },
  bottom: { height: 40 },
  statePad: { paddingTop: 72 },
  skel: { gap: 14, paddingTop: 8, paddingHorizontal: screenPadding },
  pressed: { backgroundColor: colors.fill },
  danger: { color: colors.danger },
  // `.hs-hero` – margin 8 20 0, padding 20, radius 24, gap 14
  hero: { marginTop: 8, marginHorizontal: screenPadding, padding: 20, borderRadius: radius.xl, backgroundColor: colors.warm, flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroTogether: { backgroundColor: colors.limeTint },
  heroIcon: { width: sizes.hsHeroIcon, height: sizes.hsHeroIcon, borderRadius: radius.hsHeroIcon, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  heroIconTogether: { backgroundColor: colors.white },
  // `.xgh` margin 22 20 4
  gh: { marginTop: 22, marginBottom: 4, marginHorizontal: screenPadding },
  // `.hs-m` – padding 12 20, gap 12
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: screenPadding },
  memberName: { ...text.rpLinkTitle, fontSize: 15.5, lineHeight: 18.6 },
  memberSub: { ...text.meta, fontSize: 13, lineHeight: 16.9 },
  emptyAv: { width: sizes.hsAvatar, height: sizes.hsAvatar, borderRadius: radius.pill, backgroundColor: colors.white, boxShadow: `inset 0 0 0 1.5px ${colors.ringInput}`, alignItems: 'center', justifyContent: 'center' },
  // `.xcard` margin 12 20 0, padding 18, centred
  codeCard: { marginTop: 12, marginHorizontal: screenPadding, padding: 18, borderRadius: radius.card, backgroundColor: colors.white, ...shadow.card },
  cells: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 6, marginBottom: 4 },
  // the design width, shrinking on a narrow screen so six boxes never run past the card (300 pt check, round 4)
  cell: { flexBasis: sizes.hsCodeW, flexShrink: 1, maxWidth: sizes.hsCodeW, minWidth: 0, minHeight: sizes.hsCodeH, borderRadius: radius.tile, backgroundColor: colors.warm, ...shadow.ringWarm, alignItems: 'center', justifyContent: 'center' },
  codeHelp: { marginTop: 8, marginBottom: 14 },
  codeBtns: { flexDirection: 'row', gap: 8 },
  links: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 16, marginTop: 12 },
  // `.hs-tl` – underlined 14 px text button
  textLink: { minHeight: sizes.buttonSm, justifyContent: 'center', paddingHorizontal: 4 },
  textLinkLabel: { ...text.rpLinkTitle, fontSize: 14, lineHeight: 16.8, textDecorationLine: 'underline' },
  // padding 16 20 0, gap 8
  btns: { paddingTop: 16, paddingHorizontal: screenPadding, gap: 8 },
  foot: { marginTop: 16, marginHorizontal: screenPadding },
  codeInput: { ...text.hsCodeInput, textAlign: 'center' },
  // `.hs-row` – padding 12 20, gap 12
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: screenPadding },
  dateTile: { width: sizes.hsDateW, height: sizes.hsDateH, borderRadius: radius.tile, backgroundColor: colors.warm, ...shadow.ringWarm, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { ...text.rpLinkTitle, lineHeight: 18.75 },
  who: { alignSelf: 'flex-start', marginTop: 5, minHeight: 22, paddingHorizontal: 9, borderRadius: radius.pill, justifyContent: 'center', maxWidth: '100%' },
  none: { textAlign: 'center', paddingVertical: 28, paddingHorizontal: screenPadding },
  readOnly: { marginTop: 10, marginHorizontal: screenPadding },
  leaveWrap: { padding: 20 },
});

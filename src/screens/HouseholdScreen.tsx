/**
 * Husstand (design/2027/screens/Husstand.dc.html, data from 0101 + 0105): two adults in one home see each
 * other's oppdrag and avtaler. Three states – not connected (members + «Lag invitasjonskode» / «Jeg har en kode»),
 * a code made (the code on ink, share, copy, new code, take back) and together («Hvem kommer når», the partner's
 * oppdrag, members, leave). The ⓘ sheet explains it; the code is typed in a sheet. Youth: locked.
 */
import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import nb from '@/i18n/nb';
import { useHousehold, useHouseholdActions } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { filterWho, HOUSEHOLD_CODE_LEN, whoOf, type HouseholdAgreement, type WhoFilter } from '@/domain/household';
import { categoryArtId } from '@/domain/categories';
import type { Household } from '@/domain/types';
import { dayMonth } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, radius, screenPadding, sizes, text } from '@/theme/theme';
import {
  Avatar,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListingRow,
  ListRow,
  PaymentNote,
  Screen,
  SectionHeader,
  Segmented,
  Sheet,
  Skeleton,
  StatusTag,
  SubHeader,
  TextLink,
} from '@/components/ui';
import { CodeInput, CodeTiles } from '@/components/household/CodeCells';

const t = nb.meg27.house;
/** «Hvem kommer når» shows the next three; «Se alle» opens Mine avtaler. */
const WHEN_MAX = 3;
const WD = ['Søn', 'Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør'];

type Together = Household & { partner: { id: string; name: string } };

export function HouseholdScreen() {
  const router = useRouter();
  const me = useCurrentUser();
  const { data, isLoading, isError, refetch, isRefetching } = useHousehold(!me.isYouth);
  const [info, setInfo] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen
      scroll
      header={<SubHeader title={t.title} onBack={back} right={<IconButton icon="info" variant="ghost" accessibilityLabel={t.info} onPress={() => setInfo(true)} />} />}
    >
      {me.isYouth ? (
        <View style={styles.statePad}>
          <EmptyState icon="lock" title={t.youthTitle} body={t.youthBody}>
            <Button label={t.back} variant="white" size="sm" block={false} onPress={back} style={styles.centerBtn} />
          </EmptyState>
        </View>
      ) : isLoading ? (
        <View style={[styles.px, styles.skel]} accessibilityLabel={t.loading} accessibilityRole="progressbar">
          <Skeleton width="70%" height={36} />
          <Skeleton width="85%" height={18} />
          <Skeleton height={128} radius={radius.l} style={styles.mt18} />
          <Skeleton height={sizes.button} radius={radius.pill} />
        </View>
      ) : isError || !data ? (
        <View style={styles.statePad}>
          <ErrorState title={t.errorTitle} body={t.errorBody} onRetry={() => void refetch()} retrying={isRefetching} />
        </View>
      ) : data.partner ? (
        <TogetherView data={data as Together} />
      ) : (
        <NotYet data={data} refetch={() => refetch().then((r) => r.data)} />
      )}
      <View style={styles.bottom} />

      <Sheet visible={info} onClose={() => setInfo(false)} title={t.howTitle}>
        <View style={styles.how}>
          {t.how.map((line, i) => (
            <View key={line} style={styles.step}>
              <View style={styles.num}>
                <Text style={styles.numText}>{i + 1}</Text>
              </View>
              <Text style={[text.body, styles.flex]}>{line}</Text>
            </View>
          ))}
        </View>
        <Text style={[text.tSmall, styles.mt20]}>{t.howNote}</Text>
        <Button label={t.gotIt} variant="ink" style={styles.mt20} onPress={() => setInfo(false)} />
      </Sheet>
    </Screen>
  );
}

/** `.r` – me («Deg»), the partner, or the empty / invited slot. */
function MeRow() {
  const me = useCurrentUser();
  return <ListRow title={me.displayName} subtitle={t.you} leading={<Avatar initials={me.initials} uri={me.avatarUrl} me size={40} />} />;
}

function SlotRow({ icon, title, sub }: { icon: 'plus' | 'hourglass'; title: string; sub: string }) {
  return (
    <ListRow
      title={title}
      subtitle={sub}
      leading={
        <View style={styles.slot}>
          <Icon name={icon} size={18} color={colors.mute} />
        </View>
      }
    />
  );
}

function Hero({ title, lead, partner }: { title: string; lead: string; partner?: { id: string; name: string } }) {
  const me = useCurrentUser();
  return (
    <FadeUp style={[styles.px, styles.pt14]}>
      {partner ? (
        <View style={styles.stack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Avatar initials={me.initials} uri={me.avatarUrl} me size={48} ring />
          <Avatar initials={partner.name.split(' ').map((w) => w[0]).join('').slice(0, 2)} seed={partner.id} size={48} ring style={styles.stackNext} />
        </View>
      ) : null}
      <Text style={text.h1} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[text.body, styles.lead]}>{lead}</Text>
    </FadeUp>
  );
}

// ------------------------------------------------------------
// Not in a household yet: make a code, or type the one you got
// ------------------------------------------------------------
function NotYet({ data, refetch }: { data: Household; refetch: () => Promise<Household | undefined> }) {
  const { invite, join, leave } = useHouseholdActions();
  const [joinOpen, setJoinOpen] = useState(false);
  const [code, setCode] = useState('');

  const makeCode = (again = false) =>
    invite.mutate(undefined, {
      onSuccess: () => {
        haptics.success();
        if (again) toast.success(t.newCodeToast, { icon: 'refresh' });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  const takeBack = (quiet = false) =>
    leave.mutate(undefined, {
      onSuccess: () => {
        haptics.select();
        if (!quiet) toast.info(t.takenBack, { icon: 'undo' });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  const openJoin = () => {
    setCode('');
    setJoinOpen(true);
  };
  const doJoin = () => {
    if (code.length < HOUSEHOLD_CODE_LEN || join.isPending) return;
    join.mutate(code, {
      onSuccess: () => {
        haptics.success();
        setCode('');
        setJoinOpen(false);
        // the join answer has no name; the fresh household does
        void refetch().then((d) => toast.success(t.joined((d?.partner?.name ?? '').split(' ')[0]), { icon: 'home' }));
      },
      onError: (e) => {
        haptics.warning();
        toast.error(serverMessage(e, nb.toast.genericError));
      },
    });
  };

  const c = data.code;
  return (
    <>
      <Hero title={c ? t.codeTitle : t.noneTitle} lead={c ? t.codeLead : t.noneLead} />

      {c ? <CodeCard code={c.code} expiresAt={c.expiresAt} /> : null}

      <View style={styles.mt30}>
        <SectionHeader title={t.members} />
        <View style={styles.px}>
          <ListGroup>
            <MeRow />
            {c ? <SlotRow icon="hourglass" title={t.invited} sub={t.invitedSub} /> : <SlotRow icon="plus" title={t.freeSlot} sub={t.freeSlotSub} />}
          </ListGroup>
        </View>
      </View>

      {c ? (
        <>
          <View style={[styles.px, styles.mt12]}>
            <ListGroup>
              <ListRow icon="refresh" title={t.newCode} chevron={false} onPress={() => makeCode(true)} />
              <ListRow icon="x" title={t.takeBack} danger chevron={false} onPress={() => takeBack()} />
            </ListGroup>
          </View>
          {/* got a code from the other one after all: the open invitation goes, then the code can be typed */}
          <TextLink
            label={t.gotCode}
            icon={null}
            onPress={() => {
              takeBack(true);
              openJoin();
            }}
            style={styles.gotCode}
          />
        </>
      ) : (
        <View style={[styles.px, styles.btns]}>
          <Button label={invite.isPending ? t.makingCode : t.makeCode} variant="ink" loading={invite.isPending} onPress={() => makeCode()} />
          <Button label={t.haveCode} variant="white" onPress={openJoin} />
        </View>
      )}

      <Sheet visible={joinOpen} onClose={() => !join.isPending && setJoinOpen(false)} title={t.joinTitle} subtitle={t.joinSub}>
        <CodeInput value={code} onChange={setCode} />
        <Button
          label={join.isPending ? t.joining : t.join}
          variant="ink"
          disabled={code.length < HOUSEHOLD_CODE_LEN}
          loading={join.isPending}
          onPress={doJoin}
          style={styles.mt20}
        />
      </Sheet>
    </>
  );
}

/** `.card.dark` – «Invitasjonskode · Gjelder til …», the six letters, «Del koden» and copy. */
function CodeCard({ code, expiresAt }: { code: string; expiresAt: string }) {
  const share = () => void Share.share({ message: nb.household.shareText(code) }).catch(() => undefined);
  const copy = async () => {
    await Clipboard.setStringAsync(code);
    haptics.select();
    toast.success(t.copied, { icon: 'copy' });
  };
  return (
    <FadeUp delay={60} style={[styles.px, styles.mt26]}>
      <View style={styles.codeCard}>
        <View style={styles.codeTop}>
          <Text style={[text.cap, styles.onInk70]}>{t.codeLabel}</Text>
          <Text style={[text.cap, styles.lime]}>{t.validUntil(dayMonth(expiresAt))}</Text>
        </View>
        <CodeTiles code={code} />
        <View style={styles.codeBtns}>
          <Button label={t.share} icon="share" variant="lime" onPress={share} style={styles.flex} />
          <IconButton icon="copy" variant="dark" accessibilityLabel={t.copy} onPress={() => void copy()} style={styles.copyBtn} />
        </View>
      </View>
    </FadeUp>
  );
}

// ------------------------------------------------------------
// Together
// ------------------------------------------------------------
function whenOf(a: HouseholdAgreement, now = new Date()): { day: string; time: string } {
  if (!a.scheduledAt) return { day: t.later, time: a.scheduledText ?? '' };
  const d = new Date(a.scheduledAt);
  const day0 = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day0(d) - day0(now)) / 86_400_000);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return { day: diff <= 0 ? t.today : diff === 1 ? t.tomorrow : `${WD[d.getDay()]} ${d.getDate()}.`, time };
}

function TogetherView({ data }: { data: Together }) {
  const me = useCurrentUser();
  const { leave } = useHouseholdActions();
  const [leaving, setLeaving] = useState(false);
  const [who, setWho] = useState<WhoFilter>('all');
  const partner = data.partner;
  const first = partner.name.split(' ')[0];
  const partnerInitials = partner.name.split(' ').map((w) => w[0]).join('').slice(0, 2);
  // the next ones first; the ones without a fixed time last
  const sorted = [...data.agreements].sort((a, b) => (a.scheduledAt ?? '9').localeCompare(b.scheduledAt ?? '9'));
  const shown = filterWho(sorted, who).slice(0, WHEN_MAX);

  const doLeave = () =>
    leave.mutate(undefined, {
      onSuccess: () => {
        haptics.warning();
        setLeaving(false);
        toast.info(t.left, { icon: 'home' });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });

  return (
    <>
      <Hero title={t.together(first)} lead={data.since ? t.since(dayMonth(data.since)) : t.togetherLead} partner={partner} />

      <View style={styles.mt30}>
        <SectionHeader title={t.when} actionLabel={t.seeAll} onAction={() => safePush('/avtaler')} />
        <View style={styles.px}>
          <Segmented
            accessibilityLabel={t.filterLabel}
            value={who}
            onChange={setWho}
            options={[
              { value: 'all', label: t.all },
              { value: 'me', label: t.mine },
              { value: 'partner', label: t.theirs(first) },
            ]}
          />
        </View>
        <View style={[styles.px, styles.mt12]}>
          {shown.length ? (
            <ListGroup>
              {shown.map((a) => {
                const w = whoOf(a);
                const { day, time } = whenOf(a);
                const whoName = w === 'me' ? t.you : w === 'both' ? t.both : first;
                const meta = t.whoMeta(whoName, a.with);
                return (
                  <Pressable
                    key={a.proposalId}
                    accessibilityRole="button"
                    accessibilityLabel={`${a.title}, ${day} ${time}, ${meta}`}
                    // the partner's own avtale isn't mine to open; Mine avtaler shows what I can see
                    onPress={() => safePush(w === 'partner' ? '/avtaler' : `/avtale/${a.proposalId}`)}
                    style={({ pressed }) => [styles.when, pressed && styles.pressed]}
                  >
                    <View style={styles.whenCol}>
                      <Text style={styles.whenDay}>{day}</Text>
                      <Text style={styles.whenTime} numberOfLines={1}>
                        {time}
                      </Text>
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.whenTitle} numberOfLines={2}>
                        {a.title}
                      </Text>
                      <Text style={text.meta} numberOfLines={1}>
                        {meta}
                      </Text>
                    </View>
                    {w === 'both' ? (
                      <View style={styles.stack}>
                        <Avatar initials={me.initials} uri={me.avatarUrl} me size={24} ring />
                        <Avatar initials={partnerInitials} seed={partner.id} size={24} ring style={styles.stackNextSm} />
                      </View>
                    ) : w === 'me' ? (
                      <Avatar initials={me.initials} uri={me.avatarUrl} me size={28} />
                    ) : (
                      <Avatar initials={partnerInitials} seed={partner.id} size={28} />
                    )}
                  </Pressable>
                );
              })}
            </ListGroup>
          ) : (
            <View style={styles.noneCard}>
              <Text style={[text.tSmall, styles.center]}>{t.noneHere}</Text>
            </View>
          )}
        </View>
      </View>

      <View style={styles.mt30}>
        <SectionHeader title={t.theirListings(first)} />
        <View style={styles.px}>
          {data.listings.length ? (
            <ListGroup>
              {data.listings.map((l) => (
                <ListingRow
                  key={l.id}
                  title={l.title}
                  meta={dayMonth(l.createdAt)}
                  icon={categoryArtId(l.categorySlug ?? 'annet')}
                  photoUri={l.imageUrl}
                  accessibilityLabel={`${l.title}, ${nb.household.listingStatus[l.status] ?? ''}`}
                  onPress={() => safePush(`/oppdrag/${l.id}`)}
                  tag={<StatusTag label={nb.household.listingStatus[l.status] ?? l.status} tone="need" style={styles.mt4} />}
                />
              ))}
            </ListGroup>
          ) : (
            <Text style={text.tSmall}>{t.noListings}</Text>
          )}
        </View>
        <Text style={[text.cap, styles.px, styles.mt10]}>{t.readOnly(first)}</Text>
      </View>

      <View style={styles.mt30}>
        <SectionHeader title={t.members} />
        <View style={styles.px}>
          <ListGroup>
            <MeRow />
            <ListRow
              title={partner.name}
              subtitle={data.since ? t.memberSince(dayMonth(data.since)) : undefined}
              leading={<Avatar initials={partnerInitials} seed={partner.id} size={40} />}
              onPress={() => safePush(`/profil/${partner.id}`)}
            />
          </ListGroup>
        </View>
      </View>

      <View style={[styles.px, styles.mt24, styles.gap22]}>
        <PaymentNote />
        <ListGroup>
          <ListRow icon="logout" title={t.leave} danger chevron={false} onPress={() => setLeaving(true)} />
        </ListGroup>
      </View>

      <Dialog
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
  px: { paddingHorizontal: screenPadding },
  pt14: { paddingTop: 14 },
  mt4: { marginTop: 4 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt18: { marginTop: 18 },
  mt20: { marginTop: 20 },
  mt24: { marginTop: 24 },
  mt26: { marginTop: 26 },
  // SectionHeader brings its own 28 top margin; with this the gap is the design's 30
  mt30: { marginTop: 2 },
  gap22: { gap: 22 },
  bottom: { height: 60 },
  center: { textAlign: 'center' },
  statePad: { paddingTop: 72 },
  centerBtn: { alignSelf: 'center', marginTop: 6 },
  skel: { gap: 14, paddingTop: 22 },
  lead: { color: colors.mute, marginTop: 8 },
  stack: { flexDirection: 'row', marginBottom: 16 },
  stackNext: { marginLeft: -12 },
  stackNextSm: { marginLeft: -8 },
  btns: { marginTop: 28, gap: 10 },
  slot: { width: 40, height: 40, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.control, alignItems: 'center', justifyContent: 'center' },
  gotCode: { alignSelf: 'center', marginTop: 14 },
  codeCard: { backgroundColor: colors.ink, borderRadius: radius.l, gap: 18, paddingVertical: 22, paddingHorizontal: 20 },
  codeTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  onInk70: { color: colors.onInk70 },
  lime: { color: colors.lime },
  codeBtns: { flexDirection: 'row', gap: 10 },
  copyBtn: { width: sizes.button + 12, height: sizes.button, borderRadius: radius.pill, backgroundColor: colors.onInk10 },
  when: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, backgroundColor: colors.white },
  pressed: { backgroundColor: colors.fill },
  whenCol: { width: 64, gap: 3, paddingTop: 1 },
  whenDay: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  whenTime: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  whenTitle: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20.8, letterSpacing: -0.16, color: colors.ink },
  noneCard: { backgroundColor: colors.white, borderRadius: radius.l, paddingVertical: 28, paddingHorizontal: 18 },
  how: { gap: 16 },
  step: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  num: { width: 28, height: 28, borderRadius: radius.pill, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  numText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
});

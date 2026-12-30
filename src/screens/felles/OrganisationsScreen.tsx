import { useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import type { Organisation, OrganisationKind } from '@/domain/community';
import { useFollowOrganisation, useFollowedOrganisations, useOrganisations, useSupportVotes, useTipBusiness, useVoteSupport } from '@/api/communityQueries';
import { useNoticeboard } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { formatTime, monthShort } from '@/lib/datetime';
import { formatPrice, nok } from '@/domain/price';
import { HEADING_2 } from '@/lib/a11yLevel';
import { HomeTabBar } from '@/components/HomeTabBar';
import { PartnerMono } from '@/components/community/FellesPartners';
import { colors, fonts, radius, screenPadding, shadow, text } from '@/theme/theme';
import { Button, Chip, EmptyState, Field, Icon, Input, Screen, Sheet, SubHeader } from '@/components/ui';

type Filter = 'all' | 'fol' | OrganisationKind;
type OrgEvent = { id: string; title: string; at: string; place: string };
/** «Send tips» waits for a real name. */
const TIP_MIN = 3;

/**
 * «Lag og foreninger» (Ny-Foreninger): the next payout to the lag and the vote for it, kind chips with «Følger», one
 * row per lag with «Følg» / «Følger», a sheet per lag with its coming arrangementer, and «Mangler et lag?».
 */
export function OrganisationsScreen() {
  const router = useRouter();
  const me = useCurrentUser();
  const { municipality } = useLocationScope();
  const kommune = me.municipality || municipality || '';
  const x = nb.xFelles2.orgs;
  // ?vis=<id> (from «Søk i Fellesskap»): that lag opens straight away
  const { vis } = useLocalSearchParams<{ vis?: string }>();
  const orgs = useOrganisations(kommune).data ?? [];
  const followed = useFollowedOrganisations().data ?? [];
  const follow = useFollowOrganisation();
  const state = useSupportVotes(kommune).data;
  const vote = useVoteSupport(kommune);
  const tip = useTipBusiness();
  const postsData = useNoticeboard().data;
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(typeof vis === 'string' ? vis : null);
  const [sheet, setSheet] = useState<'pay' | 'tip' | null>(null);
  const [tipName, setTipName] = useState('');
  const [tipContact, setTipContact] = useState('');
  const [now] = useState(() => Date.now());

  // each lag's coming arrangementer on Oppslagstavla, soonest first
  const events = useMemo(() => {
    const out: Record<string, OrgEvent[]> = {};
    for (const p of postsData ?? []) {
      if (!p.organisationId || !p.eventAt || Date.parse(p.eventAt) < now || p.doneAt) continue;
      (out[p.organisationId] ??= []).push({ id: p.id, title: p.title, at: p.eventAt, place: p.place });
    }
    for (const list of Object.values(out)) list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    return out;
  }, [postsData, now]);

  const kinds = Object.keys(nb.felles.orgs.kinds).filter((k) => orgs.some((o) => o.kind === k)) as OrganisationKind[];
  const filters: Filter[] = ['all', 'fol', ...kinds];
  const shown = orgs.filter((o) => filter === 'all' || (filter === 'fol' ? followed.includes(o.id) : o.kind === filter));
  const open = orgs.find((o) => o.id === openId);
  const goal = state?.goal;
  const votedOrg = orgs.find((o) => o.id === state?.mine);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));
  const filterLabel = (f: Filter) => (f === 'all' ? x.all : f === 'fol' ? x.following : nb.felles.orgs.kinds[f]);

  const toggleFollow = (o: Organisation) => {
    const on = !followed.includes(o.id);
    haptics.light();
    follow.mutate(
      { id: o.id, on },
      {
        onSuccess: () => toast.success(on ? x.followedToast(o.name) : x.unfollowedToast, { icon: 'check' }),
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  };
  const voteFor = (o: Organisation) =>
    vote.mutate(o.id, {
      onSuccess: () => {
        haptics.success();
        toast.success(x.voteToast, { icon: 'check' });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  const sendTip = () =>
    tip.mutate(
      { name: tipName.trim(), why: [x.tipKind, tipContact.trim()].filter(Boolean).join(' · '), municipality: kommune },
      {
        onSuccess: () => {
          haptics.success();
          setSheet(null);
          setTipName('');
          setTipContact('');
          toast.success(x.tipSent, { icon: 'check' });
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );

  return (
    <Screen scroll white spacer="nav" header={<SubHeader title={nb.felles.orgs.title} onBack={back} />} footer={me.isYouth ? undefined : <HomeTabBar active="fellesskap" />} testID="organisations">
      <Text style={[text.meta, styles.lead]}>{x.lead(kommune)}</Text>

      {goal ? (
        // `.fo-pay`
        <Pressable accessibilityRole="button" accessibilityLabel={x.payA11y} onPress={() => setSheet('pay')} style={({ pressed }) => [styles.pay, pressed && styles.pressed]} testID="orgs-pay">
          <Text style={styles.payEyebrow}>{x.payEyebrow}</Text>
          <Text style={styles.payAmount}>{formatPrice(nok(goal.collectedKr))}</Text>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${Math.round(Math.min(1, goal.collectedKr / goal.goalKr) * 100)}%` }]} />
          </View>
          <View style={styles.payRow}>
            <Text style={styles.paySmall}>{x.payLine(formatPrice(nok(goal.collectedKr)), formatPrice(nok(goal.goalKr)))}</Text>
            <Text style={styles.paySmall}>{state?.mine ? x.voted : x.voteCta}</Text>
          </View>
        </Pressable>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow} contentContainerStyle={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={x.filterA11y}>
        {filters.map((f) => (
          <Chip key={f} role="radio" size="sm" label={filterLabel(f)} selected={filter === f} onPress={() => setFilter(f)} style={styles.chip} testID={`orgs-filter-${f}`} />
        ))}
      </ScrollView>

      {shown.map((o) => {
        const on = followed.includes(o.id);
        return (
          // `.fo-c`: the name opens the lag; «Følg» is its own button next to it
          <View key={o.id} style={styles.row} testID={`org-${o.id}`}>
            <PartnerMono partner={o} size={48} radius={14} font={16} />
            <Pressable accessibilityRole="button" accessibilityLabel={`${o.name}, ${nb.felles.orgs.kinds[o.kind]}${state?.mine === o.id ? `, ${x.yourVote}` : ''}`} onPress={() => setOpenId(o.id)} style={styles.rowText}>
              <Text style={styles.name} numberOfLines={2}>
                {o.name}
              </Text>
              <Text style={styles.kind}>{nb.felles.orgs.kinds[o.kind]}</Text>
              {state?.mine === o.id ? (
                <View style={styles.voted}>
                  <Icon name="check" size={12} color={colors.limeDeep} />
                  <Text style={styles.votedText}>{x.yourVote}</Text>
                </View>
              ) : null}
            </Pressable>
            {/* «Følg» is the primary navy button, «Følger» the soft grey one (change log §2) */}
            <Button
              label={on ? x.following : x.follow}
              variant={on ? 'soft' : 'ink'}
              size="sm"
              block={false}
              accessibilityLabel={on ? x.followingA11y(o.name) : x.followA11y(o.name)}
              onPress={() => toggleFollow(o)}
              testID={`org-follow-${o.id}`}
            />
          </View>
        );
      })}
      {shown.length === 0 ? (
        filter === 'all' ? (
          <EmptyState icon="users" title={x.emptyKind} body={nb.felles.orgs.empty(kommune)} />
        ) : (
          <EmptyState icon="users" title={filter === 'fol' ? x.emptyFol : x.emptyKind} body={filter === 'fol' ? x.emptyFolSub : x.emptyKindSub} />
        )
      ) : null}

      {/* `.fo-tip` */}
      <View style={styles.tip}>
        <View style={styles.flex}>
          <Text style={styles.tipTitle}>{x.tipTitle}</Text>
          <Text style={styles.tipSub}>{x.tipSub}</Text>
        </View>
        <Button label={x.tipCta} variant="soft" size="sm" block={false} onPress={() => setSheet('tip')} testID="orgs-tip" />
      </View>

      <Sheet
        visible={!!open}
        onClose={() => setOpenId(null)}
        scroll
        heightRatio={0.89}
        footer={
          open ? (
            <View style={styles.sheetActs}>
              <Button
                label={followed.includes(open.id) ? x.following : x.followLong}
                variant={followed.includes(open.id) ? 'soft' : 'ink'}
                onPress={() => toggleFollow(open)}
                style={styles.flex}
                testID="org-sheet-follow"
              />
              <Button
                label={state?.mine === open.id ? x.voted : x.vote}
                disabled={state?.mine === open.id}
                loading={vote.isPending}
                onPress={() => voteFor(open)}
                style={styles.flex}
                testID="org-sheet-vote"
              />
            </View>
          ) : undefined
        }
        testID="org-sheet"
      >
        {open ? (
          <View>
            <PartnerMono partner={open} size={64} radius={18} font={20} />
            <Text style={[text.sectionTitle, styles.sheetName]} {...HEADING_2}>
              {open.name}
            </Text>
            <Text style={text.meta}>{nb.felles.orgs.kinds[open.kind]}</Text>
            {open.about ? <Text style={styles.about}>{open.about}</Text> : null}
            <Text style={[text.groupHead, styles.upcoming]}>{x.upcoming.toUpperCase()}</Text>
            {(events[open.id] ?? []).map((e) => (
              <View key={e.id} style={styles.ev}>
                <View style={styles.evDate}>
                  <Text style={styles.evMonth}>{monthShort(e.at).toUpperCase()}</Text>
                  <Text style={styles.evDay}>{String(new Date(e.at).getDate())}</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.evTitle}>{e.title}</Text>
                  <Text style={text.meta}>{x.eventWhere(e.place, formatTime(e.at))}</Text>
                </View>
              </View>
            ))}
            {(events[open.id] ?? []).length === 0 ? <Text style={[text.meta, styles.mt8]}>{x.noUpcoming}</Text> : null}
            {open.url ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`${x.website}. ${nb.felles27.partners.visitA11y}`} onPress={() => void Linking.openURL(open.url!)} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
                <Icon name="globe" size={18} color={colors.ink} />
                <Text style={styles.linkText}>{x.website}</Text>
                <Icon name="right" size={16} color={colors.ink} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </Sheet>

      <Sheet visible={sheet === 'pay'} onClose={() => setSheet(null)} title={x.payEyebrow}>
        <Text style={styles.payBody}>{x.payBody}</Text>
        <Text style={[styles.payBody, styles.mt12]}>{votedOrg ? x.payMine(votedOrg.name) : x.payHow}</Text>
        <Button label={x.payOk} block onPress={() => setSheet(null)} style={styles.mt16} />
      </Sheet>

      <Sheet visible={sheet === 'tip'} onClose={() => setSheet(null)} title={x.tipSheet}>
        <Field label={x.tipName}>
          <Input value={tipName} onChangeText={setTipName} placeholder={x.tipNamePh} maxLength={100} accessibilityLabel={x.tipName} testID="orgs-tip-name" />
        </Field>
        <Field label={x.tipContact} style={styles.mt14}>
          <Input value={tipContact} onChangeText={setTipContact} placeholder={x.tipContactPh} maxLength={200} autoCapitalize="none" accessibilityLabel={x.tipContact} />
        </Field>
        <Button label={x.tipSend} block disabled={tipName.trim().length < TIP_MIN} loading={tip.isPending} onPress={sendTip} style={styles.mt16} testID="orgs-tip-send" />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  pressed: { opacity: 0.85 },
  lead: { marginHorizontal: screenPadding, marginBottom: 12 },
  // `.fo-pay`
  pay: { marginTop: 6, marginHorizontal: screenPadding, padding: 16, borderRadius: radius.card, backgroundColor: colors.ink },
  payEyebrow: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 15, color: colors.onInk70 },
  payAmount: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, color: colors.lime, marginTop: 6 },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.onInk18, marginTop: 12, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: colors.lime },
  payRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 8 },
  paySmall: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.onInk80, flexShrink: 1 },
  chipsRow: { flexGrow: 0, marginTop: 6 },
  chips: { gap: 8, paddingTop: 14, paddingBottom: 4, paddingHorizontal: screenPadding },
  chip: { minHeight: 34 },
  // `.fo-c`
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: screenPadding, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  rowText: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' },
  name: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 18.6, color: colors.ink },
  kind: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute, marginTop: 3 },
  voted: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  votedText: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 14, color: colors.limeDeep },
  // `.fo-tip`
  tip: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, marginHorizontal: screenPadding, padding: 14, borderRadius: radius.card, backgroundColor: colors.warm },
  tipTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  tipSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.ink2, marginTop: 2 },
  sheetName: { marginTop: 14, marginBottom: 2 },
  about: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22.5, color: colors.ink, marginTop: 14 },
  upcoming: { marginTop: 20, marginBottom: 4 },
  // `.fo-ev`
  ev: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  evDate: { width: 44, height: 48, borderRadius: radius.tile, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  evMonth: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 12, color: colors.danger },
  evDay: { fontFamily: fonts.display, fontSize: 18, lineHeight: 20, color: colors.ink, marginTop: 3 },
  evTitle: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 12, marginTop: 16, borderRadius: radius.thumb, ...shadow.ringInput },
  linkText: { flex: 1, minWidth: 0, fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  sheetActs: { flexDirection: 'row', gap: 8 },
  payBody: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute },
});

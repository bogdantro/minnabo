import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import type { NoticeboardPost } from '@/domain/types';
import { MAX_NABOLAG } from '@/domain/nabolag';
import nb from '@/i18n/nb';
import {
  useListings,
  useMySettings,
  useNabolagList,
  useNeighbourhoodInfo,
  useNoticeboard,
  useProfile,
  useToggleNeighbourhood,
  useUpdateNotificationPrefs,
} from '@/api/queries';
import { useNabolagDetails } from '@/api/communityQueries';
import { withDefaultPrefs } from '@/api/ApiClient';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { agoShort } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { serverMessage } from '@/lib/errors';
import { HomeTabBar } from '@/components/HomeTabBar';
import { NabolagList } from '@/components/community/NabolagList';
import { NeighbourhoodHighlights } from '@/components/NeighbourhoodHighlights';
import { noticeLook } from '@/components/community/noticeKinds';
import { postKindLabel } from '@/components/noticeboard/PostCard';
import { colors, fonts, radius, screenPadding, shadow, text } from '@/theme/theme';
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Icon,
  IconButton,
  OptionRow,
  RowGroupSkeleton,
  Screen,
  Sheet,
  Skeleton,
  SubHeader,
  Tabs,
  Toggle,
  pullRefreshControl,
  usePullRefresh,
} from '@/components/ui';

type Tab = 'oppslag' | 'om' | 'members';
/** How many of the group's oppslag the page lists before «Åpne oppslagstavla». */
const PREVIEW = 4;
/** Faces in the small stack next to the member count. */
const STACK = 3;
/** `.nb-hero` is 200 high in the design, 44 of which is the status bar. */
const HERO_BELOW_STATUS = 156;
/** Below this window width «Skriv oppslag» gets the wider half of the action row. */
const NARROW_WIDTH = 380;

/**
 * Nabolag (Ny-Nabolag). Without `?place=` it is «Velg nabolag», the kommune's nabolag where you pick up to three;
 * with it, the page of that one nabolag: name, members, Skriv oppslag / Medlem (or Bli med), and the tabs Oppslag,
 * Om and Medlemmer.
 */
export function NeighbourhoodScreen() {
  const { place, kommune } = useLocalSearchParams<{ place?: string; kommune?: string }>();
  return typeof place === 'string' && place ? (
    <NabolagPage place={place} kommuneParam={typeof kommune === 'string' ? kommune : undefined} />
  ) : (
    <NabolagList />
  );
}

function NabolagPage({ place, kommuneParam }: { place: string; kommuneParam?: string }) {
  const pull = usePullRefresh();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // On a 360 pt phone two equal halves leave «Skriv oppslag» too little room (it was cut to «Skriv opps…»),
  // so the longer label gets more of the row there; at 390 pt they stay equal as in the design.
  const narrow = useWindowDimensions().width < NARROW_WIDTH;
  const me = useCurrentUser();
  const scope = useLocationScope();
  const t = nb.felles27.nabolag;
  const x = nb.xFelles2.nabolag;
  // the nabolag's own kommune when the link has it (it can differ from mine after a move)
  const kommune = kommuneParam || me.municipality || scope.municipality || '';
  const { data: info, isFetched, isError, refetch } = useNeighbourhoodInfo(kommune, place);
  const toggle = useToggleNeighbourhood(kommune, place, me.id);
  const hoods = useNabolagList(kommune).data ?? [];
  const details = useNabolagDetails(info?.id ?? undefined).data;
  const settings = useMySettings().data;
  const savePrefs = useUpdateNotificationPrefs();
  const [tab, setTab] = useState<Tab>('oppslag');
  const [sheet, setSheet] = useState<'member' | 'switch' | null>(null);
  const [now] = useState(() => Date.now());

  const tasks = useListings(kommune ? { type: 'TASK_REQUEST', municipalities: [kommune] } : undefined, 'NEWEST');
  const notices = useNoticeboard();
  const openTasks = (tasks.data ?? []).filter((l) => l.owner.id !== me.id).length;
  // only this nabolag's own oppslag (members can read them; the server decides)
  const localPosts = (notices.data ?? []).filter((p) => !!info?.id && p.neighbourhoodId === info.id);

  const name = info?.name ?? `${place} nabolag`;
  const joined = !!info?.isMember;
  // one count everywhere: the server's member count, also in «Bytt nabolag»
  const count = info?.memberCount ?? 0;
  const others = (info?.memberIds ?? []).filter((id) => id !== me.id);
  const rest = Math.max(0, count - others.length - (joined ? 1 : 0));
  const hostIds = new Set((details?.hosts ?? []).map((h) => h.id));
  const prefs = withDefaultPrefs(settings?.notificationPrefs);
  const notifOn = prefs.push.board;

  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));
  const copyInvite = async () => {
    setSheet(null);
    const link = Linking.createURL('/nabolag', { queryParams: { place, kommune } });
    try {
      await Clipboard.setStringAsync(`${nb.neighbourhood.inviteText(name)}\n${link}`);
      toast.success(x.copied, { icon: 'check' });
    } catch {
      toast.error(nb.toast.genericError);
    }
  };
  const setJoined = (on: boolean) => {
    haptics.light();
    setSheet(null);
    toggle.mutate(on, {
      onSuccess: () =>
        on
          ? toast.success(x.joined(place), { icon: 'check' })
          : // leaving happens at once; «Angre» joins again
            toast.success(x.left(place), { icon: 'check', action: { label: nb.neighbourhood.undo, onPress: () => toggle.mutate(true) } }),
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };
  const toggleNotif = () => {
    savePrefs.mutate(
      { ...prefs, push: { ...prefs.push, board: !notifOn } },
      { onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)) },
    );
  };
  const write = () => (info?.id ? safePush(`/oppslagstavle?ny=1&nabolag=${info.id}`) : undefined);
  const pickHood = (p: string) => {
    setSheet(null);
    if (p !== place) router.replace(`/nabolag?place=${encodeURIComponent(p)}&kommune=${encodeURIComponent(kommune)}`);
  };

  if (!kommune) {
    return (
      <Screen header={<SubHeader title={nb.neighbourhood.title} onBack={back} />}>
        <EmptyState icon="home" title={nb.neighbourhood.title} body={nb.neighbourhood.noArea} actionLabel={nb.neighbourhood.pickArea} onAction={() => safePush('/profil/rediger')} />
      </Screen>
    );
  }
  if (isError && !info) {
    return (
      <Screen header={<SubHeader title={nb.neighbourhood.title} onBack={back} />}>
        <ErrorState onRetry={() => void refetch()} />
      </Screen>
    );
  }
  if (isFetched && !info?.id) {
    return (
      <Screen header={<SubHeader title={nb.neighbourhood.title} onBack={back} />}>
        <EmptyState icon="home" title={nb.neighbourhood.notFound} actionLabel={nb.neighbourhood.allNabolag} onAction={() => router.replace('/nabolag')} />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      white
      spacer="nav"
      scrollProps={{ refreshControl: pullRefreshControl(pull) }}
      footer={me.isYouth ? undefined : <HomeTabBar active="fellesskap" />}
    >
      {/* `.nb-hero`: flat ink (no area photos in the data, and no gradients) */}
      <View style={[styles.hero, { height: insets.top + HERO_BELOW_STATUS }]}>
        <View style={[styles.heroBar, { top: insets.top + 10 }]}>
          <IconButton icon="left" variant="glass" accessibilityLabel={nb.common.back} onPress={back} testID="nabolag-back" />
          <IconButton icon="more" variant="glass" accessibilityLabel={x.moreA11y} onPress={() => setSheet('switch')} testID="nabolag-more" />
        </View>
        <View style={styles.heroText}>
          <Text style={styles.heroSmall}>{t.where(kommune)}</Text>
          <Text style={styles.heroTitle} accessibilityRole="header" numberOfLines={2}>
            {name}
          </Text>
        </View>
      </View>

      {!isFetched ? (
        <Skeleton width={160} height={28} style={styles.skel} />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={nb.neighbourhood.membersAria(count)}
          onPress={() => setTab('members')}
          style={styles.countRow}
          testID="nabolag-count"
        >
          <View style={styles.stack}>
            {(joined ? [me.id, ...others] : others).slice(0, STACK).map((id, i) => (
              <View key={id} style={i > 0 ? styles.stackOverlap : null}>
                <MemberAvatar id={id} size={28} />
              </View>
            ))}
          </View>
          <Text style={styles.countText}>{nb.neighbourhood.rowMembers(count)}</Text>
        </Pressable>
      )}
      {joined ? (
        <View style={styles.actions}>
          {/* Button labels are one line (numberOfLines 1), so these never wrap at 360 pt (change log round 11) */}
          <Button label={nb.neighbourhood.write} icon="edit" onPress={write} style={narrow ? styles.writeNarrow : styles.flex} testID="nabolag-write" />
          <Button
            label={nb.neighbourhood.member}
            icon="check"
            variant="white"
            accessibilityLabel={x.memberA11y}
            onPress={() => setSheet('member')}
            style={styles.flex}
            testID="nabolag-member"
          />
        </View>
      ) : isFetched ? (
        <View style={styles.actions}>
          <Button label={nb.neighbourhood.join} onPress={() => setJoined(true)} style={styles.flex} testID="nabolag-join" />
        </View>
      ) : null}

      <Tabs
        value={tab}
        onChange={setTab}
        style={styles.tabs}
        tabs={[
          { value: 'oppslag', label: t.tabs.oppslag },
          { value: 'om', label: t.tabs.om },
          { value: 'members', label: t.tabs.members },
        ]}
      />

      {tab === 'oppslag' ? (
        !joined ? (
          <EmptyState icon="lock" title={t.onlyMembers} body={t.onlyMembersSub} />
        ) : (
          <>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${nb.neighbourhood.openTasks(openTasks)}. ${t.tasksSub}`}
              onPress={() => safePush('/oppdrag-liste')}
              style={({ pressed }) => [styles.job, pressed && styles.pressed]}
              testID="nabolag-tasks"
            >
              <View style={styles.flex}>
                <Text style={styles.jobTitle}>{nb.neighbourhood.openTasks(openTasks)}</Text>
                <Text style={styles.jobSub}>{t.tasksSub}</Text>
              </View>
              <Icon name="right" size={18} color={colors.ink} />
            </Pressable>
            <View style={styles.posts}>
              {notices.isPending ? (
                <View style={styles.px}>
                  <RowGroupSkeleton count={3} />
                </View>
              ) : localPosts.length ? (
                localPosts.slice(0, PREVIEW).map((p) => <PostRow key={p.id} post={p} now={now} />)
              ) : (
                <EmptyState icon="pinned" title={nb.neighbourhood.noPosts} body={nb.neighbourhood.noPostsSub} />
              )}
            </View>
            <View style={[styles.px, styles.pt16]}>
              <Button label={nb.neighbourhood.openBoard} variant="white" block onPress={() => safePush('/oppslagstavle')} testID="nabolag-board" />
            </View>
          </>
        )
      ) : tab === 'om' ? (
        <View style={[styles.px, styles.pt16]}>
          <Text style={styles.about}>{x.aboutBody(place)}</Text>
          {joined && info?.id ? (
            <LinkRow icon="info" label={x.infoLink} onPress={() => safePush(`/nabolag-info/${info.id}`)} testID="nabolag-info-link" />
          ) : null}
          <LinkRow icon="flag" label={nb.neighbourhood.report} onPress={() => safePush('/rapporter')} />
        </View>
      ) : (
        <View style={styles.pt8}>
          {joined ? <MemberRow id={me.id} name={t.you(me.displayName)} host={hostIds.has(me.id)} onPress={() => safePush('/profil')} /> : null}
          {others.map((id) => (
            <MemberRow key={id} id={id} host={hostIds.has(id)} onPress={() => safePush(`/profil/${id}`)} />
          ))}
          {rest > 0 ? <Text style={[text.meta, styles.rest]}>{t.rest(rest)}</Text> : null}
          <View style={styles.px}>
            <NeighbourhoodHighlights kommune={kommune} />
          </View>
        </View>
      )}

      <Sheet visible={sheet === 'member'} onClose={() => setSheet(null)} title={x.memberTitle}>
        <OptionRow
          icon="bell"
          title={x.notif}
          sub={notifOn ? x.notifOn : x.notifOff}
          onPress={toggleNotif}
          right={<Toggle value={notifOn} onValueChange={toggleNotif} accessibilityLabel={x.notif} />}
          testID="nabolag-notif"
        />
        <OptionRow icon="share" title={x.invite} sub={x.inviteSub} onPress={() => void copyInvite()} testID="nabolag-invite" />
        <OptionRow icon="logout" title={x.leave(place)} danger last onPress={() => setJoined(false)} testID="nabolag-leave" />
      </Sheet>

      <Sheet visible={sheet === 'switch'} onClose={() => setSheet(null)} title={x.switchTitle} subtitle={x.switchSub(MAX_NABOLAG)}>
        {hoods.map((h, i) => (
          <OptionRow
            key={h.id}
            title={h.place}
            sub={x.hoodSub(h.memberCount, h.isMember)}
            selected={h.place === place}
            last={i === hoods.length - 1}
            onPress={() => pickHood(h.place)}
            testID={`nabolag-pick-${h.place}`}
          />
        ))}
      </Sheet>
    </Screen>
  );
}

function MemberAvatar({ id, size }: { id: string; size: 28 | 44 }) {
  const { data: p } = useProfile(id);
  return <Avatar initials={p?.initials ?? '·'} uri={p?.avatarUrl} seed={id} size={size} ring={size === 28} />;
}

/** `.nb-m`: one neighbour in Medlemmer; opens the profile. */
function MemberRow({ id, name, host, onPress }: { id: string; name?: string; host: boolean; onPress: () => void }) {
  const { data: p } = useProfile(id);
  const shown = name ?? p?.displayName ?? '';
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={host ? `${shown}, ${nb.xFelles2.nabolag.host}` : shown} onPress={onPress} style={({ pressed }) => [styles.member, pressed && styles.pressed]}>
      <MemberAvatar id={id} size={44} />
      <View style={styles.flex}>
        <Text style={styles.memberName} numberOfLines={1}>
          {shown}
        </Text>
        {host ? <Text style={styles.memberSub}>{nb.xFelles2.nabolag.host}</Text> : null}
      </View>
    </Pressable>
  );
}

/** `.xlink`: a ringed row with an icon, a label and a chevron. */
function LinkRow({ icon, label, onPress, testID }: { icon: 'info' | 'flag'; label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.link, pressed && styles.pressed]} testID={testID}>
      <Icon name={icon} size={18} color={colors.ink} />
      <Text style={styles.linkText} numberOfLines={1}>
        {label}
      </Text>
      <Icon name="right" size={16} color={colors.ink} />
    </Pressable>
  );
}

/** `.nb-p`: one of the group's oppslag – the kind's tile, the title and «Kind · who · when». */
function PostRow({ post, now }: { post: NoticeboardPost; now: number }) {
  const { data: author } = useProfile(post.authorProfileId);
  const meta = [postKindLabel(post), author?.displayName, agoShort(post.createdAt, new Date(now))].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${post.title}, ${meta}`}
      onPress={() => safePush(`/oppslagstavle?oppslag=${post.id}`)}
      style={({ pressed }) => [styles.post, pressed && styles.pressed]}
    >
      <View style={styles.postIc}>
        <Icon name={noticeLook(post).icon} size={20} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.postTitle}>{post.title}</Text>
        <Text style={styles.postSub}>{meta}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding },
  flex: { flex: 1, minWidth: 0 },
  writeNarrow: { flex: 1.35, minWidth: 0 },
  pt8: { paddingTop: 8 },
  pt16: { paddingTop: 16 },
  pressed: { backgroundColor: colors.line2 },
  hero: { backgroundColor: colors.ink, justifyContent: 'flex-end' },
  heroBar: { position: 'absolute', left: 8, right: 8, flexDirection: 'row', justifyContent: 'space-between' },
  heroText: { paddingHorizontal: screenPadding, paddingBottom: 16 },
  heroSmall: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 16, color: colors.onInk86 },
  heroTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28.6, letterSpacing: -0.52, color: colors.white, marginTop: 6 },
  skel: { marginTop: 14, marginHorizontal: screenPadding },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingTop: 14, paddingHorizontal: screenPadding, alignSelf: 'flex-start' },
  stack: { flexDirection: 'row' },
  stackOverlap: { marginLeft: -8 },
  countText: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 17, color: colors.ink2 },
  actions: { flexDirection: 'row', gap: 8, paddingTop: 14, paddingHorizontal: screenPadding },
  tabs: { marginTop: 18 },
  // `.nb-job`
  job: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, marginHorizontal: screenPadding, padding: 14, borderRadius: radius.card, backgroundColor: colors.limeTint },
  jobTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  jobSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.ink2, marginTop: 2 },
  posts: { marginTop: 6 },
  // `.nb-p`
  post: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: screenPadding, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  postIc: { width: 44, height: 44, borderRadius: radius.tile, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  postTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19, color: colors.ink },
  postSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute, marginTop: 2 },
  about: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22.5, color: colors.ink },
  // `.xlink`
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 12, borderRadius: radius.thumb, marginTop: 16, ...shadow.ringInput },
  linkText: { flex: 1, minWidth: 0, fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  // `.nb-m`
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: screenPadding },
  memberName: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  memberSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute, marginTop: 2 },
  rest: { paddingTop: 12, paddingHorizontal: screenPadding },
});

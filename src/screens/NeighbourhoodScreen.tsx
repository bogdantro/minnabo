import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import type { NoticeboardPost } from '@/domain/types';
import nb from '@/i18n/nb';
import { useListings, useNeighbourhoodInfo, useNoticeboard, useProfile, useToggleNeighbourhood } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { agoShort, monthYear } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { serverMessage } from '@/lib/errors';
import { NabolagList } from '@/components/community/NabolagList';
import { NeighbourhoodHighlights } from '@/components/NeighbourhoodHighlights';
import { noticeLook } from '@/components/community/noticeKinds';
import { postKindLabel } from '@/components/noticeboard/PostCard';
import { colors, fonts, screenPadding, text } from '@/theme/theme';
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  RowGroupSkeleton,
  Screen,
  Sheet,
  Skeleton,
  SubHeader,
  Tabs,
  Tile,
  pullRefreshControl,
  usePullRefresh,
} from '@/components/ui';

type Tab = 'oppslag' | 'om' | 'members';
/** How many of the group's oppslag the page lists before «Åpne oppslagstavla». */
const PREVIEW = 4;
/** Faces in the small stack next to the member count. */
const STACK = 3;

/**
 * Nabolag (Nabolag.dc.html, 2027). Without `?place=` it is «Velg nabolag», the kommune's nabolag where you pick up
 * to three; with it, the page of that one nabolag: name, members, Bli med / Medlem, and the tabs Oppslag, Om and
 * Medlemmer.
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
  const me = useCurrentUser();
  const scope = useLocationScope();
  const t = nb.felles27.nabolag;
  // the nabolag's own kommune when the link has it (it can differ from mine after a move)
  const kommune = kommuneParam || me.municipality || scope.municipality || '';
  const { data: info, isFetched, isError, refetch } = useNeighbourhoodInfo(kommune, place);
  const toggle = useToggleNeighbourhood(kommune, place, me.id);
  const [tab, setTab] = useState<Tab>('oppslag');
  const [menu, setMenu] = useState(false);
  const [now] = useState(() => Date.now());

  const tasks = useListings(kommune ? { type: 'TASK_REQUEST', municipalities: [kommune] } : undefined, 'NEWEST');
  const notices = useNoticeboard();
  const openTasks = (tasks.data ?? []).filter((l) => l.owner.id !== me.id).length;
  // only this nabolag's own oppslag (members can read them; the server decides)
  const localPosts = (notices.data ?? []).filter((p) => !!info?.id && p.neighbourhoodId === info.id);

  const name = info?.name ?? `${place} nabolag`;
  const joined = !!info?.isMember;
  const count = info?.memberCount ?? 0;
  const others = (info?.memberIds ?? []).filter((id) => id !== me.id);
  const rest = Math.max(0, count - others.length - (joined ? 1 : 0));

  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));
  const invite = async () => {
    setMenu(false);
    try {
      const link = Linking.createURL('/nabolag', { queryParams: { place, kommune } });
      await Share.share({ message: `${nb.neighbourhood.inviteText(name)}\n${link}`, url: link });
    } catch {
      /* the share sheet was closed */
    }
  };
  const setJoined = (on: boolean) => {
    haptics.light();
    setMenu(false);
    toggle.mutate(on, {
      onSuccess: () =>
        on
          ? toast.success(nb.neighbourhood.joinedToast(name), { icon: 'users' })
          : toast.success(nb.neighbourhood.leftToast(name), {
              icon: 'logout',
              action: { label: nb.neighbourhood.undo, onPress: () => toggle.mutate(true) },
            }),
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };
  const write = () => (info?.id ? safePush(`/oppslagstavle?ny=1&nabolag=${info.id}`) : undefined);
  const header = (
    <SubHeader
      title=""
      onBack={back}
      right={<IconButton icon="list" variant="ghost" accessibilityLabel={nb.neighbourhood.allNabolag} onPress={() => safePush('/nabolag')} />}
    />
  );

  if (!kommune) {
    return (
      <Screen header={<SubHeader title={nb.neighbourhood.title} onBack={back} />}>
        <EmptyState icon="home" title={nb.neighbourhood.title} body={nb.neighbourhood.noArea} actionLabel={nb.neighbourhood.pickArea} onAction={() => safePush('/profil/rediger')} />
      </Screen>
    );
  }
  if (isError && !info) {
    return (
      <Screen header={header}>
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
    <Screen scroll spacer="none" scrollProps={{ refreshControl: pullRefreshControl(pull) }} header={header}>
      <View style={[styles.px, styles.head]}>
        <Text style={text.meta}>{t.where(kommune)}</Text>
        <Text style={[text.h1, styles.mt6]} accessibilityRole="header">
          {name}
        </Text>
        {!isFetched ? (
          <Skeleton width={140} height={20} style={styles.mt14} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={nb.neighbourhood.membersAria(count)}
            onPress={() => setTab('members')}
            style={styles.countRow}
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
            <Button label={nb.neighbourhood.write} icon="edit" onPress={write} style={styles.flex} />
            <Button
              label={nb.neighbourhood.member}
              icon="check"
              iconRight="down"
              variant="white"
              accessibilityLabel={t.memberMenuA11y}
              onPress={() => setMenu(true)}
              style={styles.flex}
            />
          </View>
        ) : isFetched ? (
          <>
            <Button label={nb.neighbourhood.join} icon="plus" block onPress={() => setJoined(true)} style={styles.mt18} />
            <Text style={[text.cap, styles.free]}>{t.free}</Text>
          </>
        ) : null}
      </View>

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
        <View style={[styles.px, styles.pt20]}>
          {!joined ? (
            <EmptyState icon="lock" title={t.onlyMembers} body={t.onlyMembersSub} />
          ) : notices.isPending ? (
            <RowGroupSkeleton count={3} />
          ) : (
            <>
              {localPosts.length ? (
                <ListGroup>
                  {localPosts.slice(0, PREVIEW).map((p) => (
                    <PostRow key={p.id} post={p} now={now} />
                  ))}
                </ListGroup>
              ) : (
                <EmptyState icon="pinned" title={nb.neighbourhood.noPosts} body={nb.neighbourhood.noPostsSub} />
              )}
              <Button label={nb.neighbourhood.openBoard} variant="white" block onPress={() => safePush('/oppslagstavle')} style={styles.mt14} />
              <ListGroup style={styles.mt26}>
                <ListRow
                  icon="brief"
                  title={nb.neighbourhood.openTasks(openTasks)}
                  subtitle={t.tasksSub}
                  chevron
                  onPress={() => safePush('/oppdrag-liste')}
                />
              </ListGroup>
            </>
          )}
        </View>
      ) : tab === 'om' ? (
        <View style={[styles.px, styles.pt22]}>
          <Text style={[text.body, styles.ink2]}>{nb.neighbourhood.aboutBody(place)}</Text>
          <Text style={[text.cap, styles.mt8]}>{t.aboutMeta(info?.createdAt ? monthYear(info.createdAt) : null)}</Text>
          <Text style={styles.label}>{nb.neighbourhood.rulesEyebrow}</Text>
          {t.rules.map((r) => (
            <View key={r} style={styles.rule}>
              <Icon name="check" size={16} color={colors.ink} />
              <Text style={styles.ruleText}>{r}</Text>
            </View>
          ))}
          <ListGroup style={styles.mt22}>
            {joined && info?.id ? <ListRow icon="map" title={t.areaTitle} subtitle={t.areaSub} chevron onPress={() => safePush(`/nabolag-info/${info.id}`)} /> : null}
            <ListRow icon="flag" title={nb.neighbourhood.report} danger chevron onPress={() => safePush('/rapporter')} />
          </ListGroup>
        </View>
      ) : (
        <View style={[styles.px, styles.pt4]}>
          <NeighbourhoodHighlights kommune={kommune} />
          <Text style={styles.label}>{nb.neighbourhood.facesTitle}</Text>
          {joined || others.length ? (
            <ListGroup>
              {joined ? (
                <ListRow leading={<Avatar initials={me.initials} uri={me.avatarUrl} seed={me.id} size={40} ring={false} />} title={t.you(me.displayName)} onPress={() => safePush('/profil')} />
              ) : null}
              {others.map((id) => (
                <FaceRow key={id} id={id} />
              ))}
            </ListGroup>
          ) : null}
          {rest > 0 ? <Text style={[text.meta, styles.rest]}>{t.rest(rest)}</Text> : null}
        </View>
      )}
      <View style={styles.bottom} />

      <Sheet visible={menu} onClose={() => setMenu(false)} subtitle={name}>
        <ListGroup>
          <ListRow icon="users" title={nb.neighbourhood.invite} onPress={() => void invite()} />
          <ListRow icon="logout" title={t.leave} danger onPress={() => setJoined(false)} />
        </ListGroup>
      </Sheet>
    </Screen>
  );
}

function MemberAvatar({ id, size }: { id: string; size: 28 | 40 }) {
  const { data: p } = useProfile(id);
  return <Avatar initials={p?.initials ?? '·'} uri={p?.avatarUrl} seed={id} size={size} ring={size === 28} />;
}

/** One neighbour in «Naboene her»; opens the profile. */
function FaceRow({ id }: { id: string }) {
  const { data: p } = useProfile(id);
  const name = p?.displayName ?? '';
  return <ListRow leading={<MemberAvatar id={id} size={40} />} title={name} chevron accessibilityLabel={name} onPress={() => safePush(`/profil/${id}`)} />;
}

/** One of the group's oppslag: the kind's tile, the title and «Kind · who · when». */
function PostRow({ post, now }: { post: NoticeboardPost; now: number }) {
  const { data: author } = useProfile(post.authorProfileId);
  const meta = [postKindLabel(post), author?.displayName, agoShort(post.createdAt, new Date(now))].filter(Boolean).join(' · ');
  return (
    <ListRow
      leading={<Tile icon={noticeLook(post).icon} />}
      title={post.title}
      subtitle={meta}
      accessibilityLabel={post.title}
      onPress={() => safePush(`/oppslagstavle?oppslag=${post.id}`)}
    />
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding },
  flex: { flex: 1, minWidth: 0 },
  head: { paddingTop: 10 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt14: { marginTop: 14 },
  mt18: { marginTop: 18 },
  mt22: { marginTop: 22 },
  mt26: { marginTop: 26 },
  pt4: { paddingTop: 4 },
  pt20: { paddingTop: 20 },
  pt22: { paddingTop: 22 },
  ink2: { color: colors.ink2 },
  bottom: { height: 60 },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingTop: 14, alignSelf: 'flex-start' },
  stack: { flexDirection: 'row' },
  stackOverlap: { marginLeft: -8 },
  countText: { ...text.label, fontSize: 15 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 18 },
  free: { textAlign: 'center', marginTop: 10 },
  tabs: { marginTop: 22 },
  label: { ...text.glabel, marginTop: 26, marginBottom: 10, marginHorizontal: 2 },
  rule: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 7 },
  ruleText: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink2 },
  rest: { paddingTop: 12, paddingHorizontal: 2 },
});

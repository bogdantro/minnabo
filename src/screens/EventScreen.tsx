/**
 * Arrangement (final 2027, Ny-Arrangement) at /arrangement/:id: the photo with ‹, Del and ⋯ on it, the date tile and
 * the title, the organiser, when / where / who it is for, the text, «Hvem kommer» (faces and «{n} kommer · {m}
 * kanskje», tap = the list), «Hvem tar med hva» with «Jeg tar med» / «Angre», the group chat, and the bar at the
 * bottom: «Kommer du?» with Kommer / Kanskje / Kan ikke, and «Hvor mange kommer dere?» once you come.
 * The group chat itself is /arrangement/:id/chat (EventChatScreen).
 */
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { inEventChat, type EventAnswer, type NoticeboardPost } from '@/domain/types';
import {
  useEventRsvps,
  useMyNabolag,
  useNoticeboard,
  useProfile,
  useSavedNoticeIds,
  useSetEventParty,
  useSetEventRsvp,
  useToggleSavedNotice,
} from '@/api/queries';
import { useEventItemActions, useEventItems, useOrganisations } from '@/api/communityQueries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { addAgreementToCalendar } from '@/lib/deviceCalendar';
import { dayMonth, formatTime } from '@/lib/datetime';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useLocalSet } from '@/lib/localSet';
import { safePush } from '@/lib/nav';
import { shareNotice } from '@/lib/share';
import { toast, useToastOffset } from '@/lib/toast';
import { MIN_TOUCH, colors, fonts, radius, screenPadding, space } from '@/theme/theme';
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Icon,
  IconButton,
  OptionRow,
  RowSkeleton,
  Screen,
  SectionHeader,
  Sheet,
  Skeleton,
  StickyFooter,
  SubHeader,
  type IconName,
} from '@/components/ui';
import { Image } from '@/components/ui/Image';
import { DateTile, EVENT_CHAT_OPEN_AFTER, eventOver } from '@/components/community/FeedPost';
import { photosOf } from '@/components/noticeboard/PostCard';

const t = nb.xFelles.event;
const HERO_H = 250;
const PARTY_MIN = 1;
const PARTY_MAX = 8;
/** «Legg i kalender» blocks this long when the post has no end time. */
const CALENDAR_HOURS = 2;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['Søndag', 'Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag'];
/** How many faces in «Hvem kommer» before «+n». */
const FACES = 3;

type Answer = 'GOING' | 'MAYBE' | 'NOT_GOING';

/** «Lør 2. jan · 11:00» */
const whenLine = (iso: string) => `${WEEKDAYS[new Date(iso).getDay()].slice(0, 3)} ${dayMonth(iso)} · ${formatTime(iso)}`;

/** «I dag», «I morgen», «Om 3 dager», «Lørdag om en uke», «Om 2 uker», «Har vært». */
function relative(iso: string, now: number): string {
  const day = (ms: number) => {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const days = Math.round((day(Date.parse(iso)) - day(now)) / DAY_MS);
  if (days < 0) return t.passed;
  if (days === 0) return t.today;
  if (days === 1) return t.tomorrow;
  if (days < 7) return t.inDays(days);
  if (days < 14) return t.inWeek(WEEKDAYS[new Date(iso).getDay()]);
  return t.inWeeks(Math.floor(days / 7));
}

const mapsUrl = (q: string) => {
  const e = encodeURIComponent(q);
  return Platform.OS === 'ios' ? `https://maps.apple.com/?q=${e}` : `https://www.google.com/maps/search/?api=1&query=${e}`;
};

export function EventScreen({ noticeId }: { noticeId: string }) {
  const router = useRouter();
  const posts = useNoticeboard();
  const post = (posts.data ?? []).find((p) => p.id === noticeId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));

  if (posts.isLoading) {
    return (
      <Screen white>
        <Skeleton height={HERO_H} radius={0} />
        <View style={styles.body}>
          <RowSkeleton />
          <RowSkeleton />
        </View>
      </Screen>
    );
  }
  if (posts.isError) {
    return (
      <Screen white header={<SubHeader title={nb.xFelles.tags.event} onBack={back} />}>
        <ErrorState onRetry={() => void posts.refetch()} />
      </Screen>
    );
  }
  if (!post) {
    return (
      <Screen white header={<SubHeader title={nb.xFelles.tags.event} onBack={back} />}>
        <EmptyState icon="cal" title={t.notFound} body={t.notFoundSub} actionLabel={t.toBoard} onAction={() => router.replace('/fellesskap')} />
      </Screen>
    );
  }
  return <EventBody post={post} onBack={back} />;
}

function EventBody({ post, onBack }: { post: NoticeboardPost; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const [now] = useState(() => Date.now());
  const host = useProfile(post.authorProfileId).data;
  const rsvps = useEventRsvps(post.id);
  const setRsvp = useSetEventRsvp(post.id);
  const setParty = useSetEventParty(post.id);
  const items = useEventItems(post.id).data ?? [];
  const itemActions = useEventItemActions(post.id);
  const orgs = useOrganisations(post.organisationId ? post.municipality : '').data ?? [];
  const org = orgs.find((o) => o.id === post.organisationId);
  const myNabolag = useMyNabolag(!!post.neighbourhoodId).data ?? [];
  const nabolag = myNabolag.find((n) => n.id === post.neighbourhoodId);
  const savedIds = useSavedNoticeIds().data ?? [];
  const toggleSaved = useToggleSavedNotice();
  const [inCal, addCal] = useLocalSet('minnabo.eventsInCalendar.v1');
  const [sheet, setSheet] = useState<'more' | 'att' | null>(null);

  const mine = post.authorProfileId === me.id;
  const over = eventOver(post, now);
  const answer = (rsvps.data?.mine ?? null) as Answer | null;
  const going = rsvps.data?.people ?? 0;
  const maybe = rsvps.data?.maybe ?? 0;
  const party = rsvps.data?.myParty ?? 1;
  const answers = rsvps.data?.answers ?? [];
  const saved = savedIds.includes(post.id);
  const photo = photosOf(post)[0];
  const chatOpen = !me.isYouth && (mine || inEventChat(answer)) && (!post.eventAt || Date.parse(post.eventAt) > now - EVENT_CHAT_OPEN_AFTER);
  const showBar = !mine && !over;
  // the toast sits above the bar, which grows with «Hvor mange kommer dere?»
  useToastOffset(showBar ? (answer === 'GOING' ? 230 : 160) : null);

  const pick = (next: Answer) => {
    if (next === answer) return;
    haptics.select();
    setRsvp.mutate(next, {
      onSuccess: () => {
        if (next === 'GOING') toast.success(t.goingToast, { icon: 'check' });
      },
      onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
    });
  };
  const changeParty = (n: number) => {
    const size = Math.max(PARTY_MIN, Math.min(PARTY_MAX, n));
    if (size === party) return;
    haptics.light();
    setParty.mutate(size, { onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)) });
  };
  const save = () => {
    setSheet(null);
    const was = saved;
    toggleSaved.mutate(post.id, {
      onSuccess: () =>
        was
          ? toast.success(nb.xFelles.unsaved, { icon: 'x' })
          : toast.success(nb.xFelles.saved, { icon: 'bookmark', action: { label: nb.xFelles.seeSaved, onPress: () => safePush('/lagrede') } }),
      onError: () => toast.error(nb.toast.genericError),
    });
  };
  const addToCalendar = async () => {
    if (!post.eventAt || inCal.includes(post.id)) return;
    const res = await addAgreementToCalendar({
      title: post.title,
      start: new Date(post.eventAt),
      hours: CALENDAR_HOURS,
      location: post.place,
      notes: post.body,
    });
    if (res.ok) {
      addCal(post.id);
      haptics.success();
      toast.success(t.calAdded, { icon: 'cal' });
    } else toast.error(res.reason === 'denied' ? t.calDenied : t.calFailed);
  };
  const take = (itemId: string, on: boolean, label: string) =>
    itemActions.take.mutate(
      { itemId, take: on },
      {
        onSuccess: () => {
          if (!on) return;
          toast.success(t.tookToast(label.toLowerCase()), { icon: 'check' });
          // taking something along means you come («Jeg tar med» on the board)
          if (!answer && !mine && !over) setRsvp.mutate('GOING');
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );

  const hostName = host?.displayName ?? '';
  const audienceTitle = post.neighbourhoodId ? t.nabolagOnly(nabolag?.place ?? post.place) : t.openFor;
  const audienceSub = post.neighbourhoodId ? t.nabolagOnlySub : t.openForSub(post.municipality);
  const barText = answer === 'GOING' ? (me.isYouth ? t.askGoingYouth : t.askGoing) : answer === 'MAYBE' ? t.askMaybe : answer === 'NOT_GOING' ? t.askNo : t.askTitle;

  return (
    <Screen
      white
      scroll
      contentStyle={styles.noTop}
      footer={
        showBar ? (
          <StickyFooter style={styles.bar}>
            <Text style={styles.barT} accessibilityLiveRegion="polite">
              {barText}
            </Text>
            <View style={styles.seg} accessibilityRole="radiogroup" accessibilityLabel={nb.xFelles.event.replyGroup}>
              {(
                [
                  ['GOING', nb.xFelles.going],
                  ['MAYBE', nb.xFelles.maybe],
                  ['NOT_GOING', nb.xFelles.notGoing],
                ] as [Answer, string][]
              ).map(([value, label]) => {
                const on = answer === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={label}
                    onPress={() => pick(value)}
                    style={({ pressed }) => [styles.segBtn, on && styles.segOn, pressed && styles.pressed]}
                    testID={`event-rsvp-${value}`}
                  >
                    {on ? <Icon name="check" size={16} color={colors.lime} /> : null}
                    <Text style={[styles.segText, on && styles.segTextOn]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {answer === 'GOING' ? (
              <View style={styles.mp}>
                <Text style={styles.mpT}>{t.party}</Text>
                <View style={styles.step}>
                  <IconButton icon="minus" accessibilityLabel={t.fewer} disabled={party <= PARTY_MIN} onPress={() => changeParty(party - 1)} testID="event-party-down" />
                  <Text style={styles.stepN} accessibilityLiveRegion="polite" testID="event-party">
                    {party}
                  </Text>
                  <IconButton icon="plus" accessibilityLabel={t.moreP} disabled={party >= PARTY_MAX} onPress={() => changeParty(party + 1)} testID="event-party-up" />
                </View>
              </View>
            ) : null}
          </StickyFooter>
        ) : null
      }
      scrollProps={{ contentContainerStyle: { paddingBottom: showBar ? (answer === 'GOING' ? 230 : 170) : 60 } }}
      testID="event-screen"
    >
      {/* ---------------------------------------------------------------- the photo */}
      <View style={styles.hero}>
        {photo ? (
          <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
        ) : (
          <View style={styles.heroArt}>
            <Icon name="cal" size={48} color={colors.ink2} />
          </View>
        )}
        <View style={[styles.tb, { top: insets.top + 10 }]}>
          <IconButton icon="left" variant="glass" accessibilityLabel={t.back} onPress={onBack} />
          <View style={styles.acts}>
            <IconButton icon="share" variant="glass" accessibilityLabel={t.share} onPress={() => void shareNotice(post.id, nb.noticeboard.shareText(post.title))} />
            <IconButton icon="more" variant="glass" accessibilityLabel={t.more} onPress={() => setSheet('more')} testID="event-more" />
          </View>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.dt}>
          {post.eventAt ? <DateTile iso={post.eventAt} label={WEEKDAYS[new Date(post.eventAt).getDay()].slice(0, 3)} /> : null}
          <Text style={styles.h1} accessibilityRole="header">
            {post.title}
          </Text>
        </View>
        <Pressable accessibilityRole="link" accessibilityLabel={`${hostName}, ${t.host}`} onPress={() => safePush(`/profil/${post.authorProfileId}`)} style={styles.host}>
          <Avatar initials={host?.initials ?? '·'} uri={host?.avatarUrl} seed={post.authorProfileId} size={36} ring={false} />
          <View style={styles.flex}>
            <Text style={styles.hostName} numberOfLines={1}>
              {hostName}
            </Text>
            <Text style={styles.hostSub} numberOfLines={1}>
              {t.hostLine(org?.name ?? (nabolag ? nb.xFelles.areaNabolag(nabolag.place) : post.place))}
            </Text>
          </View>
        </Pressable>

        <View style={styles.rows}>
          {post.eventAt ? (
            <InfoRow
              icon="clock"
              title={whenLine(post.eventAt)}
              sub={relative(post.eventAt, now)}
              action={over ? undefined : { label: inCal.includes(post.id) ? t.calIn : t.calAdd, onPress: () => void addToCalendar() }}
            />
          ) : null}
          <InfoRow icon="mappin" title={post.place} sub={post.municipality} action={{ label: t.map, onPress: () => void Linking.openURL(mapsUrl(`${post.place}, ${post.municipality}`)) }} />
          <InfoRow icon="users" title={audienceTitle} sub={audienceSub} />
        </View>
        {post.body ? <Text style={styles.p}>{post.body}</Text> : null}

        {mine ? <Text style={styles.note}>{t.yours}</Text> : over ? <Text style={styles.note}>{t.over}</Text> : null}

        {/* ---------------------------------------------------------------- who comes */}
        <SectionHeader title={t.whoComes} inset={false} style={styles.sec} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={nb.xFelles.counts(going, maybe)}
          onPress={() => setSheet('att')}
          disabled={!answers.length}
          style={styles.att}
          testID="event-attendees"
        >
          {answers.length ? (
            <View style={styles.stack}>
              {answers.slice(0, FACES).map((a, i) => (
                <Face key={a.profileId} id={a.profileId} first={i === 0} />
              ))}
              {answers.length > FACES ? (
                <View style={[styles.face, styles.more]}>
                  <Text style={styles.moreText}>{`+${answers.length - FACES}`}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <Text style={styles.attT}>{going || maybe ? nb.xFelles.counts(going, maybe) : nb.xFelles.nobodyYet}</Text>
        </Pressable>

        {/* ---------------------------------------------------------------- who brings what */}
        {items.length ? (
          <>
            <SectionHeader title={t.whoBrings} inset={false} style={styles.sec} />
            {items.map((it) => {
              const mineTake = it.takers.some((x) => x.id === me.id);
              const full = it.takers.length >= Math.max(1, it.needed ?? 1);
              const sub = mineTake ? t.youBring : it.takers.length ? t.brings(it.takers[0].name.split(' ')[0]) : t.free;
              return (
                <View key={it.id} style={styles.br} testID={`event-item-${it.id}`}>
                  <View style={styles.flex}>
                    <Text style={styles.brT}>{it.label}</Text>
                    <Text style={[styles.brS, mineTake && styles.brMe]}>{sub}</Text>
                  </View>
                  {mineTake ? (
                    <Button label={t.untake} size="sm" variant="outline" block={false} onPress={() => take(it.id, false, it.label)} />
                  ) : !full && !over ? (
                    <Button label={t.take} size="sm" variant="fill" block={false} onPress={() => take(it.id, true, it.label)} testID={`event-take-${it.id}`} />
                  ) : null}
                </View>
              );
            })}
          </>
        ) : null}

        {/* ---------------------------------------------------------------- the group chat */}
        {chatOpen ? (
          <Pressable accessibilityRole="link" onPress={() => safePush(`/arrangement/${post.id}/chat`)} style={({ pressed }) => [styles.chat, pressed && styles.pressed]} testID="event-chat">
            <Icon name="msg" size={18} color={colors.ink} />
            <Text style={styles.chatT}>{t.chatRow(answers.length + (mine ? 1 : 0))}</Text>
            <Icon name="right" size={16} color={colors.ink} />
          </Pressable>
        ) : !mine && !over ? (
          <Text style={styles.hint}>{me.isYouth ? t.chatYouth : t.chatHint}</Text>
        ) : null}
      </View>

      {/* ---------------------------------------------------------------- sheets */}
      <Sheet visible={sheet === 'more'} onClose={() => setSheet(null)} kind="menu" testID="event-menu">
        <OptionRow icon={saved ? 'bookmarkf' : 'bookmark'} title={saved ? nb.xFelles.unsave : t.save} onPress={save} testID="event-save" />
        {org ? (
          <OptionRow
            icon="users"
            title={t.about(org.name)}
            onPress={() => {
              setSheet(null);
              safePush('/foreninger');
            }}
          />
        ) : null}
        {!mine ? (
          <OptionRow
            icon="flag"
            title={t.report}
            danger
            last
            onPress={() => {
              setSheet(null);
              safePush(`/rapporter?profil=${post.authorProfileId}`);
            }}
          />
        ) : null}
      </Sheet>
      <Sheet visible={sheet === 'att'} onClose={() => setSheet(null)} title={t.whoComes} scroll heightRatio={0.8} testID="event-att">
        <Attendee id={post.authorProfileId} meId={me.id} sub={t.attHost} />
        {answers.map((a) => (
          <Attendee key={a.profileId} id={a.profileId} meId={me.id} sub={attSub(a)} />
        ))}
      </Sheet>
    </Screen>
  );
}

const attSub = (a: EventAnswer) => (a.status === 'MAYBE' ? t.attMaybe : a.party > 1 ? t.attGoingN(a.party) : t.attGoing);

function InfoRow({ icon, title, sub, action }: { icon: IconName; title: string; sub?: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.r}>
      <View style={styles.ic}>
        <Icon name={icon} size={18} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.rT}>{title}</Text>
        {sub ? <Text style={styles.rS}>{sub}</Text> : null}
      </View>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={8} style={styles.lnk}>
          <Text style={styles.lnkT}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Face({ id, first }: { id: string; first: boolean }) {
  const p = useProfile(id).data;
  return <Avatar initials={p?.initials ?? '·'} uri={p?.avatarUrl} seed={id} size={32} ring style={first ? undefined : styles.over} />;
}

function Attendee({ id, meId, sub }: { id: string; meId: string; sub: string }) {
  const p = useProfile(id).data;
  const name = p?.displayName ?? '';
  return (
    <View style={styles.br}>
      <Avatar initials={p?.initials ?? '·'} uri={p?.avatarUrl} seed={id} size={40} ring={false} me={id === meId} />
      <View style={styles.flex}>
        <Text style={styles.brT}>{id === meId ? t.you(name) : name}</Text>
        <Text style={styles.brS}>{sub}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  noTop: { paddingTop: 0 },
  hero: { height: HERO_H, backgroundColor: colors.sand },
  heroArt: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.warm },
  tb: { position: 'absolute', left: 8, right: 8, flexDirection: 'row', justifyContent: 'space-between' },
  acts: { flexDirection: 'row', gap: 8 },
  body: { paddingTop: 18, paddingHorizontal: screenPadding },
  dt: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  h1: { flex: 1, minWidth: 0, fontFamily: fonts.display, fontSize: 24, lineHeight: 27.6, letterSpacing: -0.24, color: colors.ink },
  host: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, minHeight: MIN_TOUCH },
  hostName: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink },
  hostSub: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 15.6, color: colors.mute },
  rows: { marginTop: 16, borderTopWidth: 1, borderTopColor: colors.line2 },
  r: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  ic: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  rT: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  rS: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
  lnk: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingLeft: 8 },
  lnkT: { fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.ink, textDecorationLine: 'underline' },
  p: { marginTop: 16, fontFamily: fonts.body, fontSize: 15, lineHeight: 23.25, color: colors.ink2 },
  note: { marginTop: 14, fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 18, color: colors.mute },
  sec: { marginTop: space.xxxl }, // a new section, apart from the one above (TestFlight)
  att: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, paddingVertical: 6, minHeight: MIN_TOUCH },
  stack: { flexDirection: 'row' },
  face: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.white },
  over: { marginLeft: -9 },
  more: { marginLeft: -9, backgroundColor: colors.sand },
  moreText: { fontFamily: fonts.bodySemi, fontSize: 11, color: colors.ink },
  attT: { flex: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 16.8, color: colors.ink2 },
  br: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  brT: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  brS: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
  brMe: { color: colors.limeDeep, fontFamily: fonts.bodySemi },
  chat: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, minHeight: 52, paddingHorizontal: 16, borderRadius: radius.input, borderWidth: 1, borderColor: colors.ringInput },
  chatT: { flex: 1, minWidth: 0, fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  hint: { marginTop: 18, fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  bar: { paddingHorizontal: 16, paddingTop: 12 },
  barT: { marginBottom: 10, fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 16.9, color: colors.ink2, textAlign: 'center' },
  seg: { flexDirection: 'row', gap: 8 },
  segBtn: { flex: 1, minWidth: 0, minHeight: 50, borderRadius: 14, backgroundColor: colors.line2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4 },
  segOn: { backgroundColor: colors.ink },
  segText: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  segTextOn: { color: colors.white },
  mp: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.warm },
  mpT: { flex: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  step: { flexDirection: 'row', alignItems: 'center' },
  stepN: { minWidth: 36, textAlign: 'center', fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
});

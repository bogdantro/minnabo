import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import type { CategoryId } from '@/theme/theme';
import type { IconName } from '@/components/ui';
import type { Listing, Review } from '@/domain/types';
import { CATEGORIES, categoryArtId, categoryLabel } from '@/domain/categories';
import { milestonesFor } from '@/domain/milestones';
import { alwaysShowsUp } from '@/domain/reliability';
import { weekdaysLabel } from '@/domain/offer';
import { isOpenListing } from '@/domain/editing';
import nb from '@/i18n/nb';
import { CompletenessCard } from '@/components/profile/CompletenessCard';
import {
  useBlockedProfileIds,
  useCanEndorse,
  useCategoryJobs,
  useConversations,
  useEndorsements,
  useFollowedProfileIds,
  useInviteCount,
  useLendItems,
  useListings,
  useMyListings,
  usePoliceBadge,
  usePortfolio,
  useProfile,
  useReliability,
  useReplyMinutes,
  useReviews,
  useThankCards,
  useToggleBlock,
  useToggleEndorsement,
  useToggleFollow,
  useUpdateProfile,
} from '@/api/queries';
import { useSession } from '@/auth/session';
import { useMyAccount } from '@/auth/identity';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { dayMonthYear, longDate } from '@/lib/datetime';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { categoryLabels, colors, radius, safeTopExtra, screenPadding, shadow, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import { listingPrice } from '@/components/OppdragCard';
import { ProfileReviews, firstName } from '@/components/profile/ProfileReviews';
import { ProfileThanks } from '@/components/ThankCards';
import { useFeatureFlags } from '@/config/featureFlags';
import { PosterRow, ProfilePosterSheet } from '@/components/ShareCards';
import { skillLevel } from '@/components/profile/SkillRings';
import { communityBadgeList } from '@/components/profile/CommunityBadges';
import { useCommunityBadges } from '@/api/communityQueries';
import { PortfolioViewer, VERIF_ART, type VerifKind } from '@/components/profile/ProfileSheets';
import { MenuSheet, SecTitle, StatusStrip, FoldText, type MenuRow } from '@/components/listing/DetailParts';
import {
  Avatar,
  Button,
  Card,
  Chip,
  Dialog,
  GrowBar,
  Icon,
  IconButton,
  KeyValueRow,
  ListGroup,
  ListRow,
  NoteBox,
  PaymentNote,
  Pill,
  Segmented,
  Sheet,
  TextLink,
  Tile,
  Toggle,
  VerifiedIcon,
  pullRefreshControl,
  usePullRefresh,
} from '@/components/ui';
import { Image } from '@/components/ui/Image';

const p27 = nb.oppf.prof;
type View_ = 'me' | 'public';
type SheetKind = 'verif' | 'skill' | 'rel' | 'badges' | 'rev' | 'menu' | null;
const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

/** Category art for an endorsed skill ("Hagearbeid" → hage); `annet` when nothing matches. */
function artForSkill(skill: string): CategoryId {
  const s = skill.toLowerCase();
  const hit = (Object.keys(categoryLabels) as CategoryId[]).find(
    (id) => id !== 'annet' && s.includes(categoryLabel(id).split('/')[0].toLowerCase()),
  );
  if (hit) return hit;
  const cat = CATEGORIES.find((c) => s.includes(c.label.split('/')[0].toLowerCase()));
  return cat ? categoryArtId(cat.slug) : 'annet';
}

/** Only ever «vist», never what the attest says. Behind the flag until the lawyer has answered. */
function PoliceBadge({ profileId }: { profileId: string }) {
  const on = useFeatureFlags().policeCertificate;
  const { data } = usePoliceBadge(profileId, on);
  return data ? <Pill label={nb.police.badge} tone="ok" icon="shield" size="sm" /> : null;
}

/** One skill chip: a category (or an endorsed skill), its finished jobs and its endorsements. */
type Skill = { name: string; icon: CategoryId; jobs: number };

/** Profil (design/2027/screens/Profil.dc.html) – someone else's profile, or your own with a public preview. */
export function ProfileScreen({ profileId, initialTab }: { profileId?: string; initialTab?: 'om' | 'rev' | 'port' }) {
  const pull = usePullRefresh();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const myId = useSession().userId ?? '';
  const me = useCurrentUser();
  const account = useMyAccount().data;
  const id = profileId ?? myId;
  const isSelf = id === myId;
  const { data: profile, isLoading, isError, refetch } = useProfile(id);
  const { data: reviews } = useReviews(id);
  const { data: endorsements } = useEndorsements(id);
  const endorse = useToggleEndorsement(id);
  const canEndorse = !!useCanEndorse(isSelf ? undefined : id).data;
  const { data: followed } = useFollowedProfileIds();
  const toggleFollow = useToggleFollow();
  const blockedIds = useBlockedProfileIds().data ?? [];
  const toggleBlock = useToggleBlock();
  const { data: conversations } = useConversations();
  const update = useUpdateProfile();
  const replyMinutes = useReplyMinutes(id || undefined).data;
  const rel = useReliability(id || undefined).data;
  const invited = useInviteCount(id || undefined).data ?? 0;
  const { data: portfolioItems } = usePortfolio(id || undefined);
  const skillJobs = useCategoryJobs(id).data ?? [];
  const communityBadges = useCommunityBadges(id).data;
  const thanks = useThankCards(id).data ?? [];
  const lendItems = (useLendItems({ ownerId: id }).data ?? []).filter((i) => i.active);
  // «Jonas tilbyr»: their open «Tilbyr hjelp» posts. Youth never see other helpers (rule 5).
  const municipality = profile?.location.municipality;
  const othersOffers = useListings(
    { type: 'SERVICE_OFFER', municipalities: municipality ? [municipality] : undefined },
    undefined,
    !isSelf && !!municipality && !me.isYouth,
  ).data;
  const myOffers = useMyListings('SERVICE_OFFER').data;

  const [poster, setPoster] = useState(false);
  const [view, setView] = useState<View_>('me');
  const [sheet, setSheet] = useState<SheetKind>(initialTab === 'rev' ? 'rev' : null);
  const [skillAt, setSkillAt] = useState(0);
  const [blockAsk, setBlockAsk] = useState(false);
  const [photo, setPhoto] = useState<number | null>(null);
  // «1 år på MinNabo» is counted from when the page opened (render must stay pure)
  const [openedAt] = useState(() => Date.now());

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const close = () => setSheet(null);

  if (!profile) {
    return (
      <FallbackScreen
        status={isError ? 'error' : isLoading ? 'loading' : 'empty'}
        onRetry={() => refetch()}
        emptyText={nb.state.profileNotFound}
        title={nb.profile.title}
      />
    );
  }

  const isPub = !isSelf || view === 'public';
  const preview = isSelf && view === 'public';
  const first = firstName(profile.displayName);
  const reviewList = reviews ?? [];
  const portfolio = portfolioItems ?? [];
  const isFollowing = (followed ?? []).includes(id);
  const blocked = !isSelf && blockedIds.includes(id);
  const conversation = isSelf
    ? undefined
    : [...(conversations ?? [])]
        .filter((c) => c.counterpart.id === id)
        .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))[0];
  const offers: Listing[] = (isSelf ? (myOffers ?? []) : (othersOffers ?? []).filter((l) => l.owner.id === id)).filter((l) =>
    isOpenListing(l.status),
  );

  // ---- actions ----
  const share = async () => {
    try {
      await Clipboard.setStringAsync(Linking.createURL(`/profil/${id}`));
      toast.success(nb.profile.linkCopied, { icon: 'copy' });
    } catch {
      toast.error(nb.toast.genericError);
    }
  };
  const previewTap = () => toast.info(nb.profile.previewTap, { icon: 'eye' });
  const setVacation = (on: boolean) =>
    update.mutate(
      { paused: on },
      {
        onSuccess: () => {
          haptics.success();
          toast.success(on ? nb.profile.vacOnToast : nb.profile.vacOffToast, { icon: on ? 'moon' : 'sun' });
        },
        onError: () => toast.error(nb.toast.genericError),
      },
    );
  const follow = () =>
    toggleFollow.mutate(id, {
      onSuccess: () => {
        haptics.light();
        if (isFollowing) toast.info(p27.unfollowed, { icon: 'x' });
        else toast.success(p27.followed);
      },
      onError: () => toast.error(nb.toast.genericError),
    });
  const setBlocked = (on: boolean) =>
    toggleBlock.mutate(id, {
      onSuccess: () => {
        setBlockAsk(false);
        if (on) toast.info(p27.blockedToast(first), { icon: 'ban', action: { label: p27.seeBlocked, onPress: () => safePush('/blokkerte') } });
        else toast.success(p27.unblocked);
      },
      onError: () => toast.error(nb.toast.genericError),
    });
  // «Send melding»: an existing chat, else Ny samtale about one of their offers. Nothing to point a new chat at → no button.
  const message = conversation
    ? () => safePush(`/chat/${conversation.id}`)
    : offers[0] && !me.isYouth
      ? () => safePush(`/chat/start?listing=${offers[0].id}`)
      : undefined;

  // ---- what the page shows ----
  // Vipps-ID is always there: login is Vipps only (CLAUDE.md rule 3).
  const verifKinds: VerifKind[] = ['VIPPS', ...profile.verifications.filter((v) => v.verified).map((v) => v.kind as VerifKind)];
  const verifDate = (k: VerifKind): string | undefined => {
    const at = k === 'VIPPS' ? profile.onboardedAt : profile.verifications.find((x) => x.kind === k)?.verifiedAt;
    return at ? longDate(at) : undefined;
  };
  const since = profile.memberSinceDate ? new Date(profile.memberSinceDate) : null;
  const sinceYear = since ? String(since.getFullYear()) : profile.memberSince;
  const yearsOn = since ? Math.floor((openedAt - since.getTime()) / YEAR_MS) : 0;

  const endorseList = endorsements ?? profile.endorsements ?? [];
  const jobsFor = (slug: string) => skillJobs.find((j) => j.categorySlug === slug)?.jobs ?? 0;
  const slugs = Array.from(new Set([...(profile.categorySlugs ?? []), ...skillJobs.filter((j) => j.jobs > 0).map((j) => j.categorySlug)]));
  const catSkills: Skill[] = slugs.map((slug) => ({ name: categoryLabel(categoryArtId(slug)), icon: categoryArtId(slug), jobs: jobsFor(slug) }));
  const named = new Set(catSkills.map((s) => s.name.toLowerCase()));
  const skills: Skill[] = [
    ...catSkills,
    ...endorseList.filter((e) => e.count > 0 && !named.has(e.skill.toLowerCase())).map((e) => ({ name: e.skill, icon: artForSkill(e.skill), jobs: 0 })),
  ].sort((a, b) => b.jobs - a.jobs);
  const catLabels = new Set(skills.map((s) => s.name.toLowerCase()));
  const extraServices = (profile.services ?? []).filter((s) => !catLabels.has(s.toLowerCase()));

  const pills: { label: string; icon: IconName }[] = [
    ...(profile.languages?.length ? [{ label: profile.languages.join(', '), icon: 'globe' as IconName }] : []),
    ...(profile.hasCar ? [{ label: nb.profile.hasCar, icon: 'transport' as IconName }] : []),
    ...(weekdaysLabel(profile.availableWeekdays) ? [{ label: nb.availability.free(weekdaysLabel(profile.availableWeekdays)!), icon: 'cal' as IconName }] : []),
    ...(profile.availabilityText ? [{ label: profile.availabilityText, icon: 'clock' as IconName }] : []),
  ];

  const milestones = milestonesFor({
    completedTasks: profile.completedTasks,
    replyMinutes,
    rating: profile.rating,
    alwaysShowsUp: alwaysShowsUp(rel),
    invitedCount: invited,
    sameKommune: !isSelf && !!me.municipality && me.municipality === profile.location.municipality,
  });
  const badgeTiles = [...milestones.map((m) => ({ icon: m.icon, label: m.label })), ...communityBadgeList(communityBadges)];

  // Last-12-months figures when the backend has them (0044); the old overall score otherwise.
  const score = profile.reliability?.score;
  const relBars = (
    [
      { label: p27.relLabels.showsUp, value: rel?.showsUp ?? score },
      { label: p27.relLabels.onTime, value: rel?.onTime },
      { label: p27.relLabels.completes, value: rel?.completes },
    ] as { label: string; value: number | undefined }[]
  ).filter((x): x is { label: string; value: number } => x.value != null);
  const relBasis = rel?.completed ?? profile.reliability?.completed ?? 0;

  const rating = profile.rating?.count ? profile.rating : null;
  const menuRows: MenuRow[] = isSelf
    ? [
        { icon: 'share', title: p27.share, onPress: share },
        { icon: 'gear', title: p27.settings, onPress: () => safePush('/innstillinger') },
      ]
    : [
        { icon: 'share', title: p27.share, onPress: share },
        { icon: 'flag', title: p27.report(first), subtitle: p27.reportSub(first), onPress: () => safePush(`/rapporter?profil=${id}`) },
        { icon: 'ban', title: blocked ? p27.unblockRow : p27.block(first), danger: true, onPress: () => (blocked ? setBlocked(false) : setBlockAsk(true)) },
      ];

  return (
    <View style={styles.wrap}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 48 + insets.bottom }}
        refreshControl={pullRefreshControl(pull)}
        showsVerticalScrollIndicator={false}
      >
        {/* `.navbar` */}
        <View style={[styles.nav, { paddingTop: insets.top + safeTopExtra }]}>
          <IconButton icon="back" variant="ghost" accessibilityLabel={nb.a11y.back} onPress={back} />
          <View style={styles.flex} />
          <IconButton icon="more" variant="ghost" accessibilityLabel={p27.more} onPress={() => setSheet('menu')} />
        </View>

        {isSelf && !isPub && profile.paused ? (
          <View style={[styles.px, styles.mb12]}>
            <NoteBox icon="moon" tone="warn">
              {nb.profile.vacBanner}
            </NoteBox>
            <TextLink label={nb.profile.vacTurnOff} onPress={() => setVacation(false)} />
          </View>
        ) : null}

        {/* `.pf-head` */}
        <View style={styles.head}>
          <Avatar initials={profile.initials} uri={profile.avatarUrl} size={96} seed={profile.id} verified me={isSelf} />
          <Text style={[text.h1, styles.mt14, styles.center]} accessibilityRole="header">
            {profile.displayName}
          </Text>
          <Text style={[styles.small, styles.mt6, styles.center]}>{p27.placeSince(profile.location.place || profile.location.municipality, sinceYear)}</Text>
          <Pressable accessibilityRole="button" onPress={() => setSheet('verif')} style={({ pressed }) => [styles.ver, pressed && styles.dim]}>
            <VerifiedIcon size={18} />
            <Text style={styles.verText}>{p27.vipps}</Text>
            <Icon name="right" size={15} color={colors.mute} />
          </Pressable>
          <View style={styles.pillRow}>
            <PoliceBadge profileId={profile.id} />
            {isPub && profile.paused ? <Pill label={nb.profile.onVacation} tone="warn" icon="moon" /> : null}
            {profile.youthAge != null ? <Pill label={nb.youth.marker(profile.youthAge)} tone="dark" icon="shield" size="sm" /> : null}
          </View>
        </View>

        <View style={[styles.px, styles.mt10]}>
          {/* `.group.pf-stats` */}
          <View style={[styles.stats, shadow.card]}>
            <Stat
              value={rating ? rating.average.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '–'}
              star={!!rating}
              label={rating ? nb.profile.statReviews(rating.count) : p27.noRating}
            />
            <Stat value={String(profile.completedTasks ?? 0)} label={nb.oppf.offer.jobs} line />
            <Stat value={nb.oppf.offer.years(yearsOn)} label={nb.oppf.offer.onApp} line />
          </View>

          {/* own profile: edit, the public preview switch */}
          {isSelf ? (
            <View style={styles.mt12}>
              {!preview ? <Button label={nb.profile.edit} variant="white" icon="edit" onPress={() => safePush('/profil/rediger')} /> : null}
              <Segmented
                accessibilityLabel={nb.profile.viewLabel}
                value={view}
                onChange={setView}
                options={[
                  { value: 'me', label: nb.profile.viewMe },
                  { value: 'public', label: nb.profile.viewPub, icon: 'eye' },
                ]}
                style={styles.mt12}
              />
              {preview ? <Text style={[text.note, styles.mt8]}>{nb.profile.previewNote}</Text> : null}
            </View>
          ) : null}

          {/* `.pf-btns` – what a neighbour sees (a tap in the preview only explains) */}
          {isPub && !blocked ? (
            <View style={styles.btns}>
              {preview ? (
                <Button label={p27.follow} variant="white" icon="plus" onPress={previewTap} style={styles.flex} />
              ) : (
                <>
                  {message ? <Button label={p27.sendMsg} variant="ink" icon="msg" onPress={message} style={styles.flex} /> : null}
                  <Button
                    label={isFollowing ? p27.following : p27.follow}
                    variant={isFollowing ? 'fill' : 'white'}
                    icon={isFollowing ? 'check' : 'plus'}
                    block={!message}
                    loading={toggleFollow.isPending}
                    onPress={follow}
                    style={message ? undefined : styles.flex}
                  />
                </>
              )}
            </View>
          ) : null}
          {blocked ? (
            <View style={styles.mt12}>
              <NoteBox icon="ban" tone="danger">
                <Text style={text.bodySemi}>{p27.blocked(first)}</Text>
              </NoteBox>
              <TextLink label={p27.unblock} onPress={() => setBlocked(false)} />
            </View>
          ) : null}
        </View>

        {/* own: how complete the profile is, Feriemodus, private details */}
        {isSelf && !preview ? (
          <View style={styles.mt16}>
            <CompletenessCard profile={profile} portfolioCount={portfolio.length} />
            <View style={[styles.px, styles.mt12]}>
              <Card pad style={styles.vac}>
                <Tile icon="moon" size={40} tone={profile.paused ? 'lime' : 'fill'} />
                <View style={styles.flex}>
                  <Text style={text.title}>{nb.profile.vacTitle}</Text>
                  <Text style={[styles.small, styles.mt2]}>{profile.paused ? nb.profile.vacOnDesc : nb.profile.vacOffDesc}</Text>
                </View>
                <Toggle value={!!profile.paused} onValueChange={setVacation} accessibilityLabel={nb.profile.vacTitle} disabled={update.isPending} />
              </Card>
            </View>
          </View>
        ) : null}

        {/* about + skills */}
        {profile.presentation || skills.length || extraServices.length || pills.length ? (
          <View style={styles.sec}>
            <SecTitle title={p27.about(first)} />
            <View style={styles.px}>
              {profile.presentation ? <FoldText lines={2}>{profile.presentation}</FoldText> : null}
              {skills.length || extraServices.length ? (
                <View style={[styles.wrap8, styles.mt8]} accessibilityLabel={p27.skills}>
                  {skills.map((s, i) => (
                    <Chip
                      key={s.name}
                      icon={s.icon as IconName}
                      label={p27.skillChip(s.name, s.jobs)}
                      onPress={() => {
                        setSkillAt(i);
                        setSheet('skill');
                      }}
                    />
                  ))}
                  {extraServices.map((s) => (
                    <Pill key={s} label={s} tone="line" />
                  ))}
                </View>
              ) : null}
              {pills.length ? (
                <View style={[styles.wrap8, styles.mt12]}>
                  {pills.map((pl) => (
                    <Pill key={pl.label} label={pl.label} icon={pl.icon} tone="neutral" />
                  ))}
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* «Jonas tilbyr» */}
        {offers.length ? (
          <View style={styles.sec}>
            <SecTitle title={isSelf ? p27.offersMine : p27.offers(first)} />
            <View style={styles.px}>
              <ListGroup>
                {offers.map((l) => {
                  const pr = listingPrice(l);
                  return (
                    <ListRow
                      key={l.id}
                      icon={categoryArtId(l.category.slug) as IconName}
                      title={l.title}
                      subtitle={[[pr.label, pr.value].filter(Boolean).join(' ').toLowerCase(), l.location.place || l.location.municipality].filter(Boolean).join(' · ')}
                      onPress={() => safePush(`/oppdrag/${l.id}`)}
                      chevron
                    />
                  );
                })}
              </ListGroup>
              <PaymentNote style={styles.mt12} />
            </View>
          </View>
        ) : null}

        {/* portefølje rail */}
        {portfolio.length || !isPub ? (
          <View style={styles.sec}>
            <View style={styles.secRow}>
              <Text style={text.sectionTitle} accessibilityRole="header">
                {p27.portfolio}
              </Text>
              {portfolio.length ? <Text style={styles.cnt}>{p27.photos(portfolio.length)}</Text> : null}
            </View>
            {portfolio.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
                {portfolio.flatMap((item, i) =>
                  (item.beforeUrl
                    ? [
                        { uri: item.beforeUrl, cap: p27.before(item.title), key: `${item.id}-b` },
                        { uri: item.afterUrl, cap: p27.after(item.title), key: `${item.id}-a` },
                      ]
                    : [{ uri: item.afterUrl, cap: item.title, key: item.id }]
                  ).map((pic) => (
                    <Pressable
                      key={pic.key}
                      accessibilityRole="imagebutton"
                      accessibilityLabel={item.beforeUrl ? nb.profile.portOpenTitle(item.title) : item.title}
                      onPress={() => setPhoto(i)}
                      style={styles.pic}
                    >
                      <Image source={{ uri: pic.uri }} style={styles.picImg} resizeMode="cover" accessibilityIgnoresInvertColors />
                      <Text style={styles.picCap} numberOfLines={1}>
                        {pic.cap}
                      </Text>
                    </Pressable>
                  )),
                )}
              </ScrollView>
            ) : null}
            {!isPub ? (
              <View style={[styles.px, styles.mt12]}>
                <Button label={p27.addPhotos} variant="white" icon="plus" onPress={() => safePush('/profil/rediger')} />
              </View>
            ) : null}
          </View>
        ) : null}

        {/* reviews */}
        <View style={styles.sec}>
          <SecTitle title={p27.reviews} action={reviewList.length ? p27.seeAll(reviewList.length) : undefined} onAction={() => setSheet('rev')} />
          <View style={styles.px}>
            {reviewList.length ? (
              <ListGroup>
                {reviewList.slice(0, 2).map((r) => (
                  <TopReview key={r.id} review={r} />
                ))}
              </ListGroup>
            ) : (
              <Text style={styles.small}>{p27.noReviews}</Text>
            )}
          </View>
        </View>

        {/* more: reliability, badges + thanks, lending */}
        <View style={[styles.px, styles.sec]}>
          <ListGroup>
            <ListRow icon="clock" title={p27.rel} subtitle={relBars[0] ? p27.relSub(relBars[0].value) : p27.relNone} onPress={() => setSheet('rel')} chevron />
            <ListRow icon="award" title={p27.badges} subtitle={p27.badgesSub(badgeTiles.length, thanks.length)} onPress={() => setSheet('badges')} chevron />
            {lendItems.length ? (
              <ListRow
                icon="package"
                title={p27.lends}
                subtitle={lendItems.slice(0, 3).map((i) => i.title).join(', ')}
                onPress={() => safePush(`/utlan?profil=${id}`)}
                chevron
              />
            ) : null}
          </ListGroup>
        </View>

        {/* own: private details and the poster */}
        {!isPub ? (
          <View style={[styles.px, styles.sec]}>
            <Text style={[text.sectionTitle, styles.mb12]} accessibilityRole="header">
              {nb.profile.privateEyebrow}
            </Text>
            <Card pad>
              {account?.phoneMasked ? <KeyValueRow label={nb.profile.privPhone} value={account.phoneMasked} /> : null}
              {account?.emailMasked ? <KeyValueRow label={nb.profile.privEmail} value={account.emailMasked} /> : null}
              <KeyValueRow label={nb.profile.privHome} value={profile.homeNotes ? nb.profile.privHomeShared : nb.profile.privNone} last />
              <TextLink label={nb.profile.privEdit} onPress={() => safePush('/profil/rediger')} />
            </Card>
            {!me.isYouth ? (
              <View style={styles.mt12}>
                <PosterRow onPress={() => setPoster(true)} />
                <ProfilePosterSheet
                  visible={poster}
                  onClose={() => setPoster(false)}
                  id={profile.id}
                  name={profile.displayName}
                  initials={profile.initials}
                  avatarUrl={profile.avatarUrl}
                  place={profile.location.place || profile.location.municipality}
                  skills={(profile.categorySlugs ?? []).map((c) => categoryLabel(categoryArtId(c)))}
                />
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      <StatusStrip />

      <MenuSheet visible={sheet === 'menu'} onClose={close} rows={menuRows} testID="profile-menu" />

      <Dialog
        visible={blockAsk}
        onClose={() => setBlockAsk(false)}
        title={p27.blockTitle(first)}
        body={p27.blockBody(first)}
        confirmLabel={p27.blockConfirm}
        confirmVariant="danger"
        cancelLabel={nb.common.cancel}
        loading={toggleBlock.isPending}
        onConfirm={() => setBlocked(true)}
      />

      {/* verification */}
      <Sheet visible={sheet === 'verif'} onClose={close} title={p27.verifTitle}>
        {verifKinds.map((k) => (
          <View key={k} style={styles.vrow}>
            <Tile icon={VERIF_ART[k].icon} size={40} />
            <View style={styles.flex}>
              <Text style={text.bodySemi}>{nb.profile.verif[k].title}</Text>
              <Text style={[styles.small, styles.mt2]}>
                {k === 'VIPPS' ? p27.verifVippsSub(verifDate(k)) : k === 'BUSINESS' ? p27.verifBusinessSub : p27.verifContactSub}
              </Text>
            </View>
            <Icon name="check" size={20} color={colors.okText} />
          </View>
        ))}
        <Text style={[styles.cap, styles.mt8]}>{p27.verifNever}</Text>
        <Button
          label={p27.readMore}
          variant="fill"
          onPress={() => {
            close();
            safePush('/verifisering');
          }}
          style={styles.mt16}
        />
      </Sheet>

      {/* skill */}
      {skills[skillAt] ? (
        <SkillSheet
          visible={sheet === 'skill'}
          onClose={close}
          skill={skills[skillAt]}
          endorsement={endorseList.find((e) => e.skill === skills[skillAt].name)}
          canEndorse={!isSelf && canEndorse}
          onEndorse={() => endorse.mutate(skills[skillAt].name)}
        />
      ) : null}

      {/* reliability */}
      <Sheet visible={sheet === 'rel'} onClose={close} title={p27.rel}>
        {relBars.length ? (
          relBars.map((b) => (
            <View key={b.label} style={styles.relRow}>
              <Text style={[text.body, styles.relLabel]}>{b.label}</Text>
              <GrowBar fill={b.value / 100} color={colors.ink} height={6} style={styles.flex} />
              <Text style={[text.bodySemi, styles.relVal]}>{`${b.value} %`}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.small}>{p27.relNone}</Text>
        )}
        <Text style={[styles.cap, styles.mt10]}>{p27.relBasis(relBasis)}</Text>
      </Sheet>

      {/* badges + thanks */}
      <Sheet visible={sheet === 'badges'} onClose={close} title={p27.badges} scroll>
        {badgeTiles.length ? (
          <View style={styles.badges}>
            {badgeTiles.map((b) => (
              <View key={b.label} style={styles.badge} accessible accessibilityLabel={b.label}>
                <Icon name={b.icon} size={22} color={colors.ink} />
                <Text style={styles.badgeText}>{b.label}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.small}>{p27.noBadges}</Text>
        )}
        {thanks.length ? (
          <>
            <Text style={styles.lbl}>{p27.thanks}</Text>
            <ProfileThanks profileId={profile.id} />
          </>
        ) : null}
      </Sheet>

      {/* all reviews */}
      <Sheet visible={sheet === 'rev'} onClose={close} title={p27.reviews} scroll heightRatio={0.9}>
        <ProfileReviews profile={profile} reviews={reviewList} />
      </Sheet>

      <PortfolioViewer items={portfolio} index={photo} onIndex={setPhoto} onClose={() => setPhoto(null)} />
    </View>
  );
}

/** One of the three numbers in `.pf-stats`. */
function Stat({ value, label, star, line }: { value: string; label: string; star?: boolean; line?: boolean }) {
  return (
    <View style={[styles.stat, line && styles.statLine]} accessible accessibilityLabel={`${value} ${label}`}>
      <View style={styles.statV}>
        <Text style={text.statMd}>{value}</Text>
        {star ? <Icon name="star" size={16} color={colors.ink} filled /> : null}
      </View>
      <Text style={styles.statL}>{label}</Text>
    </View>
  );
}

/** `.pf-rev` – a review on the page itself: who, when, stars and two lines of text. */
function TopReview({ review }: { review: Review }) {
  const from = useProfile(review.fromProfileId).data;
  return (
    <View style={styles.rev}>
      <View style={styles.revHead}>
        <Avatar initials={from?.initials ?? 'N'} uri={from?.avatarUrl} seed={review.fromProfileId} size={40} />
        <View style={styles.flex}>
          <Text style={text.title} numberOfLines={1}>
            {from?.displayName ?? nb.questions.neighbour}
          </Text>
          <Text style={styles.cap}>{dayMonthYear(review.createdAt)}</Text>
        </View>
        <View style={styles.statV} accessible accessibilityLabel={nb.profile.starsAria(review.rating)}>
          <Icon name="star" size={14} color={colors.ink} filled />
          <Text style={text.bodySemi}>{review.rating}</Text>
        </View>
      </View>
      {review.comment ? (
        <Text style={[text.body, styles.mt10]} numberOfLines={2}>
          {review.comment}
        </Text>
      ) : null}
    </View>
  );
}

/** The skill sheet: level, jobs to the next level, and «Anbefal» for a nabo with a finished avtale. */
function SkillSheet({
  visible,
  onClose,
  skill,
  endorsement,
  canEndorse,
  onEndorse,
}: {
  visible: boolean;
  onClose: () => void;
  skill: Skill;
  endorsement?: { count: number; byMe?: boolean };
  canEndorse: boolean;
  onEndorse: () => void;
}) {
  const { level, progress, next } = skillLevel(skill.jobs);
  const mine = !!endorsement?.byMe;
  const recs = endorsement?.count ?? 0;
  return (
    <Sheet visible={visible} onClose={onClose} title={skill.name}>
      <View style={styles.between}>
        <Text style={text.title}>{level ? p27.levels[level] : p27.skillNone}</Text>
        <Text style={styles.small}>{p27.skillJobs(skill.jobs)}</Text>
      </View>
      <GrowBar fill={progress} color={colors.ink} height={6} style={styles.mt10} />
      <Text style={[styles.cap, styles.mt8]}>{next !== null ? p27.skillNext(next - skill.jobs, p27.levels[level + 1]) : p27.skillTop}</Text>
      <Card flat style={styles.recCard}>
        <Icon name="thumb" size={20} color={colors.ink} />
        <Text style={[styles.small, styles.flex, styles.ink]}>{p27.recs(recs)}</Text>
        {canEndorse || mine ? (
          <Chip
            label={mine ? p27.recommended : p27.recommend}
            selected={mine}
            size="sm"
            accessibilityLabel={nb.profile.recommendAria(skill.name, mine)}
            onPress={canEndorse ? onEndorse : undefined}
          />
        ) : null}
      </Card>
      <Text style={[styles.cap, styles.mt10]}>{p27.recNote}</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  px: { paddingHorizontal: screenPadding },
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  dim: { opacity: 0.7 },
  ink: { color: colors.ink },
  mt2: { marginTop: 2 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  mb12: { marginBottom: 12 },
  small: { ...text.tSmall, color: colors.mute },
  cap: { ...text.cap, color: colors.mute },
  nav: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 6 },
  // `.pf-head`
  head: { alignItems: 'center', paddingHorizontal: screenPadding, paddingTop: 4 },
  ver: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, marginTop: 2, paddingHorizontal: 4 },
  verText: { ...text.bodySemi, color: colors.ink },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  // `.group.pf-stats`
  stats: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.card, paddingVertical: 16 },
  stat: { flex: 1, alignItems: 'center', gap: 5 },
  statLine: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line2 },
  statV: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statL: { ...text.cap, color: colors.mute, textAlign: 'center' },
  btns: { flexDirection: 'row', gap: 8, marginTop: 12 },
  vac: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  sec: { marginTop: 32 },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: screenPadding, marginBottom: 12 },
  cnt: { ...text.cap, color: colors.mute },
  wrap8: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // portefølje rail (`.pf-pic`)
  rail: { gap: 10, paddingHorizontal: screenPadding },
  pic: { width: 150 },
  picImg: { width: 150, height: 150, borderRadius: radius.tile64, backgroundColor: colors.fill },
  picCap: { ...text.cap, color: colors.ink2, marginTop: 8 },
  // `.pf-rev`
  rev: { padding: 16 },
  revHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // sheets
  vrow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line2 },
  relRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  relLabel: { width: 88 },
  relVal: { width: 48, textAlign: 'right' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { width: '31.5%', alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 6, borderRadius: radius.m, backgroundColor: colors.fill },
  badgeText: { ...text.cap, color: colors.ink, textAlign: 'center' },
  lbl: { ...text.cap, color: colors.mute, marginTop: 22, marginBottom: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  recCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 22, paddingVertical: 14, paddingHorizontal: 16 },
});

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import type { CategoryId } from '@/theme/theme';
import type { IconName } from '@/components/ui';
import type { Listing } from '@/domain/types';
import { CATEGORIES, categoryArtId, categoryLabel } from '@/domain/categories';
import { milestonesFor } from '@/domain/milestones';
import { alwaysShowsUp } from '@/domain/reliability';
import { weekdaysLabel } from '@/domain/offer';
import { isOpenListing } from '@/domain/editing';
import { memberSinceYear } from '@/domain/memberSince';
import nb from '@/i18n/nb';
import { languagesLabel } from '@/i18n/nbXProfil';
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
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { categoryLabels, colors, fonts, screenPadding, text } from '@/theme/theme';
import { FallbackScreen } from '@/components/FallbackScreen';
import { AllReviewsSheet } from '@/components/profile/ProfileReviews';
import { JobPhotoGrid, OfferRow, ReviewCard27, ReviewTabs, SeeAllLink, XdSection, XdStats, firstName, ratingText, useReviewRoles, type JobPhoto, type ReviewRole } from '@/components/profile/Profile27';
import { ProfileThanks } from '@/components/ThankCards';
import { useFeatureFlags } from '@/config/featureFlags';
import { PosterRow, ProfilePosterSheet } from '@/components/ShareCards';
import { skillLevel } from '@/components/profile/SkillRings';
import { communityBadgeList } from '@/components/profile/CommunityBadges';
import { useCommunityBadges } from '@/api/communityQueries';
import { PortfolioViewer, VERIF_ART, type VerifKind } from '@/components/profile/ProfileSheets';
import { FoldPara } from '@/components/listing/Detail27';
import {
  Avatar,
  Button,
  Card,
  Chip,
  ConfirmSheet,
  GrowBar,
  Icon,
  IconButton,
  KeyValueRow,
  NoteBox,
  OptionRow,
  PaymentNote,
  Pill,
  Segmented,
  Sheet,
  SubHeader,
  TextLink,
  Tile,
  Toggle,
  pullRefreshControl,
  usePullRefresh,
} from '@/components/ui';

const x = nb.xProfil.prof;
const p27 = nb.oppf.prof;
type View_ = 'me' | 'public';
type SheetKind = 'ver' | 'skill' | 'rel' | 'badges' | 'all' | 'menu' | null;
/** Reviews on the page itself, before «Se alle». */
const PAGE_REVIEWS = 3;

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

/** «Snøfreser», «Trillebår», «Stige» -> «Snøfreser», «trillebår», «stige» (names like «iPad» or «DAB-radio» stay as typed). */
const midSentence = (title: string, i: number) => (i > 0 && /^\p{Lu}\p{Ll}/u.test(title) ? title[0].toLocaleLowerCase('nb-NO') + title.slice(1) : title);

/** Only ever «vist», never what the attest says. Behind the flag until the lawyer has answered. */
function PoliceBadge({ profileId }: { profileId: string }) {
  const on = useFeatureFlags().policeCertificate;
  const { data } = usePoliceBadge(profileId, on);
  return data ? <Pill label={nb.police.badge} tone="green" icon="shield" /> : null;
}

/** One skill pill: a category (or an endorsed skill) and its finished jobs. */
type Skill = { name: string; icon: CategoryId; jobs: number };

/**
 * Profil (design/final-2027/source/Ny-Profil.html) – someone else's profile, or your own with a public preview.
 * Rating, review count, jobs and «medlem siden» come from the same profile record as every other screen.
 */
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
  const reviewList = useReviews(id).data ?? [];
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
  const portfolio = usePortfolio(id || undefined).data ?? [];
  const skillJobs = useCategoryJobs(id).data ?? [];
  const communityBadges = useCommunityBadges(id).data;
  const thanks = useThankCards(id).data ?? [];
  const lendItems = (useLendItems({ ownerId: id }).data ?? []).filter((i) => i.active);
  const { helper, client } = useReviewRoles(id, reviewList);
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
  const [sheet, setSheet] = useState<SheetKind>(initialTab === 'rev' ? 'all' : null);
  const [skillAt, setSkillAt] = useState(0);
  const [confirm, setConfirm] = useState<'block' | 'unblock' | null>(null);
  const [photo, setPhoto] = useState<number | null>(null);
  // the tab with reviews opens first (a nabo who has only posted oppdrag has none «Som hjelper»)
  const [tab, setTab] = useState<ReviewRole | null>(null);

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
  const isFollowing = (followed ?? []).includes(id);
  const blocked = !isSelf && blockedIds.includes(id);
  const role: ReviewRole = tab ?? (helper.length || !client.length ? 'h' : 'o');
  const conversation = isSelf
    ? undefined
    : [...(conversations ?? [])].filter((c) => c.counterpart.id === id).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))[0];
  const offers: Listing[] = (isSelf ? (myOffers ?? []) : (othersOffers ?? []).filter((l) => l.owner.id === id)).filter((l) => isOpenListing(l.status));

  // ---- actions ----
  const share = async () => {
    close();
    try {
      await Clipboard.setStringAsync(Linking.createURL(`/profil/${id}`));
      toast.success(x.linkCopied, { icon: 'copy' });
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
        toast.success(isFollowing ? x.removedFast : x.addedFast);
      },
      onError: () => toast.error(nb.toast.genericError),
    });
  const setBlocked = (on: boolean) =>
    toggleBlock.mutate(id, {
      onSuccess: () => {
        setConfirm(null);
        if (on) toast.info(x.blockedToast(first), { icon: 'ban', action: { label: p27.seeBlocked, onPress: () => safePush('/blokkerte') } });
        else toast.success(x.unblockedToast);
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
  const sinceYear = memberSinceYear(profile);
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
    ...(profile.languages?.length ? [{ label: languagesLabel(profile.languages), icon: 'globe' as IconName }] : []),
    ...(profile.hasCar ? [{ label: nb.profile.hasCar, icon: 'transport' as IconName }] : []),
    ...(weekdaysLabel(profile.availableWeekdays) ? [{ label: nb.availability.free(weekdaysLabel(profile.availableWeekdays)!), icon: 'cal' as IconName }] : []),
    ...(profile.availabilityText ? [{ label: profile.availabilityText, icon: 'clock' as IconName }] : []),
  ];

  const reliable = alwaysShowsUp(rel);
  const milestones = milestonesFor({
    completedTasks: profile.completedTasks,
    replyMinutes,
    rating: profile.rating,
    alwaysShowsUp: reliable,
    invitedCount: invited,
    sameKommune: !isSelf && !!me.municipality && me.municipality === profile.location.municipality,
  });
  const topRated = milestones.some((m) => m.key === 'top');
  const badgeRows = [
    ...milestones.map((m) => ({ icon: m.icon as IconName, title: m.label, sub: x.badgeInfo[m.key] })),
    ...communityBadgeList(communityBadges).map((b) => ({ icon: b.icon, title: b.label, sub: undefined as string | undefined })),
  ];

  // Last-12-months figure when the backend has it (0044); the old overall score otherwise.
  const showsUp = rel?.showsUp ?? profile.reliability?.score;
  const relTotal = rel?.completed ?? profile.reliability?.completed ?? 0;
  const relKept = showsUp != null ? Math.round((relTotal * showsUp) / 100) : 0;

  const rating = profile.rating?.count ? profile.rating : null;
  const shownReviews = (role === 'h' ? helper : client).slice(0, PAGE_REVIEWS);

  // job photos two by two: a before/after pair is two tiles
  const jobPhotos: JobPhoto[] = portfolio.flatMap((item, i) =>
    item.beforeUrl
      ? [
          { key: `${item.id}-b`, uri: item.beforeUrl, caption: p27.before(item.title), index: i },
          { key: `${item.id}-a`, uri: item.afterUrl, caption: p27.after(item.title), index: i },
        ]
      : [{ key: item.id, uri: item.afterUrl, caption: item.title, index: i }],
  );

  // «Anbefal Jonas» recommends them for their main skill (endorsements are per skill; only after an avtale together)
  const mainSkill = skills[0]?.name;
  const mainEndorsement = endorseList.find((e) => e.skill === mainSkill);
  const recommendedByMe = !!mainEndorsement?.byMe;
  const recommend = () => {
    close();
    if (!mainSkill) return;
    endorse.mutate(mainSkill, {
      onSuccess: () => toast.success(recommendedByMe ? x.unrecommendedToast : x.recommendedToast(first)),
      onError: () => toast.error(nb.toast.genericError),
    });
  };

  const lendLine = lendItems.length ? x.lendsLine(lendItems.slice(0, 3).map((i, n) => midSentence(i.title, n))) : '';

  return (
    <View style={styles.wrap}>
      {/* `.xtop` – the empty title is not a header: the name is */}
      <SubHeader
        title=""
        titleIsHeader={false}
        onBack={back}
        actions={
          <>
            <IconButton icon="share" variant="flat" accessibilityLabel={x.shareA11y} onPress={() => void share()} />
            <IconButton icon="more" variant="flat" accessibilityLabel={x.moreA11y} onPress={() => setSheet('menu')} />
          </>
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 + insets.bottom }} refreshControl={pullRefreshControl(pull)} showsVerticalScrollIndicator={false}>
        {isSelf && !isPub && profile.paused ? (
          <View style={[styles.px, styles.mb12]}>
            <NoteBox icon="moon" tone="warn">
              {nb.profile.vacBanner}
            </NoteBox>
            <TextLink label={nb.profile.vacTurnOff} onPress={() => setVacation(false)} />
          </View>
        ) : null}

        {/* `.pf-hd` */}
        <View style={styles.head}>
          <View style={styles.avWrap}>
            <Avatar initials={profile.initials} uri={profile.avatarUrl} size={104} seed={profile.id} me={isSelf} />
            <Pressable accessibilityRole="button" accessibilityLabel={x.verifiedA11y} onPress={() => setSheet('ver')} hitSlop={8} style={styles.verBadge} testID="profile-verified">
              <Icon name="check" size={16} color={colors.white} />
            </Pressable>
          </View>
          <Text style={styles.name} accessibilityRole="header">
            {profile.displayName}
          </Text>
          <Text style={styles.since}>{x.placeSince(profile.location.place || profile.location.municipality, sinceYear)}</Text>
          <View style={styles.badges}>
            <Pill label={x.vippsPill} tone="green" icon="verified" iconFilled={false} />
            {topRated ? <Pill label={nb.milestones.top} tone="lime" icon="award" /> : null}
            {reliable ? <Pill label={nb.milestones.reliable} tone="sand" /> : null}
            <PoliceBadge profileId={profile.id} />
            {isPub && profile.paused ? <Pill label={nb.profile.onVacation} tone="warn" icon="moon" /> : null}
            {profile.youthAge != null ? <Pill label={nb.youth.marker(profile.youthAge)} tone="ink" icon="shield" /> : null}
          </View>
        </View>

        {/* `.xd-stats` */}
        <XdStats
          style={styles.stats}
          items={[
            { value: rating ? ratingText(rating.average) : '–', star: !!rating, label: rating ? nb.profile.statReviews(rating.count) : x.noRating, onPress: () => setSheet('all'), testID: 'profile-stat-reviews' },
            { value: String(profile.completedTasks ?? 0), label: x.jobs },
            { value: showsUp != null ? x.percent(showsUp) : '–', label: x.showsUp, onPress: () => setSheet('rel'), testID: 'profile-stat-rel' },
          ]}
        />

        {/* `.pf-acts` – what a neighbour sees (a tap in the preview only explains) */}
        {isPub && !blocked ? (
          <View style={styles.acts}>
            {preview ? (
              <Button label={x.addFast} variant="outline" icon="plus" onPress={previewTap} style={styles.act} />
            ) : (
              <>
                {message ? <Button label={x.sendMsg} variant="ink" icon="msg" onPress={message} style={styles.act} /> : null}
                <Button
                  label={isFollowing ? x.isFast : x.addFast}
                  variant={isFollowing ? 'fill' : 'outline'}
                  icon={isFollowing ? 'check' : 'plus'}
                  accessibilityLabel={x.fastA11y}
                  loading={toggleFollow.isPending}
                  onPress={follow}
                  style={styles.act}
                />
              </>
            )}
          </View>
        ) : null}
        {blocked ? (
          <View style={[styles.px, styles.mt18]}>
            <NoteBox icon="ban" tone="danger">
              <Text style={text.bodySemi}>{p27.blocked(first)}</Text>
            </NoteBox>
            <TextLink label={p27.unblock} onPress={() => setConfirm('unblock')} />
          </View>
        ) : null}

        {/* own profile: edit and the public preview switch */}
        {isSelf ? (
          <View style={[styles.px, styles.mt18]}>
            {!preview ? <Button label={nb.profile.edit} variant="outline" icon="edit" onPress={() => safePush('/profil/rediger')} /> : null}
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

        {/* own: how complete the profile is, Feriemodus */}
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

        {/* room between the name and buttons and the first section, so they don't read as one block (TestFlight, 2027-01-01) */}
        <View style={[styles.px, styles.body]}>
          {/* «Om Jonas» + skills */}
          {profile.presentation || skills.length || extraServices.length || pills.length ? (
            <XdSection title={p27.about(first)}>
              {profile.presentation ? <FoldPara chevron={false}>{profile.presentation}</FoldPara> : null}
              {skills.length || extraServices.length || pills.length ? (
                <View style={styles.skills} accessibilityLabel={p27.skills}>
                  {skills.map((s, i) => (
                    <Pressable
                      key={s.name}
                      accessibilityRole="button"
                      accessibilityLabel={p27.skillChip(s.name, s.jobs)}
                      onPress={() => {
                        setSkillAt(i);
                        setSheet('skill');
                      }}
                      hitSlop={3}
                    >
                      <Pill label={p27.skillChip(s.name, s.jobs)} icon={s.icon as IconName} tone="sand" />
                    </Pressable>
                  ))}
                  {extraServices.map((s) => (
                    <Pill key={s} label={s} tone="sand" />
                  ))}
                  {pills.map((pl) => (
                    <Pill key={pl.label} label={pl.label} icon={pl.icon} tone="sand" />
                  ))}
                </View>
              ) : null}
            </XdSection>
          ) : null}

          {/* «Jonas tilbyr» */}
          {offers.length ? (
            <XdSection title={isSelf ? p27.offersMine : p27.offers(first)}>
              {offers.map((l, i) => (
                <OfferRow key={l.id} listing={l} last={i === offers.length - 1} onPress={() => safePush(`/oppdrag/${l.id}`)} />
              ))}
            </XdSection>
          ) : null}

          {/* «Bilder fra jobber» */}
          {jobPhotos.length || !isPub ? (
            <XdSection title={x.photosTitle} side={jobPhotos.length ? <Text style={styles.xsm}>{p27.photos(jobPhotos.length)}</Text> : undefined}>
              {jobPhotos.length ? <JobPhotoGrid photos={jobPhotos} onOpen={setPhoto} /> : null}
              {!isPub ? <Button label={p27.addPhotos} variant="outline" icon="plus" onPress={() => safePush('/profil/rediger')} style={jobPhotos.length ? styles.mt12 : undefined} /> : null}
            </XdSection>
          ) : null}

          {/* «Vurderinger» */}
          <XdSection title={p27.reviews} side={reviewList.length ? <SeeAllLink label={p27.seeAll(rating?.count ?? reviewList.length)} onPress={() => setSheet('all')} /> : undefined}>
            {reviewList.length ? (
              <>
                <ReviewTabs value={role} onChange={setTab} helper={helper.length} client={client.length} />
                {shownReviews.map((r) => (
                  <ReviewCard27 key={r.id} review={r} role={role} profile={profile} />
                ))}
                {!shownReviews.length ? <Text style={styles.small}>{x.noneInTab}</Text> : null}
              </>
            ) : (
              <Text style={styles.small}>{p27.noReviews}</Text>
            )}
          </XdSection>

          {/* «Låner ut» */}
          {lendItems.length ? (
            <XdSection title={x.lends}>
              <Pressable accessibilityRole="link" accessibilityLabel={x.lendsA11y(first)} onPress={() => safePush(`/utlan?profil=${id}`)}>
                <Text style={text.odPara}>{lendLine}</Text>
              </Pressable>
            </XdSection>
          ) : null}

          {/* «Merker og takk» */}
          <XdSection last={isPub}>
            <Pressable accessibilityRole="button" onPress={() => setSheet('badges')} style={({ pressed }) => [styles.xrow, pressed && styles.dim]}>
              <Icon name="award" size={22} color={colors.ink} />
              <View style={styles.flex}>
                <Text style={styles.xrowB}>{x.badges}</Text>
                <Text style={styles.xrowSmall}>{x.badgesSub(badgeRows.length, thanks.length)}</Text>
              </View>
              <Icon name="right" size={18} color={colors.mute} />
            </Pressable>
          </XdSection>

          {/* own: private details and the poster */}
          {!isPub ? (
            <XdSection title={nb.profile.privateEyebrow} last>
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
            </XdSection>
          ) : null}
        </View>

        {/* rule 4: prices are shown above */}
        <PaymentNote divider />
      </ScrollView>

      {/* ⋯ */}
      <Sheet visible={sheet === 'menu'} onClose={close} kind="menu" testID="profile-menu">
        {isSelf ? (
          <>
            <OptionRow icon="share" title={p27.share} onPress={() => void share()} />
            <OptionRow
              icon="gear"
              title={p27.settings}
              onPress={() => {
                close();
                safePush('/innstillinger');
              }}
              last
            />
          </>
        ) : (
          <>
            {mainSkill && (canEndorse || recommendedByMe) ? (
              <OptionRow icon="thumb" title={recommendedByMe ? x.recommended : x.recommend(first)} sub={x.recommendSub(first)} onPress={recommend} />
            ) : null}
            <OptionRow icon="share" title={p27.share} onPress={() => void share()} />
            <OptionRow
              icon="flag"
              title={x.report(first)}
              onPress={() => {
                close();
                safePush(`/rapporter?profil=${id}`);
              }}
            />
            <OptionRow
              icon="ban"
              title={blocked ? x.unblockRow : x.block(first)}
              sub={x.blockSub(first)}
              danger
              last
              onPress={() => {
                close();
                setConfirm(blocked ? 'unblock' : 'block');
              }}
            />
          </>
        )}
      </Sheet>

      {/* «Blokkere Jonas?» / «Oppheve blokkeringen?» – the same confirm as in Chat */}
      <ConfirmSheet
        visible={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === 'unblock' ? x.unblockTitle : x.blockTitle(first)}
        body={confirm === 'unblock' ? x.unblockBody(first) : x.blockBody(first)}
        confirmLabel={confirm === 'unblock' ? x.unblockLabel : x.blockLabel}
        cancelLabel={nb.common.cancel}
        loading={toggleBlock.isPending}
        onConfirm={() => setBlocked(confirm !== 'unblock')}
      />

      {/* «Bekreftet informasjon» */}
      <Sheet visible={sheet === 'ver'} onClose={close} title={x.verTitle}>
        <InfoOpt icon="verified" tone="ok" title={x.verName} sub={profile.displayName} />
        <InfoOpt icon="phone" tone="ok" title={x.verPhone} sub={x.verPhoneSub} />
        {profile.verifications
          .filter((v) => v.verified && v.kind in VERIF_ART && v.kind !== 'PHONE')
          .map((v) => (
            <InfoOpt key={v.kind} icon={VERIF_ART[v.kind as VerifKind].icon} tone="ok" title={nb.profile.verif[v.kind as VerifKind].title} sub={v.kind === 'BUSINESS' ? p27.verifBusinessSub : p27.verifContactSub} />
          ))}
        {profile.youthAge == null ? <InfoOpt icon="check" tone="ok" title={x.verAdult} /> : null}
        <Text style={[styles.xsm, styles.mt12]}>{x.verNever}</Text>
        {isSelf ? (
          <Button
            label={p27.readMore}
            variant="fill"
            onPress={() => {
              close();
              safePush('/verifisering');
            }}
            style={styles.mt16}
          />
        ) : null}
      </Sheet>

      {/* skill: level and «Anbefal» for that skill */}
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

      {/* «Pålitelighet» */}
      <Sheet visible={sheet === 'rel'} onClose={close} title={x.relTitle}>
        <View style={styles.relBox}>
          <Icon name="check" size={22} color={colors.odSentText} />
          <View style={styles.flex}>
            <Text style={styles.relB}>{showsUp != null ? x.relBox(showsUp) : x.relNone}</Text>
            {showsUp != null ? <Text style={styles.relSmall}>{x.relBoxSub(relKept, relTotal)}</Text> : null}
          </View>
        </View>
        <Text style={[styles.xsm, styles.mt12]}>{x.relNote}</Text>
      </Sheet>

      {/* «Merker og takk» */}
      <Sheet visible={sheet === 'badges'} onClose={close} title={x.badges} scroll>
        {badgeRows.map((b, i) => (
          <InfoOpt key={b.title} icon={b.icon} tone="lime" title={b.title} sub={b.sub} last={i === badgeRows.length - 1 && !thanks.length} />
        ))}
        {thanks.length ? <ThanksRow fromIds={thanks.map((t) => t.fromProfileId)} /> : null}
        {!badgeRows.length && !thanks.length ? <Text style={styles.small}>{p27.noBadges}</Text> : null}
        {thanks.length ? <ProfileThanks profileId={profile.id} style={styles.mt16} /> : null}
      </Sheet>

      {/* «Se alle 18» */}
      <AllReviewsSheet visible={sheet === 'all'} onClose={close} profile={profile} reviews={reviewList} role={role} onRole={setTab} />

      <PortfolioViewer items={portfolio} index={photo} onIndex={setPhoto} onClose={() => setPhoto(null)} />
    </View>
  );
}

/** `.xopt` without an action: a tinted 40 px tile, a bold line and a quiet one (the information sheets). */
function InfoOpt({ icon, tone, title, sub, last = false }: { icon: IconName; tone: 'ok' | 'lime'; title: string; sub?: string; last?: boolean }) {
  const t = tone === 'ok' ? { bg: colors.okTint, fg: colors.ok } : { bg: colors.limeTint, fg: colors.limeDeep };
  return (
    <View style={[styles.opt, !last && styles.optLine]} accessible accessibilityLabel={sub ? `${title}, ${sub}` : title}>
      <View style={[styles.optIc, { backgroundColor: t.bg }]}>
        <Icon name={icon} size={20} color={t.fg} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.optB}>{title}</Text>
        {sub ? <Text style={styles.optSmall}>{sub}</Text> : null}
      </View>
    </View>
  );
}

/** «2 takk · Fra Kari og Grete» – the first two senders by first name. */
function ThanksRow({ fromIds }: { fromIds: string[] }) {
  const ids = Array.from(new Set(fromIds));
  const a = useProfile(ids[0] ?? '').data;
  const b = useProfile(ids[1] ?? '').data;
  const names = [a, b].filter(Boolean).map((p) => firstName(p!.displayName));
  return <InfoOpt icon="heart" tone="lime" title={x.thanksN(fromIds.length)} sub={names.length ? x.thanksFrom(names) : undefined} last />;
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
  wrap: { flex: 1, backgroundColor: colors.surface },
  px: { paddingHorizontal: screenPadding },
  flex: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.7 },
  ink: { color: colors.ink },
  mt2: { marginTop: 2 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  mb12: { marginBottom: 12 },
  small: { ...text.tSmall, color: colors.mute },
  cap: { ...text.cap, color: colors.mute },
  xsm: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute },
  // `.pf-hd`
  head: { alignItems: 'center', paddingTop: 8, paddingHorizontal: screenPadding },
  avWrap: { width: 104, height: 104 },
  verBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.ok,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.surface,
  },
  name: { marginTop: 14, fontFamily: fonts.display, fontSize: 26, lineHeight: 28.6, letterSpacing: -0.52, color: colors.ink, textAlign: 'center' },
  since: { marginTop: 6, fontFamily: fonts.body, fontSize: 14, lineHeight: 18.2, color: colors.mute, textAlign: 'center' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 10 },
  stats: { marginTop: 18, marginHorizontal: screenPadding },
  // `.pf-acts`
  acts: { flexDirection: 'row', gap: 8, marginTop: 18, marginHorizontal: screenPadding },
  body: { marginTop: 24 },
  // Sized by content with tighter sides so «Send melding» + «Legg til fast» fit on one line at 360 pt
  // (change log round 11); at 390 pt the spare room is shared, so they look nearly equal like the board.
  act: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', paddingHorizontal: 12 },
  vac: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  skills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  // `.xrow`
  xrow: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56 },
  xrowB: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 20, color: colors.ink },
  xrowSmall: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 17.55, color: colors.mute },
  // sheets
  opt: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, paddingHorizontal: 2 },
  optLine: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  optIc: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  optB: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, color: colors.ink },
  optSmall: { marginTop: 2, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.2, color: colors.mute },
  relBox: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.okTint },
  relB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.odSentText },
  relSmall: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.odSentText },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  recCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 22, paddingVertical: 14, paddingHorizontal: 16 },
});

/**
 * Meg – the fifth tab (design/final-2027/source/Ny-Meg.html, variants Ny-Meg-Mangler and Ny-Meg-Ferie).
 * Profile card, «Fullfør profilen», «Tilgjengelig for småjobber», four tiles, «Tilbud du har sendt», then the
 * Hjem og naboer / Tillit og trygghet / Innstillinger / Støtte lists and «Logg ut». Adults only; a youth
 * account has its own Meg inside /ung. Every count reads the same source as the screen it opens (change log §3).
 */
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import Svg, { Circle } from 'react-native-svg';
import nb from '@/i18n/nb';
import { HEADING_2 } from '@/lib/a11yLevel';
import { signOut } from '@/auth/session';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { useSeniorMode } from '@/lib/seniorMode';
import { useTrustedContacts } from '@/lib/trustedContacts';
import { completenessPct, completenessSteps } from '@/domain/profileCompleteness';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import {
  useAgreedSum,
  useFollowedProfileIds,
  useGuardianLinks,
  useMyAgreements,
  useMyListings,
  usePortfolio,
  useProfile,
  useReceivedProposals,
  useSavedListingIds,
  useSavedNoticeIds,
  useSavedSearches,
  useSentProposals,
  useUnreadNotificationCount,
  useUpdateProfile,
} from '@/api/queries';
import { formatPrice } from '@/domain/price';
import { activeListingCount, isNewOffer } from '@/domain/myListings';
import { colors, fonts, meaningIcons, radius, sizes, text } from '@/theme/theme';
import { Avatar, Button, Dialog, Icon, IconButton, LargeHeader, Pill, Screen, Sheet, Toggle, type IconName } from '@/components/ui';
import { InviteSheet } from '@/components/oppdrag/HomeSheets';

const t = nb.meg;
const x = nb.main.meg;

/** «Året ditt» is the finished year from December until the end of January, as in the old Meny. */
const recapSeason = (d: Date) => d.getMonth() === 11 || d.getMonth() === 0;

const WEEKDAYS = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
const MONTHS = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
/** 2027-01-11 -> «mandag 11. januar» */
const longDay = (d: Date) => `${WEEKDAYS[d.getDay()]} ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
/** 2027-01-11 -> «11. januar» */
const dayMonthLong = (d: Date) => `${d.getDate()}. ${MONTHS[d.getMonth()]}`;
/** 2027-01-11 -> «11. jan» */
const dayMonthShort = (d: Date) => `${d.getDate()}. ${MONTHS[d.getMonth()].slice(0, 3)}`;

type Duration = (typeof x.durations)[number];
/** The morning the person shows again: today + the duration, at midnight. «Til jeg slår av» has none. */
function holidayEnd(d: Duration, now = new Date()): Date | null {
  if (!('days' in d) && !('months' in d)) return null;
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if ('days' in d && d.days) end.setDate(end.getDate() + d.days);
  if ('months' in d && d.months) end.setMonth(end.getMonth() + d.months);
  return end;
}

/** `.mg-done .ring` – a lime-d arc for how far the profile is; flat stroke, no gradient (rule 7). */
function ProgressRing({ pct }: { pct: number }) {
  const size = 44;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={styles.ring}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.sand2} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.limeD}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${(c * pct) / 100} ${c}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={styles.ringText} maxFontSizeMultiplier={1.2}>
        {t.pct(pct)}
      </Text>
    </View>
  );
}

/** `.mg-card` – icon on top, title and a short line at the bottom; ink when it is «Året ditt», neutral when locked. */
function MegTile({
  icon,
  title,
  sub,
  badge,
  ink = false,
  locked = false,
  onPress,
  testID,
}: {
  icon: IconName;
  title: string;
  sub: string;
  badge?: { label: string; a11y: string };
  ink?: boolean;
  locked?: boolean;
  onPress?: () => void;
  testID?: string;
}) {
  const body = (
    <>
      <Icon name={icon} size={24} color={ink ? colors.lime : locked ? colors.mute : colors.ink} />
      {badge ? <Pill label={badge.label} tone="red" style={styles.tileBadge} /> : null}
      <View>
        {/* a long title may take two lines on a narrow phone (360 pt) rather than end in «…» */}
        <Text style={[styles.tileTitle, ink && styles.onInk]} numberOfLines={2} maxFontSizeMultiplier={1.4}>
          {title}
        </Text>
        <Text style={[styles.tileSub, ink && styles.onInkSub]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
          {sub}
        </Text>
      </View>
    </>
  );
  // a locked tile is not a button (change log round 11): it only says when it opens
  if (locked)
    return (
      <View style={styles.tile} accessible accessibilityLabel={`${title}, ${sub}`} accessibilityState={{ disabled: true }} testID={testID}>
        {body}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${sub}${badge ? `, ${badge.a11y}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, ink && styles.tileInk, pressed && (ink ? styles.tileInkPressed : styles.pressed)]}
      testID={testID}
    >
      {body}
    </Pressable>
  );
}

/** `.mg-it` – a plain list row: icon, title (+ small line), a value or a control, and a chevron when it opens something. */
function MegRow({
  icon,
  title,
  sub,
  value,
  valueAdd = false,
  right,
  onPress,
  last = false,
  testID,
}: {
  icon: IconName;
  title: string;
  sub?: string;
  value?: string;
  valueAdd?: boolean;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
  testID?: string;
}) {
  const inner = (
    <>
      {/* `filled={false}`: the outline «verified» badge (i-verified), not the avatar mark */}
      <Icon name={icon} size={24} color={colors.ink} filled={false} />
      <View style={styles.rowTx}>
        <Text style={styles.rowTitle}>{title}</Text>
        {sub ? <Text style={styles.rowSub}>{sub}</Text> : null}
      </View>
      {value ? <Text style={[styles.rowVal, valueAdd && styles.rowValAdd]}>{value}</Text> : null}
      {right}
      {onPress ? <Icon name="right" size={18} color={colors.mute} /> : null}
    </>
  );
  if (!onPress) return <View style={[styles.row, !last && styles.rowLine]}>{inner}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, sub, value].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && styles.pressed]}
      testID={testID}
    >
      {inner}
    </Pressable>
  );
}

/** `.mg-h` – a group title, a level-2 heading (the screen's one level-1 header is «Meg»). */
function GroupTitle({ children }: { children: string }) {
  return (
    <Text style={styles.gh} {...HEADING_2}>
      {children}
    </Text>
  );
}

export function MegScreen() {
  const me = useCurrentUser();
  const profile = useProfile(me.id).data;
  const portfolio = usePortfolio(me.id).data ?? [];
  const { contacts } = useTrustedContacts();
  const notifUnread = useUnreadNotificationCount();
  const agreements = useMyAgreements().data ?? [];
  const myTasks = useMyListings('TASK_REQUEST').data ?? [];
  const myOffers = useMyListings('SERVICE_OFFER').data ?? [];
  const received = useReceivedProposals().data ?? [];
  const sent = useSentProposals(!!me.id).data ?? [];
  // «Lagrede» counts what the Lagrede screen shows: oppføringer, innlegg, søk and hjelpere (change log §3)
  const savedListings = useSavedListingIds().data ?? [];
  const savedNotices = useSavedNoticeIds().data ?? [];
  const savedSearches = useSavedSearches().data ?? [];
  const savedHelpers = useFollowedProfileIds().data ?? [];
  const followedYouths = (useGuardianLinks(!!me.id).data?.youths ?? []).length;
  const now = new Date();
  const agreedSum = useAgreedSum(now.getFullYear()).data;
  const updateProfile = useUpdateProfile();
  const [senior, setSenior] = useSeniorMode();

  // optimistic: the switches move at once and fall back if saving fails
  const [availLocal, setAvailLocal] = useState<boolean | null>(null);
  const [vacLocal, setVacLocal] = useState<{ on: boolean; until?: string } | null>(null);
  const avail = availLocal ?? profile?.availableForJobs ?? true;
  const vacation = vacLocal?.on ?? !!profile?.paused;
  const vacationUntil = vacLocal ? vacLocal.until : profile?.pausedUntil;
  const [sheet, setSheet] = useState<'vacation' | 'simple' | 'invite' | 'logout' | null>(null);
  const [duration, setDuration] = useState<Duration['key']>('2w');
  const [loggingOut, setLoggingOut] = useState(false);

  const save = (patch: { availableForJobs?: boolean; paused?: boolean; pausedUntil?: string | null }, undo: () => void, done: () => void) =>
    updateProfile.mutate(patch, {
      onSuccess: done,
      onError: () => {
        undo();
        toast.error(t.saveError);
      },
    });

  const toggleAvail = (on: boolean) => {
    setAvailLocal(on);
    save({ availableForJobs: on }, () => setAvailLocal(null), () => toast.success(on ? x.availOnToast : x.availOffToast, { icon: on ? 'check' : 'eye' }));
  };
  // on: pick how long first (Ny-Meg-Ferie); off: at once
  const toggleVacation = (on: boolean) => {
    if (on) {
      setDuration('2w');
      setSheet('vacation');
      return;
    }
    setVacLocal({ on: false });
    save({ paused: false }, () => setVacLocal(null), () => toast.success(x.vacationOffToast, { icon: 'sun' }));
  };
  const picked = x.durations.find((d) => d.key === duration) ?? x.durations[1];
  const pickedEnd = holidayEnd(picked, now);
  const startVacation = () => {
    const until = pickedEnd?.toISOString();
    setSheet(null);
    setVacLocal({ on: true, until });
    save({ paused: true, pausedUntil: until ?? null }, () => setVacLocal(null), () => {
      haptics.success();
      toast.success(x.vacationOnToast(pickedEnd ? dayMonthShort(pickedEnd) : undefined), { icon: 'umbrella' });
    });
  };
  const toggleSimple = (on: boolean) => {
    if (on) {
      setSheet('simple');
      return;
    }
    setSenior(false);
    toast.success(x.simpleOffToast);
  };
  const startSimple = () => {
    setSheet(null);
    setSenior(true);
    toast.success(x.simpleOnToast);
    // Enkel visning is the simple start page itself
    router.replace('/');
  };

  const logout = async () => {
    setLoggingOut(true);
    try {
      await signOut();
      setSheet(null);
      router.replace('/velkommen');
    } finally {
      setLoggingOut(false);
    }
  };

  const go = (route: string) => router.push(route as never);
  // one number per fact: «7 aktive» on the tile, the new tilbud only in the red pill (change log §3)
  // the same selector as the «Aktive» tab and the «N nye tilbud» rows on Mine oppføringer
  const activeListings = activeListingCount(me.isYouth ? myOffers : [...myTasks, ...myOffers]);
  const newOffers = received.filter((p) => isNewOffer(p)).length;
  const waitingOffers = sent.filter((p) => p.status === 'SENT').length;
  const next = agreements.find((a) => !a.fullyCompleted && a.scheduledText);
  const savedTotal = savedListings.length + savedNotices.length + savedSearches.length + savedHelpers.length;
  const jobs = profile?.completedTasks ?? 0;
  const rating = profile?.rating?.count ? profile.rating.average.toFixed(1).replace('.', ',') : null;
  const isNew = !rating && !jobs;
  // «Medlem siden» is the year the account was made
  const sinceYear = profile ? (profile.memberSinceDate ? String(new Date(profile.memberSinceDate).getFullYear()) : profile.memberSince) : '';
  const steps = profile ? completenessSteps(profile, portfolio.length, contacts.length > 0) : [];
  const pct = profile ? completenessPct(steps) : 100;
  const missing = steps.filter((s) => !s.done).map((s) => s.id);
  const finishSub = missing.includes('photo') && missing.includes('bio') ? x.finishStart : missing.includes('photo') ? x.finishPhoto : (steps.find((s) => !s.done)?.sub ?? '');
  const place = profile?.location.place ?? profile?.location.municipality ?? '';
  const recapYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const version = Constants.expoConfig?.version ?? '';
  const untilDate = vacationUntil ? new Date(vacationUntil) : null;

  return (
    <Screen scroll statusCover spacer="nav" testID="meg">
      <LargeHeader
        title={t.title}
        actions={<IconButton variant="card" icon="bell" accessibilityLabel={t.bell(notifUnread)} dot={notifUnread > 0} onPress={() => go('/varsler')} />}
      />

      {/* `.mg-prof` */}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t.profileA11y(me.displayName, !!me.id)}
        onPress={() => go('/profil')}
        style={({ pressed }) => [styles.prof, pressed && styles.pressed]}
        testID="meg-profile"
      >
        <View>
          <Avatar initials={me.initials} uri={me.avatarUrl} me size={72} />
          {/* every account is verified with Vipps (rule 3) */}
          <View style={styles.v} accessible accessibilityLabel={x.verifiedA11y}>
            <Icon name="check" size={14} color={colors.white} strokeWidth={3} />
          </View>
        </View>
        <View style={styles.profTx}>
          <Text style={styles.profName} numberOfLines={2}>
            {me.displayName}
          </Text>
          <Text style={styles.profSub} numberOfLines={1}>
            {place ? x.placeLine(place) : x.showProfile}
          </Text>
          {isNew ? (
            <Pill label={x.newMember} tone="sand" style={styles.newPill} />
          ) : (
            <View style={styles.st}>
              {rating ? (
                <View style={styles.stItem}>
                  <Icon name="star" size={13} color={colors.ink} filled />
                  <Text style={styles.stText}>{rating}</Text>
                </View>
              ) : null}
              <Text style={styles.stText}>{x.jobs(jobs)}</Text>
              {sinceYear ? <Text style={styles.stText}>{x.since(sinceYear)}</Text> : null}
            </View>
          )}
        </View>
        <Icon name="right" size={18} color={colors.mute} />
      </Pressable>

      {pct < 100 ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${t.finishA11y(pct)}. ${finishSub}`}
          onPress={() => go('/profil/rediger')}
          style={({ pressed }) => [styles.done, pressed && styles.donePressed]}
          testID="meg-finish"
        >
          <ProgressRing pct={pct} />
          <View style={styles.rowTx}>
            <Text style={styles.doneTitle}>{t.finish}</Text>
            <Text style={styles.doneSub}>{finishSub}</Text>
          </View>
          <Icon name="right" size={16} color={colors.mute} />
        </Pressable>
      ) : null}

      {/* `.mg-avail` */}
      <View style={styles.avail}>
        <View style={[styles.availIc, !avail && styles.availIcOff]}>
          <Icon name="hand" size={20} color={avail ? colors.limeD : colors.mute} />
        </View>
        <View style={styles.rowTx}>
          <Text style={styles.availTitle}>{avail ? x.availOn : x.availOff}</Text>
          <Text style={styles.availSub}>{avail ? x.availOnSub : x.availOffSub}</Text>
        </View>
        <Toggle value={avail} onValueChange={toggleAvail} accessibilityLabel={t.avail} testID="meg-avail" />
      </View>

      {/* `.mg-grid` – two rows of two */}
      <View style={styles.grid}>
        <View style={styles.gridRow}>
          <MegTile
            icon="clip"
            title={t.tiles.listings}
            sub={x.listingsSub(activeListings)}
            badge={newOffers ? { label: x.newOffers(newOffers), a11y: x.newOffersA11y(newOffers) } : undefined}
            onPress={() => go('/mine')}
            testID="tile-listings"
          />
          <MegTile icon="cal" title={t.tiles.agreements} sub={next?.scheduledText ?? x.agreementsNone} onPress={() => go('/avtaler')} testID="tile-agreements" />
        </View>
        <View style={styles.gridRow}>
          <MegTile icon={meaningIcons.savedListing} title={t.tiles.saved} sub={x.savedSub(savedTotal)} onPress={() => go('/lagrede')} testID="tile-saved" />
          {jobs ? (
            <MegTile
              icon="sparkle"
              title={t.tiles.recap}
              sub={recapSeason(now) ? x.recapReady(recapYear) : x.recapSoFar(now.getFullYear())}
              ink
              onPress={() => go('/aret-ditt')}
              testID="tile-recap"
            />
          ) : (
            <MegTile icon="sparkle" title={t.tiles.recap} sub={x.recapLocked} locked testID="tile-recap" />
          )}
        </View>
      </View>

      <View style={[styles.list, styles.mt12]}>
        <MegRow icon="tag" title={x.offersSent} sub={x.offersSentSub(waitingOffers)} onPress={() => go('/tilbud-sendt')} last testID="row-offers-sent" />
      </View>

      <GroupTitle>{t.homeGroup}</GroupTitle>
      <View style={styles.list}>
        <MegRow icon="home" title={t.household} sub={x.householdSub} onPress={() => go('/husstand')} />
        <MegRow icon="tag" title={t.agreedSum} value={agreedSum ? formatPrice({ amountMinor: agreedSum.totalMinor, currency: 'NOK' }) : undefined} onPress={() => go('/avtalt-sum')} />
        <MegRow icon={meaningIcons.lend} title={t.lend} sub={x.lendSub} onPress={() => go('/utlan')} />
        <MegRow icon="users" title={t.followed} sub={followedYouths ? undefined : x.followedNone} value={followedYouths ? String(followedYouths) : undefined} onPress={() => go('/foresatt')} />
        {me.id ? <MegRow icon="share" title={t.invite} onPress={() => setSheet('invite')} last testID="row-invite" /> : null}
      </View>

      <GroupTitle>{t.trustGroup}</GroupTitle>
      <View style={styles.list}>
        <MegRow icon="verified" title={t.verify} right={<Pill label={t.verifyValue} tone="green" icon="check" />} onPress={() => go('/verifisering')} />
        <MegRow icon="shield" title={t.safety} onPress={() => go('/sikkerhet')} />
        <MegRow
          icon={meaningIcons.trustedContacts}
          title={t.contacts}
          sub={contacts.length ? undefined : x.contactsNone}
          value={contacts.length ? String(contacts.length) : x.contactsAdd}
          valueAdd={!contacts.length}
          onPress={() => go('/trygge-kontakter')}
        />
        <MegRow icon="ban" title={t.blocked} onPress={() => go('/blokkerte')} />
        <MegRow icon="lock" title={t.privacy} onPress={() => go('/personvern')} last />
      </View>

      <GroupTitle>{t.settingsGroup}</GroupTitle>
      <View style={styles.list}>
        <MegRow icon="bell" title={t.notifPrefs} onPress={() => go('/varslinger')} />
        <MegRow
          icon="umbrella"
          title={t.vacation}
          sub={vacation ? x.vacationOnSub(untilDate ? dayMonthLong(untilDate) : undefined) : x.vacationOffSub}
          right={<Toggle value={vacation} onValueChange={toggleVacation} accessibilityLabel={t.vacation} disabled={updateProfile.isPending} testID="meg-vacation" />}
        />
        <MegRow icon="eye" title={t.simple} sub={x.simpleSub} right={<Toggle value={senior} onValueChange={toggleSimple} accessibilityLabel={t.simple} testID="meg-simple" />} />
        <MegRow icon="gear" title={t.account} onPress={() => go('/innstillinger')} last />
      </View>

      <GroupTitle>{x.support}</GroupTitle>
      <View style={styles.list}>
        <MegRow icon="info" title={t.help} onPress={() => go('/hjelp')} />
        <MegRow icon="file" title={t.terms} onPress={() => go('/vilkar')} last />
      </View>

      {/* `.mg-out` */}
      <View style={styles.out}>
        <Pressable accessibilityRole="button" onPress={() => setSheet('logout')} hitSlop={10} style={styles.outBtn} testID="meg-logout">
          <Text style={styles.outText}>{t.logout}</Text>
        </Pressable>
        {version ? <Text style={styles.version}>{t.version(version)}</Text> : null}
      </View>

      {/* Ny-Meg-Ferie */}
      <Sheet visible={sheet === 'vacation'} onClose={() => setSheet(null)} hideClose testID="vacation-sheet">
        <View style={styles.feh}>
          <View style={styles.fehIc}>
            <Icon name="umbrella" size={24} color={colors.limeD} />
          </View>
          <View style={styles.rowTx}>
            <Text style={styles.fehTitle} {...HEADING_2}>
              {t.vacation}
            </Text>
            <Text style={styles.fehSub}>{x.vacationLead}</Text>
          </View>
          <IconButton icon="x" variant="ghost" accessibilityLabel={x.close} onPress={() => setSheet(null)} />
        </View>
        <View style={styles.fel}>
          {x.vacationPoints.map((p) => (
            <View key={p.text} style={styles.felRow}>
              <Icon name={p.icon as IconName} size={18} color={colors.ink2} />
              <Text style={styles.felText}>{p.text}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.lab}>{x.howLong}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={x.howLong} style={styles.fed}>
          {[x.durations.slice(0, 2), x.durations.slice(2)].map((pair, i) => (
            <View key={i} style={styles.fedRow}>
              {pair.map((d) => {
                const on = duration === d.key;
                return (
                  <Pressable
                    key={d.key}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={d.label}
                    onPress={() => setDuration(d.key)}
                    style={[styles.fedBtn, on && styles.fedBtnOn]}
                    testID={`vacation-${d.key}`}
                  >
                    <Text style={[styles.fedText, on && styles.fedTextOn]} numberOfLines={1}>
                      {d.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <View style={styles.feb}>
          <Icon name="cal" size={18} color={colors.limeInk} />
          <Text style={styles.febText}>{x.visibleAgain(pickedEnd ? longDay(pickedEnd) : undefined)}</Text>
        </View>
        <Button label={x.vacationGo} onPress={startVacation} style={styles.mt16} testID="vacation-go" />
      </Sheet>

      {/* Enkel visning */}
      <Sheet visible={sheet === 'simple'} onClose={() => setSheet(null)} title={t.simple} testID="simple-sheet">
        <View style={styles.envp} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={styles.envpHello}>{x.simpleHello(me.displayName.split(' ')[0])}</Text>
          <View style={styles.envpBtn}>
            <Icon name="plus" size={24} color={colors.lime} />
            <Text style={styles.envpBtnText}>{x.simpleNeed}</Text>
          </View>
          <View style={[styles.envpBtn, styles.envpBtnS]}>
            <Icon name="hand" size={24} color={colors.ink} />
            <Text style={[styles.envpBtnText, styles.envpBtnTextS]}>{x.simpleHelp}</Text>
          </View>
          <View style={[styles.envpBtn, styles.envpBtnS]}>
            <Icon name="msg" size={24} color={colors.ink} />
            <Text style={[styles.envpBtnText, styles.envpBtnTextS]}>{x.simpleMessages}</Text>
          </View>
        </View>
        {x.simplePoints.map((p, i) => (
          <View key={p.text} style={[styles.pt, i < x.simplePoints.length - 1 && styles.rowLine]}>
            <View style={styles.ptIc}>
              <Icon name={p.icon as IconName} size={20} color={colors.ink} />
            </View>
            <Text style={text.optTitle}>{p.text}</Text>
          </View>
        ))}
        <Button label={x.simpleGo} onPress={startSimple} style={styles.mt14} testID="simple-go" />
      </Sheet>

      {me.id ? <InviteSheet visible={sheet === 'invite'} onClose={() => setSheet(null)} userId={me.id} kommune={profile?.location.municipality ?? ''} /> : null}

      <Dialog
        visible={sheet === 'logout'}
        onClose={() => setSheet(null)}
        title={t.logoutTitle}
        body={t.logoutBody}
        cancelLabel={t.cancel}
        confirmLabel={t.logout}
        onConfirm={logout}
        loading={loggingOut}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  mt12: { marginTop: 12 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  pressed: { backgroundColor: colors.pressTint },
  rowTx: { flex: 1, minWidth: 0 },
  // `.mg-prof`: white card, 1 px ring, radius 24, padding 20
  prof: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 20, marginHorizontal: 20, padding: 20, borderRadius: radius.hero, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.ringIb },
  v: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.ok,
    borderWidth: 3,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profTx: { flex: 1, minWidth: 0 },
  profName: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24.2, letterSpacing: -0.44, color: colors.ink },
  profSub: { marginTop: 5, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.2, color: colors.mute },
  newPill: { alignSelf: 'flex-start', marginTop: 10 },
  st: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4, marginTop: 10 },
  stItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stText: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 16, color: colors.ink },
  // `.mg-done`
  done: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12, marginHorizontal: 20, paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.card, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  donePressed: { backgroundColor: colors.sand },
  ring: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ringText: { fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 14, color: colors.ink },
  doneTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  doneSub: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.ink2 },
  // `.mg-avail`
  avail: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12, marginHorizontal: 20, padding: 16, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line },
  availIc: { width: 40, height: 40, borderRadius: radius.tile, backgroundColor: colors.limeT, alignItems: 'center', justifyContent: 'center' },
  availIcOff: { backgroundColor: colors.line2 },
  availTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  availSub: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
  // `.mg-grid` / `.mg-card`: icon top, text bottom, same padding (change log §5)
  grid: { marginTop: 22, marginHorizontal: 20, gap: 10 },
  gridRow: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, minWidth: 0, minHeight: sizes.megTile, justifyContent: 'space-between', gap: 10, padding: 16, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line },
  tileInk: { backgroundColor: colors.ink, borderColor: colors.ink },
  tileInkPressed: { opacity: 0.9 },
  tileBadge: { position: 'absolute', top: 14, right: 14 },
  tileTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 18.6, color: colors.ink },
  tileSub: { marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 16.25, color: colors.mute },
  onInk: { color: colors.white },
  onInkSub: { color: colors.onInk72 },
  // `.mg-list` / `.mg-it`
  list: { paddingHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16, minHeight: sizes.minTouch },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  rowTitle: { fontFamily: fonts.body, fontSize: 16, lineHeight: 20, color: colors.ink },
  rowSub: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
  rowVal: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 17, color: colors.mute },
  rowValAdd: { fontFamily: fonts.bodyBold, color: colors.limeD },
  gh: { marginTop: 30, marginBottom: 4, marginHorizontal: 20, fontFamily: fonts.display, fontSize: 21, lineHeight: 24.15, letterSpacing: -0.42, color: colors.ink },
  // `.mg-out`
  out: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 26, marginHorizontal: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line },
  outBtn: { paddingVertical: 6, minHeight: sizes.minTouch, justifyContent: 'center' },
  outText: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19, color: colors.ink, textDecorationLine: 'underline' },
  version: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17.5, color: colors.mute },
  // Ny-Meg-Ferie
  feh: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
  fehIc: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.limeT, alignItems: 'center', justifyContent: 'center' },
  fehTitle: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, letterSpacing: -0.4, color: colors.ink },
  fehSub: { marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.5, color: colors.mute },
  fel: { gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.m, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  felRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  felText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14.5, lineHeight: 18.85, color: colors.ink },
  lab: { ...text.label, marginTop: 18, marginBottom: 8 },
  fed: { gap: 8 },
  fedRow: { flexDirection: 'row', gap: 8 },
  fedBtn: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.ringInput, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  fedBtnOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  fedText: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17, color: colors.ink },
  fedTextOn: { color: colors.white },
  feb: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.tile, backgroundColor: colors.limeT },
  febText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 18.9, color: colors.limeInk },
  // Enkel visning preview (`.mg-envp`)
  envp: { gap: 8, padding: 18, marginBottom: 8, borderRadius: radius.card, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  envpHello: { marginBottom: 4, fontFamily: fonts.display, fontSize: 22, lineHeight: 24.2, color: colors.ink },
  envpBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 18, borderRadius: radius.m, backgroundColor: colors.ink },
  envpBtnS: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.ink },
  envpBtnText: { fontFamily: fonts.bodySemi, fontSize: 18, lineHeight: 21, color: colors.white },
  envpBtnTextS: { color: colors.ink },
  pt: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, paddingHorizontal: 2 },
  ptIc: { width: 40, height: 40, borderRadius: radius.tile, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
});

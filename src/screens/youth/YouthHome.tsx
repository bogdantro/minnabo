import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import type { AgendaItem, Listing } from '@/domain/types';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { isUrgent } from '@/domain/urgent';
import { useIsSaved, useMyAgreements, useProfile, useUnreadNotificationCount } from '@/api/queries';
import { formatTime } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { homeMeta, homePrice, nextAgreement } from '@/components/oppdrag/HomeParts';
import { LrRow } from '@/components/meg/MegRows';
import { YouthBadge } from '@/components/youth/YouthParts';
import { colors, fonts, meaningIcons, radius, safeTopExtra, screenPadding, text, type CategoryId } from '@/theme/theme';
import {
  Chip,
  ChipRow,
  EmptyState,
  ErrorState,
  Icon,
  IconButton,
  JobListSkeleton,
  PaymentNote,
  Pill,
  SectionHeader,
  type IconName,
} from '@/components/ui';

const t = nb.xUng.home;
/** «Oppdrag nær deg» shows the first few; «Se alle» opens the whole list (`.slice(0, 4)` on the board). */
const NEAR_COUNT = 4;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 'God morgen' before ten, 'God dag' until five, then 'God kveld'. */
export function greetingFor(now: Date): string {
  const h = now.getHours();
  const g = nb.hjem.greeting;
  return h >= 5 && h < 10 ? g.morning : h >= 10 && h < 17 ? g.day : g.evening;
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export type YouthHomeProps = {
  firstName: string;
  /** The area label on the switcher: the kommune, «Nabokommuner» or «Hele Innlandet». */
  areaLabel: string;
  onArea: () => void;
  categories: CategoryId[];
  category: CategoryId | null;
  onCategory: (c: CategoryId | null) => void;
  jobs: Listing[];
  loading: boolean;
  error: boolean;
  retrying: boolean;
  onRetry: () => void;
  /** Oppdrag this youth has a live tilbud on: «Tilbud sendt». */
  sentIds: Set<string>;
  /** Waiting tilbud – the same number as Meg › Mine tilbud. */
  waiting: number;
  onMyOffers: () => void;
  onLocked: () => void;
};

/**
 * Ung · Hjem (design/final-2027/source/Ny-UngHjem.html): the area switcher, the greeting and the badge, search, the
 * next avtale, category chips, the nearest oppdrag with a heart, and «Ditt» (Tilby hjelp, Mine tilbud, Låst til 18,
 * Utlån). Only oppdrag are listed: a youth never browses other helpers (rule 5, enforced on the backend).
 */
export function YouthHome(p: YouthHomeProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const unread = useUnreadNotificationCount();
  const [now] = useState(() => new Date());
  const near = p.jobs.slice(0, NEAR_COUNT);
  const seeAll = () => safePush(p.category ? `/oppdrag-liste?category=${p.category}` : '/oppdrag-liste');

  return (
    <View style={{ paddingTop: insets.top + safeTopExtra }}>
      {/* `.uh-top` */}
      <View style={styles.top}>
        <View style={styles.flex}>
          <Pressable accessibilityRole="button" accessibilityLabel={t.areaA11y(p.areaLabel)} onPress={p.onArea} hitSlop={{ top: 10, bottom: 10 }} style={styles.area}>
            <Icon name="pin" size={14} color={colors.mute} />
            <Text style={styles.areaText} numberOfLines={1}>
              {p.areaLabel}
            </Text>
            <Icon name="down" size={14} color={colors.mute} />
          </Pressable>
          <Text style={styles.h1} accessibilityRole="header">
            {t.hello(greetingFor(now), p.firstName)}
          </Text>
          <YouthBadge style={styles.badge} />
        </View>
        <IconButton icon="bell" accessibilityLabel={t.bell(unread)} dot={unread > 0} onPress={() => router.push('/varsler')} style={styles.bell} />
      </View>

      {/* `.uh-s` */}
      <Pressable accessibilityRole="search" accessibilityLabel={t.search} onPress={() => router.push('/sok')} style={({ pressed }) => [styles.search, pressed && styles.pressed]}>
        <Icon name="search" size={19} color={colors.ink} />
        <Text style={styles.searchText} numberOfLines={1}>
          {t.search}
        </Text>
      </Pressable>

      <YouthNextAgreement now={now} />

      <ChipRow style={styles.chips}>
        {[null, ...p.categories].map((c) => (
          <Chip key={c ?? 'alle'} label={c ? categoryLabel(c) : t.all} size="sm" selected={p.category === c} onPress={() => p.onCategory(c)} />
        ))}
      </ChipRow>

      <SectionHeader title={t.near} actionLabel={t.seeAll} onAction={seeAll} />
      {p.loading ? (
        <JobListSkeleton count={3} />
      ) : p.error ? (
        <ErrorState onRetry={p.onRetry} retrying={p.retrying} />
      ) : near.length === 0 ? (
        <EmptyState icon="search" title={t.emptyTitle} body={t.emptyBody} />
      ) : (
        near.map((l) => <YouthJobRow key={l.id} listing={l} sent={p.sentIds.has(l.id)} />)
      )}

      <SectionHeader title={t.yours} />
      {/* `.uh-q` – 2 × 2 tiles */}
      <View style={styles.tiles}>
        <Tile icon="sparkle" title={t.offer} sub={t.offerSub} onPress={() => router.push('/legg-ut/tilbyr')} />
        <Tile icon="tag" title={t.myOffers} sub={p.waiting ? t.waiting(p.waiting) : t.noneWaiting} onPress={p.onMyOffers} />
        <Tile icon="lock" title={nb.xUng.lock.tile} sub={nb.xUng.lock.tileSub} onPress={p.onLocked} locked />
        <Tile icon={meaningIcons.lend} title={t.lend} sub={t.lendSub} onPress={() => router.push('/utlan')} />
      </View>

      <PaymentNote divider style={styles.note} />
    </View>
  );
}

// ------------------------------------------------------------------
// «Neste avtale» – `.uh-nx`: white day tile with the red weekday, lime caption, white title
// ------------------------------------------------------------------

function YouthNextAgreement({ now }: { now: Date }) {
  const { data } = useMyAgreements();
  const job = nextAgreement(data, now);
  if (!job) return null;
  return <NextFor job={job} now={now} />;
}

function NextFor({ job, now }: { job: AgendaItem; now: Date }) {
  const other = useProfile(job.counterpartId).data;
  const at = new Date(job.scheduledAt!);
  const day = sameDay(at, now)
    ? t.today
    : sameDay(at, new Date(now.getTime() + DAY_MS))
      ? t.tomorrow
      : at.toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
  const cap = t.nextCap(day, formatTime(job.scheduledAt!));
  const first = (other?.displayName ?? '').split(' ')[0];
  // «Strø trappa hos Grete» when the youth is the one helping
  const title = job.role === 'HELPER' && first ? t.nextAt(job.listingTitle, first) : job.listingTitle;
  const weekday = at.toLocaleDateString('nb-NO', { weekday: 'short' }).replace('.', '').slice(0, 3).toUpperCase();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${cap}. ${title}`}
      onPress={() => safePush(`/avtale/${job.proposalId}`)}
      style={({ pressed }) => [styles.next, pressed && styles.pressed]}
      testID="youth-next-agreement"
    >
      <View style={styles.dt}>
        <Text style={styles.dtDay} maxFontSizeMultiplier={1.2}>
          {weekday}
        </Text>
        <Text style={styles.dtNum} maxFontSizeMultiplier={1.2}>
          {at.getDate()}
        </Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.nextCap} numberOfLines={1}>
          {cap}
        </Text>
        <Text style={styles.nextTitle} numberOfLines={2}>
          {title}
        </Text>
      </View>
      <Icon name="right" size={18} color={colors.lime} />
    </Pressable>
  );
}

// ------------------------------------------------------------------
// One oppdrag – `.xlr`: photo, title, «area · when», price + tag, heart (a sibling, never nested)
// ------------------------------------------------------------------

function YouthJobRow({ listing: l, sent }: { listing: Listing; sent: boolean }) {
  const [saved, toggle] = useIsSaved(l.id);
  const price = homePrice(l);
  const urgent = isUrgent(l);
  const tag = sent ? { label: t.offerSent, tone: 'lime' as const } : urgent ? { label: t.urgent, tone: 'warn' as const } : null;
  const onSave = () => {
    haptics.light();
    toggle();
    toast.success(saved ? t.unsaved : t.saved, { icon: meaningIcons.savedListing });
  };
  return (
    <LrRow
      title={l.title}
      sub={homeMeta(l)}
      icon={categoryArtId(l.category.slug)}
      photoUri={l.images[0]?.url}
      accessibilityLabel={[l.title, homeMeta(l), price, tag?.label].filter(Boolean).join(', ')}
      onPress={() => safePush(`/oppdrag/${l.id}`)}
      testID={`youth-job-${l.id}`}
      status={
        <View style={styles.st}>
          <Text style={text.lrStatus} numberOfLines={1}>
            {price}
          </Text>
          {tag ? <Pill label={tag.label} tone={tag.tone} /> : null}
        </View>
      }
      right={
        <IconButton
          icon={meaningIcons.savedListing}
          iconFilled={saved}
          iconColor={saved ? colors.heart : colors.ink}
          variant="flat"
          accessibilityLabel={saved ? t.unsave(l.title) : t.save(l.title)}
          onPress={onSave}
        />
      }
    />
  );
}

/** `.uh-q` tile: icon on top, title and a quiet line; «Låst til 18» is the grey one. */
function Tile({ icon, title, sub, onPress, locked = false }: { icon: IconName; title: string; sub: string; onPress: () => void; locked?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${sub}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, locked && styles.tileLocked, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} color={colors.ink} />
      <View>
        <Text style={styles.tileTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.tileSub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.75 },
  // `.uh-top`: padding 6 20 0
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 6, paddingHorizontal: screenPadding },
  area: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingVertical: 4 },
  areaText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.mute, flexShrink: 1 },
  h1: { ...text.pageTitle, marginTop: 6 },
  badge: { marginTop: 4 },
  bell: { marginTop: 6 },
  // `.uh-s`: 52 high, radius 24, #D4D6DD ring
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    marginHorizontal: screenPadding,
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: radius.hero,
    borderWidth: 1,
    borderColor: colors.youthSearchRing,
  },
  searchText: { flex: 1, fontFamily: fonts.body, fontSize: 15.5, color: colors.mute },
  // `.uh-nx`: ink card, radius 20, padding 12
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 14,
    marginHorizontal: screenPadding,
    padding: 12,
    borderRadius: radius.card,
    backgroundColor: colors.ink,
  },
  dt: { width: 48, height: 52, borderRadius: radius.s, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  dtDay: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 11, color: colors.danger },
  dtNum: { marginTop: 3, fontFamily: fonts.display, fontSize: 20, lineHeight: 20, color: colors.ink },
  nextCap: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 12.5, color: colors.lime },
  nextTitle: { marginTop: 4, fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, color: colors.white },
  chips: { paddingTop: 22 },
  st: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  // `.uh-q`: two columns, gap 10, warm tiles with a sand ring, radius 20, padding 14
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: screenPadding },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    gap: 8,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.warm,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  tileLocked: { backgroundColor: colors.line2, borderColor: colors.line2 },
  tileTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  tileSub: { marginTop: 8, fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  note: { marginHorizontal: screenPadding, marginTop: 16 },
});

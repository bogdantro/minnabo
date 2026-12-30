/**
 * The 2027 pieces of Hjem (design/2027/screens/Hjem.dc.html): the «Neste avtale» card, the
 * «Haster nå» rail card, the «Oppdrag for meg» card and the rows of «Nye i nærheten» and
 * «Naboer som kan hjelpe». Real listing data only; area, never an address (rule 6).
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import nb from '@/i18n/nb';
import type { AgendaItem, Listing } from '@/domain/types';
import { useAgreementByProposal, useIsSaved, useMyAgreements, useProfile } from '@/api/queries';
import { formatHourly, formatPrice } from '@/domain/price';
import { isOffer } from '@/domain/offer';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { attendanceOf } from '@/domain/noShow';
import { isUrgent } from '@/domain/urgent';
import { formatTime } from '@/lib/datetime';
import { midLine } from '@/lib/midLine';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, shadow } from '@/theme/theme';
import { Avatar, HeartButton, Icon, IconButton, ListingRow, PhotoSlot, StatusTag, Tile } from '@/components/ui';
import { listingPlace, listingSchedule } from '../OppdragCard';

// ------------------------------------------------------------------
// Small helpers
// ------------------------------------------------------------------

/** Budget 400 kr -> 'ca. 400 kr'; «fra 300 kr»; '250 kr/t'; no price -> 'Ønsker tilbud' / 'etter avtale'. */
export function homePrice(l: Listing): string {
  const p = nb.hjem.price;
  if (l.task?.isDugnad) return nb.card.volunteer;
  if (!l.price || l.priceMode === 'BY_AGREEMENT') return isOffer(l) ? p.byAgreement : nb.card.wantsOffers;
  if (l.priceMode === 'FROM') return p.from(formatPrice(l.price));
  if (l.priceMode === 'HOURLY') return formatHourly(l.price);
  // an oppdrag's amount is the owner's rough budget; an offer's is the helper's own price
  return isOffer(l) ? formatPrice(l.price) : p.about(formatPrice(l.price));
}

/** 'Stampesletta · i morgen 17:00' – the area and when, as one line. */
export function homeMeta(l: Listing): string {
  const place = l.location.place || l.location.municipality;
  // when only – the duration («Omtrent 2 timer») is on the detail page
  const when = isOffer(l) ? listingSchedule(l) : l.task?.scheduledText;
  return when ? `${place} · ${midLine(when)}` : listingPlace(l);
}

/** Heart with the «Lagret» toast and its «Se lagrede» link (Hjem). */
function useHomeSave(id: string) {
  const [saved, toggle] = useIsSaved(id);
  const onToggle = () => {
    toggle();
    if (saved) toast.success(nb.card.unsaved, { icon: 'x' });
    else toast.success(nb.hjem.saved, { icon: 'heart', action: { label: nb.hjem.seeSaved, onPress: () => safePush('/lagrede') } });
  };
  return [saved, onToggle] as const;
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** The next avtale that isn't done or called off and hasn't been over for more than a few hours. */
export function nextAgreement(items: AgendaItem[] | undefined, now: Date): AgendaItem | null {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const next = (items ?? [])
    .filter((a) => !a.cancelled && !a.fullyCompleted && a.scheduledAt && Date.parse(a.scheduledAt) >= from)
    .sort((a, b) => Date.parse(a.scheduledAt!) - Date.parse(b.scheduledAt!));
  return next[0] ?? null;
}

// ------------------------------------------------------------------
// «Neste avtale» – the dark card under the search field
// ------------------------------------------------------------------

/**
 * Your next avtale with its day tile. On the job day the line says how it stands
 * (Ola kommer / er på vei / er framme) – the old JobDayCard, folded in.
 */
export function NextAgreementCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const [now] = useState(() => new Date());
  const { data } = useMyAgreements();
  const job = nextAgreement(data, now);
  if (!job) return null;
  return <NextAgreementFor job={job} now={now} style={style} />;
}

function NextAgreementFor({ job, now, style }: { job: AgendaItem; now: Date; style?: StyleProp<ViewStyle> }) {
  const { data: other } = useProfile(job.counterpartId);
  const at = new Date(job.scheduledAt!);
  const today = sameDay(at, now);
  const { data: agreement } = useAgreementByProposal(today ? job.proposalId : '');
  const first = (other?.displayName ?? '').split(' ')[0];
  const tomorrow = sameDay(at, new Date(now.getTime() + 86_400_000));
  const time = formatTime(job.scheduledAt!);
  const t = nb.hjem.next;
  const day = today ? t.today : tomorrow ? t.tomorrow : at.toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '');
  const state = today ? attendanceOf(agreement) : null;
  const status =
    !today || job.role === 'HELPER' || !first
      ? t.when(day, time)
      : state === 'arrived'
        ? nb.jobDay.arrived(first)
        : state === 'onTheWay'
          ? nb.jobDay.onTheWay(first)
          : state === 'confirmed'
            ? nb.jobDay.coming(first)
            : nb.jobDay.notConfirmed(first);
  const title = job.role === 'HELPER' && first ? t.at(job.listingTitle, first) : job.listingTitle;
  const weekday = at.toLocaleDateString('nb-NO', { weekday: 'short' }).replace('.', '').slice(0, 3).toUpperCase();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${status}. ${title}`}
      onPress={() => safePush(`/avtale/${job.proposalId}`)}
      style={({ pressed }) => [styles.next, pressed && styles.pressed, style]}
      testID="next-agreement"
    >
      <View style={styles.day}>
        <Text style={styles.dayName}>{weekday}</Text>
        <Text style={styles.dayNum}>{at.getDate()}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.nextCap} numberOfLines={1}>
          {status}
        </Text>
        <Text style={styles.nextTitle} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <Icon name="right" size={20} color={colors.onInk50} />
    </Pressable>
  );
}

// ------------------------------------------------------------------
// «Haster nå» – 256 px rail cards (the first one dark)
// ------------------------------------------------------------------

export function UrgentCard({ listing, dark, offers }: { listing: Listing; dark?: boolean; offers?: number }) {
  const cat = categoryArtId(listing.category.slug);
  const photo = listing.images[0]?.url;
  const t = nb.hjem;
  const count = offers === undefined ? '' : offers ? t.offers(offers) : t.noOffers;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${listing.title}, ${t.urgentFlag}. ${homeMeta(listing)}. ${homePrice(listing)}${count ? `. ${count}` : ''}`}
      onPress={() => safePush(`/oppdrag/${listing.id}`)}
      style={({ pressed }) => [styles.uc, dark && styles.ucDark, pressed && styles.pressed]}
    >
      <View style={[styles.media, dark && styles.mediaDark]}>
        {photo ? (
          <PhotoSlot uri={photo} icon={cat} width={244} height={132} rounded={18} count={listing.images.length > 1 ? listing.images.length : undefined} />
        ) : (
          <View style={styles.mi}>
            <Tile icon={cat} size={40} tone={dark ? 'lime' : 'white'} />
            <Text style={[styles.miText, dark && styles.onDarkSoft]}>{categoryLabel(cat)}</Text>
          </View>
        )}
        <View style={styles.flag}>
          <View style={styles.flagDot} />
          <Text style={styles.flagText}>{t.urgentFlag}</Text>
        </View>
      </View>
      <View style={styles.ub}>
        <Text style={[styles.ut, dark && styles.white]} numberOfLines={1}>
          {listing.title}
        </Text>
        <Text style={[styles.um, dark && styles.onDarkMute]} numberOfLines={1}>
          {homeMeta(listing)}
        </Text>
        <View style={styles.uf}>
          <Text style={[styles.ufPrice, dark && styles.white]}>{homePrice(listing)}</Text>
          {count ? <Text style={[styles.ufCount, dark && styles.onDarkMute]}>{count}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

// ------------------------------------------------------------------
// «Oppdrag for meg» – the ink card between the rail and the list
// ------------------------------------------------------------------

export function ForMeCard({ count }: { count: number }) {
  const sub = nb.hjem.forMeSub(count);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${nb.oppdrag.forMe}. ${sub}`}
      onPress={() => safePush('/oppdrag-for-meg')}
      style={({ pressed }) => [styles.fm, pressed && styles.pressed]}
    >
      <View style={styles.fmIc}>
        <Icon name="sparkle" size={20} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.fmTitle}>{nb.oppdrag.forMe}</Text>
        <Text style={styles.fmSub}>{sub}</Text>
      </View>
      <View style={styles.fmGo}>
        <Icon name="right" size={18} color={colors.white} />
      </View>
    </Pressable>
  );
}

// ------------------------------------------------------------------
// Rows
// ------------------------------------------------------------------

/** «Nye i nærheten»: 72 px photo (or category tile), area · when, price and heart. Hold for the card menu. */
/**
 * `onMore`: Se alle 2027 – a «…» button at the price line instead of the heart, with «Haster» and a red heart
 * (when saved) after the price.
 */
export function HomeTaskRow({ listing, divider, onMenu, onMore }: { listing: Listing; divider?: boolean; onMenu?: (l: Listing) => void; onMore?: (l: Listing) => void }) {
  const [saved, onToggle] = useHomeSave(listing.id);
  const urgent = isUrgent(listing);
  return (
    <ListingRow
      large
      divider={divider}
      title={listing.title}
      meta={homeMeta(listing)}
      price={homePrice(listing)}
      icon={categoryArtId(listing.category.slug)}
      photoUri={listing.images[0]?.url}
      photoCount={listing.images.length > 1 ? listing.images.length : undefined}
      saved={saved}
      onToggleSave={onToggle}
      priceExtra={onMore ? <ResultFacts urgent={urgent} saved={saved} /> : undefined}
      onMore={onMore ? () => onMore(listing) : undefined}
      moreLabel={nb.treff.menuA11y(listing.title)}
      accessibilityLabel={[listing.title, onMore && urgent ? nb.treff.urgentTag : '', homeMeta(listing), homePrice(listing)].filter(Boolean).join(', ')}
      onPress={() => safePush(`/oppdrag/${listing.id}`)}
      onLongPress={onMenu ? () => onMenu(listing) : onMore ? () => onMore(listing) : undefined}
    />
  );
}

/** «Naboer som kan hjelpe»: the helper's avatar, what they offer, price, rating and up to three photos. */
export function HomeOfferRow({ listing, divider, onMenu, onMore }: { listing: Listing; divider?: boolean; onMenu?: (l: Listing) => void; onMore?: (l: Listing) => void }) {
  const [saved, onToggle] = useHomeSave(listing.id);
  const o = listing.owner;
  const rating = o.rating?.count ? o.rating.average.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : null;
  const place = listing.location.place || listing.location.municipality;
  const meta = `${o.displayName} · ${place}`;
  const photos = listing.images.slice(0, 3);
  const open = () => safePush(`/oppdrag/${listing.id}`);
  // where the price line sits, so the heart (a sibling, not inside the row's button) lines up with it
  const [lpY, setLpY] = useState(0);
  return (
    <View style={divider && styles.divider}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${listing.title}, ${meta}, ${homePrice(listing)}${rating ? `, ${rating} ${nb.hjem.stars}` : ''}`}
        onPress={open}
        onLongPress={onMenu ? () => onMenu(listing) : onMore ? () => onMore(listing) : undefined}
        style={({ pressed }) => [styles.offer, pressed && styles.pressedRow]}
      >
        <Avatar initials={o.initials} uri={o.avatarUrl} seed={o.id} size={48} verified={o.verifications.some((v) => v.verified)} />
        <View style={styles.flex}>
          <Text style={styles.lt} numberOfLines={2}>
            {listing.title}
          </Text>
          <Text style={styles.lm} numberOfLines={1}>
            {meta}
          </Text>
          <View style={styles.lp} onLayout={(e) => setLpY(e.nativeEvent.layout.y)}>
            <Text style={styles.lpPrice}>{homePrice(listing)}</Text>
            {rating ? (
              <View style={styles.stars}>
                <Icon name="star" size={14} color={colors.mute} />
                <Text style={styles.starsText}>{rating}</Text>
              </View>
            ) : null}
            {onMore ? <ResultFacts urgent={false} saved={saved} /> : null}
          </View>
          {photos.length ? (
            <View style={styles.strip} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {photos.map((p) => (
                <PhotoSlot key={p.url} uri={p.url} icon="image" width={72} height={54} rounded={10} />
              ))}
            </View>
          ) : null}
        </View>
      </Pressable>
      {/* 16 px row padding, then the price line; the 44 px heart is centred on its 24 px height */}
      {onMore ? (
        <IconButton
          icon="more"
          iconSize={20}
          iconColor={colors.mute}
          variant="ghost"
          accessibilityLabel={nb.treff.menuA11y(listing.title)}
          onPress={() => onMore(listing)}
          style={[styles.heart, { top: 16 + lpY - 10 }]}
        />
      ) : (
        <HeartButton saved={saved} onPress={onToggle} style={[styles.heart, { top: 16 + lpY - 10 }]} />
      )}
    </View>
  );
}

/** After the price in Se alle: «● Haster» and a red heart when it's saved (the heart itself is in the «…» menu). */
function ResultFacts({ urgent, saved }: { urgent: boolean; saved: boolean }) {
  return (
    <>
      {urgent ? <StatusTag label={nb.treff.urgentTag} tone="urgent" /> : null}
      {saved ? <Icon name="heart" size={14} color={colors.red} filled /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { transform: [{ scale: 0.985 }] },
  pressedRow: { backgroundColor: colors.fill },
  white: { color: colors.white },
  onDarkSoft: { color: colors.onInk78 },
  onDarkMute: { color: colors.onInk70 },
  // Neste avtale
  next: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 22, backgroundColor: colors.ink },
  day: { width: 52, height: 56, borderRadius: 14, backgroundColor: colors.onInk08, alignItems: 'center', justifyContent: 'center' },
  dayName: { fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 0.44, color: colors.lime },
  dayNum: { fontFamily: fonts.displaySemi, fontSize: 22, lineHeight: 24, color: colors.white },
  nextCap: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.onInk60 },
  nextTitle: { marginTop: 4, fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20, color: colors.white },
  // Haster nå
  uc: { width: 256, padding: 6, borderRadius: 24, backgroundColor: colors.card, ...shadow.card },
  ucDark: { backgroundColor: colors.ink },
  media: { height: 132, borderRadius: 18, backgroundColor: colors.fill, overflow: 'hidden' },
  mediaDark: { backgroundColor: colors.onInk07 },
  mi: { position: 'absolute', left: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  miText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink2 },
  flag: { position: 'absolute', left: 10, top: 10, minHeight: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 6, ...shadow.card },
  flagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.red },
  flagText: { fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.danger },
  ub: { paddingTop: 12, paddingHorizontal: 10, paddingBottom: 8, gap: 3 },
  ut: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 22, letterSpacing: -0.26, color: colors.ink },
  um: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.mute },
  uf: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginTop: 12 },
  ufPrice: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink },
  ufCount: { fontFamily: fonts.body, fontSize: 12.5, color: colors.mute },
  // Oppdrag for meg
  fm: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 22, backgroundColor: colors.ink },
  fmIc: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  fmTitle: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19, color: colors.white },
  fmSub: { marginTop: 4, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.onInk72 },
  fmGo: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.onInk10, alignItems: 'center', justifyContent: 'center' },
  // offer row
  offer: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 16 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line2 },
  lt: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20, color: colors.ink },
  lm: { marginTop: 2, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.mute },
  lp: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 3, minHeight: 24, paddingRight: 34 },
  lpPrice: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  starsText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.mute },
  heart: { position: 'absolute', right: 6 },
  strip: { flexDirection: 'row', gap: 6, marginTop: 10 },
});

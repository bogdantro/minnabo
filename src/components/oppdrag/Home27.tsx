/**
 * The final 2027 pieces of Hjem (design/final-2027/source/Ny-Hjem.html): the search pill, the category tabs,
 * the «Neste avtale» banner, the photo cards of «Haster nå» and «Nye i nærheten», the «For deg» tiles, the
 * «Fint vær i helgen» mini cards, the helper cards and rows, and the invite box.
 * Real listing and profile data only; area, never an address (rule 6).
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
// the shared Image: cached, and a video in the photo list shows its first frame
import { Image } from '@/components/ui/Image';
import nb from '@/i18n/nb';
import type { AgendaItem, Listing, PublicProfile } from '@/domain/types';
import { useIsSaved, useListing, useMyAgreements, useProfile } from '@/api/queries';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { urgentDayLabel } from '@/domain/urgent';
import { formatTime } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, fonts, hitSlopFor, radius, screenPadding, sizes, type CategoryId } from '@/theme/theme';
import { Button, Icon, Pill } from '@/components/ui';
import { homeMeta, homePrice, nextAgreement } from './HomeParts';

const t = nb.main.hjem;

// ------------------------------------------------------------------
// Small helpers
// ------------------------------------------------------------------

/** The Hjem card price: like everywhere, but an oppdrag without a budget reads «Pris etter avtale» (design). */
export function cardPrice(l: Listing): string {
  if (l.type === 'TASK_REQUEST' && !l.task?.isDugnad && (!l.price || l.priceMode === 'BY_AGREEMENT')) return t.prices.open;
  return homePrice(l);
}

/** 'Kari Holm' -> 'Kari H.' (how cards name people). */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1].charAt(0)}.` : parts[0] ?? '';
}

/** 4.85 -> '4,9' – the same rounding as the profile (one source for ratings, change log §3). */
export function ratingText(p: Pick<PublicProfile, 'rating'>): string | null {
  return p.rating?.count ? p.rating.average.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : null;
}

/** «3 tilbud · Kari H. ★ 4,9» – what's happening on the oppdrag and who asks. */
function offerLine(l: Listing, offers: number | undefined, first: boolean): string {
  const count = offers === undefined ? '' : offers ? t.offers(offers) : first ? t.offersNoneFirst : t.offersNone;
  const r = ratingText(l.owner);
  const who = offers ? `${shortName(l.owner.displayName)}${r ? ` ★ ${r}` : ''}` : '';
  return [count, who].filter(Boolean).join(' · ');
}

/** Heart with the «Lagret» toast and its «Se lagrede» link. */
function useCardSave(id: string) {
  const [saved, toggle] = useIsSaved(id);
  const onToggle = () => {
    toggle();
    if (saved) toast.success(t.unsavedToast, { icon: 'x' });
    else toast.success(t.saved, { icon: 'check', action: { label: t.seeSaved, onPress: () => safePush('/lagrede') } });
  };
  return [saved, onToggle] as const;
}

/** The round white heart on a photo (.xheart): a sibling of the card's link, never inside it. */
function PhotoHeart({ listing, style }: { listing: Listing; style?: StyleProp<ViewStyle> }) {
  const [saved, onToggle] = useCardSave(listing.id);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={saved ? t.unsave(listing.title) : t.save(listing.title)}
      accessibilityState={{ selected: saved }}
      onPress={onToggle}
      hitSlop={hitSlopFor(sizes.homeHeart)}
      style={[styles.heart, style]}
      testID={`heart-${listing.id}`}
    >
      <Icon name="heart" size={17} color={saved ? colors.danger : colors.ink} filled={saved} />
    </Pressable>
  );
}

/** No photo: the category icon and name on a warm tile (.hj-noimg). */
function NoPhoto({ cat }: { cat: CategoryId }) {
  return (
    <View style={styles.noImg}>
      <Icon name={cat} size={34} color={colors.photoIcon} />
      <Text style={styles.noImgText}>{categoryLabel(cat)}</Text>
    </View>
  );
}

const open = (l: Listing) => safePush(`/oppdrag/${l.id}`);

// ------------------------------------------------------------------
// Search pill and category tabs (the sticky header)
// ------------------------------------------------------------------

export function HomeSearchBar({
  title,
  sub,
  onPress,
  onFilter,
  filterCount,
  filterLabel,
}: {
  title: string;
  sub: string;
  onPress: () => void;
  onFilter: () => void;
  filterCount: number;
  filterLabel: string;
}) {
  return (
    <View style={styles.search}>
      <Pressable accessibilityRole="search" accessibilityLabel={`${title}. ${sub}`} onPress={onPress} style={styles.searchQ} testID="home-search">
        <Icon name="search" size={20} color={colors.ink} />
        <View style={styles.flex}>
          <Text style={styles.searchTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.searchSub} numberOfLines={1}>
            {sub}
          </Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={filterLabel} onPress={onFilter} hitSlop={hitSlopFor(sizes.homeFilter)} style={styles.filter} testID="home-filter">
        <Icon name="sliders" size={18} color={colors.ink} />
        {filterCount ? (
          <View style={styles.filterBadge} testID="home-filter-count">
            <Text style={styles.filterBadgeText} maxFontSizeMultiplier={1.2}>
              {filterCount}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

export function CategoryTabs({ cats, value, onChange }: { cats: CategoryId[]; value: CategoryId | null; onChange: (c: CategoryId | null) => void }) {
  const items: { id: CategoryId | null; label: string; icon: 'grid' | CategoryId }[] = [
    { id: null, label: t.all, icon: 'grid' },
    ...cats.map((c) => ({ id: c, label: t.catShort[c] ?? categoryLabel(c), icon: c })),
  ];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.cats}
      accessibilityRole="radiogroup"
      accessibilityLabel={t.catLabel}
    >
      {items.map((c) => {
        const on = c.id === value;
        return (
          <Pressable
            key={c.id ?? 'alle'}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={c.label}
            onPress={() => onChange(c.id)}
            style={styles.cat}
            testID={`cat-${c.id ?? 'alle'}`}
          >
            <Icon name={c.icon} size={24} color={on ? colors.ink : colors.mute} />
            <Text style={[styles.catText, on && styles.catOn]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {c.label}
            </Text>
            {on ? <View style={styles.catLine} /> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ------------------------------------------------------------------
// «Neste avtale» (warm banner with the job photo)
// ------------------------------------------------------------------

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function NextAvtaleBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  const [now] = useState(() => new Date());
  const { data } = useMyAgreements();
  const job = nextAgreement(data, now);
  if (!job) return null;
  return <NextAvtaleFor job={job} now={now} style={style} />;
}

function NextAvtaleFor({ job, now, style }: { job: AgendaItem; now: Date; style?: StyleProp<ViewStyle> }) {
  const other = useProfile(job.counterpartId).data;
  const listing = useListing(job.listingId).data;
  const at = new Date(job.scheduledAt!);
  const day = sameDay(at, now)
    ? t.nextToday
    : sameDay(at, new Date(now.getTime() + 86_400_000))
      ? t.nextTomorrow
      : at.toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
  const cap = t.nextCap(day, formatTime(job.scheduledAt!));
  const first = (other?.displayName ?? '').split(' ')[0];
  // «Måke innkjørsel hos Kari» when I'm the one helping
  const title = job.role === 'HELPER' && first ? t.nextAt(job.listingTitle, first) : job.listingTitle;
  const photo = listing?.images[0]?.url;
  const cat = listing ? categoryArtId(listing.category.slug) : 'annet';
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${cap}. ${title}`}
      onPress={() => safePush(`/avtale/${job.proposalId}`)}
      style={({ pressed }) => [styles.next, pressed && styles.pressed, style]}
      testID="next-agreement"
    >
      {photo ? (
        <Image source={{ uri: photo }} style={styles.nextImg} accessibilityIgnoresInvertColors />
      ) : (
        <View style={[styles.nextImg, styles.nextTile]}>
          <Icon name={cat} size={22} color={colors.photoIcon} />
        </View>
      )}
      <View style={styles.flex}>
        <Text style={styles.nextCap} numberOfLines={1}>
          {cap.toUpperCase()}
        </Text>
        <Text style={styles.nextTitle} numberOfLines={2}>
          {title}
        </Text>
      </View>
      <Icon name="right" size={18} color={colors.mute} />
    </Pressable>
  );
}

// ------------------------------------------------------------------
// «Haster nå» – 272 px photo cards in a rail
// ------------------------------------------------------------------

export function UrgentPhotoCard({ listing, offers }: { listing: Listing; offers?: number }) {
  const cat = categoryArtId(listing.category.slug);
  const photo = listing.images[0]?.url;
  const day = listing.urgentUntil ? urgentDayLabel(listing.urgentUntil) : '';
  const when = day ? day.charAt(0).toUpperCase() + day.slice(1) : '';
  const line = offerLine(listing, offers, true);
  return (
    <View style={styles.uCard} testID={`urgent-${listing.id}`}>
      <Pressable accessibilityRole="link" accessibilityLabel={listing.title} onPress={() => open(listing)} style={styles.uPhoto}>
        {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : <NoPhoto cat={cat} />}
        {when ? (
          <View style={styles.tag}>
            <Pill label={when} tone="white" onPhoto leading={<Icon name="clock" size={13} color={colors.danger} />} />
          </View>
        ) : null}
      </Pressable>
      <PhotoHeart listing={listing} />
      <Pressable accessibilityRole="link" accessibilityLabel={[listing.title, homeMeta(listing), cardPrice(listing), line].filter(Boolean).join(', ')} onPress={() => open(listing)} style={styles.tx}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {listing.title}
        </Text>
        <Text style={styles.cardMeta} numberOfLines={1}>
          {homeMeta(listing)}
        </Text>
        <Text style={styles.cardOffer} numberOfLines={1}>
          <Text style={styles.cardPrice}>{cardPrice(listing)}</Text>
          {line ? ` · ${line}` : ''}
        </Text>
      </Pressable>
    </View>
  );
}

// ------------------------------------------------------------------
// «Nye i nærheten» – full-width photo cards with a swipeable gallery
// ------------------------------------------------------------------

export function NearCard({ listing, offers, tag, onMenu }: { listing: Listing; offers?: number; tag?: string; onMenu: (l: Listing) => void }) {
  const cat = categoryArtId(listing.category.slug);
  const photos = listing.images;
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const line = offerLine(listing, offers, false);
  return (
    <View style={styles.near} testID={`near-${listing.id}`}>
      <View style={styles.nearPhoto} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {photos.length ? (
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={32}
            onScroll={(e) => {
              if (!width) return;
              const i = Math.round(e.nativeEvent.contentOffset.x / width);
              if (i !== index) setIndex(i);
            }}
          >
            {photos.map((p, i) => (
              <Pressable
                key={p.id || p.url}
                accessibilityRole="link"
                accessibilityLabel={photos.length > 1 ? t.photoA11y(listing.title, i + 1, photos.length) : listing.title}
                onPress={() => open(listing)}
                style={{ width: width || 1, height: sizes.homeNearPhoto }}
              >
                <Image source={{ uri: p.url }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <Pressable accessibilityRole="link" accessibilityLabel={listing.title} onPress={() => open(listing)} style={StyleSheet.absoluteFill}>
            <NoPhoto cat={cat} />
          </Pressable>
        )}
        {tag ? (
          <View style={styles.tag} pointerEvents="none">
            <Pill label={tag} tone="white" onPhoto />
          </View>
        ) : null}
        {photos.length > 1 ? (
          <View style={styles.dots} pointerEvents="none">
            {photos.map((p, i) => (
              <View key={p.id || p.url} style={[styles.dot, i === index && styles.dotOn]} />
            ))}
          </View>
        ) : null}
      </View>
      <PhotoHeart listing={listing} />
      <View style={styles.tx}>
        <View style={styles.nearR1}>
          <Pressable accessibilityRole="link" accessibilityLabel={[listing.title, homeMeta(listing), cardPrice(listing), line].filter(Boolean).join(', ')} onPress={() => open(listing)} onLongPress={() => onMenu(listing)} style={styles.flex}>
            <Text style={styles.cardTitle} numberOfLines={2}>
              {listing.title}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.menuA11y(listing.title)}
            onPress={() => onMenu(listing)}
            hitSlop={hitSlopFor(30)}
            style={styles.more}
            testID={`menu-${listing.id}`}
          >
            <Icon name="more" size={18} color={colors.mute} />
          </Pressable>
        </View>
        <Pressable accessibilityRole="link" accessibilityLabel={listing.title} onPress={() => open(listing)} importantForAccessibility="no" accessibilityElementsHidden>
          <Text style={styles.cardMeta} numberOfLines={1}>
            {homeMeta(listing)}
          </Text>
          <Text style={styles.cardOffer} numberOfLines={1}>
            <Text style={styles.cardPrice}>{cardPrice(listing)}</Text>
            {line ? ` · ${line}` : ''}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

// ------------------------------------------------------------------
// «For deg» – the two tiles (one wide tile when there is nobody to help again)
// ------------------------------------------------------------------

export function ForYouTiles({ count, rehire }: { count: number; rehire: Listing | null }) {
  const one = !rehire;
  return (
    <View style={[styles.duo, one && styles.duoOne]}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${t.forMe}. ${t.forMeSub(count)}`}
        onPress={() => safePush('/oppdrag-for-meg')}
        style={({ pressed }) => [styles.tile, styles.tileInk, one && styles.tileRow, pressed && styles.pressed]}
        testID="for-me-tile"
      >
        <View style={styles.tileIc}>
          <Icon name="sparkle" size={20} color={colors.ink} />
        </View>
        <View style={one ? styles.flex : undefined}>
          <Text style={[styles.tileTitle, styles.white]}>{t.forMe}</Text>
          <Text style={[styles.tileSub, styles.onInk]}>{t.forMeSub(count)}</Text>
        </View>
      </Pressable>
      {rehire ? <RehireTile listing={rehire} /> : null}
    </View>
  );
}

function RehireTile({ listing }: { listing: Listing }) {
  const o = listing.owner;
  const first = o.displayName.split(' ')[0];
  const when = listing.task?.scheduledText ? listing.task.scheduledText.toLowerCase() : '';
  const what = `${listing.title.charAt(0).toLowerCase()}${listing.title.slice(1)}${when ? ` ${when}` : ''}`;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${t.rehireTitle(first)}. ${t.rehireSub(what)}`}
      onPress={() => open(listing)}
      style={({ pressed }) => [styles.tile, styles.tileWarm, pressed && styles.pressed]}
      testID="rehire-tile"
    >
      {o.avatarUrl ? (
        <Image source={{ uri: o.avatarUrl }} style={styles.tileAv} accessibilityIgnoresInvertColors />
      ) : (
        <View style={[styles.tileAv, styles.ini]}>
          <Text style={styles.iniSmall}>{o.initials}</Text>
        </View>
      )}
      <View>
        <Text style={styles.tileTitle} numberOfLines={2}>
          {t.rehireTitle(first)}
        </Text>
        <Text style={[styles.tileSub, styles.ink2]} numberOfLines={2}>
          {t.rehireSub(what)}
        </Text>
      </View>
    </Pressable>
  );
}

// ------------------------------------------------------------------
// «Fint vær i helgen» – 156 px mini cards
// ------------------------------------------------------------------

export function MiniCard({ listing }: { listing: Listing }) {
  const cat = categoryArtId(listing.category.slug);
  const photo = listing.images[0]?.url;
  const place = listing.location.place || listing.location.municipality;
  const sub = `${place} · ${cardPrice(listing)}`;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${listing.title}, ${sub}`} onPress={() => open(listing)} style={styles.mini}>
      <View style={styles.miniPh}>{photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : <NoPhoto cat={cat} />}</View>
      <Text style={styles.miniTitle} numberOfLines={1}>
        {listing.title}
      </Text>
      <Text style={styles.miniSub} numberOfLines={1}>
        {sub}
      </Text>
    </Pressable>
  );
}

// ------------------------------------------------------------------
// «Naboer som kan hjelpe» – helper cards (rail) and rows («Tilbyr hjelp»)
// ------------------------------------------------------------------

/** A «Tilbyr hjelp» listing: the photo the helper chose for the offer, else their profile picture, else initials. */
export function HelperCard({ listing, top }: { listing: Listing; top: boolean }) {
  const o = listing.owner;
  // rating and jobs from the person's own profile record – the same numbers as on Profil (change log §3)
  const record = useProfile(o.id).data ?? o;
  const photo = listing.images[0]?.url ?? o.avatarUrl;
  const r = ratingText(record);
  const name = shortName(o.displayName);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[name, top ? t.monthHelper : '', r ? `${r} ${nb.hjem.stars}` : t.newBadge, listing.title, homePrice(listing)].filter(Boolean).join(', ')}
      onPress={() => open(listing)}
      style={styles.help}
      testID={`helper-${listing.id}`}
    >
      <View style={styles.helpPh}>
        {photo ? (
          <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.ini]}>
            <Text style={styles.iniBig}>{o.initials}</Text>
          </View>
        )}
        {top ? (
          // never wider than the card: the pill shrinks and its text ends in «…» (round 12)
          <View style={styles.md}>
            <View style={styles.mdPill}>
              <Icon name="award" size={13} color={colors.limeD} />
              <Text style={styles.mdText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {t.monthHelper}
              </Text>
            </View>
          </View>
        ) : null}
      </View>
      <View style={styles.helpR1}>
        <Text style={styles.helpName} numberOfLines={1}>
          {name}
        </Text>
        {r ? (
          <View style={styles.star}>
            <Icon name="star" size={13} color={colors.ink} filled />
            <Text style={styles.starText}>{r}</Text>
          </View>
        ) : (
          <Pill label={t.newBadge} tone="sand" />
        )}
      </View>
      <Text style={styles.helpS} numberOfLines={1}>
        {listing.title}
      </Text>
      <Text style={styles.helpP} numberOfLines={1}>
        {homePrice(listing)}
      </Text>
    </Pressable>
  );
}

export function HelperRow({ listing }: { listing: Listing }) {
  const o = listing.owner;
  const record = useProfile(o.id).data ?? o;
  const photo = listing.images[0]?.url ?? o.avatarUrl;
  const r = ratingText(record);
  const place = listing.location.place || listing.location.municipality;
  const facts = r ? (record.completedTasks != null ? `${r} · ${t.jobs(record.completedTasks)}` : r) : '';
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[listing.title, `${o.displayName} · ${place}`, facts || t.newOnMinNabo, homePrice(listing)].join(', ')}
      onPress={() => open(listing)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      testID={`helper-row-${listing.id}`}
    >
      <View style={styles.rowAv}>
        {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors testID={`helper-row-photo-${listing.id}`} /> : <Text style={styles.iniSmall}>{o.initials}</Text>}
      </View>
      <View style={styles.flex}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {listing.title}
        </Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {`${shortName(o.displayName)} · ${place}`}
        </Text>
        {r ? (
          <View style={[styles.star, styles.mt5]}>
            <Icon name="star" size={13} color={colors.ink} filled />
            <Text style={styles.starText}>{facts}</Text>
          </View>
        ) : (
          <Pill label={t.newOnMinNabo} tone="sand" style={styles.mt6} />
        )}
      </View>
      <Text style={styles.rowPrice}>{homePrice(listing)}</Text>
    </Pressable>
  );
}

// ------------------------------------------------------------------
// Boxes
// ------------------------------------------------------------------

export function InviteBox({ photoUrl, onInvite }: { photoUrl?: string; onInvite: () => void }) {
  // the design has a photo in the round corner (`.hj-invite img`, a sample «takk» photo). The app uses the photo
  // of an oppdrag near you – the work neighbours help with, not a face (TestFlight) – or the people icon without one
  return (
    <View style={styles.invite} testID="invite-card">
      <View style={styles.inviteDisc} testID="invite-photo">
        {photoUrl ? (
          <Image source={{ uri: photoUrl }} style={styles.invitePhoto} resizeMode="cover" accessibilityIgnoresInvertColors />
        ) : (
          <View style={styles.inviteIcon}>
            <Icon name="users" size={30} color={colors.ink2} />
          </View>
        )}
      </View>
      <Text style={styles.inviteTitle}>{t.inviteTitle}</Text>
      <Text style={styles.inviteBody}>{t.inviteBody}</Text>
      <Button label={t.inviteCta} size="sm" icon="share" block={false} onPress={onInvite} style={styles.inviteBtn} />
    </View>
  );
}

export function OfferBox() {
  return (
    <View style={styles.offerBox}>
      <Text style={styles.offerTitle}>{t.offerBoxTitle}</Text>
      <Text style={styles.offerBody}>{t.offerBoxBody}</Text>
      <Button label={t.offerBoxCta} size="sm" block={false} onPress={() => safePush('/legg-ut/tilbyr')} style={styles.offerBtn} />
    </View>
  );
}

/** «Flere oppdrag i nærheten ligger i andre kategorier.» + «Alle kategorier» (round 13). */
export function NoneNote({ onAll }: { onAll: () => void }) {
  return (
    <View style={styles.none} testID="near-none-note">
      <Text style={styles.noneText}>{t.noneNote}</Text>
      <Pressable accessibilityRole="button" onPress={onAll} hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}>
        <Text style={styles.noneLink} numberOfLines={1}>
          {t.allCats}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  white: { color: colors.white },
  onInk: { color: colors.onInk72 },
  ink2: { color: colors.ink2 },
  mt5: { marginTop: 5 },
  mt6: { marginTop: 6, alignSelf: 'flex-start' },
  pressed: { opacity: 0.92 },
  // search pill
  search: {
    marginHorizontal: screenPadding,
    minHeight: sizes.homeSearch,
    paddingLeft: 18,
    paddingRight: 7,
    borderRadius: radius.full,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.ringIb,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  searchQ: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch', paddingVertical: 8 },
  searchTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  searchSub: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 15.6, color: colors.mute },
  filter: {
    width: sizes.homeFilter,
    height: sizes.homeFilter,
    borderRadius: sizes.homeFilter / 2,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    minHeight: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: colors.ink,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: { fontFamily: fonts.bodyBold, fontSize: 10.5, color: colors.white },
  // category tabs
  cats: { gap: 4, paddingTop: 14, paddingHorizontal: screenPadding, paddingRight: screenPadding + 24 },
  cat: { minWidth: sizes.homeCatMin, alignItems: 'center', gap: 7, paddingTop: 2, paddingHorizontal: 6, paddingBottom: 12 },
  catText: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 14, color: colors.mute },
  catOn: { fontFamily: fonts.bodyBold, color: colors.ink },
  catLine: { position: 'absolute', left: 14, right: 14, bottom: -1, height: 2, borderRadius: 2, backgroundColor: colors.ink },
  // Neste avtale
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: screenPadding,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: radius.card,
    backgroundColor: colors.warm,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  nextImg: { width: sizes.homeNextPhoto, height: sizes.homeNextPhoto, borderRadius: radius.tile },
  nextTile: { backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  nextCap: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 14, letterSpacing: 0.48, color: colors.limeD },
  nextTitle: { marginTop: 5, fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19, color: colors.ink },
  // shared card parts
  heart: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: sizes.homeHeart,
    height: sizes.homeHeart,
    borderRadius: sizes.homeHeart / 2,
    backgroundColor: colors.photoGlass,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  tag: { position: 'absolute', left: 10, top: 10, zIndex: 2 },
  noImg: { ...StyleSheet.absoluteFill, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center', gap: 8 },
  noImgText: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.mute },
  tx: { paddingTop: 10, paddingHorizontal: 2 },
  cardTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20, color: colors.ink },
  cardMeta: { marginTop: 2, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.mute },
  cardOffer: { marginTop: 3, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.ink2 },
  cardPrice: { fontFamily: fonts.bodyBold, color: colors.ink },
  // urgent rail card
  uCard: { width: sizes.homeCardW },
  uPhoto: { height: sizes.homeCardPhoto, borderRadius: radius.homePhoto, overflow: 'hidden', backgroundColor: colors.sand },
  // near card
  near: { marginHorizontal: screenPadding, marginBottom: 24 },
  nearPhoto: { height: sizes.homeNearPhoto, borderRadius: radius.homePhoto, overflow: 'hidden', backgroundColor: colors.sand },
  nearR1: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, minHeight: 22 },
  more: { width: 30, height: 30, marginRight: -6, marginTop: -4, marginBottom: -4, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  dots: { position: 'absolute', left: 0, right: 0, bottom: 10, flexDirection: 'row', justifyContent: 'center', gap: 5, zIndex: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.onInk55 },
  dotOn: { backgroundColor: colors.white, transform: [{ scale: 1.15 }] },
  // For deg tiles
  duo: { flexDirection: 'row', gap: 10, marginHorizontal: screenPadding },
  duoOne: {},
  tile: { flex: 1, minWidth: 0, minHeight: sizes.homeTileMin, padding: 16, borderRadius: radius.card, justifyContent: 'space-between', gap: 12 },
  tileRow: { minHeight: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' },
  tileInk: { backgroundColor: colors.ink },
  tileWarm: { backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  tileIc: { width: 40, height: 40, borderRadius: radius.tile, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  tileAv: { width: 40, height: 40, borderRadius: 20 },
  tileTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19, color: colors.ink },
  tileSub: { marginTop: 3, fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  ini: { backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  iniSmall: { fontFamily: fonts.display, fontSize: 16, color: colors.ink2 },
  iniBig: { fontFamily: fonts.display, fontSize: 40, letterSpacing: -0.8, color: colors.ink2 },
  // mini
  mini: { width: sizes.homeMiniW },
  miniPh: { height: sizes.homeMiniPhoto, borderRadius: radius.homeMini, overflow: 'hidden', backgroundColor: colors.sand },
  miniTitle: { marginTop: 8, fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18, color: colors.ink },
  miniSub: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  // helper card
  help: { width: sizes.homeHelperW },
  helpPh: { height: sizes.homeHelperPhoto, borderRadius: radius.homePhoto, overflow: 'hidden', backgroundColor: colors.sand },
  md: { position: 'absolute', left: 10, top: 10, right: 10, flexDirection: 'row' },
  mdPill: {
    maxWidth: '100%',
    minWidth: 0,
    minHeight: sizes.pill,
    paddingHorizontal: 9,
    borderRadius: sizes.pill / 2,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  mdText: { flexShrink: 1, minWidth: 0, fontFamily: fonts.bodySemi, fontSize: 12, color: colors.ink },
  helpR1: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginTop: 10, minHeight: 22 },
  helpName: { flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  star: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  starText: { fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.ink },
  helpS: { marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.5, color: colors.mute },
  helpP: { marginTop: 3, fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 17.5, color: colors.ink },
  // helper row
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: screenPadding, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  rowPressed: { backgroundColor: colors.pressTint },
  rowAv: { width: sizes.homeHelperRowAv, height: sizes.homeHelperRowAv, borderRadius: radius.m, overflow: 'hidden', backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.5, color: colors.ink },
  rowSub: { marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.5, color: colors.mute },
  rowPrice: { textAlign: 'right', fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18, color: colors.ink },
  // invite
  invite: { marginTop: 28, marginHorizontal: screenPadding, padding: 22, borderRadius: radius.card, backgroundColor: colors.sand, gap: 10, overflow: 'hidden' },
  inviteDisc: { position: 'absolute', right: -18, bottom: -18, width: 130, height: 130, borderRadius: 65, overflow: 'hidden', backgroundColor: colors.sand2, borderWidth: 5, borderColor: colors.sand },
  invitePhoto: { width: '100%', height: '100%' },
  // the icon sits in the part of the disc that shows, not its hidden middle
  inviteIcon: { flex: 1, paddingRight: 18, paddingBottom: 18, alignItems: 'center', justifyContent: 'center' },
  inviteTitle: { maxWidth: 220, fontFamily: fonts.display, fontSize: 20, lineHeight: 23, letterSpacing: -0.4, color: colors.ink },
  inviteBody: { maxWidth: 230, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink2 },
  inviteBtn: { alignSelf: 'flex-start', marginTop: 4 },
  // offer box
  offerBox: { marginTop: 22, marginHorizontal: screenPadding, padding: 20, borderRadius: radius.card, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand, gap: 8 },
  offerTitle: { fontFamily: fonts.display, fontSize: 19, lineHeight: 23, color: colors.ink },
  offerBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19.5, color: colors.ink2 },
  offerBtn: { alignSelf: 'flex-start', marginTop: 6 },
  // none note
  none: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 8, marginHorizontal: screenPadding, paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.note, backgroundColor: colors.warm },
  noneText: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.ink2 },
  noneLink: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, textDecorationLine: 'underline' },
});

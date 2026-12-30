/**
 * Pieces of Profil (final 2027, design/final-2027/source/Ny-Profil.html): the `.xd-sec` section, the three
 * numbers (`.xd-stats`), the offer rows (`.pf-off`), the job photo grid (`.pf-pg`), the review tabs and the
 * review card (`.xd-rev`). ProfileScreen and the «Alle vurderinger» sheet share them.
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import nb from '@/i18n/nb';
import { HEADING_2 } from '@/lib/a11yLevel';
import type { Listing, PublicProfile, Review } from '@/domain/types';
import { categoryArtId } from '@/domain/categories';
import { useListingsByIds, useProfile } from '@/api/queries';
import { dayMonthYear } from '@/lib/datetime';
import { colors, fonts, radius, text } from '@/theme/theme';
import { listingPrice } from '@/components/OppdragCard';
import { PlainLink } from '@/components/listing/Detail27';
import { Avatar, Chip, Icon, Pill, type IconName } from '@/components/ui';
import { Image } from '@/components/ui/Image';

const x = nb.xProfil.prof;

/** «Jonas Lie» -> «Jonas». */
export const firstName = (name: string) => name.split(' ')[0] || name;

/** 4.9 -> «4,9». */
export const ratingText = (avg: number) => avg.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// ------------------------------------------------------------------
// `.xd-sec` – a section with a Bricolage level-2 heading and a line under it
// ------------------------------------------------------------------

export function XdSection({ title, side, children, last = false, style, testID }: { title?: string; side?: ReactNode; children: ReactNode; last?: boolean; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <View style={[styles.sec, !last && styles.secLine, style]} testID={testID}>
      {title ? (
        <View style={styles.hh}>
          <Text style={[text.sectionTitle, styles.flex]} {...HEADING_2}>
            {title}
          </Text>
          {side}
        </View>
      ) : null}
      {children}
    </View>
  );
}

// ------------------------------------------------------------------
// `.xd-stats` – three numbers in one outlined box; the first and last open a sheet
// ------------------------------------------------------------------

export type Stat = { value: string; label: string; star?: boolean; onPress?: () => void; testID?: string };

export function XdStats({ items, style }: { items: Stat[]; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.stats, style]}>
      {items.map((s, i) => {
        const body = (
          <>
            <View style={styles.statV}>
              {s.star ? <Icon name="star" size={15} color={colors.ink} filled /> : null}
              <Text style={text.xdStatB} numberOfLines={1}>
                {s.value}
              </Text>
            </View>
            <Text style={[text.xdStatSmall, styles.statL]} numberOfLines={1}>
              {s.label}
            </Text>
          </>
        );
        const look = [styles.stat, i > 0 && styles.statLine];
        return s.onPress ? (
          <Pressable key={s.label} accessibilityRole="button" accessibilityLabel={`${s.value} ${s.label}`} onPress={s.onPress} style={({ pressed }) => [...look, pressed && styles.dim]} testID={s.testID}>
            {body}
          </Pressable>
        ) : (
          <View key={s.label} style={look} accessible accessibilityLabel={`${s.value} ${s.label}`}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

// ------------------------------------------------------------------
// `.pf-off` – one «Tilbyr hjelp» post: photo, title, price and place
// ------------------------------------------------------------------

export function OfferRow({ listing: l, last, onPress }: { listing: Listing; last: boolean; onPress: () => void }) {
  const pr = listingPrice(l);
  const sub = [[pr.label, pr.value].filter(Boolean).join(' ').toLowerCase(), l.location.place || l.location.municipality].filter(Boolean).join(' · ');
  const photo = l.images[0]?.url;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${l.title}, ${sub}`} onPress={onPress} style={({ pressed }) => [styles.off, !last && styles.offLine, pressed && styles.dim]}>
      {photo ? (
        <Image source={{ uri: photo }} style={styles.offPh} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : (
        <View style={[styles.offPh, styles.offArt]}>
          <Icon name={categoryArtId(l.category.slug) as IconName} size={26} color={colors.ink} />
        </View>
      )}
      <View style={styles.flex}>
        <Text style={styles.offTitle} numberOfLines={2}>
          {l.title}
        </Text>
        <Text style={styles.offSub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <Icon name="right" size={18} color={colors.mute} />
    </Pressable>
  );
}

// ------------------------------------------------------------------
// `.pf-pg` – job photos two by two, a white caption pill on each
// ------------------------------------------------------------------

export type JobPhoto = { key: string; uri: string; caption: string; index: number };

export function JobPhotoGrid({ photos, onOpen }: { photos: JobPhoto[]; onOpen: (index: number) => void }) {
  return (
    <View style={styles.grid}>
      {photos.map((p) => (
        <Pressable key={p.key} accessibilityRole="imagebutton" accessibilityLabel={x.openBig(p.caption)} onPress={() => onOpen(p.index)} style={({ pressed }) => [styles.pic, pressed && styles.dim]}>
          <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
          <Pill label={p.caption} tone="white" style={styles.picCap} />
        </Pressable>
      ))}
    </View>
  );
}

// ------------------------------------------------------------------
// Reviews: the role tabs and `.xd-rev`
// ------------------------------------------------------------------

export type ReviewRole = 'h' | 'o';

/**
 * Splits reviews by the role the reviewed person had: «oppdragsgiver» when they own the oppdrag, «hjelper»
 * otherwise (they helped on an oppdrag, or own the «Tilbyr hjelp» post). A review whose post is gone counts
 * as «hjelper» – most reviews are.
 */
export function useReviewRoles(profileId: string, reviews: Review[]) {
  const listings = useListingsByIds(Array.from(new Set(reviews.map((r) => r.listingId))));
  const roleOf = (r: Review): ReviewRole => {
    const l = listings[r.listingId];
    return l && l.type === 'TASK_REQUEST' && l.owner.id === profileId ? 'o' : 'h';
  };
  const helper = reviews.filter((r) => roleOf(r) === 'h');
  const client = reviews.filter((r) => roleOf(r) === 'o');
  return { helper, client, listings };
}

export function ReviewTabs({ value, onChange, helper, client, style }: { value: ReviewRole; onChange: (r: ReviewRole) => void; helper: number; client: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.tabs, style]} accessibilityLabel={x.tabsA11y}>
      <Chip label={x.tabHelper(helper)} selected={value === 'h'} onPress={() => onChange('h')} />
      <Chip label={x.tabClient(client)} selected={value === 'o'} onPress={() => onChange('o')} />
    </View>
  );
}

/** `.xd-rev` – who, «Jonas hjalp · 8. des 2026», five stars, the text and the reply. `children` = extras (sheet only). */
export function ReviewCard27({ review: r, role, profile, children }: { review: Review; role: ReviewRole; profile: PublicProfile; children?: ReactNode }) {
  const from = useProfile(r.fromProfileId).data;
  const first = firstName(profile.displayName);
  const meta = `${role === 'o' ? x.wasClient(first) : x.helped(first)} · ${dayMonthYear(r.createdAt)}`;
  return (
    <View style={styles.rev}>
      <View style={styles.revHead}>
        <Avatar initials={from?.initials ?? 'N'} uri={from?.avatarUrl} seed={r.fromProfileId} size={40} />
        <View style={styles.flex}>
          <Text style={text.xdRevB} numberOfLines={1}>
            {from?.displayName ?? nb.questions.neighbour}
          </Text>
          <Text style={[text.xdRevSmall, styles.mt2]}>{meta}</Text>
        </View>
      </View>
      <View style={styles.stars} accessible accessibilityLabel={x.starsA11y(r.rating)}>
        {[1, 2, 3, 4, 5].map((s) => (
          <Icon key={s} name="star" size={13} color={s <= r.rating ? colors.ink : colors.line} filled />
        ))}
      </View>
      {r.comment ? <Text style={text.xdRevP}>{r.comment}</Text> : null}
      {r.reply ? <Text style={styles.reply}>{x.replyFrom(first, r.reply)}</Text> : null}
      {children}
    </View>
  );
}

/** «Se alle 18» – the link next to «Vurderinger». */
export function SeeAllLink({ label, onPress }: { label: string; onPress: () => void }) {
  return <PlainLink label={label} onPress={onPress} testID="profile-see-all" />;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.75 },
  mt2: { marginTop: 2 },
  sec: { paddingVertical: 24 },
  secLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  hh: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 12 },
  // `.xd-stats`
  stats: { flexDirection: 'row', borderRadius: radius.xdStats, borderWidth: 1, borderColor: colors.ringCard },
  stat: { flex: 1, minHeight: 44, paddingVertical: 14, paddingHorizontal: 8, alignItems: 'center' },
  statLine: { borderLeftWidth: 1, borderLeftColor: colors.line },
  statV: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statL: { marginTop: 5, textAlign: 'center' },
  // `.pf-off`
  off: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  offLine: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  offPh: { width: 60, height: 60, borderRadius: 14, backgroundColor: colors.warm },
  offArt: { alignItems: 'center', justifyContent: 'center' },
  offTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  offSub: { marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.55, color: colors.mute },
  // `.pf-pg`
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, borderRadius: 16, overflow: 'hidden' },
  pic: { width: '49%', flexGrow: 1, height: 150, backgroundColor: colors.warm, overflow: 'hidden' },
  picCap: { position: 'absolute', left: 8, bottom: 8, maxWidth: '88%' },
  // reviews
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  rev: { padding: 16, marginBottom: 10, borderRadius: radius.xdRev, borderWidth: 1, borderColor: colors.ringCard },
  revHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stars: { flexDirection: 'row', gap: 2, marginTop: 10, marginBottom: 6 },
  reply: { marginTop: 8, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: colors.lime, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19.6, color: colors.ink2 },
});


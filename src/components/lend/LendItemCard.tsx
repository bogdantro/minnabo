import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { LendItem } from '@/domain/types';
import nb from '@/i18n/nb';
import { useLendBusyDays, useProfile } from '@/api/queries';
import { LEND_ART, busyToday, dateOf } from '@/domain/lend';
import { dayMonth } from '@/lib/datetime';
import { colors, fonts, radius, shadow } from '@/theme/theme';
import { CategoryArt, PressableScale, StatusTag, Tile } from '@/components/ui';

/** The tile: the thing's own photo when there is one, else the category's icon (`.th`, 48 px). */
const TILE = 48;

/**
 * One thing in the Utlån grid (2027 `.ul-card`): the tile, the name (two lines), «Jonas · Nordre Ål» and
 * «Ledig» or «Utlånt».
 */
export function LendItemCard({ item, onOpen }: { item: LendItem; onOpen: () => void }) {
  const owner = useProfile(item.ownerId).data;
  const busy = useLendBusyDays(item.id).data ?? [];
  const [now] = useState(() => new Date());
  const out = busyToday(busy, now);
  const first = (owner?.displayName ?? '').split(' ')[0];
  const t = nb.lend;
  const place = owner?.location.place && owner.location.place !== owner.location.municipality ? owner.location.place : owner?.location.municipality;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[item.title, t.cats[item.category], t.ownerOf(first), out ? t.busyUntil(dayMonth(dateOf(out.toDate).toISOString())) : t.free].join(', ')}
      onPress={onOpen}
      scaleTo={0.97}
      style={[styles.card, shadow.card]}
    >
      {item.imageUrl ? (
        <CategoryArt category={LEND_ART[item.category]} uri={item.imageUrl} width={TILE} height={TILE} radius={radius.tile} iconSize={22} />
      ) : (
        <Tile icon={LEND_ART[item.category]} size={TILE} />
      )}
      {/* two cards across: with large text a long word split («Høytrykksspyl / er»), so the name grows only a little */}
      <Text style={styles.title} numberOfLines={2} maxFontSizeMultiplier={1.1}>
        {item.title}
      </Text>
      <Text style={styles.who} numberOfLines={1}>
        {[first, place].filter(Boolean).join(' · ')}
      </Text>
      <StatusTag label={out ? t.lentNow : t.free} tone={out ? 'warn' : 'ok'} style={styles.tag} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, alignItems: 'flex-start', gap: 4, padding: 16, borderRadius: radius.card, backgroundColor: colors.card },
  title: { marginTop: 14, minHeight: 40, alignSelf: 'stretch', fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20, letterSpacing: -0.15, color: colors.ink },
  who: { alignSelf: 'stretch', fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.mute },
  tag: { marginTop: 10 },
});

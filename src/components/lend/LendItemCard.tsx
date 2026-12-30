import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { LendItem } from '@/domain/types';
import nb from '@/i18n/nb';
import { useLendBusyDays, useProfile } from '@/api/queries';
import { LEND_ART, busyToday, dateOf } from '@/domain/lend';
import { dayMonth } from '@/lib/datetime';
import { colors, fonts, radius } from '@/theme/theme';
import { Icon, Pill, PressableScale } from '@/components/ui';
import { Image } from '@/components/ui/Image';

/**
 * One thing in the Utlån grid (final 2027 `.ul-it`): a square photo (or the category's icon on warm) with «Ledig»,
 * «Utlånt» or «Du har spurt» in the corner, the name and «Jonas · Nordre Ål». A thing that is out today is dimmed.
 */
export function LendItemCard({ item, asked = false, onOpen }: { item: LendItem; /** I have an open request for it */ asked?: boolean; onOpen: () => void }) {
  const owner = useProfile(item.ownerId).data;
  const busy = useLendBusyDays(item.id).data ?? [];
  const [now] = useState(() => new Date());
  const out = busyToday(busy, now);
  const first = (owner?.displayName ?? '').split(' ')[0];
  const t = nb.lend;
  const place = owner?.location.place && owner.location.place !== owner.location.municipality ? owner.location.place : owner?.location.municipality;
  const status = out ? nb.xFelles2.lend.out : asked ? nb.xFelles2.lend.asked : t.free;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[item.title, t.cats[item.category], t.ownerOf(first), out ? t.busyUntil(dayMonth(dateOf(out.toDate).toISOString())) : status].join(', ')}
      onPress={onOpen}
      scaleTo={0.97}
      style={styles.card}
      testID={`lend-item-${item.id}`}
    >
      <View style={[styles.ph, !!out && styles.out]}>
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
        ) : (
          <Icon name={LEND_ART[item.category]} size={34} color={colors.ink2} />
        )}
        <View style={styles.pill}>
          <Pill label={status} tone={out ? 'sand' : asked ? 'lime' : 'green'} onPhoto />
        </View>
      </View>
      {/* two cards across: with large text a long word split («Høytrykksspyl / er»), so the name grows only a little */}
      <Text style={styles.title} numberOfLines={2} maxFontSizeMultiplier={1.1}>
        {item.title}
      </Text>
      <Text style={styles.who} numberOfLines={1}>
        {[first, place].filter(Boolean).join(' · ')}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1 },
  ph: { aspectRatio: 1, borderRadius: radius.m, backgroundColor: colors.warm, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  out: { opacity: 0.6 },
  pill: { position: 'absolute', left: 8, top: 8 },
  title: { marginTop: 8, fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  who: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
});

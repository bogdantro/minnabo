import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNeighbourhoodHighlights, useProfile } from '@/api/queries';
import type { NeighbourhoodHighlight } from '@/api/ApiClient';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import nb from '@/i18n/nb';
import { monthYear } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { colors, fonts, text } from '@/theme/theme';
import { Avatar, ListGroup, ListRow, TextLink } from './ui';

/**
 * «Mest hjelpsomme i desember» under Nabolag › Medlemmer (2027): up to three neighbours who chose to be shown
 * (0080). Nothing at all when nobody qualifies. Adults who aren't shown get one quiet line saying where to turn it on.
 */
export function NeighbourhoodHighlights({ kommune }: { kommune: string }) {
  const me = useCurrentUser();
  const { data } = useNeighbourhoodHighlights(kommune);
  const optedIn = !!useProfile(me.id).data?.highlightOptIn;
  const [month] = useState(() => monthYear(new Date().toISOString()).split(' ')[0]);
  if (!data?.length) return null;
  return (
    <View testID="nabolag-highlights">
      <Text style={styles.label}>{nb.felles27.nabolag.topTitle(month)}</Text>
      <ListGroup>
        {data.map((h, i) => (
          <Row key={h.profileId} h={h} rank={i + 1} />
        ))}
      </ListGroup>
      {!optedIn && !me.isYouth && me.municipality === kommune ? (
        <TextLink label={nb.felles27.nabolag.optIn} icon="right" onPress={() => safePush('/personvern')} style={styles.optIn} />
      ) : null}
    </View>
  );
}

function Row({ h, rank }: { h: NeighbourhoodHighlight; rank: number }) {
  const { data: p } = useProfile(h.profileId);
  const name = p?.displayName ?? '';
  return (
    <ListRow
      leading={
        <View style={styles.rankRow}>
          <Text style={styles.rank}>{rank}</Text>
          <Avatar initials={p?.initials ?? '·'} uri={p?.avatarUrl} seed={h.profileId} size={40} ring={false} />
        </View>
      }
      title={name}
      value={nb.highlights.jobs(h.jobs)}
      accessibilityLabel={nb.highlights.rowA11y(rank, name, h.jobs)}
      onPress={() => safePush(`/profil/${h.profileId}`)}
    />
  );
}

const styles = StyleSheet.create({
  label: { ...text.glabel, marginTop: 26, marginBottom: 10, marginHorizontal: 2 },
  optIn: { alignSelf: 'flex-start', marginTop: 2 },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rank: { width: 18, fontFamily: fonts.display, fontSize: 17, color: colors.mute, textAlign: 'center' },
});

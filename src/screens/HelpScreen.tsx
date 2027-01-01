import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { colors, radius, screenPadding, shadow, text } from '@/theme/theme';
import { Button, EmptyState, Icon, ListGroup, ListRow, Screen, SearchField, SubHeader, type IconName } from '@/components/ui';

/**
 * Hjelp (design/final-2027/source/Ny-Hjelp.html): search, four topic tiles that filter the questions, the
 * questions as an accordion («Vanlige spørsmål» before a topic is picked), «Kontakt oss» (the MinNabo thread)
 * and links to Sikkerhet, Vilkår and Personvern.
 */
export function HelpScreen() {
  const t = nb.xTrygg.hp;
  const router = useRouter();
  const me = useCurrentUser();
  const [q, setQ] = useState('');
  const [topic, setTopic] = useState('');
  const [open, setOpen] = useState('');
  const needle = q.trim().toLowerCase();

  const groups = t.groups.filter((g) => !(me.isYouth && g.adultsOnly));
  const all = groups.flatMap((g) => g.items.map((i) => ({ ...i, group: g.key })));
  const shown = all.filter((x) => (needle ? `${x.q} ${x.a}`.toLowerCase().includes(needle) : topic ? x.group === topic : x.top));
  const heading = needle ? t.results : topic ? (groups.find((g) => g.key === topic)?.title ?? '') : t.common;

  const search = (v: string) => {
    setQ(v);
    setOpen('');
  };

  return (
    <Screen scroll spacer="none" header={<SubHeader title={t.title} onBack={() => (router.canGoBack() ? router.back() : router.replace('/meg'))} />}>
      <View style={styles.px}>
        <SearchField value={q} onChangeText={search} placeholder={t.searchPh} accessibilityLabel={t.searchPh} clearLabel={nb.a11y.clear} />
      </View>

      {needle ? null : (
        <>
          <Text style={[text.groupHead, styles.head]}>{t.topics.toUpperCase()}</Text>
          <View style={styles.tiles}>
            {groups.map((g) => {
              const on = topic === g.key;
              return (
                <Pressable
                  key={g.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${g.title}, ${t.count(g.items.length)}`}
                  onPress={() => {
                    haptics.light();
                    setTopic(on ? '' : g.key);
                    setOpen('');
                  }}
                  style={({ pressed }) => [styles.tile, on ? shadow.ringInk2 : shadow.ringWarm, pressed && styles.pressed]}
                >
                  <Icon name={g.icon as IconName} size={22} color={colors.ink} />
                  <Text style={text.hpTile}>{g.title}</Text>
                  <Text style={text.hpTileSub}>{t.count(g.items.length)}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      {/* «Søkeresultat» is only shown when there is something under it (change log) */}
      {shown.length ? <Text style={[text.groupHead, styles.head]}>{heading.toUpperCase()}</Text> : null}
      <View style={[styles.list, !shown.length && styles.listEmpty]}>
        {shown.map((x) => {
          const expanded = open === x.q;
          return (
            <View key={x.q} style={styles.q}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setOpen(expanded ? '' : x.q)}
                style={({ pressed }) => [styles.qHead, pressed && styles.pressedRow]}
              >
                <Text style={[text.hpQ, styles.flex]}>{x.q}</Text>
                <Icon name={expanded ? 'up' : 'down'} size={16} color={colors.mute} />
              </Pressable>
              {expanded ? <Text style={[text.hpA, styles.answer]}>{x.a}</Text> : null}
            </View>
          );
        })}
      </View>
      {!shown.length ? (
        <EmptyState icon="search" title={q.trim() ? t.noHits(q.trim()) : t.noneHere} body={t.noHitsSub} />
      ) : null}

      <View style={styles.contact}>
        <View style={styles.flex}>
          <Text style={text.hpContact}>{t.contactTitle}</Text>
          <Text style={[text.hpContactSub, styles.mt2]}>{t.contactSub}</Text>
        </View>
        <Button label={t.contact} variant="lime" size="sm" block={false} onPress={() => safePush('/minnabo')} />
      </View>

      <ListGroup tone="flat" style={styles.links}>
        <ListRow tile icon="shield" title={t.safety} onPress={() => safePush('/sikkerhet')} />
        <ListRow tile icon="file" title={t.terms} onPress={() => safePush('/vilkar')} />
        <ListRow tile icon="lock" title={t.privacy} onPress={() => safePush('/personvern')} />
      </ListGroup>
      <Text style={[text.meta, styles.sos]}>{t.sos}</Text>
      <View style={styles.bottom} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding, marginTop: 4 },
  mt2: { marginTop: 2 },
  bottom: { height: 40 },
  pressed: { opacity: 0.85 },
  pressedRow: { backgroundColor: colors.pressTint },
  head: { marginTop: 32, marginHorizontal: screenPadding }, // each group apart from the one above (TestFlight, 2027-01-01)
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10, paddingHorizontal: screenPadding },
  tile: { flexBasis: '47%', flexGrow: 1, gap: 10, padding: 14, borderRadius: radius.hpTile, backgroundColor: colors.warm },
  list: { marginTop: 8, borderTopWidth: 1, borderTopColor: colors.line2 },
  listEmpty: { borderTopWidth: 0 },
  q: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  qHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: screenPadding, minHeight: 50 },
  answer: { paddingHorizontal: screenPadding, paddingBottom: 14 },
  contact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 20,
    marginHorizontal: screenPadding,
    padding: 16,
    borderRadius: radius.hpContact,
    backgroundColor: colors.ink,
  },
  links: { marginTop: 18, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  sos: { marginTop: 16, marginHorizontal: screenPadding, textAlign: 'center' },
});

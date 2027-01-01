import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import type { NabolagSummary } from '@/api/ApiClient';
import { useMyNabolag, useNabolagList, useNabolagMembership, useNoticeboard } from '@/api/queries';
import { MAX_NABOLAG } from '@/domain/nabolag';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, screenPadding, space, text } from '@/theme/theme';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  ListGroup,
  ListRow,
  RowGroupSkeleton,
  Screen,
  SearchField,
  Segmented,
  StatusTag,
  SubHeader,
  Tile,
} from '@/components/ui';

type Sort = 'members' | 'name';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export const nabolagHref = (n: { place: string; municipality: string }) =>
  `/nabolag?place=${encodeURIComponent(n.place)}&kommune=${encodeURIComponent(n.municipality)}`;

/**
 * «Velg nabolag» (Nabolag.dc.html, 2027): the three slots, «Bor du på …?» when my own area is a nabolag I am not
 * in, my nabolag (with how many new oppslag this week), then every nabolag in the kommune with search, sorting and
 * Bli med / Forlat. Members get a varsel about new oppslag there.
 */
export function NabolagList() {
  const router = useRouter();
  const me = useCurrentUser();
  const scope = useLocationScope();
  const t = nb.felles27.nabolag;
  const kommune = me.municipality || scope.municipality || '';
  const { data, isLoading, isError, refetch } = useNabolagList(kommune);
  const membership = useNabolagMembership();
  // every nabolag I am in, also in another kommune after a move – so each one stays one tap away (bug 2026-10-16)
  const myData = useMyNabolag().data;
  const postsData = useNoticeboard().data;
  const [now] = useState(() => Date.now());
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('members');

  const list = useMemo(() => data ?? [], [data]);
  const joined = myData ?? list.filter((n) => n.isMember);
  const full = joined.length >= MAX_NABOLAG;
  // my own area, when it is a nabolag I am not in yet
  const suggested = list.find((n) => !n.isMember && !!me.place && n.place.toLocaleLowerCase('nb-NO') === me.place.toLocaleLowerCase('nb-NO'));
  const freshIn = (id: string) => (postsData ?? []).filter((p) => p.neighbourhoodId === id && now - Date.parse(p.createdAt) < WEEK_MS).length;

  const shown = useMemo(() => {
    const query = q.trim().toLocaleLowerCase('nb-NO');
    const hits = query ? list.filter((n) => n.place.toLocaleLowerCase('nb-NO').includes(query)) : list;
    return [...hits].sort((a, b) => (sort === 'name' ? a.place.localeCompare(b.place, 'nb-NO') : b.memberCount - a.memberCount || a.place.localeCompare(b.place, 'nb-NO')));
  }, [list, q, sort]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));

  const toggle = (n: NabolagSummary) => {
    const join = !n.isMember;
    if (join && full) {
      haptics.warning();
      toast.error(nb.neighbourhood.full(MAX_NABOLAG));
      return;
    }
    haptics.light();
    membership.mutate(
      { id: n.id, join },
      {
        onSuccess: () => toast.success(join ? nb.neighbourhood.joinedToast(n.name) : nb.neighbourhood.leftToast(n.name), { icon: join ? 'users' : 'logout' }),
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  };

  const header = <SubHeader title={nb.neighbourhood.listHeading} onBack={back} />;
  if (!kommune) {
    return (
      <Screen header={header}>
        <EmptyState icon="home" title={nb.neighbourhood.title} body={nb.neighbourhood.noArea} actionLabel={nb.neighbourhood.pickArea} onAction={() => safePush('/profil/rediger')} />
      </Screen>
    );
  }

  return (
    <Screen scroll spacer="none" header={header}>
      <View style={styles.px}>
        {/* the three slots */}
        <Card pad style={styles.slots}>
          <View style={styles.slotRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {Array.from({ length: MAX_NABOLAG }, (_, i) => (
              <View key={i} style={[styles.slot, i > 0 && styles.slotOverlap, joined[i] ? styles.slotOn : styles.slotOff]}>
                <Icon name={joined[i] ? 'check' : 'plus'} size={16} color={joined[i] ? colors.lime : colors.mute} />
              </View>
            ))}
          </View>
          <View style={styles.flex}>
            <Text style={text.title}>{nb.neighbourhood.counter(joined.length, MAX_NABOLAG)}</Text>
            <Text style={text.cap}>{t.upTo(MAX_NABOLAG)}</Text>
          </View>
        </Card>

        {/* my own area, one tap away */}
        {suggested && !full ? (
          <ListGroup style={styles.mt12}>
            <ListRow
              icon="sparkle"
              title={t.suggest(suggested.place)}
              subtitle={nb.neighbourhood.rowMembers(suggested.memberCount)}
              right={<Button label={nb.neighbourhood.join} size="sm" accessibilityLabel={nb.neighbourhood.suggestJoinAria(suggested.place)} onPress={() => toggle(suggested)} />}
            />
          </ListGroup>
        ) : null}

        {joined.length ? (
          <>
            <Text style={styles.label}>{nb.neighbourhood.mineTitle}</Text>
            <ListGroup>
              {joined.map((n) => {
                const fresh = freshIn(n.id);
                const meta = nb.neighbourhood.rowMembers(n.memberCount);
                return (
                  <ListRow
                    key={n.id}
                    leading={<Tile icon="home" size={40} />}
                    title={n.name}
                    subtitle={meta}
                    accessibilityLabel={`${n.name}. ${meta}`}
                    right={fresh ? <StatusTag label={nb.neighbourhood.freshBadge(fresh)} tone="plain" /> : undefined}
                    chevron={!fresh}
                    onPress={() => safePush(nabolagHref(n))}
                  />
                );
              })}
            </ListGroup>
          </>
        ) : null}

        <Text style={styles.label}>{t.allIn(kommune)}</Text>
        <SearchField
          value={q}
          onChangeText={setQ}
          placeholder={nb.neighbourhood.searchPh}
          accessibilityLabel={nb.neighbourhood.searchPh}
          onClear={() => setQ('')}
          clearLabel={nb.neighbourhood.searchClear}
        />
        <Segmented
          accessibilityLabel={nb.neighbourhood.sortLabel}
          value={sort}
          onChange={(v) => setSort(v)}
          options={[
            { value: 'members', label: nb.neighbourhood.sortMembers },
            { value: 'name', label: nb.neighbourhood.sortName },
          ]}
          style={styles.mt12}
        />
        <View style={styles.mt12}>
          {isLoading ? (
            <RowGroupSkeleton count={6} />
          ) : isError ? (
            <ErrorState onRetry={() => void refetch()} />
          ) : shown.length ? (
            <ListGroup>
              {shown.map((n) => (
                <NabolagRow key={n.id} n={n} full={full} onToggle={() => toggle(n)} />
              ))}
            </ListGroup>
          ) : list.length ? (
            <EmptyState icon="search" title={t.noHits(q.trim())} />
          ) : (
            <EmptyState icon="home" title={nb.neighbourhood.title} body={nb.neighbourhood.none(kommune)} />
          )}
        </View>
      </View>
      <View style={styles.bottom} />
    </Screen>
  );
}

/** One nabolag: the tile, the place and its members; the row opens the page, the button joins or leaves. */
function NabolagRow({ n, full, onToggle }: { n: NabolagSummary; full: boolean; onToggle: () => void }) {
  const members = nb.neighbourhood.rowMembers(n.memberCount);
  return (
    <View style={styles.row}>
      <Tile icon={n.isMember ? 'check' : 'home'} size={40} />
      <View style={styles.flex}>
        {/* one line that shrinks: place names are one long word, and two lines split them («Jørstadmoe / n», 2026-11-19) */}
        <Text style={text.rowTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {n.place}
        </Text>
        <Text style={text.rowSub}>{members}</Text>
      </View>
      {/* after the tile and text so it gets their taps; the button comes after it, on top */}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={nb.neighbourhood.rowAria(n.place, n.memberCount, n.isMember)}
        onPress={() => safePush(nabolagHref(n))}
        style={({ pressed }) => [StyleSheet.absoluteFill, pressed && styles.pressed]}
      />
      <Button
        label={n.isMember ? nb.neighbourhood.leave : nb.neighbourhood.join}
        variant={n.isMember || full ? 'white' : 'ink'}
        size="sm"
        accessibilityLabel={n.isMember ? nb.neighbourhood.leaveAria(n.place) : nb.neighbourhood.joinAria(n.place)}
        onPress={onToggle}
        style={styles.rowBtn}
      />
    </View>
  );
}

const SLOT = 36;

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding, paddingTop: 10 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  mt12: { marginTop: 12 },
  bottom: { height: 60 },
  // each group («Mine nabolag», «Alle i …») clearly apart from the one above (TestFlight, 2027-01-01)
  label: { ...text.glabel, marginTop: space.xxxl, marginBottom: 10, marginHorizontal: 2 },
  slots: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  slotRow: { flexDirection: 'row' },
  slotOverlap: { marginLeft: -6 },
  slot: { width: SLOT, height: SLOT, borderRadius: SLOT / 2, alignItems: 'center', justifyContent: 'center' },
  slotOn: { backgroundColor: colors.ink, borderWidth: 3, borderColor: colors.white },
  slotOff: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 10, paddingHorizontal: 16 },
  pressed: { backgroundColor: colors.fill },
  rowBtn: { minWidth: 84 },
});


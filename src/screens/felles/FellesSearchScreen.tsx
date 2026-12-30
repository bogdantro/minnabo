import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { useNoticeboard, usePartners } from '@/api/queries';
import { useOrganisations, useProjects } from '@/api/communityQueries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { useLocalSet } from '@/lib/localSet';
import { HEADING_2 } from '@/lib/a11yLevel';
import { formatTime, shortDate } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { noticeLook } from '@/components/community/noticeKinds';
import { partnerLine } from '@/components/community/PartnerTile';
import { postKindLabel } from '@/components/noticeboard/PostCard';
import { HomeTabBar } from '@/components/HomeTabBar';
import type { NoticeboardPost } from '@/domain/types';
import { colors, fonts, radius, screenPadding, text } from '@/theme/theme';
import { Button, Chip, EmptyState, ErrorState, Icon, IconButton, RowGroupSkeleton, Screen, SearchField, type IconName } from '@/components/ui';

type Scope = keyof typeof nb.felles27.search.scopes;
type Hit = { key: string; title: string; sub: string; icon: IconName; to: string };
type Group = { id: Exclude<Scope, 'all'>; label: string; hits: Hit[] };

const SCOPES = Object.keys(nb.felles27.search.scopes) as Scope[];
/** Searches start at two letters, so one letter doesn't list everything. */
const MIN_LETTERS = 2;
/** The last searches kept on this phone (only here, never sent anywhere). */
const RECENT_KEY = 'minnabo.fellesSearch.recent.v1';
const RECENT_MAX = 5;

const norm = (v: string) => v.toLowerCase().normalize('NFC');

/** 'Quiz på huset', 'quiz' -> [['', false], ['Quiz', true], [' på huset', false]] – the word to mark in a hit. */
function splitHit(title: string, needle: string): [string, boolean][] {
  const at = norm(title).indexOf(needle);
  if (at < 0 || !needle) return [[title, false]];
  return [
    [title.slice(0, at), false],
    [title.slice(at, at + needle.length), true],
    [title.slice(at + needle.length), false],
  ];
}

/**
 * «Søk i Fellesskap» (Ny-FellesskapSok): one field across oppslag, arrangementer, lag, lokale bedrifter and
 * prosjekter in my kommune, with scope chips, «Nylige søk» kept on the phone and hits grouped by kind.
 */
export function FellesSearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const { municipality, municipalities } = useLocationScope();
  const kommune = me.municipality || municipality || '';
  const t = nb.felles27.search;
  const x = nb.xFelles2.search;
  const [q, setQ] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  const [recent, , setRecent] = useLocalSet(RECENT_KEY, RECENT_MAX);
  const postsQ = useNoticeboard();
  const partnersQ = usePartners();
  const orgsQ = useOrganisations(kommune);
  const projectsQ = useProjects(kommune);
  const needle = norm(q.trim());
  const searching = needle.length >= MIN_LETTERS;

  const postsData = postsQ.data;
  const partnersData = partnersQ.data;
  const orgsData = orgsQ.data;
  const projectsData = projectsQ.data;
  const groups = useMemo((): Group[] => {
    if (needle.length < MIN_LETTERS) return [];
    const has = (...parts: (string | undefined | null)[]) => parts.some((p) => p && norm(p).includes(needle));
    const local = (postsData ?? []).filter((p) => !p.doneAt && (municipalities.length === 0 || municipalities.includes(p.municipality)));
    const place = (p: NoticeboardPost) => p.place || p.municipality;
    const toHit = (p: NoticeboardPost, sub: string): Hit => ({ key: p.id, title: p.title, sub, icon: noticeLook(p).icon, to: `/oppslagstavle?oppslag=${p.id}` });
    return [
      {
        id: 'ev' as const,
        label: nb.felles.search.events,
        hits: local
          .filter((p) => p.eventType && has(p.title, p.body))
          .map((p) => toHit(p, [p.eventAt ? `${shortDate(p.eventAt)} kl. ${formatTime(p.eventAt)}` : postKindLabel(p), place(p)].filter(Boolean).join(' · '))),
      },
      {
        id: 'oppslag' as const,
        label: nb.felles.search.notices,
        hits: local.filter((p) => !p.eventType && has(p.title, p.body)).map((p) => toHit(p, [postKindLabel(p), place(p)].filter(Boolean).join(' · '))),
      },
      {
        id: 'org' as const,
        label: nb.felles.search.orgs,
        hits: (orgsData ?? [])
          .filter((o) => has(o.name, o.about))
          .map((o) => ({ key: o.id, title: o.name, sub: nb.felles.orgs.kinds[o.kind], icon: 'users' as IconName, to: `/foreninger?vis=${o.id}` })),
      },
      {
        id: 'biz' as const,
        label: nb.felles.search.partners,
        hits: (partnersData ?? [])
          .filter((p) => has(p.name, p.tagline, p.offer, p.about))
          .map((p) => ({
            key: p.id,
            title: p.name,
            sub: [p.featured ? t.mainKind : p.localHero ? t.heroKind : null, partnerLine(p)].filter(Boolean).join(' · '),
            icon: 'building' as IconName,
            to: `/partner/${p.id}`,
          })),
      },
      {
        id: 'proj' as const,
        label: nb.felles.search.projects,
        hits: (projectsData ?? [])
          .filter((p) => has(p.title, p.body))
          .map((p) => ({ key: p.id, title: p.title, sub: nb.felles.projects.kinds[p.kind], icon: 'sparkle' as IconName, to: `/prosjekter?vis=${p.id}` })),
      },
    ].filter((g) => g.hits.length > 0);
  }, [needle, postsData, municipalities, orgsData, partnersData, projectsData, t]);

  const shown = groups.filter((g) => scope === 'all' || scope === g.id);
  const total = shown.reduce((n, g) => n + g.hits.length, 0);
  const queries = [postsQ, partnersQ, orgsQ, projectsQ];
  const loading = searching && total === 0 && queries.some((y) => y.isPending);
  const failed = searching && total === 0 && queries.every((y) => y.isError);
  const word = q.trim();

  // a word is remembered when it is used (tapped or searched with the keyboard), not on every letter typed
  const remember = (w: string) => {
    const v = w.trim();
    if (v.length < MIN_LETTERS) return;
    setRecent([v, ...recent.filter((r) => norm(r) !== norm(v))]);
  };
  const use = (w: string) => {
    setQ(w);
    remember(w);
  };
  const open = (h: Hit) => {
    remember(q);
    safePush(h.to);
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));

  return (
    <Screen
      scroll
      white
      spacer="nav"
      header={
        <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
          {/* the board has no visible title; screen readers still get one */}
          <Text accessibilityRole="header" style={styles.vh}>
            {x.title}
          </Text>
          <IconButton icon="left" variant="flat" accessibilityLabel={nb.common.back} onPress={back} testID="felles-search-back" />
          <SearchField
            value={q}
            onChangeText={setQ}
            onSubmit={() => remember(q)}
            autoFocus
            placeholder={x.ph}
            accessibilityLabel={nb.felles.search.a11y}
            onClear={() => setQ('')}
            clearLabel={nb.a11y.clear}
            style={styles.field}
            testID="felles-search"
          />
        </View>
      }
      footer={me.isYouth ? undefined : <HomeTabBar active="fellesskap" />}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsRow}
        contentContainerStyle={styles.chips}
        accessibilityRole="radiogroup"
        accessibilityLabel={t.scopeA11y}
      >
        {SCOPES.map((s) => (
          <Chip key={s} role="radio" size="sm" label={t.scopes[s]} selected={scope === s} onPress={() => setScope(s)} style={styles.chip} testID={`felles-search-scope-${s}`} />
        ))}
      </ScrollView>

      {!searching ? (
        <>
          <View style={styles.sec}>
            <Text style={styles.secTitle} {...HEADING_2}>
              {t.recentTitle}
            </Text>
            {recent.length > 0 ? (
              <Pressable accessibilityRole="button" onPress={() => setRecent([])} hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }} testID="felles-search-clear-recent">
                <Text style={styles.clearText}>{t.clearRecent}</Text>
              </Pressable>
            ) : null}
          </View>
          {recent.map((r) => (
            <View key={r} style={styles.rec}>
              <Icon name="clock" size={18} color={colors.mute} />
              <Pressable accessibilityRole="button" accessibilityLabel={t.useA11y(r)} onPress={() => use(r)} style={styles.recWord}>
                <Text style={styles.recText} numberOfLines={1}>
                  {r}
                </Text>
              </Pressable>
              <IconButton icon="x" variant="flat" iconSize={14} accessibilityLabel={x.removeA11y(r)} onPress={() => setRecent(recent.filter((y) => y !== r))} />
            </View>
          ))}
          {recent.length === 0 ? <Text style={[text.meta, styles.noRecent]}>{x.noRecent}</Text> : null}
        </>
      ) : loading ? (
        <View style={styles.pad}>
          <RowGroupSkeleton count={3} />
        </View>
      ) : failed ? (
        <ErrorState onRetry={() => queries.forEach((y) => void y.refetch())} />
      ) : total === 0 ? (
        <EmptyState
          icon="search"
          title={scope === 'all' ? x.noneTitle(word) : x.noneTab(word, t.scopes[scope].toLowerCase())}
          body={x.noneBody}
          style={styles.none}
        >
          <Button label={t.ask} size="sm" block={false} align="center" onPress={() => safePush('/oppslagstavle?ny=1')} style={styles.ask} testID="felles-search-ask" />
        </EmptyState>
      ) : (
        <>
          <Text style={[text.meta, styles.summary]}>{t.hits(total, word)}</Text>
          {shown.map((g) => (
            <View key={g.id}>
              <View style={styles.sec}>
                <Text style={styles.secTitle} {...HEADING_2}>
                  {g.label}
                </Text>
                <Text style={styles.secCount}>{String(g.hits.length)}</Text>
              </View>
              {g.hits.map((h) => (
                <Pressable
                  key={h.key}
                  accessibilityRole="link"
                  accessibilityLabel={[h.title, h.sub].filter(Boolean).join(', ')}
                  onPress={() => open(h)}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                  testID={`felles-hit-${h.key}`}
                >
                  <View style={styles.ic}>
                    <Icon name={h.icon} size={20} color={colors.ink} />
                  </View>
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>
                      {splitHit(h.title, needle).map(([part, mark], i) =>
                        mark ? (
                          <Text key={i} style={styles.mark}>
                            {part}
                          </Text>
                        ) : (
                          part
                        ),
                      )}
                    </Text>
                    {h.sub ? <Text style={styles.rowSub}>{h.sub}</Text> : null}
                  </View>
                </Pressable>
              ))}
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // `.fs-bar`: back button and the field in one row
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8, paddingRight: 12, backgroundColor: colors.white },
  vh: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  field: { flex: 1, minWidth: 0 },
  chipsRow: { flexGrow: 0 },
  chips: { gap: 8, paddingTop: 14, paddingBottom: 4, paddingHorizontal: screenPadding },
  chip: { minHeight: 34 },
  // `.fs-sec`: 18 20 4, h2 700 16 display, count 600 12.5 mute
  sec: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 18, paddingBottom: 4, paddingHorizontal: screenPadding },
  secTitle: { fontFamily: fonts.display, fontSize: 16, lineHeight: 19, color: colors.ink, flexShrink: 1 },
  secCount: { ...text.cap, fontFamily: fonts.bodySemi },
  clearText: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 16, color: colors.ink, textDecorationLine: 'underline', paddingVertical: 6 },
  // `.fs-rec`
  rec: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, paddingLeft: screenPadding, paddingRight: 12 },
  recWord: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' },
  recText: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 18, color: colors.ink },
  noRecent: { marginTop: 6, marginHorizontal: screenPadding },
  summary: { marginTop: 12, marginHorizontal: screenPadding },
  // `.fs-r`
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: screenPadding, minHeight: 64 },
  pressed: { backgroundColor: colors.line2 },
  ic: { width: 44, height: 44, borderRadius: radius.tile, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19, color: colors.ink },
  mark: { backgroundColor: colors.limeTint },
  rowSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute, marginTop: 2 },
  pad: { paddingHorizontal: screenPadding, marginTop: 18 },
  none: { paddingTop: 48, paddingBottom: 24 },
  ask: { marginTop: 8 },
});

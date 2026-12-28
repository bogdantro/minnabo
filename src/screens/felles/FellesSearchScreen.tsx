import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import { useNoticeboard, usePartners } from '@/api/queries';
import { useOrganisations, useProjects } from '@/api/communityQueries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { useLocalSet } from '@/lib/localSet';
import { formatTime, shortDate } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { noticeLook } from '@/components/community/noticeKinds';
import { partnerLine } from '@/components/community/PartnerTile';
import { postKindLabel } from '@/components/noticeboard/PostCard';
import type { NoticeboardPost } from '@/domain/types';
import { colors, radius, screenPadding, text } from '@/theme/theme';
import {
  Button,
  Chip,
  EmptyState,
  ErrorState,
  Icon,
  ListGroup,
  ListRow,
  RowGroupSkeleton,
  Screen,
  SearchField,
  SectionHeader,
  SubHeader,
  Tile,
  type IconName,
} from '@/components/ui';

type Scope = keyof typeof nb.felles27.search.scopes;
type Hit = { key: string; title: string; sub: string; icon: IconName; to: string };
type Group = { id: Exclude<Scope, 'all'>; label: string; hits: Hit[] };

const SCOPES = Object.keys(nb.felles27.search.scopes) as Scope[];
/** Searches start at two letters, so one letter doesn't list everything. */
const MIN_LETTERS = 2;
/** Each group shows this many hits before «Vis alle N». */
const GROUP_PREVIEW = 3;
/** The last searches kept on this phone (only here, never sent anywhere). */
const RECENT_KEY = 'minnabo.fellesSearch.recent.v1';
const RECENT_MAX = 5;

const norm = (v: string) => v.toLowerCase().normalize('NFC');

/**
 * «Søk i Fellesskap» (FellesskapSok 2027): one field across oppslag, arrangementer, lag, lokale bedrifter and
 * prosjekter in my kommune, with scope chips, «Nylige søk» kept on the phone, popular words and per-group «Vis alle».
 */
export function FellesSearchScreen() {
  const router = useRouter();
  const me = useCurrentUser();
  const { municipality, municipalities } = useLocationScope();
  const kommune = me.municipality || municipality || '';
  const t = nb.felles27.search;
  const [q, setQ] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  const [expanded, setExpanded] = useState<Partial<Record<Group['id'], boolean>>>({});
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
          .map((o) => ({ key: o.id, title: o.name, sub: nb.felles.orgs.kinds[o.kind], icon: 'award' as IconName, to: `/foreninger?vis=${o.id}` })),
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
          .map((p) => ({ key: p.id, title: p.title, sub: nb.felles.projects.kinds[p.kind], icon: 'hand' as IconName, to: `/prosjekter?vis=${p.id}` })),
      },
    ].filter((g) => g.hits.length > 0);
  }, [needle, postsData, municipalities, orgsData, partnersData, projectsData, t]);

  const shown = groups.filter((g) => scope === 'all' || scope === g.id);
  const total = shown.reduce((n, g) => n + g.hits.length, 0);
  const queries = [postsQ, partnersQ, orgsQ, projectsQ];
  const loading = searching && total === 0 && queries.some((x) => x.isPending);
  const failed = searching && total === 0 && queries.every((x) => x.isError);

  // a word is remembered when it is used (tapped or searched with the keyboard), not on every letter typed
  const remember = (word: string) => {
    const w = word.trim();
    if (w.length < MIN_LETTERS) return;
    setRecent([w, ...recent.filter((x) => norm(x) !== norm(w))]);
  };
  const use = (word: string) => {
    setQ(word);
    remember(word);
  };
  const open = (h: Hit) => {
    remember(q);
    safePush(h.to);
  };

  return (
    <Screen scroll spacer="none" header={<SubHeader title={nb.felles.search.title} onBack={() => (router.canGoBack() ? router.back() : router.replace('/fellesskap'))} />}>
      <View style={styles.px}>
        <SearchField
          value={q}
          onChangeText={setQ}
          onSubmit={() => remember(q)}
          autoFocus
          placeholder={t.ph}
          accessibilityLabel={nb.felles.search.a11y}
          onClear={() => setQ('')}
          clearLabel={nb.a11y.clear}
          testID="felles-search"
        />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsRow}
        contentContainerStyle={styles.chips}
        accessibilityRole="radiogroup"
        accessibilityLabel={t.scopeA11y}
      >
        {SCOPES.map((s) => (
          <Chip key={s} role="radio" label={t.scopes[s]} selected={scope === s} onPress={() => setScope(s)} />
        ))}
      </ScrollView>

      <View style={styles.px}>
        {!searching ? (
          <>
            {recent.length > 0 ? (
              <>
                <SectionHeader inset={false} title={t.recentTitle} actionLabel={t.clearRecent} actionChevron={false} onAction={() => setRecent([])} />
                <ListGroup>
                  {recent.map((r) => (
                    <View key={r} style={styles.recent}>
                      <Icon name="clock" size={20} color={colors.mute} />
                      <Text style={[text.rowTitle, styles.flex]} numberOfLines={1}>
                        {r}
                      </Text>
                      {/* after the icon and word so it gets their taps; the × comes after it, on top */}
                      <Pressable accessibilityRole="button" accessibilityLabel={t.useA11y(r)} onPress={() => use(r)} style={StyleSheet.absoluteFill} />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.removeA11y(r)}
                        onPress={() => setRecent(recent.filter((x) => x !== r))}
                        style={styles.remove}
                      >
                        <Icon name="x" size={18} color={colors.mute} />
                      </Pressable>
                    </View>
                  ))}
                </ListGroup>
              </>
            ) : null}
            <SectionHeader inset={false} title={t.popular(kommune)} />
            <View style={styles.wrap}>
              {t.popularWords.map((w) => (
                <Chip key={w} label={w} onPress={() => use(w)} />
              ))}
            </View>
            <Text style={[text.cap, styles.foot]}>{t.foot}</Text>
          </>
        ) : loading ? (
          <View style={styles.mt18}>
            <RowGroupSkeleton count={3} />
          </View>
        ) : failed ? (
          <ErrorState onRetry={() => queries.forEach((x) => void x.refetch())} />
        ) : total === 0 ? (
          <EmptyState icon="search" title={t.noneTitle(q.trim())} body={scope === 'all' ? t.noneAll : t.noneScope(t.scopes[scope].toLowerCase())} style={styles.none}>
            <View style={[styles.wrap, styles.center]}>
              {t.tryWords.map((w) => (
                <Chip
                  key={w}
                  label={w}
                  onPress={() => {
                    use(w);
                    setScope('all');
                  }}
                />
              ))}
            </View>
            <Button label={t.ask} variant="ink" size="sm" onPress={() => safePush('/oppslagstavle')} style={styles.mt16} />
          </EmptyState>
        ) : (
          <>
            <Text style={[text.meta, styles.summary]}>{t.hits(total, q.trim())}</Text>
            {shown.map((g) => {
              const isOpen = !!expanded[g.id];
              const hits = isOpen ? g.hits : g.hits.slice(0, GROUP_PREVIEW);
              return (
                <View key={g.id}>
                  <View style={styles.secRow}>
                    <Text style={text.sectionTitle} accessibilityRole="header">
                      {g.label}
                    </Text>
                    <Text style={text.meta}>{String(g.hits.length)}</Text>
                  </View>
                  <ListGroup>
                    {hits.map((h) => (
                      <ListRow
                        key={h.key}
                        title={h.title}
                        subtitle={h.sub}
                        leading={<Tile icon={h.icon} size={40} />}
                        chevron
                        accessibilityLabel={[h.title, h.sub].filter(Boolean).join(', ')}
                        onPress={() => open(h)}
                      />
                    ))}
                  </ListGroup>
                  {g.hits.length > GROUP_PREVIEW ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={isOpen ? t.showLess : t.showAll(g.hits.length)}
                      onPress={() => setExpanded({ ...expanded, [g.id]: !isOpen })}
                      style={styles.more}
                    >
                      <Text style={styles.moreText}>{isOpen ? t.showLess : t.showAll(g.hits.length)}</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </>
        )}
      </View>
      <View style={styles.bottom} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  px: { paddingHorizontal: screenPadding, paddingTop: 8 },
  flex: { flex: 1, minWidth: 0 },
  chipsRow: { marginTop: 14, flexGrow: 0 },
  chips: { gap: 8, paddingHorizontal: screenPadding },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  center: { justifyContent: 'center', marginTop: 8 },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingLeft: 16, paddingRight: 8 },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  foot: { color: colors.mute, marginTop: 26, marginHorizontal: 2 },
  summary: { marginTop: 18, marginHorizontal: 2 },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 28, marginBottom: 12, marginHorizontal: 2 },
  more: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 2, marginTop: 4 },
  moreText: { ...text.label, color: colors.ink },
  none: { paddingTop: 48, paddingBottom: 24 },
  mt16: { marginTop: 16 },
  mt18: { marginTop: 18 },
  bottom: { height: 60 },
});

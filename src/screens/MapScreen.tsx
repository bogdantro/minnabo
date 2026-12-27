import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import { useNoticeboard } from '@/api/queries';
import { categoryLabel } from '@/domain/categories';
import { EMPTY_SEARCH, searchPlace, specToQuery, type SearchSpec } from '@/domain/search';
import { useCategoryCatalog } from '@/hooks/useCategories';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useSearchResults } from '@/hooks/useSearchResults';
import { useLocalSet } from '@/lib/localSet';
import { useLocationScope } from '@/lib/locationScope';
import { ListingsMap, MAP_NOTICE_KINDS, type MapItem, type MapMode } from '@/components/ListingsMap';
import { HIDDEN_CATS_KEY, HIDDEN_KEY } from '@/components/oppdrag/feed';
import { whereSummary } from '@/screens/SearchScreen';
import { colors } from '@/theme/theme';

const ALL_MODES: MapMode[] = ['need', 'offer', 'all', 'notice'];
// a youth account looks for oppdrag, never for other helpers (rule 5); Gis bort og funnet is Oppslagstavla, which they have
const YOUTH_MODES: MapMode[] = ['need', 'notice'];

/**
 * Kart (design/2027/screens/Kart.dc.html): a search's hits as approximate areas. Opened from Hjem, Se alle and
 * Oppslagstavla with the same search, so «Liste» goes back to that list and the pill edits the search in Søk.
 */
export function MapScreen({ start = EMPTY_SEARCH, startMode }: { start?: SearchSpec; startMode?: MapMode }) {
  useCategoryCatalog(); // labels follow the website's settings
  const router = useRouter();
  const me = useCurrentUser();
  const scope = useLocationScope();
  const modes = me.isYouth ? YOUTH_MODES : ALL_MODES;
  const first = startMode ?? (start.kind === 'offer' ? 'offer' : 'need');
  const [picked, setPicked] = useState<MapMode>(first);
  const mode = modes.includes(picked) ? picked : 'need';

  // the same «Ikke vis meg dette» lists as Hjem and Se alle
  const [hidden] = useLocalSet(HIDDEN_KEY);
  const [hiddenCats] = useLocalSet(HIDDEN_CATS_KEY);
  const opts = { hiddenIds: hidden, hiddenCats };
  const need = useSearchResults({ ...start, kind: 'need' }, opts);
  const offer = useSearchResults({ ...start, kind: 'offer' }, opts);
  const board = useNoticeboard();
  const kommuner = need.kommuner;
  const notices = useMemo(
    () =>
      (board.data ?? []).filter(
        (p) => !p.doneAt && (MAP_NOTICE_KINDS as readonly string[]).includes(p.kind) && (!kommuner.length || kommuner.includes(p.municipality)),
      ),
    [board.data, kommuner],
  );

  const view = {
    need: { items: need.results as MapItem[], loading: need.loading, error: need.isError, retry: need.refetch },
    offer: { items: offer.results as MapItem[], loading: offer.loading, error: offer.isError, retry: offer.refetch },
    all: {
      items: [...need.results, ...offer.results] as MapItem[],
      loading: need.loading || offer.loading,
      error: need.isError || offer.isError,
      retry: () => {
        need.refetch();
        offer.refetch();
      },
    },
    notice: { items: notices as MapItem[], loading: board.isLoading || !scope.ready, error: board.isError, retry: () => void board.refetch() },
  }[mode];

  const place = searchPlace(start, scope);
  const subtitle = whereSummary(place.kommune, place.reach, start.kommuner);
  const oneCat = start.cats.length === 1 && (mode === 'need' || mode === 'offer');
  const title = oneCat ? categoryLabel(start.cats[0]) : nb.kart.titles[mode];
  // the search as it is on the map: an offer map keeps «Tilbyr hjelp» when it goes back to the list or to Søk
  const q = specToQuery({ ...start, kind: mode === 'offer' ? 'offer' : 'need' });

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const list = () => {
    if (mode === 'notice') router.dismissTo('/oppslagstavle');
    else router.dismissTo(`/oppdrag-liste${q ? `?${q}` : ''}`);
  };
  const edit = () => {
    if (mode === 'notice') router.dismissTo('/oppslagstavle');
    else router.push(`/sok?edit=1${q ? `&${q}` : ''}`);
  };

  return (
    <View style={styles.root}>
      <ListingsMap
        items={view.items}
        mode={mode}
        modes={modes}
        onMode={setPicked}
        title={title}
        subtitle={subtitle}
        onBack={back}
        onList={list}
        onEditSearch={edit}
        loading={view.loading}
        error={view.error}
        onRetry={view.retry}
        homeKommune={place.kommune ?? scope.municipality}
      />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.track } });

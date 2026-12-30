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
import { useLocationScope, type Reach } from '@/lib/locationScope';
import { exactLabel, reachLabel } from '@/lib/reachLabels';
import { ListingsMap, MAP_NOTICE_KINDS, type MapItem, type MapMode } from '@/components/ListingsMap';
import { HIDDEN_CATS_KEY, HIDDEN_KEY } from '@/components/oppdrag/feed';
import { HomeTabBar } from '@/components/HomeTabBar';
import { OptionRow, Sheet, type IconName } from '@/components/ui';
import { colors } from '@/theme/theme';

const t = nb.xUtforsk.kart;

// the board's three chips; «Alle» stays for links that ask for it (`mode=all`)
const MODES: MapMode[] = ['need', 'offer', 'notice'];
// a youth account looks for oppdrag, never for other helpers (rule 5); Gis bort og funnet is Oppslagstavla, which they have
const YOUTH_MODES: MapMode[] = ['need', 'notice'];
const REACHES: Reach[] = [0, 1, 2];
const REACH_ICONS: IconName[] = ['home', 'map', 'globe'];

/**
 * Kart (design/final-2027/source/Ny-Kart.html): a search's hits as approximate areas. Opened from Hjem and
 * Alle oppdrag with the same search, so «Liste» goes back to that list; the search field picks the reach
 * («Vis på kartet»). «Gis bort og funnet» shows open oppslag from Oppslagstavla.
 */
export function MapScreen({ start = EMPTY_SEARCH, startMode }: { start?: SearchSpec; startMode?: MapMode }) {
  useCategoryCatalog(); // labels follow the website's settings
  const router = useRouter();
  const me = useCurrentUser();
  const scope = useLocationScope();
  const modes = me.isYouth ? YOUTH_MODES : startMode === 'all' ? ['need', 'offer', 'all', 'notice'] as MapMode[] : MODES;
  const first = startMode ?? (start.kind === 'offer' ? 'offer' : 'need');
  const [picked, setPicked] = useState<MapMode>(first);
  const mode = modes.includes(picked) ? picked : 'need';
  const [reach, setReach] = useState<Reach | undefined>(start.kommuner?.length ? undefined : start.reach);
  const [areaOpen, setAreaOpen] = useState(false);
  const spec: SearchSpec = reach === undefined ? start : { ...start, reach, kommune: start.kommune ?? scope.municipality, kommuner: undefined };

  // the same «Ikke vis meg dette» lists as Hjem and Alle oppdrag
  const [hidden] = useLocalSet(HIDDEN_KEY);
  const [hiddenCats] = useLocalSet(HIDDEN_CATS_KEY);
  const opts = { hiddenIds: hidden, hiddenCats };
  const need = useSearchResults({ ...spec, kind: 'need' }, opts);
  const offer = useSearchResults({ ...spec, kind: 'offer' }, opts);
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

  const place = searchPlace(spec, scope);
  const area = spec.kommuner?.length ? exactLabel(spec.kommuner) : reachLabel(place.kommune, place.reach);
  const oneCat = spec.cats.length === 1 && (mode === 'need' || mode === 'offer');
  const title = oneCat ? categoryLabel(spec.cats[0]) : t.titles[mode];
  // the search as it is on the map: an offer map keeps «Tilbyr hjelp» when it goes back to the list
  const q = specToQuery({ ...spec, kind: mode === 'offer' ? 'offer' : 'need' });

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const list = () => {
    if (mode === 'notice') router.dismissTo('/oppslagstavle');
    else router.dismissTo(`/oppdrag-liste${q ? `?${q}` : ''}`);
  };

  return (
    <View style={styles.root}>
      <ListingsMap
        items={view.items}
        mode={mode}
        modes={modes}
        onMode={setPicked}
        title={title}
        subtitle={area.title}
        onBack={back}
        onList={list}
        onOpenArea={() => setAreaOpen(true)}
        loading={view.loading}
        error={view.error}
        onRetry={view.retry}
        homeKommune={place.kommune ?? scope.municipality}
      />
      <HomeTabBar />

      <Sheet visible={areaOpen} onClose={() => setAreaOpen(false)} title={t.sheetTitle} testID="map-area-sheet">
        <View accessibilityRole="radiogroup" accessibilityLabel={t.sheetTitle}>
          {REACHES.map((r, i) => {
            const x = reachLabel(place.kommune, r);
            return (
              <OptionRow
                key={r}
                icon={REACH_ICONS[i]}
                title={x.title}
                sub={x.sub}
                selected={!spec.kommuner?.length && place.reach === r}
                onPress={() => {
                  setReach(r);
                  setAreaOpen(false);
                }}
                last={i === REACHES.length - 1}
              />
            );
          })}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.kmBase } });

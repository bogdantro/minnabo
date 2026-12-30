import { Redirect, useLocalSearchParams } from 'expo-router';
import { specFromParams } from '@/domain/search';
import { SearchScreen } from '@/screens/SearchScreen';
import { HomeSearchScreen } from '@/screens/HomeSearchScreen';

/** Parameters that describe hits rather than a search being built: those links belong in Se alle (2027). */
const RESULT_PARAMS = ['cats', 'km', 'sort', 'kommuner', 'kommune', 'reach', 'when', 'kveld', 'min', 'urgent'];

/**
 * /sok?q=…&category=…&kind=tilbud – Søk with the words, a category or the kind filled in.
 * Older links that carry a whole search (saved searches, notifications from before 2027:
 * &cats=a,b&km=10&sort=NEWEST&kommuner=Lillehammer,Øyer&when=WEEKEND&min=500&urgent=1) open Se alle with it.
 */
export default function SearchRoute() {
  const p = useLocalSearchParams<Record<string, string>>();
  // `edit=1`: Se alle's search pill opens the whole search here to change it
  if (p.edit !== '1' && RESULT_PARAMS.some((k) => typeof p[k] === 'string' && p[k] !== '')) {
    const qs = Object.entries(p)
      .filter(([, v]) => typeof v === 'string' && v !== '')
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('&');
    return <Redirect href={`/oppdrag-liste?${qs}`} />;
  }
  // a new search from Se alle's pill (router.dismissTo) remounts the builder with it
  if (p.edit === '1') return <SearchScreen key={JSON.stringify(p)} start={specFromParams(p)} />;
  // from Hjem: the final 2027 search (recent, popular, categories, live hits)
  return <HomeSearchScreen key={JSON.stringify(p)} start={specFromParams(p)} />;
}

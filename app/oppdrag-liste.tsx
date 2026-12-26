import { useLocalSearchParams } from 'expo-router';
import { specFromParams } from '@/domain/search';
import { SeeAllScreen } from '@/screens/SeeAllScreen';

/**
 * Se alle: the hits of a search (src/domain/search.ts) – `type=tilbud` for naboer who offer help (0076),
 * `category=…` from Hjem, or a whole search from Søk, Lagrede or a notification.
 */
export default function Route() {
  const p = useLocalSearchParams<Record<string, string>>();
  return <SeeAllScreen start={specFromParams(p)} />;
}

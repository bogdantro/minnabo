import { useLocalSearchParams } from 'expo-router';
import { specFromParams } from '@/domain/search';
import type { MapMode } from '@/components/ListingsMap';
import { MapScreen } from '@/screens/MapScreen';

const MODES: MapMode[] = ['need', 'offer', 'all', 'notice'];

/**
 * Kart: the same search params as Se alle (src/domain/search.ts), plus `mode=all|notice` for «Alle» and
 * «Gis bort og funnet». Without a mode, `type=tilbud` opens on «Tilbyr hjelp».
 */
export default function Route() {
  const p = useLocalSearchParams<Record<string, string>>();
  const mode = MODES.find((m) => m === p.mode);
  return <MapScreen start={specFromParams(p)} startMode={mode} />;
}

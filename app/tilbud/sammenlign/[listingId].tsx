import { useLocalSearchParams } from 'expo-router';
import { SammenlignTilbudScreen } from '@/screens/SammenlignTilbudScreen';

export default function Route() {
  // `valgt`: the tilbud ticked on Mottatte tilbud, comma-separated
  const { listingId, valgt } = useLocalSearchParams<{ listingId: string; valgt?: string }>();
  return <SammenlignTilbudScreen listingId={listingId ?? ''} picked={valgt ? valgt.split(',').filter(Boolean) : undefined} />;
}

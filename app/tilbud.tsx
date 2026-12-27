import { useLocalSearchParams } from 'expo-router';
import { MottatteTilbudScreen } from '@/screens/MottatteTilbudScreen';

export default function Route() {
  // `oppdrag`: open on this oppdrag's tilbud (from the oppdrag page)
  const { oppdrag } = useLocalSearchParams<{ oppdrag?: string }>();
  return <MottatteTilbudScreen listingId={oppdrag} />;
}

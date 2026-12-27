import { useLocalSearchParams } from 'expo-router';
import { UteblittScreen } from '@/screens/UteblittScreen';

/** /uteblitt/<report id>; /uteblitt/ny?avtale=<proposal id> is the oppdragsgiver's «Hva skjedde?». */
export default function Route() {
  const { id, avtale } = useLocalSearchParams<{ id: string; avtale?: string }>();
  if (id === 'ny' && avtale) return <UteblittScreen proposalId={avtale} />;
  return <UteblittScreen reportId={id ?? ''} />;
}

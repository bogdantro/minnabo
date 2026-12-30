import { useLocalSearchParams } from 'expo-router';
import { UteblittScreen } from '@/screens/UteblittScreen';

/**
 * /uteblitt/<report id>; /uteblitt/ny?avtale=<proposal id> is the oppdragsgiver's «Hva skjedde?».
 * `haste=1` comes from that form when the oppdrag was made a hasteoppdrag, for the «Avtalen er avlyst» line.
 */
export default function Route() {
  const { id, avtale, haste } = useLocalSearchParams<{ id: string; avtale?: string; haste?: string }>();
  if (id === 'ny' && avtale) return <UteblittScreen proposalId={avtale} />;
  return <UteblittScreen reportId={id ?? ''} urgent={haste === '1'} />;
}

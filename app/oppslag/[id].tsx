import { useLocalSearchParams } from 'expo-router';
import { OppslagScreen } from '@/screens/OppslagScreen';

/** One oppslag on its own page (0191); `svar=1` (a varsel about an answer) scrolls to the svar. */
export default function OppslagRoute() {
  const { id, svar } = useLocalSearchParams<{ id: string; svar?: string }>();
  return <OppslagScreen id={id ?? ''} svar={svar === '1'} />;
}

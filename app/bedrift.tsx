import { Redirect } from 'expo-router';
import { BedriftRegistreringScreen } from '@/screens/BedriftRegistreringScreen';
import { useFeatureFlags } from '@/config/featureFlags';
import { useCurrentUser } from '@/hooks/useCurrentUser';

/**
 * "For bedrifter" is hidden while `businessRegistration` is off – a direct link goes home.
 * A youth account never registers a business (rule 5), also from a deep link.
 */
export default function BedriftRoute() {
  const flags = useFeatureFlags();
  const me = useCurrentUser();
  if (!flags.businessRegistration || me.isYouth) return <Redirect href="/" />;
  return <BedriftRegistreringScreen />;
}

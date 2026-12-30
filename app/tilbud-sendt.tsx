import { Redirect } from 'expo-router';
import { MineTilbudScreen } from '@/screens/MineTilbudScreen';
import { useCurrentUser } from '@/hooks/useCurrentUser';

/** «Tilbud du har sendt» (adults). Youth accounts have their own «Mine tilbud» in the youth app (rule 5). */
export default function Route() {
  const me = useCurrentUser();
  if (me.accountReady && me.isYouth) return <Redirect href="/ung" />;
  return <MineTilbudScreen />;
}

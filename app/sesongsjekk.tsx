import { Redirect } from 'expo-router';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { SeasonScreen } from '@/screens/felles/SeasonScreen';

/** Adults only: every «Få hjelp» here starts an oppdrag, which a youth account can't post (2026-11-18). */
export default function Route() {
  const me = useCurrentUser();
  if (me.accountReady && me.isYouth) return <Redirect href="/ung" />;
  return <SeasonScreen />;
}

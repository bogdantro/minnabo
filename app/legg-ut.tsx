import { Redirect } from 'expo-router';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { LeggUtWizard } from '@/screens/LeggUt/LeggUtWizard';

/**
 * A youth account can't post oppdrag (rule 5, enforced in the database). There is no button for it, but a link
 * opened the whole wizard (2026-11-18): they get «Tilby hjelp» instead, which they may post.
 */
export default function Route() {
  const me = useCurrentUser();
  if (me.accountReady && me.isYouth) return <Redirect href="/legg-ut/tilbyr" />;
  return <LeggUtWizard />;
}

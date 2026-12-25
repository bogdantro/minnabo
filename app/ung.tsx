import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { YouthAppScreen } from '@/screens/youth/YouthAppScreen';
import { useSession } from '@/auth/session';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useConsentRecords } from '@/api/queries';
import { tokens } from '@/theme';
import { ErrorState } from '@/components/ui';
import { StartupWait } from '@/components/StartupWait';

/**
 * The youth app. Only for youth accounts, and only after the Ungdomskonto
 * consents are stored (the same rule as Samtykke for adults).
 */
export default function UngRoute() {
  const { status } = useSession();
  const me = useCurrentUser();
  const consents = useConsentRecords(status === 'authed' && me.accountReady && me.isYouth);
  const blank = <View style={{ flex: 1, backgroundColor: tokens.color.bg }} />;

  if (status === 'loading') return blank;
  if (status === 'anon') return <Redirect href="/velkommen" />;
  if (!me.accountReady) return <StartupWait />;
  if (!me.isYouth) return <Redirect href="/" />;
  if (consents.isLoading) return <StartupWait onRetry={() => void consents.refetch()} />;
  // A failed lookup never skips the Ungdomskonto consents: ask to try again instead.
  // Saved answers (from the cache) still count, so a known youth isn't stopped offline.
  if (consents.isError && !consents.data) {
    return (
      <View style={{ flex: 1, backgroundColor: tokens.color.bg }}>
        <ErrorState onRetry={() => void consents.refetch()} retrying={consents.isFetching} />
      </View>
    );
  }
  const consented = (consents.data ?? []).some((c) => c.terms && c.privacy && c.age);
  if (!consented) return <Redirect href="/ungdomskonto" />;
  return <YouthAppScreen />;
}

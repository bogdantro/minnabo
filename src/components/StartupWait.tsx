import { View } from 'react-native';
import { colors } from '@/theme/theme';
import { useIsOffline } from '@/lib/offline';
import { ScreenState } from './ui/ScreenState';

/**
 * What the start gates show while they wait for the account or the consents. A plain
 * background for the moment it takes online; offline with nothing saved the wait never
 * ends, so it says so instead of leaving the screen blank.
 */
export function StartupWait({ onRetry }: { onRetry?: () => void }) {
  const offline = useIsOffline();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {offline ? <ScreenState status="offline" onRetry={onRetry} /> : null}
    </View>
  );
}

import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import {
  BricolageGrotesque_500Medium,
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  Figtree_700Bold,
  Figtree_800ExtraBold,
} from '@expo-google-fonts/figtree';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { colors } from '@/theme';
import { InboxRealtime, PlatformRealtime } from '@/api/realtime';
import { CategorySync } from '@/hooks/useCategories';
import { MaintenanceGate } from '@/components/MaintenanceGate';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SafeTripBanner } from '@/components/SafeTripBanner';
import { ToastHost } from '@/components/ToastHost';
import { AppErrorBoundary } from '@/components/AppErrorBoundary';
import { AccountGuard } from '@/components/AccountGuard';
import { PushBridge } from '@/components/PushBridge';
import { ShakeToReport } from '@/components/ShakeToReport';
import { NotificationsReadOnVisit } from '@/components/NotificationsReadOnVisit';
import { HeroOverlay } from '@/components/HeroOverlay';
import { AppLockGate } from '@/components/AppLockGate';
import { ReviewGate } from '@/components/ReviewGate';
import { OfflineOutbox } from '@/lib/outbox';
import { AppBridges, WhatsNewSheet } from '@/components/AppGates';
import { startCrashReporting } from '@/lib/reporting';
import { queryClientRef } from '@/auth/queryClientRef';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
void startCrashReporting();

// Web only: strip the browser focus ring / outline from inputs and buttons
// so the web preview matches the native look.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent =
    '*{outline:none!important;-webkit-tap-highlight-color:transparent}' +
    'input,textarea,select,button,[role="button"],[contenteditable]{outline:none!important}';
  document.head.appendChild(style);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 0,
      staleTime: 30_000,
      gcTime: 1000 * 60 * 60 * 24, // keep for a day so the app opens with cached data
      networkMode: 'offlineFirst',
    },
  },
});

queryClientRef.current = queryClient;

const savedCache = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'minnabo.queryCache.v3',
});
const persister = savedCache;

// Bump when the cached shape changes; drops any older persisted cache on start.
const CACHE_BUSTER = '3';
const CACHE_MAX_AGE = 1000 * 60 * 60 * 12; // 12h

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    // Fonts (see theme.fonts in src/theme/theme.ts). Design 2027 uses Bricolage 500/600/700 and Figtree 400–700;
    // the two 800 weights stay until no screen uses fonts.displayHeavy / bodyHeavy.
    BricolageGrotesque_500Medium,
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
    Figtree_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{ persister, buster: CACHE_BUSTER, maxAge: CACHE_MAX_AGE }}
        >
          <BottomSheetModalProvider>
            <AppErrorBoundary>
              <StatusBar style="dark" />
              <MaintenanceGate>
                <Stack
                  screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.bg },
                  }}
                />
              </MaintenanceGate>
              <AccountGuard />
              <PushBridge />
              <ShakeToReport />
              <NotificationsReadOnVisit />
              <ReviewGate />
              <AppBridges />
              <WhatsNewSheet />
              <InboxRealtime />
              <PlatformRealtime />
              <CategorySync />
              <OfflineOutbox />
              <OfflineBanner />
              <SafeTripBanner />
              <HeroOverlay />
              <AppLockGate />
              <ToastHost />
            </AppErrorBoundary>
          </BottomSheetModalProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

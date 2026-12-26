/* eslint-disable @typescript-eslint/no-var-requires */
import { cleanup, configure } from '@testing-library/react-native';

// Tests never use the shell's app settings: after `set -a; source .env` (npm run db:push) the
// real Vipps client id etc. would otherwise leak in, and `npm run release` would fail its tests.
for (const key of Object.keys(process.env)) {
  if (key.startsWith('EXPO_PUBLIC_')) delete process.env[key];
}

// RNTL 14 + react-query settle slowly on a loaded machine; give waitFor room.
configure({ asyncUtilTimeout: 8000 });

// Reanimated 4 / worklets have no native runtime under jest: use their mocks.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
// the gesture library's own test setup: GestureHandlerRootView (the photo viewer's Modal) needs its native module
require('react-native-gesture-handler/jestSetup');
jest.mock('react-native-reanimated', () => ({
  ...require('react-native-reanimated/mock'),
  // not in the official mock
  useReducedMotion: () => false,
}));
jest.mock('@gorhom/bottom-sheet', () => require('@mocks/bottomSheet'));

// The app must never hit the network in tests. The runtime `apiClient` is the
// Supabase one; tests swap in the in-memory MockApiClient from tests/mocks.
jest.mock('@/api/client', () => {
  const { MockApiClient } = require('@mocks/mockClient');
  return { apiClient: new MockApiClient() };
});

// These mocks keep any accidental import of the supabase client harmless.
jest.mock('@/lib/env', () => ({
  ENV: { supabaseUrl: 'http://test.local', supabaseAnonKey: 'test-anon-key' },
}));

// The seeded "current user" — tests run as this profile (see src/data/seed.ts).
// Inlined (not a shared const) so jest's mock-factory hoisting can't see a TDZ.
jest.mock('@/lib/supabase', () => {
  const session = { user: { id: 'u-mb', email: 'me@minnabo.test' } };
  const channel = {
    on: jest.fn().mockReturnThis(),
    subscribe: jest.fn().mockReturnValue({ unsubscribe: jest.fn() }),
    track: jest.fn().mockResolvedValue(undefined),
    presenceState: jest.fn().mockReturnValue({}),
    unsubscribe: jest.fn(),
  };
  return {
    supabase: {
      auth: {
        getSession: jest.fn().mockResolvedValue({ data: { session }, error: null }),
        getUser: jest.fn().mockResolvedValue({ data: { user: session.user }, error: null }),
        onAuthStateChange: jest
          .fn()
          .mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } }),
        signInAnonymously: jest.fn().mockResolvedValue({ data: { session, user: session.user }, error: null }),
        signInWithOtp: jest.fn().mockResolvedValue({ data: {}, error: null }),
        verifyOtp: jest.fn().mockResolvedValue({ data: { session }, error: null }),
        signInWithPassword: jest.fn().mockResolvedValue({ data: { session }, error: null }),
        signOut: jest.fn().mockResolvedValue({ error: null }),
        startAutoRefresh: jest.fn(),
        stopAutoRefresh: jest.fn(),
      },
      // Chainable query-builder stub: every method returns the builder, and it
      // resolves to an empty result when awaited. Screens that read data in
      // tests go through MockApiClient, not this — this only covers the few
      // screens that call supabase.from(...) directly (onboarding writes).
      from: jest.fn(() => {
        const builder: Record<string, jest.Mock> = {};
        const chain = () => builder;
        for (const m of [
          'select', 'insert', 'update', 'upsert', 'delete', 'eq', 'neq', 'in',
          'order', 'limit', 'maybeSingle', 'single', 'textSearch',
        ]) {
          builder[m] = jest.fn(chain);
        }
        // make the builder awaitable
        (builder as unknown as { then: unknown }).then = (resolve: (v: unknown) => void) =>
          resolve({ data: [], error: null });
        return builder;
      }),
      rpc: jest.fn().mockResolvedValue({ data: null, error: null }),
      channel: jest.fn().mockReturnValue(channel),
      removeChannel: jest.fn(),
      storage: { from: jest.fn() },
      functions: { invoke: jest.fn().mockResolvedValue({ data: null, error: null }) },
    },
  };
});

// Unmount any tree the previous test left behind (async render skips
// RNTL's automatic afterEach cleanup in some cases).
afterEach(async () => {
  await cleanup();
});

// Re-assert the supabase auth mock implementations before every test so mock
// call-state clearing can't drop them. Tests run as the seeded "current user".
beforeEach(() => {
  const { supabase } = require('@/lib/supabase');
  const session = { user: { id: 'u-mb', email: 'me@minnabo.test' } };
  supabase.auth.getSession.mockClear().mockResolvedValue({ data: { session }, error: null });
  supabase.auth.getUser.mockClear().mockResolvedValue({ data: { user: session.user }, error: null });
  supabase.auth.signInWithOtp.mockClear().mockResolvedValue({ data: {}, error: null });
  supabase.auth.verifyOtp.mockClear().mockResolvedValue({ data: { session }, error: null });
  supabase.auth.signInWithPassword.mockClear().mockResolvedValue({ data: { session }, error: null });
  supabase.auth.signOut.mockClear().mockResolvedValue({ error: null });
  supabase.from.mockClear();
  supabase.rpc.mockClear().mockResolvedValue({ data: null, error: null });
});

// Reset in-memory mock stores between tests so state never leaks across suites.
afterEach(() => {
  try {
    require('@mocks/data/repositories').repositories.listings._reset();
  } catch {
    /* module not loaded in this test */
  }
  try {
    require('@mocks/data/chatRepository').chatRepository._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/savedStore').savedStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/neighbourhoodStore').neighbourhoodStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/consentStore').consentStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/settingsStore').settingsStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/businessStore').businessStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/adminStore').adminStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@/data/draftStore').draftStore.clear();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/savedSearchStore').savedSearchStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/profileRepository').profileRepository._reset();
    require('@mocks/data/reviewDutyStore').reviewDutyStore._reset();
    require('@mocks/data/noShowStore').noShowStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@/lib/chatDrafts').chatDrafts._reset();
    require('@/lib/localSet')._resetLocalSets();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/mockInbox').inbox._reset();
    require('@mocks/mockOppdrag').oppdragMock._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/mockCommunity').community._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/safetyStore').safetyStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@/lib/outbox').outbox._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@/lib/recentSearches').recentSearches._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@/data/wizardNav').wizardNav._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@/lib/trustedContacts').trustedContacts._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@/lib/safeTrip').safeTrip._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/endorsementsStore').endorsementsStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/followStore').followStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@/lib/dismissedLeads').dismissedLeads._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/noticeboardStore').noticeboardStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@mocks/data/jobWorkspaceStore').jobWorkspaceStore._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@/lib/neighbourhood').neighbourhood._reset();
  } catch {
    /* not loaded */
  }
  try {
    require('@/lib/locationScope').locationScope._reset();
  } catch {
    /* not loaded */
  }
});

// Auto-confirm Alert dialogs so confirm() flows are testable — presses the
// last non-cancel button (our confirm action).
jest.spyOn(require('react-native').Alert, 'alert').mockImplementation(
  (...args: unknown[]) => {
    const buttons = args[2] as { text?: string; style?: string; onPress?: () => void }[] | undefined;
    if (!buttons?.length) return;
    const action = [...buttons].reverse().find((b) => b.style !== 'cancel') ?? buttons[buttons.length - 1];
    action?.onPress?.();
  },
);

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('@react-native-async-storage/async-storage', () => {
  let store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn((key: string) => Promise.resolve(store[key] ?? null)),
      setItem: jest.fn((key: string, value: string) => {
        store[key] = value;
        return Promise.resolve();
      }),
      removeItem: jest.fn((key: string) => {
        delete store[key];
        return Promise.resolve();
      }),
      multiRemove: jest.fn((keys: string[]) => {
        keys.forEach((k) => delete store[k]);
        return Promise.resolve();
      }),
      clear: jest.fn(() => {
        store = {};
        return Promise.resolve();
      }),
      getAllKeys: jest.fn(() => Promise.resolve(Object.keys(store))),
    },
  };
});

jest.mock('expo-calendar', () => ({
  EntityTypes: { EVENT: 'event' },
  requestCalendarPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  getDefaultCalendarAsync: jest.fn().mockResolvedValue({ id: 'cal-1' }),
  getCalendarsAsync: jest.fn().mockResolvedValue([{ id: 'cal-1', allowsModifications: true, isPrimary: true }]),
  createEventAsync: jest.fn().mockResolvedValue('evt-1'),
  deleteEventAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('notif-1'),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getExpoPushTokenAsync: jest.fn().mockResolvedValue({ data: 'ExponentPushToken[test]' }),
  setBadgeCountAsync: jest.fn().mockResolvedValue(true),
}));

jest.mock('expo-device', () => ({ isDevice: true }));
// 0109/0110 packages: plain stand-ins (no native side under Jest)
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(async () => undefined) }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: [] })) }));
jest.mock('expo-video', () => {
  const { View } = require('react-native');
  return { useVideoPlayer: () => ({ play: jest.fn(), pause: jest.fn() }), VideoView: (props: object) => require('react').createElement(View, props) };
});
jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
    start: jest.fn(),
    stop: jest.fn(),
    abort: jest.fn(),
    isRecognitionAvailable: jest.fn(() => true),
  },
  useSpeechRecognitionEvent: jest.fn(),
}));

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  launchCameraAsync: jest
    .fn()
    .mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cam.jpg', mimeType: 'image/jpeg', fileSize: 1000 }] }),
  launchImageLibraryAsync: jest
    .fn()
    .mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///lib.jpg', mimeType: 'image/jpeg', fileSize: 1000 }] }),
}));

// Talemeldinger: a recorder that has recorded 4.2 s, and a player that does nothing.
// Tests set `global.__recordedMs` to try other lengths.
jest.mock('expo-audio', () => {
  const recorder = {
    uri: 'file:///rec.m4a',
    prepareToRecordAsync: jest.fn().mockResolvedValue(undefined),
    record: jest.fn(),
    stop: jest.fn().mockResolvedValue(undefined),
  };
  const player = { replace: jest.fn(), play: jest.fn(), pause: jest.fn(), seekTo: jest.fn().mockResolvedValue(undefined) };
  return {
    RecordingPresets: { HIGH_QUALITY: {}, LOW_QUALITY: {} },
    requestRecordingPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
    setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
    useAudioRecorder: () => recorder,
    useAudioRecorderState: () => ({
      canRecord: true,
      isRecording: false,
      durationMillis: (globalThis as { __recordedMs?: number }).__recordedMs ?? 4200,
      mediaServicesDidReset: false,
      url: null,
    }),
    useAudioPlayer: () => player,
    useAudioPlayerStatus: () => ({ playing: false, currentTime: 0, duration: 0 }),
  };
});

jest.mock('expo-location', () => ({
  Accuracy: { Low: 1, Lowest: 0, Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: true, canAskAgain: true }),
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  getCurrentPositionAsync: jest.fn().mockResolvedValue({ coords: { latitude: 61.115, longitude: 10.466 } }),
  getLastKnownPositionAsync: jest.fn().mockResolvedValue(null),
  reverseGeocodeAsync: jest.fn().mockResolvedValue([{ subregion: 'Lillehammer', city: 'Lillehammer', region: 'Innlandet' }]),
}));

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn().mockResolvedValue({ uri: 'file:///out.jpg' }),
  SaveFormat: { JPEG: 'jpeg' },
}));

jest.mock('expo-network', () => ({
  __esModule: true,
  useNetworkState: () => ({ isConnected: true, isInternetReachable: true, type: 'WIFI' }),
  getNetworkStateAsync: () =>
    Promise.resolve({ isConnected: true, isInternetReachable: true, type: 'WIFI' }),
  addNetworkStateListener: () => ({ remove: () => undefined }),
  NetworkStateType: { WIFI: 'WIFI', NONE: 'NONE', UNKNOWN: 'UNKNOWN' },
}));

jest.mock('expo-image', () => {
  const React = require('react');
  const { Image } = require('react-native');
  return { Image: (props: any) => React.createElement(Image, props) };
});

jest.mock('@react-native-community/slider', () => {
  const React = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: (props: any) => React.createElement(View, props) };
});

jest.mock('react-native-svg', () => {
  const React = require('react');
  const { View } = require('react-native');
  const make = () => (props: any) => React.createElement(View, props, props.children);
  return {
    __esModule: true,
    default: make(),
    Svg: make(),
    Path: make(),
    Circle: make(),
    Rect: make(),
    Ellipse: make(),
    Line: make(),
    G: make(),
    Polyline: make(),
    Polygon: make(),
  };
});

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const { Text } = require('react-native');
  const make = (name: string) => (props: any) =>
    React.createElement(Text, { ...props, accessibilityRole: 'image' }, name);
  return { Feather: make('Feather'), Ionicons: make('Ionicons') };
});

jest.mock('expo-font', () => ({
  useFonts: () => [true, null],
  loadAsync: jest.fn().mockResolvedValue(undefined),
  isLoaded: () => true,
}));

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn().mockResolvedValue(undefined),
  hideAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-router', () => {
  const React = require('react');
  const { View } = require('react-native');
  const passthrough = (props: any) => React.createElement(View, props, props.children);
  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    navigate: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: jest.fn(),
    dismiss: jest.fn(),
    dismissAll: jest.fn(),
    dismissTo: jest.fn(),
    canDismiss: jest.fn(() => true),
  };
  const Stack: any = passthrough;
  Stack.Screen = () => null;
  const Tabs: any = passthrough;
  Tabs.Screen = () => null;
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    useSegments: () => [],
    usePathname: () => '/',
    useFocusEffect: (cb: () => void | (() => void)) => {
      const React2 = require('react');
      React2.useEffect(() => cb(), []);
    },
    useIsFocused: () => true,
    useNavigation: () => ({ addListener: () => () => {}, setOptions: jest.fn() }),
    Link: ({ children }: any) => children,
    Stack,
    Tabs,
    Slot: passthrough,
    Redirect: () => null,
  };
});

// Apple's login window (Vipps login). Tests choose what it returns.
jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn().mockResolvedValue({ type: 'dismiss' }),
  dismissAuthSession: jest.fn(),
  maybeCompleteAuthSession: jest.fn(),
}));

// App lock: a phone with Face ID set up that recognises its owner. Tests override per call.
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn().mockResolvedValue(true),
  isEnrolledAsync: jest.fn().mockResolvedValue(true),
  authenticateAsync: jest.fn().mockResolvedValue({ success: true }),
}));

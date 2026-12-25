/**
 * The start gates (app/(tabs)/_layout.tsx, app/ung.tsx) and the detail routes.
 * Bugs fixed 2026-12-25:
 *  - a failed consent lookup sent people past Samtykke / the Ungdomskonto consents;
 *  - offline with nothing saved, the gates were a blank screen and the detail routes said
 *    «Fant ikke oppføringen.» about an oppdrag that exists.
 */
import { screen } from '@testing-library/react-native';
import nb from '@/i18n/nb';
import { renderWithProviders } from '../testUtils';

// Redirect prints where it goes, so a test can see it
jest.mock('expo-router', () => {
  const React = require('react');
  const { Text, View } = require('react-native');
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
  const Tabs: any = (p: any) => React.createElement(View, null, p.children);
  Tabs.Screen = () => null;
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({ id: 'l1' }),
    usePathname: () => '/',
    useSegments: () => [],
    Tabs,
    Redirect: ({ href }: { href: string }) => React.createElement(Text, null, `redirect:${href}`),
  };
});

const mockState = {
  me: { id: 'u1', accountReady: true, isYouth: false, isLoading: false, onboardedAt: null as string | null },
  consents: { isLoading: false, isError: false, isFetching: false, data: undefined as unknown, refetch: jest.fn() },
  listing: { data: undefined, isLoading: false, isError: false, isPaused: false, refetch: jest.fn() },
  offline: false,
};

jest.mock('@/auth/session', () => ({ useSession: () => ({ status: 'authed' }) }));
jest.mock('@/hooks/useCurrentUser', () => ({ useCurrentUser: () => mockState.me }));
jest.mock('@/auth/identity', () => ({ useMyAccount: () => ({ isError: false, data: {}, refetch: jest.fn() }) }));
jest.mock('@/lib/offline', () => ({ useIsOffline: () => mockState.offline }));
jest.mock('@/api/queries', () => ({
  useConsentRecords: () => mockState.consents,
  useListing: () => mockState.listing,
}));
jest.mock('@/components/TabBar', () => ({ TabBar: () => null }));
jest.mock('@/screens/youth/YouthAppScreen', () => {
  const { Text } = require('react-native');
  return { YouthAppScreen: () => <Text>youth-app</Text> };
});
jest.mock('@/components/FallbackScreen', () => {
  const { Text } = require('react-native');
  const { ScreenState } = require('@/components/ui/ScreenState');
  return { FallbackScreen: (p: any) => <><Text>{p.title}</Text><ScreenState {...p} /></> };
});

// eslint-disable-next-line import/first
import TabsLayout from '../../app/(tabs)/_layout';
// eslint-disable-next-line import/first
import UngRoute from '../../app/ung';
// eslint-disable-next-line import/first
import ListingDetailRoute from '../../app/oppdrag/[id]';

beforeEach(() => {
  mockState.me = { id: 'u1', accountReady: true, isYouth: false, isLoading: false, onboardedAt: null };
  mockState.consents = { isLoading: false, isError: false, isFetching: false, data: undefined, refetch: jest.fn() };
  mockState.listing = { data: undefined, isLoading: false, isError: false, isPaused: false, refetch: jest.fn() };
  mockState.offline = false;
});

test('a failed consent lookup never skips Samtykke: it asks to try again', async () => {
  mockState.consents = { ...mockState.consents, isError: true };
  await renderWithProviders(<TabsLayout />);
  expect(screen.queryByText(/redirect:/)).toBeNull();
  expect(screen.getByText(nb.state.retry)).toBeTruthy();
});

test('stored consents still lead on to Oppsett, missing ones to Samtykke', async () => {
  mockState.consents = { ...mockState.consents, data: [{ terms: true, privacy: true, age: true }] };
  const first = await renderWithProviders(<TabsLayout />);
  expect(screen.getByText('redirect:/oppsett')).toBeTruthy();
  await first.unmount();

  mockState.consents = { ...mockState.consents, data: [] };
  await renderWithProviders(<TabsLayout />);
  expect(screen.getByText('redirect:/samtykker')).toBeTruthy();
});

test('offline before the account is known: says so instead of a blank screen', async () => {
  mockState.me = { ...mockState.me, accountReady: false };
  mockState.offline = true;
  await renderWithProviders(<TabsLayout />);
  expect(screen.getByText(nb.state.offlineTitle)).toBeTruthy();
});

test('youth: a failed consent lookup never opens the youth app without the consents', async () => {
  mockState.me = { ...mockState.me, isYouth: true };
  mockState.consents = { ...mockState.consents, isError: true };
  await renderWithProviders(<UngRoute />);
  expect(screen.queryByText('youth-app')).toBeNull();
  expect(screen.getByText(nb.state.retry)).toBeTruthy();
});

test('youth: saved consents open the youth app', async () => {
  mockState.me = { ...mockState.me, isYouth: true };
  mockState.consents = { ...mockState.consents, data: [{ terms: true, privacy: true, age: true }] };
  await renderWithProviders(<UngRoute />);
  expect(screen.getByText('youth-app')).toBeTruthy();
});

test('an oppdrag opened offline with nothing saved is "offline", not "not found"', async () => {
  mockState.listing = { ...mockState.listing, isPaused: true };
  await renderWithProviders(<ListingDetailRoute />);
  expect(screen.getByText(nb.state.offlineTitle)).toBeTruthy();
  expect(screen.queryByText(nb.state.listingNotFound)).toBeNull();
});

test('an oppdrag that really is gone still says «Fant ikke oppføringen.»', async () => {
  await renderWithProviders(<ListingDetailRoute />);
  expect(screen.getByText(nb.state.listingNotFound)).toBeTruthy();
});

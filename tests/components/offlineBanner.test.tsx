/**
 * The offline banner sat on top of the screen's header and hid the back button (seen on Android,
 * 2026-11-18). The design (Tilstander.dc.html, final 2027 Ny-Tilstander `.ts-off`) puts it under the top bar.
 */
import { StyleSheet } from 'react-native';
import { screen } from '@testing-library/react-native';
import { OfflineBanner } from '@/components/OfflineBanner';
import { sizes } from '@/theme/theme';
import { renderWithProviders } from '../testUtils';

jest.mock('expo-network', () => ({
  useNetworkState: () => ({ isConnected: false, isInternetReachable: false }),
  getNetworkStateAsync: async () => ({ isConnected: false, isInternetReachable: false }),
}));

test('offline: the banner sits under the header, so the back button stays visible and tappable', async () => {
  await renderWithProviders(<OfflineBanner />);
  const banner = screen.getByText(/Uten nett/);
  let wrap = banner.parent;
  while (wrap && StyleSheet.flatten(wrap.props.style)?.position !== 'absolute') wrap = wrap.parent;
  const top = StyleSheet.flatten(wrap?.props.style).top;
  // 47 = the status bar inset in testUtils; the top bar (`.xtop`, SubHeader) is 52 high below it
  expect(top).toBeGreaterThanOrEqual(47 + sizes.topBar);
});

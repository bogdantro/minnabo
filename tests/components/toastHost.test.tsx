import { act, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import { ToastHost } from '@/components/ToastHost';
import { toast, useToastOffset } from '@/lib/toast';
import { renderWithProviders } from '../testUtils';

/** A screen with a fixed action bar, e.g. Forslag til deg (208). */
function ScreenWithBar() {
  useToastOffset(208);
  return <View />;
}

test('a screen opened by a deep link still lifts the toast above its bar', async () => {
  // The screen renders before the root ToastHost, so its offset is registered before the host's effects run:
  // the host used to subscribe in an effect and missed it, and the toast landed on «Hopp over».
  await renderWithProviders(
    <>
      <ScreenWithBar />
      <ToastHost />
    </>,
  );
  await act(async () => toast.success('Hoppet over: Klippe plen'));
  await waitFor(() => expect(screen.getByTestId('toast')).toBeTruthy());
  const style = StyleSheet.flatten(screen.getByTestId('toast').props.style);
  // 208 above the home indicator (the safe-area inset is added on top)
  expect(style.bottom).toBeGreaterThanOrEqual(208);
});

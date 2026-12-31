import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { HomeTabBar } from '@/components/HomeTabBar';
import { renderWithProviders } from '../testUtils';

// A merge once left two return lines in HomeTabBar: the first one always lit up Hjem, so the Fellesskap sub-pages
// (Oppslagstavla, Utlån, Nabolag …) showed the wrong tab. The bar is empty until the account is known, so wait for it.
describe('the tab bar on stack screens', () => {
  test('a Fellesskap sub-page shows Fellesskap as the active tab, not Hjem', async () => {
    await renderWithProviders(<HomeTabBar active="fellesskap" />);
    expect((await screen.findByRole('tab', { name: 'Fellesskap' })).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByRole('tab', { name: 'Hjem' }).props.accessibilityState).toEqual({ selected: false });
  });

  test('screens opened from Hjem show Hjem by default', async () => {
    await renderWithProviders(<HomeTabBar />);
    expect((await screen.findByRole('tab', { name: 'Hjem' })).props.accessibilityState).toEqual({ selected: true });
  });

  test('«Legg ut» asks what to post instead of going straight to the oppdrag wizard', async () => {
    await renderWithProviders(<HomeTabBar />);
    fireEvent.press(await screen.findByRole('button', { name: 'Legg ut' }));
    expect(router.push).toHaveBeenCalledWith('/legg-ut/velg');
  });
});

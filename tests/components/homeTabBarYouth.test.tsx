/**
 * Varsler, Oppslagstavla, Utlån and the other pages opened from Hjem or Fellesskap draw a tab bar. A youth account
 * opening them got the adult bar, with «Legg ut» and the adult tabs (bug 2026-12-31). A youth gets the youth bar.
 */
import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { HomeTabBar } from '@/components/HomeTabBar';
import { renderWithProviders } from '../testUtils';

const YOUTH = { vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' };
const dismissTo = router.dismissTo as jest.Mock;

beforeEach(() => dismissTo.mockClear());
afterEach(() => jest.restoreAllMocks());

test('a youth gets the youth tab bar: no «Legg ut», and the tabs go back to the youth app', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(YOUTH);
  await renderWithProviders(<HomeTabBar />);
  expect(await screen.findByRole('tab', { name: /Oppdrag/ })).toBeTruthy();
  expect(screen.queryByLabelText(/Legg ut/)).toBeNull();
  expect(screen.queryByRole('tab', { name: /Hjem/ })).toBeNull();

  await fireEvent.press(screen.getByRole('tab', { name: /Oppdrag/ }));
  expect(dismissTo).toHaveBeenLastCalledWith('/ung');
  await fireEvent.press(screen.getByRole('tab', { name: /Meldinger/ }));
  expect(dismissTo).toHaveBeenLastCalledWith('/ung?vis=innboks');
  await fireEvent.press(screen.getByRole('tab', { name: /Meg/ }));
  expect(dismissTo).toHaveBeenLastCalledWith('/ung?vis=profil');
  await fireEvent.press(screen.getByRole('tab', { name: /Fellesskap/ }));
  expect(dismissTo).toHaveBeenLastCalledWith('/fellesskap-ung');
});

test('an adult still gets «Legg ut» and Hjem', async () => {
  await renderWithProviders(<HomeTabBar />);
  expect(await screen.findByRole('tab', { name: /Hjem/ })).toBeTruthy();
  expect(screen.getAllByLabelText(/Legg ut/).length).toBeGreaterThan(0);
});

test('while the account is still loading the bar is empty, so a youth never sees «Legg ut» or the adult tabs (2026-12-31)', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockReturnValue(new Promise(() => {}));
  await renderWithProviders(<HomeTabBar />);
  expect(screen.getByLabelText('Hovedmeny')).toBeTruthy(); // the empty bar holds the space
  expect(screen.queryByLabelText(/Legg ut/)).toBeNull();
  expect(screen.queryByRole('tab', { name: /Hjem/ })).toBeNull();
});

import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { seniorMode } from '@/lib/seniorMode';
import { SeniorHomeScreen } from '@/screens/SeniorHomeScreen';
import { renderWithProviders } from '../testUtils';

beforeEach(() => {
  seniorMode._reset();
  seniorMode.set(true);
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

test('shows the six big tiles, with the unread notifications counted on Varsler', async () => {
  await renderWithProviders(<SeniorHomeScreen />);
  expect(screen.getByText('Hva vil du gjøre?')).toBeTruthy();
  for (const label of ['Be om hjelp', 'Meldinger', 'Mine avtaler', 'Varsler', 'Hjelp', 'Vanlig visning']) expect(screen.getByText(label)).toBeTruthy();
  // two of the demo notifications are unread
  await waitFor(() => expect(screen.getByLabelText('Varsler, 2 nye')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Varsler, 2 nye'));
  expect(router.push).toHaveBeenCalledWith('/varsler');
});

test('«Be om hjelp» asks for the category and starts the oppdrag wizard with it', async () => {
  await renderWithProviders(<SeniorHomeScreen />);
  await fireEvent.press(screen.getByText('Be om hjelp'));
  const sheet = within(screen.getByTestId('enkel-help'));
  expect(sheet.getByText('Snømåking')).toBeTruthy();
  await fireEvent.press(sheet.getByText('Snømåking'));
  expect(router.push).toHaveBeenCalledWith('/legg-ut?kategori=snomaking');
});

test('«Noe annet» starts the wizard without a category', async () => {
  await renderWithProviders(<SeniorHomeScreen />);
  await fireEvent.press(screen.getByText('Be om hjelp'));
  await fireEvent.press(within(screen.getByTestId('enkel-help')).getByText('Noe annet'));
  expect(router.push).toHaveBeenCalledWith('/legg-ut');
});

test('«Vanlig visning» turns Enkel visning off', async () => {
  await renderWithProviders(<SeniorHomeScreen />);
  await fireEvent.press(screen.getByLabelText('Bytt til vanlig visning'));
  expect(seniorMode.get()).toBe(false);
});

test('the next avtale shows under «Mine avtaler» as a short day and time', async () => {
  const at = new Date(Date.now() + 3 * 86_400_000);
  at.setHours(10, 0, 0, 0);
  jest.spyOn(apiClient, 'listMyAgreements').mockResolvedValue([
    { proposalId: 'p1', listingId: 'l1', listingTitle: 'Måke innkjørsel', counterpartId: 'u-emma', role: 'HELPER', scheduledAt: at.toISOString() } as never,
  ]);
  await renderWithProviders(<SeniorHomeScreen />);
  const day = at.toLocaleDateString('nb-NO', { weekday: 'short' }).replace('.', '').replace(/^./, (c) => c.toUpperCase()).slice(0, 3);
  await waitFor(() => expect(screen.getByText(`${day} kl. 10`)).toBeTruthy());
});

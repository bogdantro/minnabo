import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { seniorMode } from '@/lib/seniorMode';
import { SeniorHomeScreen } from '@/screens/SeniorHomeScreen';
import { TabBar } from '@/components/TabBar';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

beforeEach(() => {
  seniorMode._reset();
  seniorMode.set(true);
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

test('one header and the five big buttons; Varsler counts the unread notifications', async () => {
  await renderWithProviders(<SeniorHomeScreen />);
  expect(levelOneHeaders()).toHaveLength(1);
  expect(screen.getByText('Hva vil du gjøre?')).toBeTruthy();
  for (const label of ['Be om hjelp', 'Meldinger', 'Mine avtaler', 'Varsler', 'Hjelp']) expect(screen.getByText(label)).toBeTruthy();
  expect(screen.getByText('Naboer i nærheten svarer')).toBeTruthy();
  expect(screen.getByText('Spør oss om hva som helst')).toBeTruthy();
  // two of the demo notifications are unread – the same count as the bell and «Uleste · 2» on Varsler
  await waitFor(() => expect(screen.getByLabelText('Varsler, 2 nye')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Varsler, 2 nye'));
  expect(router.push).toHaveBeenCalledWith('/varsler');
});

test('«Meldinger» shows the unread conversations like the Meldinger tab badge and opens Meldinger', async () => {
  await renderWithProviders(<SeniorHomeScreen />);
  const msg = await screen.findByLabelText(/^Meldinger/);
  await waitFor(() => expect(msg.props.accessibilityLabel).toMatch(/^Meldinger, \d+ nye?$/));
  const n = Number((msg.props.accessibilityLabel as string).match(/(\d+)/)?.[1]);
  // «1 ny», «2 nye»
  expect(within(msg).getByText(n === 1 ? '1 ny' : `${n} nye`)).toBeTruthy();
  await fireEvent.press(msg);
  expect(router.push).toHaveBeenCalledWith('/innboks');
});

test('«Be om hjelp» asks for the category and starts the oppdrag wizard with it', async () => {
  await renderWithProviders(<SeniorHomeScreen />);
  await fireEvent.press(screen.getByText('Be om hjelp'));
  const sheet = within(screen.getByTestId('enkel-help'));
  expect(sheet.getByText('Hva trenger du hjelp med?')).toBeTruthy();
  await fireEvent.press(sheet.getByText('Snømåking'));
  expect(router.push).toHaveBeenCalledWith('/legg-ut?kategori=snomaking');
});

test('«Noe annet» starts the wizard without a category', async () => {
  await renderWithProviders(<SeniorHomeScreen />);
  await fireEvent.press(screen.getByText('Be om hjelp'));
  await fireEvent.press(within(screen.getByTestId('enkel-help')).getByText('Noe annet'));
  expect(router.push).toHaveBeenCalledWith('/legg-ut');
});

test('«Bytt til vanlig visning» asks first: «Nei, bli her» keeps it, «Ja, bytt» turns it off', async () => {
  await renderWithProviders(<SeniorHomeScreen />);
  await fireEvent.press(screen.getByText('Bytt til vanlig visning'));
  const sheet = within(screen.getByTestId('enkel-normal'));
  expect(sheet.getByText('Bytte til vanlig visning?')).toBeTruthy();
  expect(sheet.getByText('Du får hele appen med alle valg. Du kan bytte tilbake under Meg.')).toBeTruthy();
  await fireEvent.press(sheet.getByText('Nei, bli her'));
  expect(seniorMode.get()).toBe(true);
  await fireEvent.press(screen.getByText('Bytt til vanlig visning'));
  await fireEvent.press(within(screen.getByTestId('enkel-normal')).getByText('Ja, bytt'));
  expect(seniorMode.get()).toBe(false);
});

test('the next avtale shows under «Mine avtaler» as day, «kl. 10:00» and the title', async () => {
  const at = new Date(Date.now() + 3 * 86_400_000);
  at.setHours(10, 0, 0, 0);
  jest.spyOn(apiClient, 'listMyAgreements').mockResolvedValue([
    { proposalId: 'p1', listingId: 'l1', listingTitle: 'Måke innkjørsel', counterpartId: 'u-emma', role: 'HELPER', scheduledAt: at.toISOString() } as never,
  ]);
  await renderWithProviders(<SeniorHomeScreen />);
  const day = at.toLocaleDateString('nb-NO', { weekday: 'short' }).replace('.', '').replace(/^./, (c) => c.toUpperCase()).slice(0, 3);
  await waitFor(() => expect(screen.getByText(`${day} kl. 10:00 · Måke innkjørsel`)).toBeTruthy());
});

test('Enkel visning has no tab bar; the normal Hjem keeps it', async () => {
  const props = {
    state: { index: 0, routes: [{ key: 'i', name: 'index' }, { key: 'm', name: 'meg' }] },
    navigation: { navigate: jest.fn(), emit: jest.fn(() => ({ defaultPrevented: false })) },
  };
  const view = await renderWithProviders(<TabBar {...props} />);
  expect(screen.queryByText('Fellesskap')).toBeNull();
  view.unmount();
  seniorMode.set(false);
  await renderWithProviders(<TabBar {...props} />);
  await waitFor(() => expect(screen.getByText('Fellesskap')).toBeTruthy());
});

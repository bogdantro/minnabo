import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { SearchScreen } from '@/screens/SearchScreen';
import { apiClient } from '@/api/client';
import { renderWithProviders } from '../testUtils';

// the field by its label: the hint is our own text now (Android wrapped the native one, 2026-11-18)
const PH = 'Søk etter oppdrag og naboer som tilbyr hjelp';

test('shows an empty state for a query with no matches', async () => {
  await renderWithProviders(<SearchScreen />);
  fireEvent.changeText(screen.getByLabelText(PH), 'xyzzy');
  await waitFor(() => expect(screen.getByText('Ingen treff på «xyzzy»')).toBeTruthy());
  // 0110: the button starts Legg ut with what was searched for
  expect(screen.getByText('Legg ut et oppdrag om «xyzzy»')).toBeTruthy();
});

test('a search finds both oppdrag and «Tilbyr hjelp» (asked 2026-11-06)', async () => {
  await renderWithProviders(<SearchScreen />);
  fireEvent.changeText(screen.getByLabelText(PH), 'plen');
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  expect(screen.getByText('Jeg kan klippe plenen din')).toBeTruthy();
});

test('the kind switch narrows a search to one kind of post', async () => {
  await renderWithProviders(<SearchScreen />);
  fireEvent.changeText(screen.getByLabelText(PH), 'plen');
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getByRole('tab', { name: 'Tilbyr hjelp' }));
  await waitFor(() => expect(screen.queryByText('Klippe plen')).toBeNull());
  expect(screen.getByText('Jeg kan klippe plenen din')).toBeTruthy();
});

test('«Kart» fills the screen with a real map, and a tap on a circle lists that area', async () => {
  await renderWithProviders(<SearchScreen />);
  fireEvent.changeText(screen.getByLabelText(PH), 'plen');
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getByText('Vis på kart'));
  const map = await screen.findByTestId('listings-map');
  await fireEvent(map, 'layout', { nativeEvent: { layout: { width: 390, height: 800 } } });
  expect(screen.getByText('Sirklene viser omtrentlig område, aldri en adresse.')).toBeTruthy();
  expect(screen.getByText('© Kartverket')).toBeTruthy();
  await fireEvent.press(screen.getAllByRole('button', { name: /oppføring/ })[0]);
  expect(await screen.findByText('Vis alle')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Tilbake til listen'));
  await waitFor(() => expect(screen.queryByTestId('listings-map')).toBeNull());
});

test('the filters have no «Kun verifiserte»: everyone is verified with Vipps', async () => {
  await renderWithProviders(<SearchScreen />);
  await fireEvent.press(screen.getByLabelText('Åpne filtre'));
  expect(screen.queryByText('Kun verifiserte')).toBeNull();
});

test('results cover Lillehammer, Øyer and Gausdal as one area (asked 2026-11-04)', async () => {
  await renderWithProviders(<SearchScreen />);
  fireEvent.changeText(screen.getByLabelText(PH), 'vaskehjelp');
  // "Vaskehjelp før visning" is in Øyer – the same area as Lillehammer
  await waitFor(() => expect(screen.getByText('Vaskehjelp før visning')).toBeTruthy());
});

test('an initialCategory pre-filters and shows as an active filter chip', async () => {
  await renderWithProviders(<SearchScreen initialCategory="hage" />);
  expect(screen.getByLabelText('Fjern filter Hage')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  expect(screen.queryByText('Hjelp med flytting')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Fjern filter Hage'));
  await waitFor(() => expect(screen.getByText('Hjelp med flytting')).toBeTruthy());
});

test('recent and popular searches show when the field is empty', async () => {
  await renderWithProviders(<SearchScreen />);
  // 0110: what people in the kommune search for most, from the database
  expect(await screen.findByText('Populære søk')).toBeTruthy();
  await fireEvent.press(screen.getByText('Flytting'));
  await waitFor(() => expect(screen.getByText('Hjelp med flytting')).toBeTruthy());
});

test('a typo still finds the oppdrag, and says so (0110)', async () => {
  await renderWithProviders(<SearchScreen />);
  fireEvent.changeText(screen.getByLabelText(PH), 'flyting');
  // the exact search comes back empty first, then the loose match runs: give it time
  await waitFor(
    () => {
      expect(screen.getByText('Hjelp med flytting')).toBeTruthy();
      expect(screen.getByText('Viser treff for noe som ligner «flyting»')).toBeTruthy();
    },
    { timeout: 5000 },
  );
});

test('«Etter jobb» keeps only what says it can be done in the evening (0110)', async () => {
  await renderWithProviders(<SearchScreen />);
  fireEvent.changeText(screen.getByLabelText(PH), 'plen');
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getByText('Etter jobb'));
  await waitFor(() => expect(screen.queryByText('Klippe plen')).toBeNull());
});

test('popular searches count a finished search, never the letters on the way (0110)', async () => {
  const log = jest.spyOn(apiClient, 'logSearchTerm');
  try {
    await renderWithProviders(<SearchScreen />);
    const field = screen.getByLabelText(PH);
    fireEvent.changeText(field, 'fl');
    await screen.findByText('Hjelp med flytting', {}, { timeout: 4000 });
    expect(log).not.toHaveBeenCalled();
    fireEvent.changeText(field, 'flytting');
    fireEvent(field, 'submitEditing', { nativeEvent: { text: 'flytting' } });
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][1]).toBe('flytting');
  } finally {
    log.mockRestore();
  }
});

import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SeeAllScreen } from '@/screens/SeeAllScreen';
import { specFromParams } from '@/domain/search';
import { savedSearchStore } from '@mocks/data/savedSearchStore';
import { renderWithProviders } from '../testUtils';

const settle = (ms = 500) => new Promise((r) => setTimeout(r, ms));

test('lists oppdrag only, with a count, «Nærmest først» and the payment note', async () => {
  await renderWithProviders(<SeeAllScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  expect(screen.getByText('Hjelp med flytting')).toBeTruthy();
  expect(screen.queryByText('Jeg kan klippe plenen din')).toBeNull();
  expect(screen.getByText(/^\d+ oppdrag$/)).toBeTruthy();
  expect(screen.getByText('Nærmest først')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
  expect(screen.getByLabelText(/^Endre søket: Alle oppdrag, /)).toBeTruthy();
});

test('`type=tilbud` lists naboer who offer help', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ type: 'tilbud' })} />);
  await waitFor(() => expect(screen.getByText('Jeg kan klippe plenen din')).toBeTruthy());
  expect(screen.queryByText('Klippe plen')).toBeNull();
  expect(screen.getByLabelText(/^Endre søket: Naboer som tilbyr hjelp, /)).toBeTruthy();
});

test('a category from the route pre-filters and names the search', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ category: 'hage' })} />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  expect(screen.queryByText('Hjelp med flytting')).toBeNull();
  expect(screen.getByLabelText(/^Endre søket: Hage, /)).toBeTruthy();
  expect(screen.getByLabelText('Filtre, 1 valgt')).toBeTruthy();
});

test('results cover Lillehammer, Øyer and Gausdal as one area (asked 2026-11-04)', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'vaskehjelp' })} />);
  // «Vaskehjelp før visning» is in Øyer – the same area as Lillehammer
  expect(await screen.findByText('Vaskehjelp før visning', {}, { timeout: 4000 })).toBeTruthy();
});

test('Filtre sorts by price, counts the choice, and «Vis N oppdrag» applies it', async () => {
  await renderWithProviders(<SeeAllScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Filtre'));
  // nothing is verified-only in the filters: everyone is verified with Vipps
  expect(screen.queryByText('Kun verifiserte')).toBeNull();
  await fireEvent.press(screen.getByText('Lavest pris'));
  await fireEvent.press(await screen.findByText(/^Vis \d+ oppdrag$/));
  expect(await screen.findByText('Lavest pris først')).toBeTruthy();
  expect(screen.getByLabelText('Filtre, 1 valgt')).toBeTruthy();
});

test('«Etter jobb» keeps only what says it can be done in the evening (0110)', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'plen' })} />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy(), { timeout: 4000 });
  await fireEvent.press(screen.getByText('Etter jobb'));
  await waitFor(() => expect(screen.queryByText('Klippe plen')).toBeNull());
});

test('a typo still finds the oppdrag, and says so (0110)', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'flyting' })} />);
  await waitFor(
    () => {
      expect(screen.getByText('Hjelp med flytting')).toBeTruthy();
      expect(screen.getByText('Viser treff for noe som ligner «flyting»')).toBeTruthy();
    },
    { timeout: 5000 },
  );
});

test('the «…» menu hides an oppdrag, and «Vis igjen» brings it back', async () => {
  await renderWithProviders(<SeeAllScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Flere valg for Klippe plen'));
  await fireEvent.press(await screen.findByText('Ikke vis meg dette'));
  await waitFor(() => expect(screen.queryByText('Klippe plen')).toBeNull());
  await fireEvent.press(screen.getByText('1 skjult · Vis igjen'));
  expect(await screen.findByText('Klippe plen')).toBeTruthy();
});

test('«Lagre søk» saves the whole search in one tap and turns into «Lagret»', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'plen' })} />);
  await fireEvent.press(await screen.findByText('Lagre søk', {}, { timeout: 4000 }));
  await settle();
  const saved = savedSearchStore.list();
  expect(saved.at(-1)!.name).toBe('plen');
  expect(saved.at(-1)!.filter.query).toBe('plen');
  expect(await screen.findByText('Lagret')).toBeTruthy();
});

test('the search pill goes back to Søk with the search as it is now', async () => {
  await renderWithProviders(<SeeAllScreen start={specFromParams({ q: 'plen', urgent: '1' })} />);
  await fireEvent.press(await screen.findByLabelText(/^Endre søket: /));
  expect(router.dismissTo).toHaveBeenLastCalledWith('/sok?edit=1&q=plen&urgent=1');
});

test('«Vis på kart» fills the screen with a real map, and a tap on a circle lists that area', async () => {
  await renderWithProviders(<SeeAllScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Vis på kart'));
  const map = await screen.findByTestId('listings-map');
  await fireEvent(map, 'layout', { nativeEvent: { layout: { width: 390, height: 800 } } });
  expect(screen.getByText('Sirklene viser omtrentlig område, aldri en adresse.')).toBeTruthy();
  expect(screen.getByText('© Kartverket')).toBeTruthy();
  await fireEvent.press(within(map).getAllByRole('button', { name: /oppføring/ })[0]);
  expect(await screen.findByText('Vis alle')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Tilbake til listen'));
  await waitFor(() => expect(screen.queryByTestId('listings-map')).toBeNull());
});

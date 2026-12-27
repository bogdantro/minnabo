/**
 * Mine oppføringer 2027 (design/2027/screens/MineOppforinger.dc.html): Aktive / Utkast / Avsluttet,
 * a «Vis» type filter and a «…» sheet whose actions fit the row's state.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { MyListingsScreen } from '@/screens/MyListingsScreen';
import { emptyWizard } from '@/screens/LeggUt/wizardModel';
import { repositories } from '@mocks/data/repositories';
import { renderWithProviders } from '../testUtils';

const status = () => repositories.listings.get('l-male-gjerdet')?.status;
const isPublic = () => repositories.listings.list().some((l) => l.id === 'l-male-gjerdet');

// the first render loads every screen module; on a busy machine that alone can pass 20 s
jest.setTimeout(60_000);

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('lists my active posts with the type tag, the count and the payment note', async () => {
  await renderWithProviders(<MyListingsScreen />);
  expect(await screen.findByText('Male gjerdet')).toBeTruthy();
  expect(screen.getByText('Mine oppføringer')).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Aktive' })).toBeTruthy();
  expect(screen.getByText(/^\d+ oppføring/)).toBeTruthy();
  expect(screen.getByText(/^Trenger hjelp/)).toBeTruthy();
  expect(screen.getByText(/Pris og betaling avtales direkte/)).toBeTruthy();
});

test('the «Vis» sheet filters on type', async () => {
  await renderWithProviders(<MyListingsScreen />);
  await screen.findByText('Male gjerdet');
  await fireEvent.press(screen.getByLabelText('Filtrer på type: Alle typer'));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Tilbyr hjelp' }));
  await waitFor(() => expect(screen.queryByText('Male gjerdet')).toBeNull());
  expect(screen.getByLabelText('Filtrer på type: Tilbyr hjelp')).toBeTruthy();
});

test('Pause hides the oppdrag from search, Aktiver brings it back', async () => {
  await renderWithProviders(<MyListingsScreen />);
  await screen.findByText('Male gjerdet');

  await fireEvent.press(screen.getByLabelText('Valg for Male gjerdet'));
  await fireEvent.press(await screen.findByLabelText('Pause, Skjules fra søk'));
  await waitFor(() => expect(status()).toBe('PAUSED'));
  expect(isPublic()).toBe(false);

  // a paused post stays under Aktive, now with «Pauset»
  expect(await screen.findByText('Trenger hjelp · Pauset')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Valg for Male gjerdet'));
  await fireEvent.press(await screen.findByLabelText('Aktiver'));
  await waitFor(() => expect(status()).not.toBe('PAUSED'));
  expect(isPublic()).toBe(true);
});

test('Avslutt moves it to Avsluttet, where it can be made active again', async () => {
  await renderWithProviders(<MyListingsScreen />);
  await screen.findByText('Male gjerdet');
  await fireEvent.press(screen.getByLabelText('Valg for Male gjerdet'));
  await fireEvent.press(await screen.findByLabelText('Avslutt'));
  await waitFor(() => expect(status()).toBe('ARCHIVED'));

  await fireEvent.press(screen.getByRole('tab', { name: 'Avsluttet' }));
  expect(await screen.findByText('Trenger hjelp · Avsluttet')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Valg for Male gjerdet'));
  expect(await screen.findByLabelText('Legg ut igjen')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Gjør aktiv igjen'));
  await waitFor(() => expect(status()).not.toBe('ARCHIVED'));
});

test('delete asks first and is a soft delete', async () => {
  await renderWithProviders(<MyListingsScreen />);
  await screen.findByText('Male gjerdet');

  await fireEvent.press(screen.getByLabelText('Valg for Male gjerdet'));
  await fireEvent.press(await screen.findByLabelText('Slett'));
  expect(await screen.findByText('Slette oppføringen?')).toBeTruthy();
  expect(screen.getByText('Tilbudene forsvinner. Chattene beholdes.')).toBeTruthy();
  const buttons = screen.getAllByText('Slett');
  await fireEvent.press(buttons[buttons.length - 1]);

  await waitFor(() => expect(status()).toBe('REMOVED'));
});

test('a half-written oppdrag on the phone shows under Utkast and can be discarded', async () => {
  const state = { ...emptyWizard('Lillehammer'), cat: 'maling' as const, title: 'Male boden' };
  await AsyncStorage.setItem('minnabo.leggUt.drafts.v1', JSON.stringify([{ id: 'd1', state, step: 3, updatedAt: new Date().toISOString() }]));
  await renderWithProviders(<MyListingsScreen />);
  await screen.findByText('Male gjerdet');
  await fireEvent.press(screen.getByRole('tab', { name: 'Utkast' }));
  expect(await screen.findByText('Male boden')).toBeTruthy();
  expect(screen.getByText('Trenger hjelp · Steg 3 av 8')).toBeTruthy();
  expect(screen.getByText('Endret i dag')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Valg for Male boden'));
  expect(await screen.findByLabelText('Fortsett utkastet')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Forkast utkastet'));
  expect(await screen.findByText('Forkaste utkastet?')).toBeTruthy();
  const buttons = screen.getAllByText('Slett');
  await fireEvent.press(buttons[buttons.length - 1]);
  await waitFor(() => expect(screen.queryByText('Male boden')).toBeNull());
  expect(screen.getByText('Ingen utkast')).toBeTruthy();
});

test('an empty tab says so and offers to post', async () => {
  await renderWithProviders(<MyListingsScreen />);
  await screen.findByText('Male gjerdet');
  await fireEvent.press(screen.getByRole('tab', { name: 'Utkast' }));
  expect(await screen.findByText('Ingen utkast')).toBeTruthy();
  expect(screen.getByText('Påbegynte oppføringer lagres her.')).toBeTruthy();
  expect(screen.getByText('Legg ut ny')).toBeTruthy();
});

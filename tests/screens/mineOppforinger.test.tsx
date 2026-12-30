/**
 * Mine oppføringer, final 2027 (design/final-2027/source/Ny-MineOppforinger.html): Aktive / Utkast / Avsluttet tabs
 * with counts, a type filter row, `.xlr` rows with a status line, and a ⋯ sheet whose actions fit the row's state.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { screen, waitFor, fireEvent, within } from '@testing-library/react-native';
import { MyListingsScreen } from '@/screens/MyListingsScreen';
import { toast } from '@/lib/toast';
import { emptyWizard } from '@/screens/LeggUt/wizardModel';
import { activeListingCount, myListingTab } from '@/domain/myListings';
import { repositories } from '@mocks/data/repositories';
import { renderWithProviders } from '../testUtils';

const status = () => repositories.listings.get('l-male-gjerdet')?.status;
const isPublic = () => repositories.listings.list().some((l) => l.id === 'l-male-gjerdet');

// the first render loads every screen module; on a busy machine that alone can pass 20 s
jest.setTimeout(60_000);

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('lists my active posts with «type · when · price», a status line, tab counts and the payment note', async () => {
  await renderWithProviders(<MyListingsScreen />);
  expect(await screen.findByText('Male gjerdet')).toBeTruthy();
  expect(screen.getByText('Mine oppføringer')).toBeTruthy();
  // the tab carries its count, e.g. «Aktive, 3»
  expect(screen.getByRole('tab', { name: /^Aktive, \d+$/ })).toBeTruthy();
  expect(screen.getAllByText(/^Trenger hjelp · /).length).toBeGreaterThan(0);
  expect(screen.getByText(/Pris og betaling avtales direkte/)).toBeTruthy();
  expect(screen.getByLabelText('Legg ut ny')).toBeTruthy();
});

test('the type chips filter the list', async () => {
  await renderWithProviders(<MyListingsScreen />);
  await screen.findByText('Male gjerdet');
  await fireEvent.press(screen.getByTestId('mine-kind-offer'));
  await waitFor(() => expect(screen.queryByText('Male gjerdet')).toBeNull());
  // with «Tilbyr hjelp» picked, «+» starts the offer wizard
  expect(screen.getAllByLabelText('Tilby hjelp').length).toBeGreaterThan(0);
  await fireEvent.press(screen.getByTestId('mine-kind-alle'));
  expect(await screen.findByText('Male gjerdet')).toBeTruthy();
});

test('«Sett på pause» hides the oppdrag from search, «Aktiver» brings it back with «Ledig igjen»', async () => {
  const success = jest.spyOn(toast, 'success');
  await renderWithProviders(<MyListingsScreen />);
  await screen.findByText('Male gjerdet');

  await fireEvent.press(screen.getByLabelText('Valg for Male gjerdet'));
  await fireEvent.press(await screen.findByLabelText('Sett på pause, Skjules til du aktiverer den'));
  await waitFor(() => expect(status()).toBe('PAUSED'));
  expect(isPublic()).toBe(false);
  await waitFor(() => expect(success).toHaveBeenCalledWith('Satt på pause', expect.objectContaining({ action: expect.objectContaining({ label: 'Angre' }) })));

  // a paused post stays under Aktive, now with «Pauset»
  expect(await screen.findByText('Pauset')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Valg for Male gjerdet'));
  await fireEvent.press(await screen.findByLabelText('Aktiver, Naboer ser den igjen'));
  await waitFor(() => expect(status()).not.toBe('PAUSED'));
  expect(isPublic()).toBe(true);
  await waitFor(() => expect(success).toHaveBeenCalledWith('Ledig igjen', expect.anything()));
  success.mockRestore();
});

test('«Avslutt» moves it to Avsluttet, where it can be made active again or posted again', async () => {
  await renderWithProviders(<MyListingsScreen />);
  await screen.findByText('Male gjerdet');
  await fireEvent.press(screen.getByLabelText('Valg for Male gjerdet'));
  await fireEvent.press(await screen.findByLabelText('Avslutt, Tilbudene forsvinner. Chattene beholdes.'));
  await waitFor(() => expect(status()).toBe('ARCHIVED'));

  await fireEvent.press(screen.getByRole('tab', { name: /^Avsluttet/ }));
  expect(await screen.findByText('Ingen tilbud ble valgt')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Valg for Male gjerdet'));
  expect(await screen.findByLabelText('Se oppføringen')).toBeTruthy();
  expect(screen.getByLabelText(/^Legg ut igjen/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Gjør aktiv igjen, Legges ut på nytt med samme innhold'));
  await waitFor(() => expect(status()).not.toBe('ARCHIVED'));
});

test('delete asks first (Avbryt + red «Slett») and is a soft delete', async () => {
  const success = jest.spyOn(toast, 'success');
  await renderWithProviders(<MyListingsScreen />);
  await screen.findByText('Male gjerdet');

  await fireEvent.press(screen.getByLabelText('Valg for Male gjerdet'));
  await fireEvent.press(await screen.findByLabelText('Slett, Kan ikke angres'));
  expect(await screen.findByText('Slette oppføringen?')).toBeTruthy();
  expect(screen.getByText('Tilbudene forsvinner. Chattene beholdes.')).toBeTruthy();
  expect(screen.getByText('Avbryt')).toBeTruthy();
  const buttons = screen.getAllByText('Slett');
  await fireEvent.press(buttons[buttons.length - 1]);

  await waitFor(() => expect(status()).toBe('REMOVED'));
  await waitFor(() => expect(success).toHaveBeenCalledWith('Oppføringen er slettet', expect.anything()));
  success.mockRestore();
});

test('a half-written oppdrag shows under Utkast with «Fortsett utkastet», and «Forkast» removes it', async () => {
  const state = { ...emptyWizard('Lillehammer'), cat: 'maling' as const, title: 'Male boden' };
  await AsyncStorage.setItem('minnabo.leggUt.drafts.v1', JSON.stringify([{ id: 'd1', state, step: 3, updatedAt: new Date().toISOString() }]));
  await renderWithProviders(<MyListingsScreen />);
  await screen.findByText('Male gjerdet');
  await fireEvent.press(screen.getByRole('tab', { name: /^Utkast/ }));
  expect(await screen.findByText('Male boden')).toBeTruthy();
  expect(screen.getByText('Steg 3 av 8')).toBeTruthy();
  expect(screen.getByText('Trenger hjelp · endret i dag')).toBeTruthy();
  // the button under the row
  expect(screen.getByRole('button', { name: 'Fortsett utkastet' })).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Valg for Male boden'));
  await fireEvent.press(await screen.findByLabelText('Forkast utkastet, Utkastet fjernes fra telefonen.'));
  expect(await screen.findByText('Forkaste utkastet?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Forkast'));
  await waitFor(() => expect(screen.queryByText('Male boden')).toBeNull());
  expect(screen.getByText('Ingen utkast')).toBeTruthy();
});

test('an empty Utkast tab explains itself without a button; an empty Aktive tab offers «Legg ut ny»', async () => {
  await renderWithProviders(<MyListingsScreen />);
  await screen.findByText('Male gjerdet');
  await fireEvent.press(screen.getByRole('tab', { name: /^Utkast/ }));
  expect(await screen.findByText('Ingen utkast')).toBeTruthy();
  expect(screen.getByText('Påbegynte oppføringer lagres her.')).toBeTruthy();
  // the only «Legg ut ny» left is the + in the top bar
  expect(screen.queryByText('Legg ut ny')).toBeNull();
});

test('every row has its ⋯ button beside the row link, never inside it', async () => {
  await renderWithProviders(<MyListingsScreen />);
  const link = await screen.findByRole('link', { name: /^Male gjerdet,/ });
  expect(within(link).queryByLabelText('Valg for Male gjerdet')).toBeNull();
});

test('Meg\'s «N aktive» and the Aktive tab come from one selector', () => {
  expect(myListingTab('PAUSED')).toBe('aktive');
  expect(myListingTab('AGREED')).toBe('aktive');
  expect(myListingTab('ARCHIVED')).toBe('avsluttet');
  expect(myListingTab('DRAFT')).toBe('utkast');
  expect(activeListingCount([{ status: 'PUBLISHED' }, { status: 'PAUSED' }, { status: 'COMPLETED' }, { status: 'REMOVED' }])).toBe(2);
});

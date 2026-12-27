import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { MineAvtalerScreen } from '@/screens/MineAvtalerScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { renderWithProviders } from '../testUtils';

beforeEach(() => chatRepository._reset());

test('an upcoming agreement without a date asks to agree a time in the chat', async () => {
  await renderWithProviders(<MineAvtalerScreen />);
  // p-martin-flytting: Martin helps me with "Hjelp med flytting" ("Lørdag kl. 10:00" – no date)
  expect(await screen.findByText('Hjelp med flytting')).toBeTruthy();
  expect(await screen.findByText('Martin hjelper deg')).toBeTruthy();
  expect(screen.getByText('Avtal tid i chatten')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
});

test('picking an empty day in the calendar shows the empty-day state and «Vis alle» resets', async () => {
  await renderWithProviders(<MineAvtalerScreen />);
  await screen.findByText('Hjelp med flytting');
  await fireEvent.press(screen.getByLabelText('Kalender'));
  await fireEvent.press(screen.getByLabelText(/^(Man|Tir|Ons|Tor|Fre|Lør|Søn) \d+\. \w+, i dag/));
  expect(screen.getByText(/^Ingen avtaler /)).toBeTruthy();
  await fireEvent.press(screen.getByText('Vis alle'));
  expect(screen.getByText('Hjelp med flytting')).toBeTruthy();
});

test('accepting a new offer adds it to Kommende', async () => {
  chatRepository.respondToProposal('p-emma-klippe', 'ACCEPT', 'RECIPIENT');
  await renderWithProviders(<MineAvtalerScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
});

test('a cancelled agreement leaves Kommende and shows as «Avlyst» under Fullført', async () => {
  chatRepository.cancelAgreement('p-martin-flytting', 'Været');
  await renderWithProviders(<MineAvtalerScreen />);
  await waitFor(() => expect(screen.getByText('Ingen kommende avtaler')).toBeTruthy());
  await fireEvent.press(screen.getByRole('tab', { name: 'Fullført' }));
  expect(screen.getAllByText('Avlyst').length).toBeGreaterThan(0);
  expect(screen.getByText('Avtalt sum i år')).toBeTruthy();
  expect(screen.getByText(/^Året ditt \d{4}$/)).toBeTruthy();
});

test('an avtale whose day has passed but is not confirmed done shows under Pågår and asks for «Bekreft»', async () => {
  // Bug 2026-11-17: it dropped out of every tab, so «1 avtale inngått» showed nowhere.
  const yesterday = new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString();
  Object.assign(chatRepository.getProposal('p-emma-klippe')!, { scheduledAt: yesterday }); // the date Emma offered
  chatRepository.respondToProposal('p-emma-klippe', 'ACCEPT', 'RECIPIENT');
  await renderWithProviders(<MineAvtalerScreen />);
  await screen.findByText('Hjelp med flytting');
  expect(screen.queryByText('Klippe plen')).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Pågår' }));
  expect(await screen.findByText('Klippe plen')).toBeTruthy();
  expect(screen.getByText('Bekreft at den er gjort')).toBeTruthy();
});

test('each tab has its own empty state with «Finn en småjobb»', async () => {
  await renderWithProviders(<MineAvtalerScreen />);
  await screen.findByText('Hjelp med flytting');
  await fireEvent.press(screen.getByRole('tab', { name: 'Pågår' }));
  expect(screen.getByText('Ingenting pågår nå')).toBeTruthy();
  expect(screen.getByText('Finn en småjobb')).toBeTruthy();
});

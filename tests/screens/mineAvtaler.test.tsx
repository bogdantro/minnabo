import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { MineAvtalerScreen } from '@/screens/MineAvtalerScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

beforeEach(() => chatRepository._reset());

const inDays = (n: number, hour = 10) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

test('an upcoming agreement without a date asks to agree a time in the chat', async () => {
  await renderWithProviders(<MineAvtalerScreen />);
  // p-martin-flytting: Martin helps me with "Hjelp med flytting" ("Lørdag kl. 10:00" – no date)
  expect(await screen.findByText('Hjelp med flytting')).toBeTruthy();
  expect(levelOneHeaders()).toHaveLength(1);
  expect(await screen.findByText('Martin hjelper deg')).toBeTruthy();
  expect(screen.getByText('Avtal tid i chatten')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
});

test('Kommende lists every upcoming avtale in date order, undated last, and each row opens its own avtale', async () => {
  Object.assign(chatRepository.getProposal('p-emma-klippe')!, { scheduledAt: inDays(5), scheduledText: 'kl. 10:00' });
  chatRepository.respondToProposal('p-emma-klippe', 'ACCEPT', 'RECIPIENT');
  await renderWithProviders(<MineAvtalerScreen />);
  const emma = await screen.findByText('Klippe plen');
  const martin = screen.getByText('Hjelp med flytting');
  const rows = screen.getAllByRole('link').map((r) => r.props.accessibilityLabel as string);
  expect(rows.findIndex((l) => l.startsWith('Klippe plen'))).toBeLessThan(rows.findIndex((l) => l.startsWith('Hjelp med flytting')));
  expect(screen.getByRole('tab', { name: 'Kommende, 2' })).toBeTruthy();
  expect(martin).toBeTruthy();
  await fireEvent.press(emma);
  expect(router.push).toHaveBeenCalledWith('/avtale/p-emma-klippe');
});

test('the calendar sheet counts the dated upcoming avtaler and has no ✕', async () => {
  Object.assign(chatRepository.getProposal('p-emma-klippe')!, { scheduledAt: inDays(5) });
  chatRepository.respondToProposal('p-emma-klippe', 'ACCEPT', 'RECIPIENT');
  await renderWithProviders(<MineAvtalerScreen />);
  await screen.findByText('Klippe plen');
  await fireEvent.press(screen.getByLabelText('Legg i kalender'));
  expect(await screen.findByText('Legg i kalenderen')).toBeTruthy();
  expect(screen.getByText('Legg til alle kommende')).toBeTruthy();
  // two upcoming, one of them dated
  expect(screen.getByText('1 avtale')).toBeTruthy();
  expect(screen.getByText('Synkroniser automatisk')).toBeTruthy();
  expect(screen.queryByLabelText('Lukk')).toBeNull();
});

test('accepting a new offer adds it to Kommende', async () => {
  chatRepository.respondToProposal('p-emma-klippe', 'ACCEPT', 'RECIPIENT');
  await renderWithProviders(<MineAvtalerScreen />);
  await waitFor(() => expect(screen.getByText('Klippe plen')).toBeTruthy());
});

test('a cancelled agreement leaves Kommende and shows as «Avlyst» under Fullført, which shows its count', async () => {
  chatRepository.cancelAgreement('p-martin-flytting', 'Været');
  await renderWithProviders(<MineAvtalerScreen />);
  await waitFor(() => expect(screen.getByText('Ingen kommende avtaler')).toBeTruthy());
  const done = screen.getByRole('tab', { name: /^Fullført, \d+$/ });
  await fireEvent.press(done);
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
  await fireEvent.press(screen.getByRole('tab', { name: 'Pågår, 1' }));
  expect(await screen.findByText('Klippe plen')).toBeTruthy();
  await fireEvent.press(screen.getByText('Bekreft at den er gjort'));
  expect(router.push).toHaveBeenCalledWith('/fullfor/p-emma-klippe');
});

test('a job that is on today is the live card, and it opens the jobbdag', async () => {
  const soon = new Date(Date.now() - 10 * 60 * 1000);
  // keep it «today» even right after midnight
  if (soon.getDate() !== new Date().getDate()) soon.setTime(Date.now());
  Object.assign(chatRepository.getProposal('p-emma-klippe')!, { scheduledAt: soon.toISOString() });
  chatRepository.respondToProposal('p-emma-klippe', 'ACCEPT', 'RECIPIENT');
  await renderWithProviders(<MineAvtalerScreen />);
  await screen.findByText('Hjelp med flytting');
  await fireEvent.press(screen.getByRole('tab', { name: 'Pågår, 1' }));
  const live = await screen.findByLabelText(/^Klippe plen, .*Åpne jobbdagen$/);
  await fireEvent.press(live);
  expect(router.push).toHaveBeenCalledWith('/jobbdag/p-emma-klippe');
});

test('each tab has its own empty state with «Finn en småjobb»', async () => {
  await renderWithProviders(<MineAvtalerScreen />);
  await screen.findByText('Hjelp med flytting');
  await fireEvent.press(screen.getByRole('tab', { name: 'Pågår' }));
  expect(screen.getByText('Ingenting pågår nå')).toBeTruthy();
  expect(screen.getByText('Finn en småjobb')).toBeTruthy();
});

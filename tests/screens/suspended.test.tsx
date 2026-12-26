/**
 * Suspendert 2027 (design/2027/screens/Suspendert.dc.html): the case timeline,
 * the «Hva betyr dette?» sheet and the ways out.
 */
import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SuspendedScreen } from '@/screens/SuspendedScreen';
import { renderWithProviders } from '../testUtils';

const push = router.push as jest.Mock;
const replace = router.replace as jest.Mock;

beforeEach(() => {
  push.mockClear();
  replace.mockClear();
});

test('shows the case as three steps, with review as the current one', async () => {
  await renderWithProviders(<SuspendedScreen />);
  expect(screen.getByText('Kontoen er suspendert')).toBeTruthy();
  expect(screen.getByText('Du kan ikke logge inn mens vi ser på saken.')).toBeTruthy();
  expect(screen.getByText('Saken er opprettet')).toBeTruthy();
  expect(screen.getByText('Vi ser på saken')).toBeTruthy();
  expect(screen.getByText('Nå')).toBeTruthy();
  expect(screen.getByText('Du får svar på e-post')).toBeTruthy();
  expect(screen.getByText('Innen 3 dager')).toBeTruthy();
});

test('«Hva betyr dette?» explains the suspension and links to the terms', async () => {
  await renderWithProviders(<SuspendedScreen />);
  fireEvent.press(screen.getByText('Hva betyr dette?'));
  expect(await screen.findByText('Oppføringene dine er skjult så lenge.')).toBeTruthy();
  expect(screen.getByText('Du er logget ut mens saken behandles.')).toBeTruthy();
  fireEvent.press(screen.getByText('Les vilkårene'));
  expect(push).toHaveBeenCalledWith('/vilkar');
});

test('«Kontakt oss» opens help and «Til startsiden» goes back to Velkommen', async () => {
  await renderWithProviders(<SuspendedScreen />);
  fireEvent.press(screen.getByText('Kontakt oss'));
  expect(push).toHaveBeenCalledWith('/hjelp');
  fireEvent.press(screen.getByText('Til startsiden'));
  expect(replace).toHaveBeenCalledWith('/velkommen');
});

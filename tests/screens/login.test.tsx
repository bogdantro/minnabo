/**
 * Logg inn, final 2027 (design/final-2027/source/Ny-LoggInn.html + -Ny, -Ung, -Feil, -Venteliste): Vipps opens by
 * itself, «Godkjenn i Vipps» waits with «Åpne Vipps igjen» + «Avbryt», and every ending has a way on.
 * The Vipps round-trip itself is mocked here; tests/screens/moreFeatures2.test.tsx covers it for real.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { LoginScreen } from '@/screens/Onboarding/LoginScreen';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

type Res = 'cancel' | 'returned' | { code: string; state: string };
const mockVipps = {
  opened: null as null | (() => void),
  resolveStart: null as null | ((r: Res) => void),
  starts: 0,
  complete: jest.fn(),
  cancelWindow: jest.fn(),
};
jest.mock('@/auth/vipps', () => ({
  vippsConfigured: true,
  startVippsLogin: (onOpened?: () => void) =>
    new Promise((resolve) => {
      mockVipps.starts += 1;
      mockVipps.opened = onOpened ?? null;
      mockVipps.resolveStart = resolve;
    }),
  completeVippsLogin: (...a: unknown[]) => mockVipps.complete(...a),
  cancelVippsWindow: () => mockVipps.cancelWindow(),
  closeVippsWindow: jest.fn(),
  traceStep: jest.fn(),
  waitForSession: jest.fn().mockResolvedValue(false),
}));
const mockIdentity = { current: { name: 'Ola Nordmann', firstName: 'Ola', initials: 'ON', birthYear: 1990, age: 36, phoneMasked: '', youth: false } };
jest.mock('@/auth/identity', () => ({ useVippsIdentity: () => mockIdentity.current, useMyAccount: () => ({ isFetching: false }) }));
const mockSignOut = jest.fn().mockResolvedValue(undefined);
jest.mock('@/auth/session', () => ({ ...jest.requireActual('@/auth/session'), signOut: () => mockSignOut() }));

const replace = router.replace as jest.Mock;
beforeEach(() => {
  replace.mockClear();
  mockSignOut.mockClear();
  mockVipps.complete.mockReset();
  mockVipps.cancelWindow.mockClear();
  mockVipps.starts = 0;
  mockIdentity.current = { ...mockIdentity.current, name: 'Ola Nordmann', firstName: 'Ola', initials: 'ON', youth: false };
});

/** Vipps opened, the person approves, Vipps sends back a code that logs in as `res`. */
async function approve(res: unknown) {
  mockVipps.complete.mockResolvedValue(res);
  await act(async () => mockVipps.opened?.());
  await act(async () => mockVipps.resolveStart?.({ code: 'c', state: 's' }));
}

test('Vipps opens by itself: «Logger inn», «Godkjenn i Vipps», the three steps, «Åpne Vipps igjen» and «Avbryt»', async () => {
  await renderWithProviders(<LoginScreen />);
  expect(screen.getByRole('header', { name: 'Logger inn' })).toBeTruthy();
  expect(screen.getByText('Godkjenn i Vipps')).toBeTruthy();
  expect(screen.getByText('Åpner Vipps …')).toBeTruthy();
  await act(async () => mockVipps.opened?.());
  expect(screen.getByText('Bekreft i appen, så er du inne.')).toBeTruthy();
  for (const s of ['Åpne Vipps', 'Godkjenn i appen', 'Tilbake til MinNabo']) expect(screen.getByText(s)).toBeTruthy();
  expect(screen.getByText('Venter på deg i Vipps')).toBeTruthy();
  expect(screen.getByText('Åpne Vipps igjen')).toBeTruthy();
  expect(screen.getByText('Avbryt')).toBeTruthy();
  // change log §2: the hint line that repeated the button is gone
  expect(screen.queryByText(/Fikk du ikke opp Vipps/)).toBeNull();
  // never a payment, and no other way in (rules 3 and 4)
  expect(screen.getByText('Vipps brukes kun til innlogging – aldri til betaling.')).toBeTruthy();
  expect(screen.queryByText(/e-post|BankID|passord/i)).toBeNull();
  // exactly one header: the top bar title
  expect(levelOneHeaders()).toHaveLength(1);
});

test('«Åpne Vipps igjen» closes the old Vipps window and opens Vipps again', async () => {
  await renderWithProviders(<LoginScreen />);
  await act(async () => mockVipps.opened?.());
  expect(mockVipps.starts).toBe(1);
  await fireEvent.press(screen.getByText('Åpne Vipps igjen'));
  expect(mockVipps.cancelWindow).toHaveBeenCalled();
  expect(mockVipps.starts).toBe(2);
  expect(screen.getByText('Åpner Vipps …')).toBeTruthy();
});

test('«Avbryt» stops it: «Innlogging avbrutt», and what Vipps sends after that is ignored', async () => {
  await renderWithProviders(<LoginScreen />);
  await act(async () => mockVipps.opened?.());
  await fireEvent.press(screen.getByText('Avbryt'));
  expect(mockVipps.cancelWindow).toHaveBeenCalled();
  expect(screen.getByText('Innlogging avbrutt')).toBeTruthy();
  expect(screen.getByText('Ingenting er lagret. Du kan prøve igjen når du vil.')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Logg inn' })).toBeTruthy();
  // the old run answers late: nothing changes
  await act(async () => mockVipps.resolveStart?.({ code: 'late', state: 's' }));
  expect(mockVipps.complete).not.toHaveBeenCalled();
  expect(screen.getByText('Innlogging avbrutt')).toBeTruthy();
  await fireEvent.press(screen.getByText('Til forsiden'));
  expect(replace).toHaveBeenCalledWith('/velkommen');
});

test('a new adult sees «Vi fant deg i Vipps» with the confirmed name and goes on to the consents', async () => {
  await renderWithProviders(<LoginScreen />);
  await approve({ isNew: true, youth: false });
  expect(await screen.findByText('Vi fant deg i Vipps')).toBeTruthy();
  expect(screen.getByText('Nå setter vi opp kontoen din. Det tar ett minutt.')).toBeTruthy();
  expect(screen.getByText('Ola Nordmann')).toBeTruthy();
  expect(screen.getByText('Vipps har bekreftet hvem du er')).toBeTruthy();
  await fireEvent.press(screen.getByText('Fortsett'));
  expect(replace).toHaveBeenCalledWith('/samtykker');
});

test('a new youth is told about the ungdomskonto and goes to it', async () => {
  mockIdentity.current = { ...mockIdentity.current, name: 'Emil Bakken', firstName: 'Emil', initials: 'EB', youth: true };
  await renderWithProviders(<LoginScreen />);
  await approve({ isNew: true, youth: true });
  expect(await screen.findByText('Hei, Emil!')).toBeTruthy();
  expect(screen.getByText('Du er under 18, så du får en ungdomskonto.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Til ungdomskonto'));
  expect(replace).toHaveBeenCalledWith('/ungdomskonto');
});

test('someone who comes back sees «Velkommen tilbake, Ola!» and goes in with «Til MinNabo»', async () => {
  await renderWithProviders(<LoginScreen />);
  await approve({ isNew: false, youth: false });
  expect(await screen.findByText('Velkommen tilbake, Ola!')).toBeTruthy();
  expect(screen.getByText('Alt er som du forlot det.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Til MinNabo'));
  expect(replace).toHaveBeenCalledWith('/');
});

test('back after Vipps said yes signs out again and keeps nothing', async () => {
  await renderWithProviders(<LoginScreen />);
  await approve({ isNew: true, youth: false });
  await screen.findByText('Vi fant deg i Vipps');
  await fireEvent.press(screen.getByLabelText('Tilbake'));
  expect(mockSignOut).toHaveBeenCalled();
});

test('closed sign-ups show «Snart plass til deg» and «Til forsiden», not an error', async () => {
  await renderWithProviders(<LoginScreen />);
  mockVipps.complete.mockRejectedValue(Object.assign(new Error('MinNabo tar ikke imot nye brukere akkurat nå.'), { code: 'REGISTRATION_CLOSED' }));
  await act(async () => mockVipps.resolveStart?.({ code: 'c', state: 's' }));
  expect(await screen.findByText('Snart plass til deg')).toBeTruthy();
  expect(screen.getByText('Vi tar ikke imot nye brukere akkurat nå. Vi sier fra på e-post når det er din tur.')).toBeTruthy();
  expect(screen.queryByText('Det gikk ikke')).toBeNull();
  await fireEvent.press(screen.getByText('Til forsiden'));
  expect(replace).toHaveBeenCalledWith('/velkommen');
});

test('a failure shows «Det gikk ikke» with the official «Fortsett med Vipps», which starts Vipps again', async () => {
  await renderWithProviders(<LoginScreen />);
  await act(async () => mockVipps.resolveStart?.('returned'));
  expect(await screen.findByText('Det gikk ikke')).toBeTruthy();
  expect(screen.getByText('Vi fikk ikke kontakt med Vipps. Prøv igjen om litt.')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Fortsett med Vipps'));
  expect(mockVipps.starts).toBe(2);
  expect(screen.getByText('Godkjenn i Vipps')).toBeTruthy();
});

test('a cancel from Vipps shows «Innlogging avbrutt» with «Fortsett med Vipps»', async () => {
  await renderWithProviders(<LoginScreen />);
  await act(async () => mockVipps.resolveStart?.('cancel'));
  expect(screen.getByText('Innlogging avbrutt')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('login-retry'));
  expect(screen.getByText('Åpner Vipps …')).toBeTruthy();
});

test('cancelled while it was logging in: the session that arrives late is signed out', async () => {
  await renderWithProviders(<LoginScreen />);
  let finishLogin: (r: unknown) => void = () => {};
  mockVipps.complete.mockReturnValue(new Promise((r) => (finishLogin = r)));
  await act(async () => mockVipps.resolveStart?.({ code: 'c', state: 's' }));
  expect(screen.getByText('Logger inn …')).toBeTruthy();
  await fireEvent.press(screen.getByText('Avbryt'));
  await act(async () => finishLogin({ isNew: true, youth: false }));
  await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
  expect(screen.getByText('Innlogging avbrutt')).toBeTruthy();
});

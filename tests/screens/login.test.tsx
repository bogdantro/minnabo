/**
 * Logg inn 2027 (design/2027/screens/LoggInn.dc.html): Vipps opens by itself, the stage follows
 * opening → waiting → signing → done, and every ending (avbrutt, feil, stengt) has a way back.
 * The Vipps round-trip itself is mocked here; tests/screens/moreFeatures2.test.tsx covers it for real.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { LoginScreen } from '@/screens/Onboarding/LoginScreen';
import { renderWithProviders } from '../testUtils';

type Res = 'cancel' | 'returned' | { code: string; state: string };
const mockVipps = {
  opened: null as null | (() => void),
  resolveStart: null as null | ((r: Res) => void),
  complete: jest.fn(),
  cancelWindow: jest.fn(),
};
jest.mock('@/auth/vipps', () => ({
  vippsConfigured: true,
  startVippsLogin: (onOpened?: () => void) =>
    new Promise((resolve) => {
      mockVipps.opened = onOpened ?? null;
      mockVipps.resolveStart = resolve;
    }),
  completeVippsLogin: (...a: unknown[]) => mockVipps.complete(...a),
  cancelVippsWindow: () => mockVipps.cancelWindow(),
  closeVippsWindow: jest.fn(),
  traceStep: jest.fn(),
  waitForSession: jest.fn().mockResolvedValue(false),
}));
const mockIdentity = { name: 'Ola Nordmann', firstName: 'Ola', initials: 'ON', birthYear: 1990, age: 36, phoneMasked: '+47 ••• •• 234', youth: false };
jest.mock('@/auth/identity', () => ({ useVippsIdentity: () => mockIdentity }));
const mockSignOut = jest.fn().mockResolvedValue(undefined);
jest.mock('@/auth/session', () => ({ ...jest.requireActual('@/auth/session'), signOut: () => mockSignOut() }));

const replace = router.replace as jest.Mock;
beforeEach(() => {
  replace.mockClear();
  mockSignOut.mockClear();
  mockVipps.complete.mockReset();
  mockVipps.cancelWindow.mockClear();
});

/** Vipps opened, the person approves, Vipps sends back a code that logs in as `res`. */
async function approve(res: unknown) {
  mockVipps.complete.mockResolvedValue(res);
  await act(async () => mockVipps.opened?.());
  await act(async () => mockVipps.resolveStart?.({ code: 'c', state: 's' }));
}

test('Vipps opens by itself and the steps follow it: opening, then «Godkjenn i Vipps»', async () => {
  await renderWithProviders(<LoginScreen />);
  expect(screen.getByText('Åpner Vipps')).toBeTruthy();
  expect(screen.getByText('Avbryt')).toBeTruthy();
  await act(async () => mockVipps.opened?.());
  expect(screen.getByText('Godkjenn i Vipps')).toBeTruthy();
  expect(screen.getByText('Bekreft i appen, så er du inne.')).toBeTruthy();
  expect(screen.getByText('Åpne Vipps igjen')).toBeTruthy();
  // never a payment, and no other way in (rules 3 and 4)
  expect(screen.getByText('Vipps brukes kun til innlogging – aldri til betaling.')).toBeTruthy();
  expect(screen.queryByText(/e-post|BankID|passord/i)).toBeNull();
});

test('«Avbryt» stops it: «Innlogging avbrutt», and what Vipps sends after that is ignored', async () => {
  await renderWithProviders(<LoginScreen />);
  await act(async () => mockVipps.opened?.());
  await fireEvent.press(screen.getByText('Avbryt'));
  expect(mockVipps.cancelWindow).toHaveBeenCalled();
  expect(screen.getByText('Innlogging avbrutt')).toBeTruthy();
  expect(screen.getByText('Ingenting er lagret.')).toBeTruthy();
  // the old run answers late: nothing changes
  await act(async () => mockVipps.resolveStart?.({ code: 'late', state: 's' }));
  expect(mockVipps.complete).not.toHaveBeenCalled();
  expect(screen.getByText('Innlogging avbrutt')).toBeTruthy();
  await fireEvent.press(screen.getByText('Til startsiden'));
  expect(replace).toHaveBeenCalledWith('/velkommen');
});

test('a new adult sees «Hei, Ola!», what came from Vipps, and goes on to the consents', async () => {
  await renderWithProviders(<LoginScreen />);
  await approve({ isNew: true, youth: false });
  expect(await screen.findByText('Hei, Ola!')).toBeTruthy();
  expect(screen.getByText('Vi fant deg i Vipps.')).toBeTruthy();
  expect(screen.getByText('Ola Nordmann')).toBeTruthy();
  expect(screen.getByText('18+')).toBeTruthy();
  expect(screen.getByText('+47 ••• •• 234')).toBeTruthy();
  await fireEvent.press(screen.getByText('Hva henter vi fra Vipps?'));
  expect(screen.getByText('Navn og fødselsdato')).toBeTruthy();
  expect(screen.getByText('Ingen betalingsinformasjon. Andre ser aldri fødselsdatoen din.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Fortsett'));
  expect(replace).toHaveBeenCalledWith('/samtykker');
});

test('a new youth is told about the ungdomskonto and goes to it', async () => {
  await renderWithProviders(<LoginScreen />);
  await approve({ isNew: true, youth: true });
  expect(await screen.findByText('Du får en ungdomskonto.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Til ungdomskonto'));
  expect(replace).toHaveBeenCalledWith('/ungdomskonto');
});

test('someone who comes back sees «Velkommen tilbake» and goes in with «Til forsiden»', async () => {
  await renderWithProviders(<LoginScreen />);
  await approve({ isNew: false, youth: false });
  expect(await screen.findByText('Velkommen tilbake, Ola')).toBeTruthy();
  expect(screen.queryByText('Hva henter vi fra Vipps?')).toBeNull();
  expect(screen.queryByText('Ikke deg? Avbryt')).toBeNull();
  await fireEvent.press(screen.getByText('Til forsiden'));
  expect(replace).toHaveBeenCalledWith('/');
});

test('«Ikke deg? Avbryt» signs out again and keeps nothing', async () => {
  await renderWithProviders(<LoginScreen />);
  await approve({ isNew: true, youth: false });
  await fireEvent.press(await screen.findByText('Ikke deg? Avbryt'));
  expect(mockSignOut).toHaveBeenCalled();
  expect(screen.getByText('Innlogging avbrutt')).toBeTruthy();
});

test('closed sign-ups show «Snart plass til deg», not an error', async () => {
  await renderWithProviders(<LoginScreen />);
  mockVipps.complete.mockRejectedValue(Object.assign(new Error('MinNabo tar ikke imot nye brukere akkurat nå.'), { code: 'REGISTRATION_CLOSED' }));
  await act(async () => mockVipps.resolveStart?.({ code: 'c', state: 's' }));
  expect(await screen.findByText('Snart plass til deg')).toBeTruthy();
  expect(screen.queryByText('Det gikk ikke')).toBeNull();
  await fireEvent.press(screen.getByText('Til startsiden'));
  expect(replace).toHaveBeenCalledWith('/velkommen');
});

test('a cancel from Vipps shows «Innlogging avbrutt» with «Prøv igjen», which opens Vipps again', async () => {
  await renderWithProviders(<LoginScreen />);
  await act(async () => mockVipps.resolveStart?.('cancel'));
  expect(screen.getByText('Innlogging avbrutt')).toBeTruthy();
  await fireEvent.press(screen.getByText('Prøv igjen'));
  expect(screen.getByText('Åpner Vipps')).toBeTruthy();
});

test('cancelled while it was logging in: the session that arrives late is signed out', async () => {
  await renderWithProviders(<LoginScreen />);
  let finishLogin: (r: unknown) => void = () => {};
  mockVipps.complete.mockReturnValue(new Promise((r) => (finishLogin = r)));
  await act(async () => mockVipps.resolveStart?.({ code: 'c', state: 's' }));
  expect(screen.getByText('Logger inn')).toBeTruthy();
  await fireEvent.press(screen.getByText('Avbryt'));
  await act(async () => finishLogin({ isNew: true, youth: false }));
  await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
  expect(screen.getByText('Innlogging avbrutt')).toBeTruthy();
});

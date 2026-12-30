/**
 * Suspendert, final 2027 (design/final-2027/source/Ny-Suspendert.html): the case timeline with the day it was
 * opened, the «Hva betyr dette?» sheet, «Tror du det er feil?» (0120) and the way back to the start.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { suspensionCase } from '@/lib/suspension';
import { toast } from '@/lib/toast';
import { SuspendedScreen } from '@/screens/SuspendedScreen';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

const push = router.push as jest.Mock;
const replace = router.replace as jest.Mock;

beforeEach(() => {
  push.mockClear();
  replace.mockClear();
  suspensionCase.set({ since: '2026-12-23T10:00:00.000Z', appealToken: 'mock-case-me' });
});
afterEach(() => {
  suspensionCase.set(null);
  jest.restoreAllMocks();
});

test('shows the case as three steps with the day it was opened; the title is the one header', async () => {
  await renderWithProviders(<SuspendedScreen />);
  expect(screen.getByRole('header', { name: 'Kontoen er suspendert' })).toBeTruthy();
  expect(levelOneHeaders()).toHaveLength(1);
  expect(screen.getByText('Du kan ikke logge inn mens vi ser på saken. Vi har fått en rapport om noe som kan bryte vilkårene.')).toBeTruthy();
  expect(screen.getByText('Saken er opprettet')).toBeTruthy();
  expect(screen.getByText('23. des')).toBeTruthy();
  expect(screen.getByText('Vi ser på saken')).toBeTruthy();
  expect(screen.getByText('Nå')).toBeTruthy();
  expect(screen.getByText('Du får svar på e-post')).toBeTruthy();
  expect(screen.getByText('Innen 3 dager')).toBeTruthy();
});

test('«Hva betyr dette?» explains what happens meanwhile, and «Skjønner» closes it', async () => {
  await renderWithProviders(<SuspendedScreen />);
  await fireEvent.press(screen.getByText('Hva betyr dette?'));
  expect(await screen.findByText(/Oppføringene dine er skjult, og andre kan ikke skrive til deg/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Skjønner'));
  await waitFor(() => expect(screen.queryByText(/Oppføringene dine er skjult/)).toBeNull());
});

test('«Kontakt oss» takes a message of at least 10 characters; sent, it thanks and the button says «Melding sendt»', async () => {
  const send = jest.spyOn(apiClient, 'sendSuspensionAppeal');
  const ok = jest.spyOn(toast, 'success');
  await renderWithProviders(<SuspendedScreen />);
  await fireEvent.press(screen.getByText('Kontakt oss'));
  expect(await screen.findByText('Tror du det er feil?')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Si fra til oss'), 'Feil');
  await fireEvent.press(screen.getByText('Send'));
  expect(send).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Si fra til oss'), 'Jeg har ikke gjort noe galt.');
  await fireEvent.press(screen.getByText('Send'));
  await waitFor(() => expect(send).toHaveBeenCalledWith('mock-case-me', 'Jeg har ikke gjort noe galt.'));
  await waitFor(() => expect(ok).toHaveBeenCalledWith('Takk! Vi svarer på e-post.', expect.anything()));
  expect(screen.getByText('Melding sendt')).toBeTruthy();
});

test('without the case (the app was opened again on this page) «Kontakt oss» opens help instead', async () => {
  suspensionCase.set(null);
  await renderWithProviders(<SuspendedScreen />);
  expect(screen.queryByText('23. des')).toBeNull();
  await fireEvent.press(screen.getByText('Kontakt oss'));
  expect(push).toHaveBeenCalledWith('/hjelp');
});

test('«Til startsiden» goes back to Start', async () => {
  await renderWithProviders(<SuspendedScreen />);
  await fireEvent.press(screen.getByText('Til startsiden'));
  expect(replace).toHaveBeenCalledWith('/velkommen');
});

/**
 * Velkommen 2027 (design/2027/screens/Main.dc.html): a 3-page story with the Vipps button,
 * «Under 18? Ungdomskonto» and the legal line always on screen.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { WelcomeScreen } from '@/screens/Onboarding/WelcomeScreen';
import { renderWithProviders } from '../testUtils';

beforeEach(() => (router.push as jest.Mock).mockClear());

test('shows the first page, the Vipps button, the youth link and the legal line', async () => {
  await renderWithProviders(<WelcomeScreen />);
  expect(screen.getByText('Få hjelp av naboen.')).toBeTruthy();
  expect(screen.getByText('Fortsett med Vipps')).toBeTruthy();
  expect(screen.getByText('Under 18? Ungdomskonto')).toBeTruthy();
  expect(screen.getByText(/Ved å fortsette godtar du/)).toBeTruthy();
  // Vipps is the only way in (rule 3): no other login on the first screen
  expect(screen.queryByText(/e-post|telefonnummer|BankID/i)).toBeNull();
});

test('«Fortsett med Vipps» goes to Logg inn', async () => {
  await renderWithProviders(<WelcomeScreen />);
  await fireEvent.press(screen.getByTestId('welcome-vipps'));
  expect(router.push).toHaveBeenCalledWith('/logg-inn');
});

test('«Under 18?» explains the youth account and still logs in with Vipps', async () => {
  await renderWithProviders(<WelcomeScreen />);
  await fireEvent.press(screen.getByText('Under 18? Ungdomskonto'));
  expect(screen.getByText(/Fra 15 år kan du bruke MinNabo med ungdomskonto/)).toBeTruthy();
  const vipps = screen.getAllByText('Fortsett med Vipps');
  await fireEvent.press(vipps[vipps.length - 1]);
  expect(router.push).toHaveBeenCalledWith('/logg-inn');
});

test('the legal links open Vilkår and Personvern', async () => {
  await renderWithProviders(<WelcomeScreen />);
  await fireEvent.press(screen.getByText('vilkårene'));
  expect(router.push).toHaveBeenLastCalledWith('/vilkar');
  await fireEvent.press(screen.getByText('personvernet'));
  expect(router.push).toHaveBeenLastCalledWith('/personvern');
});

test('«Neste» steps to the next page; only the shown page is read out', async () => {
  await renderWithProviders(<WelcomeScreen />);
  expect(screen.getByLabelText('Side 1 av 3')).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getAllByLabelText('Neste')[0]);
  });
  expect(screen.getByLabelText('Side 2 av 3')).toBeTruthy();
});

test('the pause button pauses and plays the story', async () => {
  await renderWithProviders(<WelcomeScreen />);
  expect(screen.getByLabelText('Sett introduksjonen på pause')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('story-play'));
  expect(screen.getByLabelText('Spill av introduksjonen')).toBeTruthy();
});

test('each page plays 6.5 s; a pause keeps the time that was left, and the next page gets its full 6.5 s', async () => {
  jest.useFakeTimers();
  try {
    await renderWithProviders(<WelcomeScreen />);
    await act(async () => jest.advanceTimersByTime(4000));
    // pause 4 s in, wait, play again: 2.5 s are left of page 1
    await fireEvent.press(screen.getByTestId('story-play'));
    await act(async () => jest.advanceTimersByTime(20000));
    expect(screen.getByLabelText('Side 1 av 3')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('story-play'));
    await act(async () => jest.advanceTimersByTime(2400));
    expect(screen.getByLabelText('Side 1 av 3')).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(200));
    expect(screen.getByLabelText('Side 2 av 3')).toBeTruthy();
    // page 2 must not inherit page 1's played time
    await act(async () => jest.advanceTimersByTime(6000));
    expect(screen.getByLabelText('Side 2 av 3')).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(600));
    expect(screen.getByLabelText('Side 3 av 3')).toBeTruthy();
    // and it stops on the last page
    await act(async () => jest.advanceTimersByTime(20000));
    expect(screen.getByLabelText('Side 3 av 3')).toBeTruthy();
    expect(screen.getByLabelText('Spill av introduksjonen')).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

test('the story stands still while the youth sheet is open, without showing «paused»', async () => {
  jest.useFakeTimers();
  try {
    await renderWithProviders(<WelcomeScreen />);
    await act(async () => jest.advanceTimersByTime(1000));
    await fireEvent.press(screen.getByText('Under 18? Ungdomskonto'));
    await act(async () => jest.advanceTimersByTime(20000));
    expect(screen.getByLabelText('Side 1 av 3')).toBeTruthy();
    expect(screen.getByLabelText('Sett introduksjonen på pause')).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

/**
 * Start, final 2027 (design/final-2027/source/Ny-Main.html): three intro pages that change every 4.5 s, with the
 * official Vipps button, «Under 18? Ungdomskonto» and the legal line always on screen.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { WelcomeScreen } from '@/screens/Onboarding/WelcomeScreen';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

const push = router.push as jest.Mock;
beforeEach(() => push.mockClear());

const selectedPage = () => screen.getAllByRole('tab').findIndex((tab) => tab.props.accessibilityState?.selected);

test('shows the first page, the official Vipps button, the youth link and the legal line', async () => {
  await renderWithProviders(<WelcomeScreen />);
  expect(screen.getByText('Få hjelp av naboen.')).toBeTruthy();
  expect(screen.getByLabelText('Fortsett med Vipps')).toBeTruthy();
  expect(screen.getByText('Under 18? Ungdomskonto')).toBeTruthy();
  expect(screen.getByText(/Ved å fortsette godtar du/)).toBeTruthy();
  // Vipps is the only way in (rule 3): no other login on the first screen
  expect(screen.queryByText(/e-post|telefonnummer|BankID/i)).toBeNull();
  // one header (the MinNabo logo row); the page titles are not headers
  expect(levelOneHeaders()).toHaveLength(1);
});

test('«Fortsett med Vipps» and «Under 18? Ungdomskonto» both go to Logg inn (Vipps tells the age)', async () => {
  await renderWithProviders(<WelcomeScreen />);
  await fireEvent.press(screen.getByTestId('welcome-vipps'));
  expect(push).toHaveBeenLastCalledWith('/logg-inn');
  push.mockClear();
  await fireEvent.press(screen.getByText('Under 18? Ungdomskonto'));
  expect(push).toHaveBeenLastCalledWith('/logg-inn');
});

test('the legal links open Vilkår and Personvern', async () => {
  await renderWithProviders(<WelcomeScreen />);
  await fireEvent.press(screen.getByText('vilkårene'));
  expect(push).toHaveBeenLastCalledWith('/vilkar');
  await fireEvent.press(screen.getByText('personvernerklæringen'));
  expect(push).toHaveBeenLastCalledWith('/personvern');
});

test('a dot opens its page', async () => {
  await renderWithProviders(<WelcomeScreen />);
  expect(selectedPage()).toBe(0);
  await fireEvent.press(screen.getByLabelText('Gå til side 3'));
  expect(selectedPage()).toBe(2);
});

test('the pages change every 4.5 s and start over; pause stops them and play starts them again', async () => {
  jest.useFakeTimers();
  try {
    await renderWithProviders(<WelcomeScreen />);
    await act(async () => jest.advanceTimersByTime(4400));
    expect(selectedPage()).toBe(0);
    await act(async () => jest.advanceTimersByTime(200));
    expect(selectedPage()).toBe(1);
    await act(async () => jest.advanceTimersByTime(4500));
    await act(async () => jest.advanceTimersByTime(4500));
    expect(selectedPage()).toBe(0);

    await fireEvent.press(screen.getByLabelText('Sett introduksjonen på pause'));
    await act(async () => jest.advanceTimersByTime(20000));
    expect(selectedPage()).toBe(0);
    await fireEvent.press(screen.getByLabelText('Spill av introduksjonen'));
    await act(async () => jest.advanceTimersByTime(4600));
    expect(selectedPage()).toBe(1);
  } finally {
    jest.useRealTimers();
  }
});

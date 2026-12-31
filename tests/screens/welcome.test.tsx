/**
 * Start, final 2027 (design/final-2027/source/Ny-Main.html): three intro pages that change every 4.5 s, with the
 * official Vipps button and the legal line always on screen. No youth link, page dots or pause button (removed on
 * request 2026-12-31).
 */
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { WelcomeScreen } from '@/screens/Onboarding/WelcomeScreen';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

const push = router.push as jest.Mock;
beforeEach(() => push.mockClear());

// Only the shown page can be read out, so the page title that is found tells which page is shown.
const TITLES = ['Få hjelp av naboen.', 'Hjelp til, og tjen litt.'];
const selectedPage = () => {
  const i = TITLES.findIndex((title) => screen.queryByText(title));
  return i === -1 ? 2 : i;
};

test('shows the first page, the official Vipps button and the legal line', async () => {
  await renderWithProviders(<WelcomeScreen />);
  expect(screen.getByText('Få hjelp av naboen.')).toBeTruthy();
  expect(screen.getByLabelText('Fortsett med Vipps')).toBeTruthy();
  expect(screen.getByText(/Ved å fortsette godtar du/)).toBeTruthy();
  // Vipps is the only way in (rule 3): no other login on the first screen
  expect(screen.queryByText(/e-post|telefonnummer|BankID/i)).toBeNull();
  // one header (the MinNabo logo row); the page titles are not headers
  expect(levelOneHeaders()).toHaveLength(1);
});

test('«Fortsett med Vipps» goes to Logg inn, and there is no separate youth link (Vipps tells the age)', async () => {
  await renderWithProviders(<WelcomeScreen />);
  await fireEvent.press(screen.getByTestId('welcome-vipps'));
  expect(push).toHaveBeenLastCalledWith('/logg-inn');
  // one login for everyone: Vipps gives the age, and the account becomes youth or adult from that
  expect(screen.queryByText(/Ungdomskonto|Under 18/)).toBeNull();
});

test('the legal links open Vilkår and Personvern', async () => {
  await renderWithProviders(<WelcomeScreen />);
  await fireEvent.press(screen.getByText('vilkårene'));
  expect(push).toHaveBeenLastCalledWith('/vilkar');
  await fireEvent.press(screen.getByText('personvernerklæringen'));
  expect(push).toHaveBeenLastCalledWith('/personvern');
});

test('there are no page dots or pause button; a tap on the page shows the next one', async () => {
  await renderWithProviders(<WelcomeScreen />);
  expect(screen.queryByRole('tab')).toBeNull();
  expect(screen.queryByLabelText(/introduksjonen/)).toBeNull();
  await fireEvent.press(screen.getByText('Få hjelp av naboen.'));
  expect(selectedPage()).toBe(1);
});

test('with a screen reader on, the pages stand still (there is no pause button to stop them)', async () => {
  // set and put back by hand: restoring a spy here left React Native's mock without its return value
  const original = AccessibilityInfo.isScreenReaderEnabled;
  AccessibilityInfo.isScreenReaderEnabled = () => Promise.resolve(true);
  jest.useFakeTimers();
  try {
    await renderWithProviders(<WelcomeScreen />);
    await act(async () => jest.advanceTimersByTime(20000));
    expect(selectedPage()).toBe(0);
  } finally {
    jest.useRealTimers();
    AccessibilityInfo.isScreenReaderEnabled = original;
  }
});

test('the pages change every 4.5 s and start over', async () => {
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
  } finally {
    jest.useRealTimers();
  }
});

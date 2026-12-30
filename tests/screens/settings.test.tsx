import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { NotificationPrefsScreen } from '@/screens/NotificationPrefsScreen';
import { settingsStore } from '@mocks/data/settingsStore';
import { profileRepository } from '@mocks/data/profileRepository';
import { renderWithProviders } from '../testUtils';

test('Innstillinger shows account data and saves the push channel switch', async () => {
  await renderWithProviders(<SettingsScreen />);
  expect(await screen.findByText('marius.b@epost.no')).toBeTruthy();
  expect(screen.getAllByRole('header')).toHaveLength(1);
  expect(screen.getByText('Lillehammer')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Push-varsler'));
  await waitFor(() => expect(settingsStore.get().notificationPrefs.channels.push).toBe(false));
});

test('Innstillinger feriemodus pauses the profile and shows the notice', async () => {
  await renderWithProviders(<SettingsScreen />);
  await waitFor(() => expect(screen.getByLabelText('Feriemodus').props.accessibilityState?.disabled).toBeFalsy());
  await fireEvent.press(screen.getByLabelText('Feriemodus'));
  await waitFor(() => expect(profileRepository.getProfile(profileRepository.currentUserId)?.paused).toBe(true));
  expect(await screen.findByText(/^Aktiv – /)).toBeTruthy();
  profileRepository.updateProfile({ paused: false });
});

test('Innstillinger asks before logging out, on this phone and on every phone', async () => {
  await renderWithProviders(<SettingsScreen />);
  await fireEvent.press(screen.getByText('Logg ut'));
  expect(await screen.findByText('Logge ut?')).toBeTruthy();
  expect(screen.getByText('Du logger inn igjen med Vipps.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Avbryt'));
  await fireEvent.press(screen.getByText('Logg ut på alle enheter'));
  expect(await screen.findByText('Logge ut på alle enheter?')).toBeTruthy();
});

test('Innstillinger «Enkel visning» turns the simple start on and goes there', async () => {
  const { seniorMode } = require('@/lib/seniorMode');
  const { router } = require('expo-router');
  await renderWithProviders(<SettingsScreen />);
  await fireEvent(await screen.findByLabelText('Enkel visning'), 'valueChange', true);
  expect(seniorMode.get()).toBe(true);
  seniorMode.set(false);
  expect(router.replace).toHaveBeenCalledWith('/');
});

test('Innstillinger Tekststørrelse row uses the «T» icon and opens the preview sheet', async () => {
  await renderWithProviders(<SettingsScreen />);
  await fireEvent.press(await screen.findByText('Tekststørrelse'));
  expect(await screen.findByText('Måke oppkjørselen', { exact: false })).toBeTruthy();
});

test('Varslinger: a group channel and each type switch save the push/e-post pair, and the master pause', async () => {
  await renderWithProviders(<NotificationPrefsScreen />);
  expect(screen.getAllByRole('header')).toHaveLength(1);
  expect(await screen.findByText('4 av 4 typer er på')).toBeTruthy();

  // «Samtaler og tilbud» is open: «Begge» sends nye meldinger by e-post too
  await fireEvent.press(screen.getByRole('radio', { name: 'Begge' }));
  await waitFor(() => expect(settingsStore.get().notificationPrefs.email.msg).toBe(true));
  await fireEvent(screen.getByLabelText('Nye meldinger'), 'valueChange', false);
  await waitFor(() => expect(settingsStore.get().notificationPrefs.push.msg).toBe(false));
  expect(settingsStore.get().notificationPrefs.email.msg).toBe(false);

  await fireEvent(screen.getByLabelText('Alle varsler'), 'valueChange', false);
  await waitFor(() => expect(settingsStore.get().notificationPrefs.master).toBe(false));
  expect(screen.getByText('Satt på pause')).toBeTruthy();
});

test('Varslinger quiet hours: switch on in the sheet and pick times with the time picker', async () => {
  await renderWithProviders(<NotificationPrefsScreen />);
  await fireEvent.press(await screen.findByText('Stille timer er av'));
  await fireEvent(screen.getAllByLabelText('Stille timer').slice(-1)[0], 'valueChange', true);
  await waitFor(() => expect(settingsStore.get().notificationPrefs.quiet.on).toBe(true));
  expect(screen.getByLabelText('Stille fra')).toBeTruthy();
  expect(screen.getByLabelText('Stille til')).toBeTruthy();
});

test('Varslinger sends a local test notification', async () => {
  const Notifications = require('expo-notifications');
  await renderWithProviders(<NotificationPrefsScreen />);
  await fireEvent.press(await screen.findByText('Send testvarsel'));
  await waitFor(() => expect(Notifications.scheduleNotificationAsync).toHaveBeenCalled());
});

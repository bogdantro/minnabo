import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { DeleteAccountScreen } from '@/screens/DeleteAccountScreen';
import { apiClient } from '@/api/client';
import { profileRepository } from '@mocks/data/profileRepository';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

test('Slett konto: what is deleted → active avtaler → reason + «Jeg forstår» → done', async () => {
  await renderWithProviders(<DeleteAccountScreen />);
  expect(levelOneHeaders()).toHaveLength(1);
  expect(screen.getByText('Dette blir slettet')).toBeTruthy();
  expect(screen.getByText('Andre ser «Slettet bruker»')).toBeTruthy();
  expect(screen.getByText('Steg 1 av 3')).toBeTruthy();
  await fireEvent.press(screen.getByText('Fortsett'));

  // the demo user has active avtaler → step 2 warns first
  if (await screen.findByText('Du har aktive avtaler').catch(() => null)) {
    expect(screen.getByText(/blir avlyst\.$/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Fortsett'));
  }

  expect(await screen.findByText('Fortell oss gjerne hvorfor')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Jeg har en annen konto' }));
  // nothing happens before «Jeg forstår …» is ticked
  await fireEvent.press(screen.getAllByText('Slett konto').slice(-1)[0]);
  expect(profileRepository.deletedReasons).toHaveLength(0);

  await fireEvent.press(screen.getByRole('checkbox', { name: 'Jeg forstår at kontoen ikke kan gjenopprettes.' }));
  await fireEvent.press(screen.getAllByText('Slett konto').slice(-1)[0]);

  expect(await screen.findByText('Kontoen er slettet')).toBeTruthy();
  expect(profileRepository.deletedReasons).toEqual(['Jeg har en annen konto']);
  expect(profileRepository.getProfile(profileRepository.currentUserId)?.displayName).toBe('Slettet bruker');
});

test('Slett konto: a failed delete says so and keeps the user on the last step', async () => {
  jest.spyOn(apiClient, 'deleteMyAccount').mockRejectedValueOnce(new Error('nope'));
  jest.spyOn(apiClient, 'listMyAgreements').mockResolvedValueOnce([]);
  await renderWithProviders(<DeleteAccountScreen />);
  await fireEvent.press(screen.getByText('Fortsett'));
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Jeg forstår at kontoen ikke kan gjenopprettes.' }));
  await fireEvent.press(screen.getAllByText('Slett konto').slice(-1)[0]);
  expect(await screen.findByText('Kontoen kunne ikke slettes. Prøv igjen.')).toBeTruthy();
  expect(screen.getByText('Fortell oss gjerne hvorfor')).toBeTruthy();
});

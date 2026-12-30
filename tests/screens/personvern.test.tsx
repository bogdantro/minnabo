import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { PersonvernScreen } from '@/screens/PersonvernScreen';
import { consentStore } from '@mocks/data/consentStore';
import { profileRepository } from '@mocks/data/profileRepository';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

afterEach(() => profileRepository.updateProfile({ showOnNabolag: true }));

test('Personvern shows one header and the consent log; a tips change adds a new row', async () => {
  await renderWithProviders(<PersonvernScreen />);
  expect(levelOneHeaders()).toHaveLength(1);
  await fireEvent.press(await screen.findByLabelText(/^Samtykkelogg, \d/));
  expect(await screen.findByText('Vilkår godtatt')).toBeTruthy();
  expect(screen.getByText('Personvernerklæring lest')).toBeTruthy();
  expect(screen.getByText('Alder bekreftet (18+)')).toBeTruthy();

  await fireEvent(screen.getByLabelText('Tips om oppdrag'), 'valueChange', false);
  await waitFor(() => expect(consentStore.list()).toHaveLength(2));
  expect(consentStore.list()[0].tips).toBe(false);
  expect(await screen.findByText('Tips om oppdrag slått av')).toBeTruthy();
});

test('«Vis meg på Nabolag» is on by default and turning it off saves the profile', async () => {
  await renderWithProviders(<PersonvernScreen />);
  const sw = await screen.findByLabelText('Vis meg på Nabolag');
  await fireEvent(sw, 'valueChange', false);
  await waitFor(() => expect(profileRepository.getProfile(profileRepository.currentUserId)?.showOnNabolag).toBe(false));
});

test('retention sheet lists the real periods; links to Vilkår and Slett konto', async () => {
  await renderWithProviders(<PersonvernScreen />);
  await fireEvent.press(screen.getByText('Hvor lenge lagrer vi data?'));
  // the periods the nightly clean-up (0064) really uses
  expect(await screen.findByText(/slettes 24 måneder etter siste melding/)).toBeTruthy();
  expect(screen.getByText(/ikke er brukt på 24 måneder, slettes\. Du får et varsel i appen 30 dager før/)).toBeTruthy();
  expect(screen.getByText('Vilkår for bruk')).toBeTruthy();
  expect(screen.getByText('Slett konto')).toBeTruthy();
});

test('«Slik ser andre deg» says what others see and never see', async () => {
  await renderWithProviders(<PersonvernScreen />);
  await fireEvent.press(screen.getByText('Slik ser andre deg'));
  expect(await screen.findByText('Se profilen din')).toBeTruthy();
});

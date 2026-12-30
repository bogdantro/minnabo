/**
 * Meg tab (design/2027/screens/Meg.dc.html) – it replaces the Meny sheet, so every place Meny led to
 * must still be one tap away.
 */
import { screen, fireEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { MegScreen } from '@/screens/MegScreen';
import { signOut } from '@/auth/session';
import { renderWithProviders } from '../testUtils';

jest.mock('@/auth/session', () => ({
  ...jest.requireActual('@/auth/session'),
  signOut: jest.fn().mockResolvedValue(undefined),
}));

beforeEach(() => (router.push as jest.Mock).mockClear());

test('shows the profile card, the shortcut tiles and the three groups', async () => {
  await renderWithProviders(<MegScreen />);
  expect(screen.getByRole('header', { name: 'Meg' })).toBeTruthy();
  for (const t of ['Mine oppføringer', 'Mine avtaler', 'Lagrede', 'Hjem og naboer', 'Tillit og trygghet', 'Innstillinger']) {
    expect(screen.getByText(t)).toBeTruthy();
  }
  // no payment note: there is no price on Meg
  expect(screen.queryByText(/MinNabo håndterer ikke betaling/)).toBeNull();
});

test('every page the old Meny opened is still reachable from Meg', async () => {
  await renderWithProviders(<MegScreen />);
  const rows: [string, string][] = [
    ['Husstand', '/husstand'],
    ['Avtalt sum i år', '/avtalt-sum'],
    ['Utlån', '/utlan'],
    ['Verifisering', '/verifisering'],
    ['Trygghetssenter', '/sikkerhet'],
    ['Personvern', '/personvern'],
    ['Varslinger', '/varslinger'],
    ['Konto og innstillinger', '/innstillinger'],
    ['Hjelp', '/hjelp'],
    ['Vilkår', '/vilkar'],
    ['Mine avtaler', '/avtaler'],
    ['Mine oppføringer', '/mine'],
    ['Lagrede', '/lagrede'],
  ];
  for (const [label, route] of rows) {
    await fireEvent.press(screen.getByText(label));
    expect(router.push).toHaveBeenLastCalledWith(route);
  }
  await fireEvent.press(screen.getByLabelText(/Se profilen din/));
  expect(router.push).toHaveBeenLastCalledWith('/profil');
  await fireEvent.press(screen.getByLabelText(/^Varsler/));
  expect(router.push).toHaveBeenLastCalledWith('/varsler');
});

test('Trygge kontakter and Blokkerte, which Meny never linked to, are on Meg', async () => {
  await renderWithProviders(<MegScreen />);
  await fireEvent.press(screen.getByText('Trygge kontakter'));
  expect(router.push).toHaveBeenLastCalledWith('/trygge-kontakter');
  await fireEvent.press(screen.getByText('Blokkerte'));
  expect(router.push).toHaveBeenLastCalledWith('/blokkerte');
});

test('Logg ut asks first, then signs out and goes to Velkommen', async () => {
  await renderWithProviders(<MegScreen />);
  await fireEvent.press(screen.getByText('Logg ut'));
  expect(screen.getByText('Logge ut?')).toBeTruthy();
  expect(screen.getByText('Du logger inn igjen med Vipps.')).toBeTruthy();
  const buttons = screen.getAllByText('Logg ut');
  await fireEvent.press(buttons[buttons.length - 1]);
  await waitFor(() => expect(signOut).toHaveBeenCalled());
  expect(router.replace).toHaveBeenCalledWith('/velkommen');
});

test('Feriemodus is a switch on Meg', async () => {
  await renderWithProviders(<MegScreen />);
  expect(screen.getByLabelText('Feriemodus')).toBeTruthy();
});

// ---------------------------------------------------------------------------
// Final 2027 (Ny-Meg, Ny-Meg-Mangler, Ny-Meg-Ferie)
// ---------------------------------------------------------------------------
/* eslint-disable @typescript-eslint/no-require-imports */
const { apiClient } = require('@/api/client');
const { profileRepository } = require('@mocks/data/profileRepository');
/* eslint-enable @typescript-eslint/no-require-imports */

afterEach(() => jest.restoreAllMocks());

test('«Lagrede» counts oppføringer, innlegg, søk and hjelpere together (one source with Lagrede)', async () => {
  jest.spyOn(apiClient, 'listSavedListingIds').mockResolvedValue(['a', 'b']);
  jest.spyOn(apiClient, 'listSavedNoticeIds').mockResolvedValue(['n1']);
  jest.spyOn(apiClient, 'listSavedSearches').mockResolvedValue([{ id: 's1' }, { id: 's2' }]);
  jest.spyOn(apiClient, 'listFollowedProfileIds').mockResolvedValue(['u1']);
  await renderWithProviders(<MegScreen />);
  await waitFor(() => expect(screen.getByLabelText('Lagrede, 6 lagret')).toBeTruthy());
});

test('«Tilbud du har sendt» opens Tilbud du har sendt and says how many wait for an answer', async () => {
  await renderWithProviders(<MegScreen />);
  const row = await screen.findByTestId('row-offers-sent');
  expect(row.props.accessibilityLabel).toMatch(/^Tilbud du har sendt, (\d+ venter på svar|Ingen ennå)$/);
  await fireEvent.press(row);
  expect(router.push).toHaveBeenLastCalledWith('/tilbud-sendt');
});

test('a new member sees «Ny på MinNabo» and a locked «Året ditt» that is not a button', async () => {
  const real = apiClient.getProfile.bind(apiClient);
  jest.spyOn(apiClient, 'getProfile').mockImplementation(async (...args: unknown[]) => ({ ...(await real(args[0] as string)), completedTasks: 0, rating: undefined }));
  await renderWithProviders(<MegScreen />);
  expect(await screen.findByText('Ny på MinNabo')).toBeTruthy();
  const recap = screen.getByTestId('tile-recap');
  expect(recap.props.accessibilityRole).toBeUndefined();
  expect(recap.props.accessibilityLabel).toBe('Året ditt, Klar etter første jobb');
});

test('Feriemodus asks how long, then pauses until that morning', async () => {
  const update = jest.spyOn(apiClient, 'updateProfile');
  profileRepository.updateProfile({ paused: false });
  await renderWithProviders(<MegScreen />);
  await fireEvent(await screen.findByTestId('meg-vacation'), 'valueChange', true);
  expect(await screen.findByText('Ta en pause uten å miste noe')).toBeTruthy();
  expect(update).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('vacation-1w'));
  expect(screen.getByText(/^Du blir synlig igjen \S+ \d+\. \S+$/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('vacation-off'));
  expect(screen.getByText('Du blir synlig igjen når du slår det av')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('vacation-1w'));
  await fireEvent.press(screen.getByTestId('vacation-go'));
  await waitFor(() => expect(update).toHaveBeenCalledWith(expect.objectContaining({ paused: true, pausedUntil: expect.any(String) })));
  const until = new Date((update.mock.calls[0][0] as { pausedUntil: string }).pausedUntil);
  const days = Math.round((until.getTime() - Date.now()) / 86_400_000);
  expect(days).toBeGreaterThanOrEqual(6);
  expect(days).toBeLessThanOrEqual(7);
  profileRepository.updateProfile({ paused: false });
});

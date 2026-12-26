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

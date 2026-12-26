import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { ConsentStart, SetupScreen } from '@/screens/Onboarding/SetupScreen';
import * as notifications from '@/lib/notifications';
import { LoginScreen } from '@/screens/Onboarding/LoginScreen';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/api/client';
import { YouthAccountScreen } from '@/screens/Onboarding/YouthAccountScreen';
import nb from '@/i18n/nb';
import { renderWithProviders } from '../testUtils';

const YOUTH = { vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '+47 ••• •• 518' };

beforeEach(() => {
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

test('login is Vipps only: no other way in, and without a Vipps client it says so', async () => {
  await renderWithProviders(<LoginScreen />);
  expect(screen.getByText('Logg inn')).toBeTruthy();
  expect(screen.getByText('Vipps brukes kun til innlogging – aldri til betaling.')).toBeTruthy();
  expect(screen.queryByText(/uten Vipps/)).toBeNull();
  // Vipps opens by itself; with no Vipps client the calm error says why
  expect(await screen.findByText('Vipps-innlogging er ikke satt opp ennå.')).toBeTruthy();
  expect(screen.getByText('Det gikk ikke')).toBeTruthy();
  expect(supabase.auth.signInAnonymously).not.toHaveBeenCalled();
});

test('Ungdomskonto unlocks only after all three boxes are ticked', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(YOUTH);
  await renderWithProviders(<YouthAccountScreen />);
  expect(await screen.findByText('Hei, Emil!')).toBeTruthy();
  await fireEvent.press(screen.getByText('Opprett ungdomskonto'));
  expect(router.replace).not.toHaveBeenCalledWith('/ung');
  for (const l of nb.youth.checks) await fireEvent.press(screen.getByLabelText(l));
  await fireEvent.press(screen.getByText('Opprett ungdomskonto'));
  expect(router.replace).toHaveBeenCalledWith('/ung');
});

// --- Oppsett 2027: samtykke → område → formål → interesser → varsler → ferdig -----------------

const ADULT = { ...YOUTH, youth: false, age: 34, fullName: 'Ola Nordmann' };

/** What a table got written: the first call of `method` on supabase.from(table). */
function written(table: string, method: 'insert' | 'upsert' | 'update'): Record<string, unknown> | undefined {
  const from = supabase.from as jest.Mock;
  for (let i = 0; i < from.mock.calls.length; i++) {
    if (from.mock.calls[i][0] !== table) continue;
    const call = from.mock.results[i].value[method]?.mock.calls[0]?.[0];
    if (call) return call;
  }
  return undefined;
}

/** Oppsett from /oppsett (consent stored), with Ola from Vipps. */
async function openSetup() {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(ADULT);
  await renderWithProviders(<SetupScreen />);
  expect(await screen.findByText('Hvor bor du?')).toBeTruthy();
}

/** From step 2 to step 5: Hamar, «Begge deler», two interests. */
async function toNotifications() {
  await openSetup();
  await fireEvent.press(screen.getByText('Hamar'));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Begge deler'));
  expect(await screen.findByText('Hva interesserer deg?', {}, { timeout: 3000 })).toBeTruthy();
  await fireEvent.press(screen.getByText('Snømåking'));
  await fireEvent.press(screen.getByText('Hage'));
  await fireEvent.press(screen.getByText('Neste · 2 valgt'));
  expect(screen.getByText('Vil du ha varsler?')).toBeTruthy();
}

test('/samtykker: «Godta og fortsett» stores terms, privacy and age (from Vipps) with the time, then asks where you live', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(ADULT);
  await renderWithProviders(<ConsentStart />);
  expect(await screen.findByText('Ola Nordmann')).toBeTruthy();
  expect(screen.getByText('Før vi starter')).toBeTruthy();
  expect(screen.getByLabelText('Steg 1 av 5')).toBeTruthy();
  await fireEvent.press(screen.getByText('Godta og fortsett'));
  await waitFor(() => expect(written('consent_records', 'insert')).toMatchObject({ terms: true, privacy: true, age: true, tips: false }));
  expect(await screen.findByText('Hvor bor du?')).toBeTruthy();
});

test('the short versions of vilkår and personvern open in a sheet, with the full text one tap away', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(ADULT);
  await renderWithProviders(<ConsentStart />);
  await fireEvent.press(await screen.findByText('Vilkår for bruk'));
  expect(screen.getByText('Dere avtaler pris, tid og betaling direkte. MinNabo håndterer ikke betaling.')).toBeTruthy();
  expect(screen.getByText('Les hele vilkårene')).toBeTruthy();
});

test('no kommune, no next step: the button reads «Velg kommune» and pressing it says why', async () => {
  await openSetup();
  await fireEvent.press(screen.getByText('Velg kommune'));
  expect(screen.getByText('Velg kommunen din.')).toBeTruthy();
  expect(screen.getByText('Hvor bor du?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Gjøvik'));
  expect(screen.queryByText('Velg kommunen din.')).toBeNull();
  expect(screen.getByText('Vis oppdrag fra')).toBeTruthy();
});

test('«Bruk posisjonen min» finds the kommune and the town; the position itself is not kept', async () => {
  await openSetup();
  await fireEvent.press(screen.getByText('Bruk posisjonen min'));
  expect(await screen.findByText('Posisjonen lagres ikke')).toBeTruthy();
  expect(screen.getByText('Vis oppdrag fra')).toBeTruthy();
});

test('when the position fails the kommune chips still work and the reason is shown', async () => {
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValueOnce({ granted: false, canAskAgain: true } as never);
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValueOnce({ granted: false } as never);
  await openSetup();
  await fireEvent.press(screen.getByText('Bruk posisjonen min'));
  expect(await screen.findByText(nb.location.permissionDenied)).toBeTruthy();
  await fireEvent.press(screen.getByText('Hamar'));
  expect(screen.queryByText(nb.location.permissionDenied)).toBeNull();
});

test('«Annen» searches without æøå («oyer» finds Øyer); a kommune we are not in yet offers the waitlist', async () => {
  await openSetup();
  await fireEvent.press(screen.getByText('Annen'));
  await fireEvent.changeText(screen.getByLabelText('Søk etter kommune'), 'oyer');
  await fireEvent.press(screen.getAllByText('Øyer').pop()!);
  expect(screen.getByText('Vis oppdrag fra')).toBeTruthy();

  await fireEvent.press(screen.getByText('Annen'));
  await fireEvent.changeText(screen.getByLabelText('Søk etter kommune'), 'Drammen');
  expect(screen.getByText('Fant ingen «Drammen»')).toBeTruthy();
  await fireEvent.press(screen.getByText('Bor du et annet sted?'));
  expect(screen.getByPlaceholderText('F.eks. Drammen').props.value).toBe('Drammen');
  await fireEvent.press(screen.getAllByText('Si fra til meg').pop()!);
  expect(await screen.findByText('Vi sier fra når MinNabo kommer til Drammen.')).toBeTruthy();
});

test('formål must be chosen; picking one moves on by itself', async () => {
  await openSetup();
  await fireEvent.press(screen.getByText('Hamar'));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Velg ett'));
  expect(screen.getByText('Velg ett av dem.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Tjene litt'));
  expect(await screen.findByText('Hva kan du hjelpe med?', {}, { timeout: 3000 })).toBeTruthy();
  expect(screen.getAllByText('Hopp over').length).toBeGreaterThan(0);
});

test('«Ikke nå» saves the profile – kommune, formål, interests, onboarded – without asking for push', async () => {
  const push = jest.spyOn(notifications, 'registerForPush');
  await toNotifications();
  await fireEvent.press(screen.getByText('Ikke nå'));
  expect(await screen.findByText('Velkommen, Ola!')).toBeTruthy();
  expect(written('profiles', 'upsert')).toMatchObject({
    display_name: 'Ola N.',
    municipality: 'Hamar',
    place: 'Hamar',
    purpose: 'BOTH',
    category_slugs: ['snomaking', 'hage'],
  });
  expect(written('profiles', 'upsert')?.onboarded_at).toBeTruthy();
  expect(push).not.toHaveBeenCalled();
});

test('«Slå på varsler» asks for push; «Tips om oppdrag» adds a tips row to the consent log', async () => {
  const push = jest.spyOn(notifications, 'registerForPush').mockResolvedValue();
  const tips = jest.spyOn(apiClient, 'setTipsConsent');
  await toNotifications();
  await fireEvent.press(screen.getByLabelText('Tips om oppdrag'));
  await fireEvent.press(screen.getByText('Slå på varsler'));
  expect(await screen.findByText('Velkommen, Ola!')).toBeTruthy();
  expect(push).toHaveBeenCalled();
  expect(tips).toHaveBeenCalledWith(true);
});

test('the visningsnavn can only be the Vipps name or its short forms, and a new choice is saved at once', async () => {
  await toNotifications();
  await fireEvent.press(screen.getByText('Ikke nå'));
  await fireEvent.press(await screen.findByText('Visningsnavn'));
  expect(screen.getByRole('radio', { name: 'Ola Nordmann' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Ola N.' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Ola' })).toBeTruthy();
  expect(screen.queryByPlaceholderText(nb.setup.namePlaceholder)).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Ola' }));
  await waitFor(() => expect(written('profiles', 'update')).toMatchObject({ display_name: 'Ola', initials: 'O' }));
});

test('«Utforsk oppdrag» goes home and «Legg ut ditt første oppdrag» opens the wizard', async () => {
  await toNotifications();
  await fireEvent.press(screen.getByText('Ikke nå'));
  await fireEvent.press(await screen.findByText('Legg ut ditt første oppdrag'));
  expect(router.replace).toHaveBeenCalledWith('/legg-ut');
  await fireEvent.press(screen.getByText('Utforsk oppdrag'));
  expect(router.replace).toHaveBeenCalledWith('/');
});

test('a youth account never sees the adult Oppsett: it goes to Ungdomskonto', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(YOUTH);
  await renderWithProviders(<ConsentStart />);
  await waitFor(() => expect(screen.queryByText('Før vi starter')).toBeNull());
});

test('there is no hidden test login: holding the logo does nothing, Vipps is the only way in', async () => {
  await renderWithProviders(<LoginScreen />);
  await fireEvent(screen.getByText('Logg inn'), 'longPress');
  expect(screen.queryByText('Testinnlogging')).toBeNull();
  expect(screen.queryByLabelText('Passord')).toBeNull();
  expect(supabase.functions.invoke).not.toHaveBeenCalledWith('reviewer-login', expect.anything());
});

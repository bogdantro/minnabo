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
import { renderWithProviders, levelOneHeaders } from '../testUtils';

const YOUTH = { vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '+47 ••• •• 518' };

beforeEach(() => {
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

test('login is Vipps only: no other way in, and without a Vipps client it says so', async () => {
  await renderWithProviders(<LoginScreen />);
  expect(screen.getByRole('header', { name: 'Logg inn' })).toBeTruthy();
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
  expect(await screen.findByText('Hei, Emil')).toBeTruthy();
  expect(levelOneHeaders()).toHaveLength(1);
  expect(screen.getByText('Steg 1 av 3')).toBeTruthy();
  await fireEvent.press(screen.getByText('Neste'));
  // step 2 is optional: without a code the button reads «Hopp over»
  expect(screen.getByText('Vil du koble til en forelder?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Hopp over'));
  await fireEvent.press(screen.getByText('Opprett konto'));
  expect(screen.getByText('Kryss av alle tre.')).toBeTruthy();
  expect(screen.queryByText('Velkommen, Emil!')).toBeNull();
  for (const l of nb.xUng.account.checks) await fireEvent.press(screen.getByLabelText(l));
  expect(screen.queryByText('Kryss av alle tre.')).toBeNull();
  await fireEvent.press(screen.getByText('Opprett konto'));
  expect(await screen.findByText('Velkommen, Emil!')).toBeTruthy();
  await fireEvent.press(screen.getByText('Finn oppdrag'));
  expect(router.replace).toHaveBeenCalledWith('/ung');
});

test('Ungdomskonto: a parent code is made on step 2 and can be copied', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(YOUTH);
  const make = jest.spyOn(apiClient, 'createGuardianCode');
  await renderWithProviders(<YouthAccountScreen />);
  await screen.findByText('Hei, Emil');
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Lag kode'));
  await waitFor(() => expect(make).toHaveBeenCalled());
  expect(await screen.findByText('Kopier')).toBeTruthy();
  expect(screen.getByText('Lag ny kode')).toBeTruthy();
  // with a code the footer moves on with «Neste», not «Hopp over»
  expect(screen.queryByText('Hopp over')).toBeNull();
});

// --- Oppsett, final 2027: samtykke → formål → kommune → interesser → profil → varsler → velkommen ------------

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
  expect(await screen.findByText('Hva vil du bruke MinNabo til?')).toBeTruthy();
}

/** From step 2 to step 5: «Begge deler», Hamar, two interests. */
async function toProfile(kommune = 'Hamar') {
  await openSetup();
  await fireEvent.press(screen.getByText('Begge deler'));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText(kommune));
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Hva interesserer deg?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Snømåking'));
  await fireEvent.press(screen.getByText('Hage'));
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Slik ser naboene deg')).toBeTruthy();
}

/** «Ferdig» on step 5, then the answer to «Vil du få varsler?». */
async function finish(push: 'Slå på varsler' | 'Ikke nå' = 'Ikke nå') {
  await fireEvent.press(screen.getByText('Ferdig'));
  expect(await screen.findByText('Vil du få varsler?')).toBeTruthy();
  await fireEvent.press(screen.getByText(push));
  expect(await screen.findByText('Velkommen, Ola!')).toBeTruthy();
}

test('/samtykker: «Godta og fortsett» stores terms, privacy and age (from Vipps) with the time, then asks what for', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(ADULT);
  await renderWithProviders(<ConsentStart />);
  expect(await screen.findByText('Ola Nordmann')).toBeTruthy();
  expect(screen.getByText('Bekreftet med Vipps · 18+')).toBeTruthy();
  expect(screen.getByText('Før vi starter')).toBeTruthy();
  expect(screen.getByText('Steg 1 av 5')).toBeTruthy();
  // «Kom i gang» in the top bar is the screen's one header
  expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(['Kom i gang']);
  await fireEvent.press(screen.getByText('Godta og fortsett'));
  await waitFor(() => expect(written('consent_records', 'insert')).toMatchObject({ terms: true, privacy: true, age: true, tips: false }));
  expect(await screen.findByText('Hva vil du bruke MinNabo til?')).toBeTruthy();
  expect(screen.getByText('Steg 2 av 5')).toBeTruthy();
});

test('the two rules link to the whole vilkår and personvernerklæring', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(ADULT);
  await renderWithProviders(<ConsentStart />);
  await fireEvent.press(await screen.findByText('Les hele vilkårene'));
  expect(router.push).toHaveBeenCalledWith('/vilkar');
  await fireEvent.press(screen.getByText('Les hele personvernerklæringen'));
  expect(router.push).toHaveBeenCalledWith('/personvern');
});

test('formål must be chosen: «Neste» says «Velg ett av dem.» until one is picked', async () => {
  await openSetup();
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Velg ett av dem.')).toBeTruthy();
  expect(screen.getByText('Hva vil du bruke MinNabo til?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Tjene litt'));
  expect(screen.queryByText('Velg ett av dem.')).toBeNull();
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Hvor bor du?')).toBeTruthy();
});

test('no kommune, no next step: «Neste» says «Velg kommunen din.»', async () => {
  await openSetup();
  await fireEvent.press(screen.getByText('Få hjelp'));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Velg kommunen din.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Gjøvik'));
  expect(screen.queryByText('Velg kommunen din.')).toBeNull();
});

test('the kommune field autofills as a city and searches without æøå («oyer» finds Øyer); no match says so', async () => {
  await openSetup();
  await fireEvent.press(screen.getByText('Få hjelp'));
  await fireEvent.press(screen.getByText('Neste'));
  const field = screen.getByLabelText('Kommune');
  expect(field.props.textContentType).toBe('addressCity');
  await fireEvent.changeText(field, 'oyer');
  expect(screen.getByText('Øyer')).toBeTruthy();
  expect(screen.queryByText('Hamar')).toBeNull();
  await fireEvent.changeText(field, 'Drammen');
  expect(screen.getByText('Fant ingen «Drammen». Prøv et annet navn.')).toBeTruthy();
});

test('«Bruk posisjonen min» finds the kommune; the position itself is not kept', async () => {
  await openSetup();
  await fireEvent.press(screen.getByText('Få hjelp'));
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Posisjonen lagres ikke')).toBeTruthy();
  await fireEvent.press(screen.getByText('Bruk posisjonen min'));
  expect(await screen.findByText(/^Fant deg: /)).toBeTruthy();
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Hva trenger du ofte hjelp med?')).toBeTruthy();
});

test('when the position fails the reason is shown and the list still works', async () => {
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValueOnce({ granted: false, canAskAgain: true } as never);
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValueOnce({ granted: false } as never);
  await openSetup();
  await fireEvent.press(screen.getByText('Få hjelp'));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Bruk posisjonen min'));
  expect(await screen.findByText(nb.location.permissionDenied)).toBeTruthy();
  await fireEvent.press(screen.getByText('Hamar'));
  expect(screen.queryByText(nb.location.permissionDenied)).toBeNull();
});

test('«Ikke nå» after «Ferdig» saves the profile – formål, kommune, interests, visningsnavn, onboarded – without push', async () => {
  const push = jest.spyOn(notifications, 'registerForPush');
  await toProfile();
  await finish('Ikke nå');
  expect(written('profiles', 'upsert')).toMatchObject({
    display_name: 'Ola N.',
    municipality: 'Hamar',
    place: 'Hamar',
    purpose: 'BOTH',
    category_slugs: ['snomaking', 'hage'],
  });
  expect(written('profiles', 'upsert')?.onboarded_at).toBeTruthy();
  expect(push).not.toHaveBeenCalled();
  expect(screen.getByText('Legg ut det du trenger, så sender naboene tilbud.')).toBeTruthy();
});

test('«Slå på varsler» asks for push and says so', async () => {
  const push = jest.spyOn(notifications, 'registerForPush').mockResolvedValue();
  await toProfile();
  await finish('Slå på varsler');
  expect(push).toHaveBeenCalled();
});

test('the visningsnavn can only be the Vipps name or its short forms; the choice is saved with the profile', async () => {
  await toProfile();
  expect(screen.getByRole('radio', { name: 'Ola Nordmann, Fullt navn' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Ola N., Fornavn og forbokstav · vanligst' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Ola, Bare fornavn' }));
  expect(screen.getByText('Fødselsdatoen din vises ikke for andre.')).toBeTruthy();
  await finish();
  expect(written('profiles', 'upsert')).toMatchObject({ display_name: 'Ola', initials: 'O' });
});

test('a kommune we are not in yet: the note, Lillehammer meanwhile, and the waitlist', async () => {
  const wait = jest.spyOn(apiClient, 'joinKommuneWaitlist');
  await openSetup();
  await fireEvent.press(screen.getByText('Begge deler'));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.changeText(screen.getByLabelText('Kommune'), 'elver');
  expect(screen.getByText('Innlandet · kommer snart')).toBeTruthy();
  await fireEvent.press(screen.getByText('Elverum'));
  expect(screen.getByText('MinNabo er ikke i Elverum ennå. Vi sier fra når vi kommer dit.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Hopp over'));
  await finish();
  expect(written('profiles', 'upsert')).toMatchObject({ municipality: 'Lillehammer', place: 'Lillehammer' });
  expect(wait).toHaveBeenCalledWith('Elverum');
  expect(screen.getByText('MinNabo kommer snart til Elverum. Imens kan du se hva som skjer i Lillehammer.')).toBeTruthy();
});

test('«Legg ut et oppdrag» opens the wizard and «Se hva som skjer i nærheten» goes home', async () => {
  await toProfile();
  await finish();
  await fireEvent.press(screen.getByText('Legg ut et oppdrag'));
  expect(router.replace).toHaveBeenCalledWith('/legg-ut');
  await fireEvent.press(screen.getByText('Se hva som skjer i nærheten'));
  expect(router.replace).toHaveBeenCalledWith('/');
});

test('«Tjene litt» ends with «Tilby hjelp», which opens the offer wizard', async () => {
  await openSetup();
  await fireEvent.press(screen.getByText('Tjene litt'));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Hamar'));
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Hva kan du hjelpe med?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Hopp over'));
  await finish();
  expect(screen.getByText('Finn småjobber i nærheten, eller fortell hva du kan hjelpe med.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Tilby hjelp'));
  expect(router.replace).toHaveBeenCalledWith('/legg-ut/tilbyr');
});

test('a youth account never sees the adult Oppsett: it goes to Ungdomskonto', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(YOUTH);
  await renderWithProviders(<ConsentStart />);
  await waitFor(() => expect(screen.queryByText('Før vi starter')).toBeNull());
});

test('there is no hidden test login: holding the logo does nothing, Vipps is the only way in', async () => {
  await renderWithProviders(<LoginScreen />);
  await fireEvent(screen.getByRole('header'), 'longPress');
  expect(screen.queryByText('Testinnlogging')).toBeNull();
  expect(screen.queryByLabelText('Passord')).toBeNull();
  expect(supabase.functions.invoke).not.toHaveBeenCalledWith('reviewer-login', expect.anything());
});

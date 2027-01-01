/**
 * «Trenger hjelp» – Legg ut oppdrag in the final 2027 design (design/final-2027/source/Ny-LeggUt.html).
 * Steps: Kategori, Beskriv, Når, Hvor, Pris, Se over.
 */
import { screen, fireEvent, waitFor, within } from '@testing-library/react-native';
import { Keyboard, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { LeggUtWizard } from '@/screens/LeggUt/LeggUtWizard';
import { PreviewScreen } from '@/screens/LeggUt/PreviewScreen';
import { draftStore } from '@/data/draftStore';
import { urgentDeadline } from '@/domain/urgent';
import { buildListing, emptyWizard, intakeOf, upcomingDays, wizardDraft, type WizardState } from '@/screens/LeggUt/wizardModel';
import { renderWithProviders } from '../testUtils';

const DESC = 'Plenen er ca. 300 m² og løvet skal i sekker.';
const expoRouter = jest.requireMock('expo-router');
const realParams = expoRouter.useLocalSearchParams;

beforeEach(async () => {
  jest.clearAllMocks();
  draftStore.clear();
  await wizardDraft.clear();
});
afterEach(() => {
  expoRouter.useLocalSearchParams = realParams;
});
const withParams = (p: Record<string, string>) => {
  expoRouter.useLocalSearchParams = () => p;
};

/** Picks a category on step 1 (from «Alle 23 kategorier» when it isn't one of the eight tiles). */
async function pickCategory(name: string) {
  const tile = screen.queryAllByRole('radio', { name });
  if (tile.length) await fireEvent.press(tile[0]);
  else {
    await fireEvent.press(screen.getByText(/^Alle \d+ kategorier$/));
    await fireEvent.press(screen.getAllByRole('radio', { name })[0]);
  }
}

/** Step 1 → 2: Hage and «Neste: Beskriv». */
async function toDescribe() {
  await pickCategory('Hage');
  await fireEvent.press(screen.getByText('Neste: Beskriv'));
  expect(screen.getByText('Beskriv oppdraget')).toBeTruthy();
}

/** Step 2 → 3 with a good title and description. */
async function toWhen() {
  await toDescribe();
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Rake løv i hagen');
  await fireEvent.changeText(screen.getByLabelText('Beskrivelse'), DESC);
  await fireEvent.press(screen.getByText('Neste: Når'));
  expect(screen.getByText('Når passer det?')).toBeTruthy();
}

/** Step 4: Nordre Ål from «Velg område», then on to Pris. */
async function pickArea() {
  expect(screen.getByText('Hvor er det?')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Velg område'));
  await fireEvent.press((await screen.findAllByRole('radio', { name: 'Nordre Ål' }))[0]);
  await fireEvent.press(screen.getByText('Neste: Pris'));
  expect(screen.getByText('Hva er budsjettet?')).toBeTruthy();
}

/** Step 5: «Budsjett» 1200 kr, then Se over. */
async function budget(amount = '1200') {
  await fireEvent.press(screen.getByRole('radio', { name: 'Budsjett' }));
  await fireEvent.changeText(screen.getByLabelText('Budsjett i kroner'), amount);
  await fireEvent.press(screen.getByText('Se over'));
}

test('Legg ut opens on «Hva trenger du hjelp med?» and «Neste» without a category says so', async () => {
  await renderWithProviders(<LeggUtWizard />);
  expect(screen.getByText('Hva trenger du hjelp med?')).toBeTruthy();
  expect(screen.getByText('Steg 1 av 6 · Kategori')).toBeTruthy();
  expect(screen.getByLabelText('Steg 1 av 6')).toBeTruthy();
  expect(screen.getByText('Mest etterspurt i dag')).toBeTruthy();
  await fireEvent.press(screen.getByText('Neste: Beskriv'));
  expect(screen.getByText('Velg en kategori.')).toBeTruthy();
  // still on step 1
  expect(screen.getByText('Hva trenger du hjelp med?')).toBeTruthy();
});

test('the search finds a category by a title suggestion, and «Litt av hvert» when nothing matches', async () => {
  await renderWithProviders(<LeggUtWizard />);
  const search = screen.getByLabelText('Søk etter kategori');
  expect(search.props.returnKeyType).toBe('search');
  await fireEvent.changeText(search, 'hekken');
  expect(screen.getByRole('radio', { name: 'Hage' })).toBeTruthy();
  expect(screen.queryByText('Mest etterspurt i dag')).toBeNull();
  await fireEvent.changeText(search, 'xyzzy');
  expect(screen.getByText('Fant ikke «xyzzy»')).toBeTruthy();
  await fireEvent.press(screen.getByText('Litt av hvert'));
  await fireEvent.press(screen.getByText('Neste: Beskriv'));
  expect(screen.getByText('Beskriv oppdraget')).toBeTruthy();
});

test('Kategori is only the category: no title suggestions until Beskriv', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await pickCategory('Hage');
  expect(screen.queryByText('Forslag til tittel')).toBeNull();
  expect(screen.queryByText('Klippe hekken')).toBeNull();
  expect(screen.queryByLabelText('Tittel')).toBeNull();
});

test('a tap on ✕, a category or «Neste» closes the keyboard first, so what it opens is not hidden under it', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  await renderWithProviders(<LeggUtWizard />);
  await fireEvent.changeText(screen.getByLabelText('Søk etter kategori'), 'hekken');
  await fireEvent.press(screen.getByRole('radio', { name: 'Hage' }));
  expect(dismiss).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText('Neste: Beskriv'));
  expect(dismiss).toHaveBeenCalledTimes(2);
  await fireEvent.press(screen.getByLabelText('Lukk'));
  // the close sheet opening dismisses it too
  await waitFor(() => expect(dismiss.mock.calls.length).toBeGreaterThanOrEqual(3));
  dismiss.mockRestore();
});

test('«Litt av hvert» sits in the middle under «Fant ikke …»', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await fireEvent.changeText(screen.getByLabelText('Søk etter kategori'), 'xyzzy');
  expect(JSON.stringify(screen.getByRole('button', { name: 'Litt av hvert' }).props.style)).toContain('"alignSelf":"center"');
});

test('Beskriv needs a title of 5 and a description of 10 characters, and says how many there are', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await toDescribe();
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Plen');
  await fireEvent.changeText(screen.getByLabelText('Beskrivelse'), 'Kort');
  await fireEvent.press(screen.getByText('Neste: Når'));
  expect(screen.getByText('Tittelen trenger minst 5 tegn.')).toBeTruthy();
  expect(screen.getByText('Skriv minst 10 tegn. Du har 4.')).toBeTruthy();
  // ten characters are enough now (it was 20)
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Klippe plen');
  await fireEvent.changeText(screen.getByLabelText('Beskrivelse'), 'Ca. 300 m2');
  expect(screen.queryByText(/Skriv minst 10 tegn/)).toBeNull();
  await fireEvent.press(screen.getByText('Neste: Når'));
  expect(screen.getByText('Når passer det?')).toBeTruthy();
});

test('«Neste» with a mistake scrolls to the first wrong field and puts the cursor in it', async () => {
  const MockNative = jest.requireActual('@react-native/jest-preset/jest/MockNativeMethods').default;
  const scrollTo = (ScrollView.prototype as unknown as { scrollTo: jest.Mock }).scrollTo;
  await renderWithProviders(<LeggUtWizard />);
  await toDescribe();
  // where the Beskrivelse block sits on the page
  await fireEvent(screen.getByLabelText('Beskrivelse'), 'layout', { nativeEvent: { layout: { x: 0, y: 420, width: 350, height: 140 } } });
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Klippe plenen');
  scrollTo.mockClear();
  MockNative.focus.mockClear();
  await fireEvent.press(screen.getByText('Neste: Når'));
  await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ y: 420 - 96, animated: true }));
  expect(MockNative.focus).toHaveBeenCalled();
});

test('the detail chips of the category are optional and end up on the oppdrag', async () => {
  const create = jest.spyOn(apiClient, 'createListing');
  await renderWithProviders(<LeggUtWizard />);
  await toDescribe();
  expect(screen.getByText('Hva skal gjøres?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Plen'));
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Klippe plenen');
  await fireEvent.changeText(screen.getByLabelText('Beskrivelse'), DESC);
  await fireEvent.press(screen.getByText('Neste: Når'));
  await fireEvent.press(screen.getByRole('radio', { name: 'Når det passer, Dere avtaler' }));
  await fireEvent.press(screen.getByText('Neste: Hvor'));
  await pickArea();
  await budget();
  await fireEvent.press(screen.getByText('Publiser'));
  await waitFor(() => expect(create).toHaveBeenCalled(), { timeout: 5000 });
  expect(create.mock.calls[0][0].task?.intake).toEqual(expect.arrayContaining([{ label: 'Hva skal gjøres?', value: 'Plen' }]));
  create.mockRestore();
});

test('«Flere detaljer» opens under its row instead of a sheet, without asking the chip question a second time', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await toDescribe();
  expect(screen.queryByTestId('wz-more-fields')).toBeNull();
  await fireEvent.press(screen.getByTestId('wz-more'));
  const fields = screen.getByTestId('wz-more-fields');
  expect(screen.getByTestId('wz-more').props.accessibilityState.expanded).toBe(true);
  // Hage asks «Hva skal gjøres?» as chips; its old twin «Hva gjelder det?» is gone, the rest is there
  expect(within(fields).queryByText('Hva gjelder det?')).toBeNull();
  expect(within(fields).getByText('Omtrentlig størrelse')).toBeTruthy();
  expect(within(fields).getByText('Antall hjelpere')).toBeTruthy();
});

test('the chip question can be answered «Annet»', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await toDescribe();
  await fireEvent.press(screen.getByText('Annet'));
  expect(screen.getByRole('button', { name: 'Annet' }).props.accessibilityState).toMatchObject({ selected: true });
});

test('an answer to a removed twin question never reaches the oppdrag', () => {
  const s: WizardState = { ...emptyWizard(), cat: 'snomaking', answers: { qa: 'Taket', what: ['Oppkjørsel'], salt: 'Ja' } };
  const rows = intakeOf(s);
  expect(rows).toEqual(expect.arrayContaining([{ label: 'Hva skal måkes?', value: 'Taket' }, { label: 'Skal det strøs?', value: 'Ja' }]));
  expect(rows.filter((r) => r.label === 'Hva skal måkes?')).toHaveLength(1);
});

test('«Når»: no time is chosen at first, and «Innen en dato» needs a day from the strip that starts today', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await toWhen();
  await fireEvent.press(screen.getByText('Neste: Hvor'));
  expect(screen.getByText('Velg når det passer.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Innen en dato, Når som helst før' }));
  expect(screen.getByText('Senest')).toBeTruthy();
  expect(screen.getByText('I dag')).toBeTruthy();
  expect(screen.getByText('I morg.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Neste: Hvor'));
  expect(screen.getByText('Velg en dato.')).toBeTruthy();
  await fireEvent.press(screen.getByText('I morg.'));
  await fireEvent.press(screen.getByText('Neste: Hvor'));
  expect(screen.getByText('Hvor er det?')).toBeTruthy();
});

test('walking all six steps publishes the oppdrag and goes straight to Publisert', async () => {
  const create = jest.spyOn(apiClient, 'createListing');
  await renderWithProviders(<LeggUtWizard />);
  await toWhen();
  await fireEvent.press(screen.getByRole('radio', { name: 'Fast dato, En bestemt dag' }));
  await fireEvent.press(screen.getByText('I dag'));
  await fireEvent.press(screen.getByText('Formiddag'));
  await fireEvent.press(screen.getByText('Neste: Hvor'));
  await pickArea();
  expect(screen.getByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
  await budget();
  expect(screen.getByText('Se over før du legger ut')).toBeTruthy();
  expect(screen.getByText('Klar til publisering')).toBeTruthy();
  expect(await screen.findByText(/naboer i nærheten får beskjed\.$/)).toBeTruthy();
  expect(screen.getAllByText('ca. 1 200 kr').length).toBeGreaterThan(0);
  expect(screen.getByText(/ · formiddag · ca\. \d+ t$/)).toBeTruthy();
  expect(screen.getByText('Ingen bilder (valgfritt)')).toBeTruthy();

  await fireEvent.press(screen.getByText('Publiser'));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/legg-ut\/publisert\?id=/)), { timeout: 5000 });
  const sent = create.mock.calls[0][0];
  expect(sent.title).toBe('Rake løv i hagen');
  expect(sent.location.place).toBe('Nordre Ål');
  expect(sent.price?.amountMinor).toBe(120000);
  create.mockRestore();
});

test('«Endre» on Se over goes to that step, and «Tilbake til oversikten» comes straight back', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await toWhen();
  await fireEvent.press(screen.getByRole('radio', { name: 'Når det passer, Dere avtaler' }));
  await fireEvent.press(screen.getByText('Neste: Hvor'));
  await pickArea();
  await budget();
  await fireEvent.press(screen.getByLabelText('Endre hvor'));
  expect(screen.getByText('Hvor er det?')).toBeTruthy();
  expect(screen.queryByLabelText('Tilbake')).toBeNull();
  await fireEvent.press(screen.getByText('Tilbake til oversikten'));
  expect(screen.getByText('Se over før du legger ut')).toBeTruthy();
});

test('Se over marks what is missing in red and «Fyll inn» opens that step (Mangler)', async () => {
  const s: WizardState = { ...emptyWizard('Lillehammer'), cat: 'snomaking', title: 'Måke oppkjørselen', desc: 'Ca. 30 meter, snøfres i garasjen.', area: 'Søre Ål' };
  await wizardDraft.save(s, 6, 'mangler');
  withParams({ utkast: 'mangler' });
  await renderWithProviders(<LeggUtWizard />);
  expect(await screen.findByText('Mangler 2 ting')).toBeTruthy();
  expect(screen.getByText('Fyll inn det som er merket rødt.')).toBeTruthy();
  expect(screen.getAllByText('Mangler – trykk for å fylle inn')).toHaveLength(2);
  await fireEvent.press(screen.getByLabelText('Fyll inn pris'));
  expect(screen.getByText('Hva er budsjettet?')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Ønsker tilbud' }));
  expect(screen.getByText('Naboene foreslår en pris. Du velger det som passer.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Tilbake til oversikten'));
  expect(screen.getByText('Nesten klar')).toBeTruthy();
  // «Publiser» goes to what is still missing
  await fireEvent.press(screen.getByText('Publiser'));
  expect(screen.getByText('Når passer det?')).toBeTruthy();
  expect(screen.getByText('Velg når det passer.')).toBeTruthy();
});

test('«Hjelperen må kjøpe materialer» shows on the price row', async () => {
  const s: WizardState = { ...emptyWizard('Lillehammer'), cat: 'maling', title: 'Male stua', desc: 'To vegger i stua, lys farge.', area: 'Sentrum', whenUnset: false, priceUnset: false, amount: '900' };
  await wizardDraft.save(s, 5, 'mat');
  withParams({ utkast: 'mat' });
  await renderWithProviders(<LeggUtWizard />);
  await fireEvent.press(await screen.findByRole('switch', { name: 'Hjelperen må kjøpe materialer' }));
  await fireEvent.press(screen.getByText('Se over'));
  expect(screen.getByText('ca. 900 kr · + materialer')).toBeTruthy();
});

test('switching price type keeps what was typed for each type, and «Ønsker tilbud» saves no amount', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await toWhen();
  await fireEvent.press(screen.getByRole('radio', { name: 'Når det passer, Dere avtaler' }));
  await fireEvent.press(screen.getByText('Neste: Hvor'));
  await pickArea();
  await fireEvent.press(screen.getByRole('radio', { name: 'Timepris' }));
  await fireEvent.changeText(screen.getByLabelText('Timepris i kroner'), '350');
  await fireEvent.press(screen.getByRole('radio', { name: 'Budsjett' }));
  await fireEvent.changeText(screen.getByLabelText('Budsjett i kroner'), '1500');
  await fireEvent.press(screen.getByRole('radio', { name: 'Timepris' }));
  expect(screen.getByDisplayValue('350')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Ønsker tilbud' }));
  expect(screen.queryByLabelText('Timepris i kroner')).toBeNull();
});

describe('Hasteoppdrag', () => {
  test('«Haster» gives the oppdrag a deadline at the end of tomorrow (innen 24 timer)', async () => {
    const create = jest.spyOn(apiClient, 'createListing');
    await renderWithProviders(<LeggUtWizard />);
    await toWhen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Haster, Innen 24 timer' }));
    expect(screen.queryByText('Senest')).toBeNull();
    await fireEvent.press(screen.getByText('Neste: Hvor'));
    await pickArea();
    await budget();
    expect(screen.getByText(/^Haster · innen 24 t · ca\. \d+ t$/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Publiser'));
    await waitFor(() => expect(create).toHaveBeenCalled(), { timeout: 5000 });
    expect(create.mock.calls[0][1]?.urgentUntil).toBe(urgentDeadline('tomorrow', new Date()).toISOString());
    create.mockRestore();
  });

  test('another option after «Haster» sends no deadline', async () => {
    const create = jest.spyOn(apiClient, 'createListing');
    await renderWithProviders(<LeggUtWizard />);
    await toWhen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Haster, Innen 24 timer' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Når det passer, Dere avtaler' }));
    await fireEvent.press(screen.getByText('Neste: Hvor'));
    await pickArea();
    await budget();
    await fireEvent.press(screen.getByText('Publiser'));
    await waitFor(() => expect(create).toHaveBeenCalled(), { timeout: 5000 });
    expect(create.mock.calls[0][1]?.urgentUntil ?? null).toBeNull();
    create.mockRestore();
  });
});

test('Gjentakende: the toggle shows how often, and the oppdrag repeats every other week', async () => {
  const create = jest.spyOn(apiClient, 'createListing');
  await renderWithProviders(<LeggUtWizard />);
  await toWhen();
  await fireEvent.press(screen.getByRole('radio', { name: 'Når det passer, Dere avtaler' }));
  await fireEvent.press(screen.getByRole('switch', { name: 'Gjentakende' }));
  await fireEvent.press(screen.getByText('Annenhver uke'));
  await fireEvent.press(screen.getByText('Neste: Hvor'));
  await pickArea();
  await budget();
  expect(screen.getByText(/^Når det passer · ca\. \d+ t · annenhver uke$/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Publiser'));
  await waitFor(() => expect(create).toHaveBeenCalled(), { timeout: 5000 });
  expect(create.mock.calls[0][0].task?.recurrence).toBe('BIWEEKLY');
  create.mockRestore();
});

test('Hvor: «Velg område» lists every area of the kommune at once, «Hele Lillehammer» included', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await toWhen();
  await fireEvent.press(screen.getByRole('radio', { name: 'Når det passer, Dere avtaler' }));
  await fireEvent.press(screen.getByText('Neste: Hvor'));
  await fireEvent.press(screen.getByText('Neste: Pris'));
  expect(screen.getByText('Velg et område.')).toBeTruthy();
  expect(screen.getByText('Ingen område valgt')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Velg område'));
  expect(await screen.findByRole('radio', { name: 'Hele Lillehammer' })).toBeTruthy();
  expect(screen.queryByText(/Vis flere/)).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Hele Lillehammer' }));
  expect(screen.getByText('Område: Hele Lillehammer')).toBeTruthy();
  await fireEvent.press(screen.getByText('Parkering ved huset'));
  await fireEvent.changeText(screen.getByLabelText('Viktig å vite'), 'Ring på hos Haugen.');
  await fireEvent.press(screen.getByText('Neste: Pris'));
  expect(screen.getByText('Hva er budsjettet?')).toBeTruthy();
});

test('a photo taken in «Bilder» becomes the cover, and can be removed again', async () => {
  // no storage in tests: the upload hands back a link straight away
  jest.spyOn(require('@/lib/uploads'), 'pickAndUpload').mockResolvedValue({ path: 'u/cam.jpg', publicUrl: 'https://x/cam.jpg' });
  await renderWithProviders(<LeggUtWizard />);
  await toDescribe();
  expect(screen.getByText('0 av 6 · valgfritt')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Legg til bilder'));
  await fireEvent.press(screen.getByText('Ta bilde'));
  await fireEvent.press(await screen.findByLabelText('Bilde 1, forside. Endre'));
  expect(screen.getByText('Bilde 1 av 1')).toBeTruthy();
  expect(screen.getByText('Dette er forsiden')).toBeTruthy();
  await fireEvent.press(screen.getByText('Fjern bilde'));
  await waitFor(() => expect(screen.getByText('0 av 6 · valgfritt')).toBeTruthy());
  jest.restoreAllMocks();
});

test('«Forhåndsvis hele siden» shows the post as naboene will read it', async () => {
  const s: WizardState = {
    ...emptyWizard('Lillehammer'),
    cat: 'snomaking',
    title: 'Måke oppkjørselen',
    desc: 'Ca. 30 meter, snøfres i garasjen.',
    area: 'Søre Ål',
    whenUnset: false,
    priceUnset: false,
    amount: '500',
    answers: { qa: 'Oppkjørsel' },
  };
  await wizardDraft.save(s, 6, 'oversikt');
  withParams({ utkast: 'oversikt' });
  await renderWithProviders(<LeggUtWizard />);
  await fireEvent.press(await screen.findByText('Forhåndsvis hele siden'));
  expect(screen.getByText('Forhåndsvisning')).toBeTruthy();
  expect(screen.getByText('Ca. 30 meter, snøfres i garasjen.')).toBeTruthy();
  expect(screen.getAllByText('Oppkjørsel').length).toBeGreaterThan(0);
  expect(screen.getByText('Budsjett')).toBeTruthy();
  await fireEvent.press(screen.getByText('Ser bra ut'));
});

test('Forhåndsvisning publishes and goes straight to Publisert', async () => {
  const s = { ...emptyWizard('Lillehammer'), cat: 'hage' as const, title: 'Klippe plen', desc: DESC, area: 'Nordre Ål', priceMode: 'budget' as const, amount: '400' };
  draftStore.set(buildListing(s, upcomingDays(new Date())));
  await renderWithProviders(<PreviewScreen />);
  await fireEvent.press(screen.getByText('Publiser'));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/legg-ut\/publisert\?id=/)), { timeout: 5000 });
});

// ------------------------------------------------------------
// Drafts are kept without a tap on «Lagre» – the phone can close the app at any time
// ------------------------------------------------------------
describe('Legg ut keeps a draft by itself', () => {
  const draft = () => wizardDraft.load();

  test('what was typed is saved shortly after, and is back when the draft is opened again', async () => {
    const first = await renderWithProviders(<LeggUtWizard />);
    await toDescribe();
    await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Rake løv i hagen');
    await waitFor(async () => expect((await draft())?.state.title).toBe('Rake løv i hagen'), { timeout: 3000 });
    await first.unmount(); // the app was closed – nobody tapped «Lagre»
    withParams({ utkast: (await draft())!.id });
    await renderWithProviders(<LeggUtWizard />);
    expect(await screen.findByDisplayValue('Rake løv i hagen')).toBeTruthy();
  });

  test('just opening Legg ut leaves no draft behind', async () => {
    await renderWithProviders(<LeggUtWizard />);
    await new Promise((r) => setTimeout(r, 1200));
    expect(await draft()).toBeNull();
  });

  test('«Lagre» in the top bar saves the draft at once', async () => {
    await renderWithProviders(<LeggUtWizard />);
    await pickCategory('Hage');
    await fireEvent.press(screen.getByText('Lagre'));
    await waitFor(async () => expect((await draft())?.state.cat).toBe('hage'));
  });

  test('✕ asks first, and «Forkast» throws the draft away for good', async () => {
    await renderWithProviders(<LeggUtWizard />);
    await pickCategory('Hage');
    await waitFor(async () => expect(await draft()).not.toBeNull(), { timeout: 3000 });
    await fireEvent.press(screen.getAllByLabelText('Lukk')[0]);
    expect(await screen.findByText('Lukke uten å publisere?')).toBeTruthy();
    expect(screen.getByText('Lagre utkast')).toBeTruthy();
    await fireEvent.press(screen.getByText('Forkast'));
    await new Promise((r) => setTimeout(r, 1200));
    expect(await draft()).toBeNull();
  });
});

test('after publishing, the app going to the background does not bring the oppdrag back as a draft', async () => {
  const { AppState } = require('react-native');
  const listeners: ((s: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_e: unknown, l: unknown) => {
    listeners.push(l as (s: string) => void);
    return { remove: () => undefined };
  });
  await renderWithProviders(<LeggUtWizard />);
  await pickCategory('Hage');
  await waitFor(async () => expect(await wizardDraft.load()).not.toBeNull(), { timeout: 3000 });
  await wizardDraft.clear((await wizardDraft.load())!.id); // what publishing does
  listeners.forEach((l) => l('background'));
  await new Promise((r) => setTimeout(r, 50));
  expect(await wizardDraft.load()).toBeNull();
  jest.restoreAllMocks();
});

test('every oppdrag is open to all naboer – the old «Kun verifiserte» choice is gone', () => {
  const { extrasFor } = require('@/screens/LeggUt/wizardModel');
  expect(extrasFor({ ...emptyWizard(), who: 'verif' }).offerAudience).toBe('ALL');
});

test('a draft saved at the old step 9 (before several drafts) opens on «Se over»', async () => {
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  await AsyncStorage.setItem('minnabo.leggUt.draft.v3', JSON.stringify({ state: { ...emptyWizard(), cat: 'hage' }, step: 9 }));
  const [old] = await wizardDraft.list();
  expect(await AsyncStorage.getItem('minnabo.leggUt.draft.v3')).toBeNull();
  withParams({ utkast: old.id });
  await renderWithProviders(<LeggUtWizard />);
  expect(await screen.findByLabelText('Steg 6 av 6')).toBeTruthy();
});

test('«Legg ut igjen»: an older oppdrag is filled in, only a new time is needed', async () => {
  withParams({ kopier: 'l-male-gjerdet' });
  await renderWithProviders(<LeggUtWizard />);
  // opens on «Når»: the old date has passed
  expect(await screen.findByLabelText('Steg 3 av 6')).toBeTruthy();
  expect(screen.getByText('Når passer det?')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Tilbake'));
  expect(screen.getByDisplayValue('Male gjerdet')).toBeTruthy();
});

test('no tile, chip or button sits inside another button', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await pickCategory('Hage');
  for (const b of screen.getAllByRole('button')) {
    expect(within(b).queryAllByRole('button').filter((n) => n !== b)).toHaveLength(0);
  }
});

import { screen, fireEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { LeggUtWizard } from '@/screens/LeggUt/LeggUtWizard';
import { PreviewScreen } from '@/screens/LeggUt/PreviewScreen';
import { draftStore } from '@/data/draftStore';
import { buildListing, emptyWizard, upcomingDays } from '@/screens/LeggUt/wizardModel';
import { renderWithProviders } from '../testUtils';

const DAY_LABEL = /^(man|tir|ons|tor|fre|lør|søn) \d+\. /;
const DESC = 'Plenen er ca. 300 m² og løvet skal i sekker.';

beforeEach(() => {
  jest.clearAllMocks();
  draftStore.clear();
});

/** Taps a category on step 1 (or in «Alle kategorier» when it isn't a tile) and waits for step 2. */
async function pickCategory(name: string) {
  const tile = screen.queryByLabelText(name);
  if (tile) await fireEvent.press(tile);
  else {
    await fireEvent.press(screen.getByText(/^Alle \d+ kategorier$/));
    const all = screen.getAllByText(name);
    await fireEvent.press(all[all.length - 1]);
  }
  expect(await screen.findByText('Beskriv oppdraget', {}, { timeout: 3000 })).toBeTruthy();
}

/** Step 1 → 3: Hage, a suggested title and a description. */
async function toWhen() {
  await pickCategory('Hage');
  await fireEvent.press(screen.getByText('Klippe plen og rake løv'));
  await fireEvent.changeText(screen.getByLabelText('Beskrivelse'), DESC);
  await fireEvent.press(screen.getByText('Neste: Når'));
  expect(screen.getByText('Når passer det?')).toBeTruthy();
}

/** Step 4: Nordre Ål in Lillehammer, then on to Pris. */
async function pickArea() {
  expect(screen.getByText('Hvor er jobben?')).toBeTruthy();
  await fireEvent.press((await screen.findAllByRole('radio', { name: 'Nordre Ål' }))[0]);
  await fireEvent.press(screen.getByText('Neste: Pris'));
}

test('Legg ut opens on «Hva skal gjøres?» and the inactive «Neste» says what is missing', async () => {
  await renderWithProviders(<LeggUtWizard />);
  expect(screen.getByText('Hva skal gjøres?')).toBeTruthy();
  expect(screen.getByLabelText('Steg 1 av 6')).toBeTruthy();
  await fireEvent.press(screen.getByText('Velg en kategori'));
  expect(screen.getByText('Velg en kategori.')).toBeTruthy();

  await pickCategory('Hage');
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Plen');
  await fireEvent.press(screen.getByText('Litt lengre tittel'));
  expect(screen.getByText('Tittelen trenger minst 5 tegn.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Klippe plenen');
  await fireEvent.press(screen.getByText('Beskriv litt mer'));
  expect(screen.getByText('Skriv minst 20 tegn.')).toBeTruthy();
});

test('walking all six steps publishes the oppdrag and goes straight to Publisert', async () => {
  const create = jest.spyOn(apiClient, 'createListing');
  await renderWithProviders(<LeggUtWizard />);
  await toWhen();
  await fireEvent.press(screen.getAllByLabelText(DAY_LABEL)[2]);
  await fireEvent.press(screen.getByText('Neste: Hvor'));
  await pickArea();
  // Pris starts on «Budsjett» with the usual amount filled in
  expect(screen.getByText('Hva vil du betale?')).toBeTruthy();
  expect(screen.getByText('Innenfor det vanlige')).toBeTruthy();
  expect(screen.getByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Se over'));
  expect(screen.getByText('Ser alt riktig ut?')).toBeTruthy();
  expect(screen.getByText('Klar til publisering')).toBeTruthy();
  expect(screen.getByText('5 av 5')).toBeTruthy();
  expect(screen.getAllByText('Nordre Ål, Lillehammer').length).toBeGreaterThan(0);

  await fireEvent.press(screen.getByText('Publiser'));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/legg-ut\/publisert\?id=/)), { timeout: 5000 });
  const [l] = create.mock.calls[0];
  expect(l.title).toBe('Klippe plen og rake løv');
  expect(l.category.slug).toBe('hage');
  expect(l.priceMode).toBe('BUDGET');
  expect(l.location).toMatchObject({ municipality: 'Lillehammer', place: 'Nordre Ål' });
  create.mockRestore();
});

test('«Endre» on Se over goes to that step, and «Ferdig» comes straight back', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await toWhen();
  await fireEvent.press(screen.getAllByLabelText(DAY_LABEL)[1]);
  await fireEvent.press(screen.getByText('Neste: Hvor'));
  await pickArea();
  await fireEvent.press(screen.getByText('Se over'));
  await fireEvent.press(screen.getByLabelText('Endre når'));
  expect(screen.getByText('Når passer det?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Ferdig'));
  expect(screen.getByText('Ser alt riktig ut?')).toBeTruthy();
});

test('switching price mode keeps what was typed for each mode', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await toWhen();
  await fireEvent.press(screen.getAllByLabelText(DAY_LABEL)[1]);
  await fireEvent.press(screen.getByText('Neste: Hvor'));
  await pickArea();
  await fireEvent.changeText(screen.getByLabelText('Budsjett i kroner'), '777');
  await fireEvent.press(screen.getByText('Ønsker tilbud'));
  expect(screen.getByText('Naboene foreslår pris')).toBeTruthy();
  await fireEvent.press(screen.getByText('Budsjett'));
  expect(screen.getByDisplayValue('777')).toBeTruthy();
});

test('Forhåndsvisning publishes and goes straight to Publisert', async () => {
  const s = {
    ...emptyWizard('Lillehammer'),
    cat: 'hage' as const,
    title: 'Klippe plen',
    desc: DESC,
    area: 'Nordre Ål',
    priceMode: 'budget' as const,
    amount: '400',
  };
  draftStore.set(buildListing(s, upcomingDays(new Date())));
  await renderWithProviders(<PreviewScreen />);
  expect(screen.getByText('Klar til publisering')).toBeTruthy();
  await fireEvent.press(screen.getByText('Publiser'));
  // No extra "Fortsett" tap – publishing goes straight to Publisert.
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/legg-ut\/publisert\?id=/)), { timeout: 5000 });
});

// ------------------------------------------------------------
// Drafts are kept without a tap on «Lagre» – the app can be closed by the
// phone at any time (a call, low memory), and the oppdrag must still be there.
// ------------------------------------------------------------
describe('Legg ut keeps a draft by itself', () => {
  const { wizardDraft } = require('@/screens/LeggUt/wizardModel');
  const expoRouter = require('expo-router');
  const draft = () => wizardDraft.load();

  beforeEach(() => wizardDraft.clear());

  test('what was typed is saved shortly after, and is back when the draft is opened again', async () => {
    const first = await renderWithProviders(<LeggUtWizard />);
    await pickCategory('Hage');
    await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Rake løv i hagen');
    await waitFor(async () => expect((await draft())?.state.title).toBe('Rake løv i hagen'), { timeout: 3000 });

    await first.unmount(); // the app was closed – nobody tapped «Lagre»
    const id = (await draft()).id;
    jest.spyOn(expoRouter, 'useLocalSearchParams').mockReturnValue({ utkast: id }); // «Fortsett» on Oppdrag
    await renderWithProviders(<LeggUtWizard />);
    expect(await screen.findByDisplayValue('Rake løv i hagen')).toBeTruthy();
    jest.restoreAllMocks();
  });

  test('a new oppdrag keeps the half-written one and offers it on step 1', async () => {
    await wizardDraft.save({ ...emptyWizard('Lillehammer'), cat: 'hage', title: 'Rake løv' }, 3, 'd1');
    await renderWithProviders(<LeggUtWizard />);
    await fireEvent.press(await screen.findByLabelText('Utkast: Rake løv'));
    expect(router.replace).toHaveBeenCalledWith('/legg-ut?utkast=d1');
  });

  test('a new oppdrag next to a draft makes a second draft', async () => {
    await wizardDraft.save({ ...emptyWizard('Lillehammer'), cat: 'hage', title: 'Rake løv' }, 3, 'd1');
    await renderWithProviders(<LeggUtWizard />);
    await screen.findByLabelText('Utkast: Rake løv');
    await pickCategory('Hage');
    await waitFor(async () => expect((await wizardDraft.list()).length).toBe(2), { timeout: 3000 });
  });

  test('just opening Legg ut leaves no draft behind', async () => {
    await renderWithProviders(<LeggUtWizard />);
    await new Promise((r) => setTimeout(r, 1200));
    expect(await draft()).toBeNull();
  });

  test('«Forkast utkastet» throws the draft away for good', async () => {
    await renderWithProviders(<LeggUtWizard />);
    await pickCategory('Hage');
    await waitFor(async () => expect(await draft()).not.toBeNull(), { timeout: 3000 });
    await fireEvent.press(screen.getAllByLabelText('Lukk')[0]); // the X at the top
    expect(await screen.findByText('Lukke uten å publisere?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Forkast utkastet'));
    await new Promise((r) => setTimeout(r, 1200));
    expect(await draft()).toBeNull();
  });
});

test('after publishing, the app going to the background does not bring the oppdrag back as a draft', async () => {
  const { AppState } = require('react-native');
  const { wizardDraft } = require('@/screens/LeggUt/wizardModel');
  const listeners: ((s: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_e: unknown, l: unknown) => {
    listeners.push(l as (s: string) => void);
    return { remove: () => undefined };
  });
  await renderWithProviders(<LeggUtWizard />);
  await pickCategory('Hage');
  await waitFor(async () => expect(await wizardDraft.load()).not.toBeNull(), { timeout: 3000 });
  await wizardDraft.clear((await wizardDraft.load()).id); // what publishing does
  listeners.forEach((l) => l('background'));
  await new Promise((r) => setTimeout(r, 50));
  expect(await wizardDraft.load()).toBeNull();
  jest.restoreAllMocks();
});

test('every oppdrag is open to all naboer – the old «Kun verifiserte» choice is gone', () => {
  const { extrasFor } = require('@/screens/LeggUt/wizardModel');
  // an oppdrag saved earlier with «Kun verifiserte» is opened to all when edited
  expect(extrasFor({ ...emptyWizard(), who: 'verif' }).offerAudience).toBe('ALL');
});

test('a draft saved at the old step 9 (before several drafts) opens on «Se over»', async () => {
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  const { wizardDraft } = require('@/screens/LeggUt/wizardModel');
  const expoRouter = require('expo-router');
  await AsyncStorage.setItem('minnabo.leggUt.draft.v3', JSON.stringify({ state: { ...emptyWizard(), cat: 'hage' }, step: 9 }));
  // the old single draft moves into the list
  const [old] = await wizardDraft.list();
  expect(await AsyncStorage.getItem('minnabo.leggUt.draft.v3')).toBeNull();
  jest.spyOn(expoRouter, 'useLocalSearchParams').mockReturnValue({ utkast: old.id });
  await renderWithProviders(<LeggUtWizard />);
  expect(await screen.findByLabelText('Steg 6 av 6')).toBeTruthy();
  jest.restoreAllMocks();
  await wizardDraft.clear();
});

// ------------------------------------------------------------
// «Det haster» – in the Når step, shown first in the feed until the deadline
// ------------------------------------------------------------
describe('Hasteoppdrag', () => {
  test('«Det haster» lives in Når: choosing «I dag» gives the oppdrag a deadline tonight', async () => {
    const create = jest.spyOn(apiClient, 'createListing');
    await renderWithProviders(<LeggUtWizard />);
    await toWhen();
    await fireEvent.press(screen.getByRole('switch', { name: 'Det haster' }));
    // the day strip and quick choices make way for «Hvor fort?»
    expect(screen.queryByText('I helgen')).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'I dag' }));
    await fireEvent.press(screen.getByText('Neste: Hvor'));
    await pickArea();
    await fireEvent.press(screen.getByText('Se over'));
    expect(screen.getAllByText('Haster · i dag').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByText('Publiser'));
    await waitFor(() => expect(create).toHaveBeenCalled(), { timeout: 5000 });
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    expect(create.mock.calls[0][1]?.urgentUntil).toBe(end.toISOString());
    create.mockRestore();
  });

  test('turning it off again sends no deadline and brings the day choice back', async () => {
    const create = jest.spyOn(apiClient, 'createListing');
    await renderWithProviders(<LeggUtWizard />);
    await toWhen();
    const sw = screen.getByRole('switch', { name: 'Det haster' });
    await fireEvent.press(sw);
    await fireEvent.press(sw);
    expect(screen.getByText('I helgen')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText(DAY_LABEL)[1]);
    await fireEvent.press(screen.getByText('Neste: Hvor'));
    await pickArea();
    await fireEvent.press(screen.getByText('Se over'));
    await fireEvent.press(screen.getByText('Publiser'));
    await waitFor(() => expect(create).toHaveBeenCalled(), { timeout: 5000 });
    expect(create.mock.calls[0][1]?.urgentUntil ?? null).toBeNull();
    create.mockRestore();
  });
});

test('«Neste» with an error scrolls to that field, not just shows it off-screen', async () => {
  const lib = require('@/lib/scrollIntoView');
  const spy = jest.spyOn(lib, 'scrollIntoView');
  await renderWithProviders(<LeggUtWizard />);
  await pickCategory('Hage');
  await fireEvent.press(screen.getByText('Klippe plen og rake løv'));
  // the description is too short
  await fireEvent.press(screen.getByText('Beskriv litt mer'));
  expect(screen.getByText('Skriv minst 20 tegn.')).toBeTruthy();
  await waitFor(() => expect(spy).toHaveBeenCalled());
  const [target, container] = spy.mock.calls[spy.mock.calls.length - 1];
  expect(target).toBeTruthy();
  expect(container).toBeTruthy();
  spy.mockRestore();
});

test('a photo taken in «Bilder» shows in the strip as the cover', async () => {
  // no storage in tests: the upload hands back a link straight away
  jest.spyOn(require('@/lib/uploads'), 'pickAndUpload').mockResolvedValue({ path: 'u/cam.jpg', publicUrl: 'https://x/cam.jpg' });
  await renderWithProviders(<LeggUtWizard />);
  await pickCategory('Hage');
  expect(screen.getByText('Valgfritt')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Legg til bilder'));
  await fireEvent.press(screen.getByText('Ta bilde'));
  expect((await screen.findAllByLabelText('Bilde 1, forside')).length).toBeGreaterThan(0);
  expect(screen.getAllByText('1 av 6').length).toBeGreaterThan(0);
  jest.restoreAllMocks();
});

test('«Legg ut igjen»: an older oppdrag is filled in, only a new date is needed', async () => {
  const expoRouter = jest.requireMock('expo-router');
  const real = expoRouter.useLocalSearchParams;
  expoRouter.useLocalSearchParams = () => ({ kopier: 'l-male-gjerdet' });
  try {
    await renderWithProviders(<LeggUtWizard />);
    // opens on «Når»: the old date has passed
    expect(await screen.findByLabelText('Steg 3 av 6')).toBeTruthy();
    expect(screen.getByText('Når passer det?')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Tilbake'));
    expect(screen.getByDisplayValue('Male gjerdet')).toBeTruthy();
  } finally {
    expoRouter.useLocalSearchParams = real;
  }
});

test('live preview: the card naboene will see fills in from step 1', async () => {
  await renderWithProviders(<LeggUtWizard />);
  expect(screen.getByTestId('live-preview').props.accessibilityLabel).toBe('Forhåndsvisning, tom');
  await pickCategory('Hage');
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Rake løv i hagen');
  expect(screen.getByText('Rake løv i hagen')).toBeTruthy();
  expect(screen.getByTestId('live-preview').props.accessibilityLabel).toMatch(/^Forhåndsvisning: Hage, Rake løv i hagen/);
});

test('the «Tid på dagen» labels shrink to fit their tile instead of running past it (large text, 2026-11-18)', async () => {
  const expoRouter = jest.requireMock('expo-router');
  const real = expoRouter.useLocalSearchParams;
  expoRouter.useLocalSearchParams = () => ({ kopier: 'l-male-gjerdet' });
  try {
    await renderWithProviders(<LeggUtWizard />);
    expect(await screen.findByLabelText('Steg 3 av 6')).toBeTruthy();
    const label = screen.getByText('Ettermiddag');
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.adjustsFontSizeToFit).toBe(true);
  } finally {
    expoRouter.useLocalSearchParams = real;
  }
});

test('category names in the tiles grow only a little with large text, so words are not split («Vinduspus / s», 2026-11-18)', async () => {
  await renderWithProviders(<LeggUtWizard />);
  const tiles = screen.getAllByRole('radio');
  // the first tile is the wide hero; the others are the half-width ones where it matters
  const names = within(tiles[1]).getAllByText(/.+/);
  expect(names.some((n) => n.props.maxFontSizeMultiplier === 1)).toBe(true);
});

test('«Gjentas oppdraget?» wraps instead of running off screen («F.eks. snømåking eller…», 2026-11-18)', async () => {
  const { StyleSheet } = jest.requireActual('react-native');
  const expoRouter = jest.requireMock('expo-router');
  const real = expoRouter.useLocalSearchParams;
  expoRouter.useLocalSearchParams = () => ({ kopier: 'l-male-gjerdet' });
  try {
    await renderWithProviders(<LeggUtWizard />);
    await fireEvent.press(await screen.findByText('Varighet og dato'));
    let row = (await screen.findByText('Gjentas oppdraget?')).parent;
    while (row && StyleSheet.flatten(row.props.style)?.flexDirection !== 'row') row = row.parent;
    expect(StyleSheet.flatten(row?.props.style).flexWrap).toBe('wrap');
  } finally {
    expoRouter.useLocalSearchParams = real;
  }
});

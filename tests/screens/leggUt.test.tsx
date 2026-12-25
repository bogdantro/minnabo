import { screen, fireEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { LeggUtWizard } from '@/screens/LeggUt/LeggUtWizard';
import { PreviewScreen } from '@/screens/LeggUt/PreviewScreen';
import { draftStore } from '@/data/draftStore';
import { buildListing, emptyWizard, upcomingDays } from '@/screens/LeggUt/wizardModel';
import { renderWithProviders } from '../testUtils';

const DAY_LABEL = /^(Man|Tir|Ons|Tor|Fre|Lør|Søn) \d+\. /;

beforeEach(() => {
  jest.clearAllMocks();
  draftStore.clear();
});

test('Legg ut opens straight into step 1 and validates before moving on', async () => {
  await renderWithProviders(<LeggUtWizard />);
  expect(screen.getByText('Hva trenger du hjelp med?')).toBeTruthy();
  expect(screen.getByText('Steg 1 av 8')).toBeTruthy();
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Velg en kategori for å gå videre.')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Hage'));
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Gi oppdraget en tittel')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Plen');
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Tittelen må ha minst 5 tegn.')).toBeTruthy();
});

test('walking all 8 steps ends in Forhåndsvisning with a built oppdrag', async () => {
  await renderWithProviders(<LeggUtWizard />);
  await fireEvent.press(screen.getByLabelText('Hage'));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Klippe plen og rake løv'));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.changeText(screen.getByLabelText('Beskrivelse'), 'Plenen er ca. 300 m² og løvet skal i sekker.');
  await fireEvent.press(screen.getByText('Plen'));
  await fireEvent.press(screen.getByText('Neste'));
  // Område: search the kommune's nabolag and pick one
    await fireEvent.changeText(await screen.findByLabelText('Søk etter område'), 'nordre');
    await fireEvent.press(await screen.findByRole('radio', { name: 'Nordre Ål' }));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getAllByLabelText(DAY_LABEL)[2]);
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Neste')); // Pris: Ønsker tilbud
  await fireEvent.press(screen.getByText('Neste')); // Utstyr
  // no «Hvem kan gi tilbud?» step: everyone logs in with Vipps, so everyone is verified
  expect(screen.getByText('Ser alt riktig ut?')).toBeTruthy();
  expect(screen.getByText('Steg 8 av 8')).toBeTruthy();
  expect(screen.queryByText('Hvem kan gi tilbud?')).toBeNull();
  // nor in the header: step 8 is «Bekreft» (the old step's name was still shown there, 2026-11-19)
  expect(screen.queryByText('Hvem kan gi tilbud')).toBeNull();
  expect(screen.getByText('Bekreft')).toBeTruthy();
  expect(screen.queryByText('Synlighet')).toBeNull();
  expect(screen.getByText('Nordre Ål, Lillehammer (omtrentlig)')).toBeTruthy();

  await fireEvent.press(screen.getByText('Forhåndsvis'));
  expect(router.push).toHaveBeenCalledWith('/legg-ut/forhandsvisning');
  const l = draftStore.get();
  expect(l?.title).toBe('Klippe plen og rake løv');
  expect(l?.category.slug).toBe('hage');
  expect(l?.priceMode).toBe('BY_AGREEMENT');
  expect(l?.location).toMatchObject({ municipality: 'Lillehammer', place: 'Nordre Ål' });
});

test('Forhåndsvisning publishes and goes straight to Publisert', async () => {
  const s = {
    ...emptyWizard('Lillehammer'),
    cat: 'hage' as const,
    title: 'Klippe plen',
    desc: 'Plenen er ca. 300 m² og løvet skal i sekker.',
    area: 'Nordre Ål',
    priceMode: 'budget' as const,
    amount: '400',
  };
  draftStore.set(buildListing(s, upcomingDays(new Date())));
  await renderWithProviders(<PreviewScreen />);
  expect(screen.getByText('Klar til publisering')).toBeTruthy();
  await fireEvent.press(screen.getByText('Detaljsiden'));
  expect(screen.getByText('Åpent oppdrag')).toBeTruthy();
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
    await fireEvent.press(screen.getByLabelText('Hage'));
    await fireEvent.press(screen.getByText('Neste'));
    await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Rake løv i hagen');
    await waitFor(async () => expect((await draft())?.state.title).toBe('Rake løv i hagen'), { timeout: 3000 });

    await first.unmount(); // the app was closed – nobody tapped «Lagre utkast»
    const id = (await draft()).id;
    jest.spyOn(expoRouter, 'useLocalSearchParams').mockReturnValue({ utkast: id }); // «Fortsett» on Oppdrag
    await renderWithProviders(<LeggUtWizard />);
    expect(await screen.findByDisplayValue('Rake løv i hagen')).toBeTruthy();
    jest.restoreAllMocks();
  });

  test('a new oppdrag keeps the half-written one and offers it on step 1', async () => {
    await wizardDraft.save({ ...emptyWizard('Lillehammer'), cat: 'hage', title: 'Rake løv' }, 3, 'd1');
    await renderWithProviders(<LeggUtWizard />);
    expect(await screen.findByText('Fortsett på et utkast')).toBeTruthy();
    expect(screen.getByText('Hva trenger du hjelp med?')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Hage'));
    await waitFor(async () => expect((await wizardDraft.list()).length).toBe(2), { timeout: 3000 });
  });

  test('just opening Legg ut leaves no draft behind', async () => {
    await renderWithProviders(<LeggUtWizard />);
    await new Promise((r) => setTimeout(r, 1200));
    expect(await draft()).toBeNull();
  });

  test('«Forkast» throws the draft away for good', async () => {
    await renderWithProviders(<LeggUtWizard />);
    await fireEvent.press(screen.getByLabelText('Hage'));
    await waitFor(async () => expect(await draft()).not.toBeNull(), { timeout: 3000 });
    await fireEvent.press(screen.getAllByLabelText('Lukk')[0]); // the X at the top
    await fireEvent.press(await screen.findByText('Forkast utkastet'));
    await new Promise((r) => setTimeout(r, 1200));
    expect(await draft()).toBeNull();
  });
});

test('after publishing, the app going to the background does not bring the oppdrag back as a draft', async () => {
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  const { AppState } = require('react-native');
  const { wizardDraft } = require('@/screens/LeggUt/wizardModel');
  const listeners: ((s: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_e: unknown, l: unknown) => {
    listeners.push(l as (s: string) => void);
    return { remove: () => undefined };
  });
  await renderWithProviders(<LeggUtWizard />);
  await fireEvent.press(screen.getByLabelText('Hage'));
  await waitFor(async () => expect(await wizardDraft.load()).not.toBeNull(), { timeout: 3000 });
  await wizardDraft.clear((await wizardDraft.load()).id); // what Forhåndsvisning does when the oppdrag is published
  listeners.forEach((l) => l('background'));
  await new Promise((r) => setTimeout(r, 50));
  expect(await wizardDraft.load()).toBeNull();
});

test('every oppdrag is open to all naboer – the old «Kun verifiserte» choice is gone', () => {
  const { extrasFor } = require('@/screens/LeggUt/wizardModel');
  // an oppdrag saved earlier with «Kun verifiserte» is opened to all when edited
  expect(extrasFor({ ...emptyWizard(), who: 'verif' }).offerAudience).toBe('ALL');
});

test('a draft saved at the old step 9 (before several drafts) opens on the summary', async () => {
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  const { wizardDraft } = require('@/screens/LeggUt/wizardModel');
  const expoRouter = require('expo-router');
  await AsyncStorage.setItem('minnabo.leggUt.draft.v3', JSON.stringify({ state: { ...emptyWizard(), cat: 'hage' }, step: 9 }));
  // the old single draft moves into the list
  const [old] = await wizardDraft.list();
  expect(await AsyncStorage.getItem('minnabo.leggUt.draft.v3')).toBeNull();
  jest.spyOn(expoRouter, 'useLocalSearchParams').mockReturnValue({ utkast: old.id });
  await renderWithProviders(<LeggUtWizard />);
  expect(await screen.findByText('Steg 8 av 8')).toBeTruthy();
  jest.restoreAllMocks();
  await wizardDraft.clear();
});

// ------------------------------------------------------------
// «Det haster» – in the Når step, shown first in the feed until the deadline
// ------------------------------------------------------------
describe('Hasteoppdrag', () => {
  const toNaar = async () => {
    await fireEvent.press(screen.getByLabelText('Hage'));
    await fireEvent.press(screen.getByText('Neste'));
    await fireEvent.press(screen.getByText('Klippe plen og rake løv'));
    await fireEvent.press(screen.getByText('Neste'));
    await fireEvent.changeText(screen.getByLabelText('Beskrivelse'), 'Plenen er ca. 300 m² og løvet skal i sekker.');
    await fireEvent.press(screen.getByText('Plen'));
    await fireEvent.press(screen.getByText('Neste'));
    // Område: search the kommune's nabolag and pick one
    await fireEvent.changeText(await screen.findByLabelText('Søk etter område'), 'nordre');
    await fireEvent.press(await screen.findByRole('radio', { name: 'Nordre Ål' }));
    await fireEvent.press(screen.getByText('Neste'));
  };

  test('«Det haster» lives in Når: choosing «I dag» sets the date and the oppdrag gets a deadline', async () => {
    await renderWithProviders(<LeggUtWizard />);
    await toNaar();
    expect(screen.getByText('Når passer det?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('switch', { name: 'Det haster' }));
    expect(screen.getByText('Hvor fort må det gjøres?')).toBeTruthy();
    // the date strip is replaced by the haste choice – no day to pick
    expect(screen.queryByText('Fast dato')).toBeNull();
    await fireEvent.press(screen.getByText('I dag'));
    await fireEvent.press(screen.getByText('Neste'));
    await fireEvent.press(screen.getByText('Neste')); // Pris
    await fireEvent.press(screen.getByText('Neste')); // Utstyr
    expect(screen.getByText(/^Haster · Innen /)).toBeTruthy();
    await fireEvent.press(screen.getByText('Forhåndsvis'));
    const l = draftStore.get();
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    expect(l?.urgentUntil).toBe(end.toISOString());
    expect(draftStore.meta().extras?.urgentUntil).toBe(end.toISOString());
  });

  test('turning it off again sends no deadline and brings the date choice back', async () => {
    await renderWithProviders(<LeggUtWizard />);
    await toNaar();
    const sw = screen.getByRole('switch', { name: 'Det haster' });
    await fireEvent.press(sw);
    await fireEvent.press(sw);
    expect(screen.getByText('Fast dato')).toBeTruthy();
    await fireEvent.press(screen.getByText('Neste'));
    await fireEvent.press(screen.getByText('Neste'));
    await fireEvent.press(screen.getByText('Neste'));
    await fireEvent.press(screen.getByText('Forhåndsvis'));
    expect(draftStore.get()?.urgentUntil).toBeUndefined();
  });
});

test('«Neste» with an error scrolls to that field, not just shows it off-screen', async () => {
  const lib = require('@/lib/scrollIntoView');
  const spy = jest.spyOn(lib, 'scrollIntoView');
  await renderWithProviders(<LeggUtWizard />);
  await fireEvent.press(screen.getByLabelText('Hage'));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Klippe plen og rake løv'));
  await fireEvent.press(screen.getByText('Neste'));
  // step 3: the description is too short
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Beskriv oppdraget med minst 20 tegn.')).toBeTruthy();
  await waitFor(() => expect(spy).toHaveBeenCalled());
  // the marker it measured is the one right above the description field
  const [target, container] = spy.mock.calls[spy.mock.calls.length - 1];
  expect(target).toBeTruthy();
  expect(container).toBeTruthy();
  spy.mockRestore();
});

test('photo first: a picture taken on step 1 is already there on step 3', async () => {
  // no storage in tests: the upload hands back a link straight away
  jest.spyOn(require('@/lib/uploads'), 'pickAndUpload').mockResolvedValue({ path: 'u/cam.jpg', publicUrl: 'https://x/cam.jpg' });
  await renderWithProviders(<LeggUtWizard />);
  expect(screen.getByText('Ta et bilde av jobben')).toBeTruthy();
  await fireEvent.press(screen.getByText('Ta bilde'));
  expect(await screen.findByText('1 bilde lagt til')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Hage'));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Klippe plen og rake løv'));
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('1/6 · valgfritt')).toBeTruthy();
});

test('«Legg ut igjen»: an older oppdrag is filled in, only a new date is needed', async () => {
  const expoRouter = jest.requireMock('expo-router');
  const real = expoRouter.useLocalSearchParams;
  expoRouter.useLocalSearchParams = () => ({ kopier: 'l-male-gjerdet' });
  try {
    await renderWithProviders(<LeggUtWizard />);
    // opens on «Når»: the old date has passed
    expect(await screen.findByText('Steg 5 av 8')).toBeTruthy();
    expect(screen.getByText('Når passer det?')).toBeTruthy();
    // the rest is there already
    await fireEvent.press(screen.getAllByLabelText('Forrige steg')[0]);
    await fireEvent.press(screen.getAllByLabelText('Forrige steg')[0]);
    await fireEvent.press(screen.getAllByLabelText('Forrige steg')[0]);
    expect(screen.getByDisplayValue('Male gjerdet')).toBeTruthy();
  } finally {
    expoRouter.useLocalSearchParams = real;
  }
});

test('live preview: the card naboene will see follows every step', async () => {
  await renderWithProviders(<LeggUtWizard />);
  expect(screen.queryByTestId('live-preview')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Hage'));
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Tittelen kommer her')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Tittel'), 'Rake løv i hagen');
  expect(screen.getAllByText('Rake løv i hagen').length).toBeGreaterThan(0);
  expect(screen.queryByText('Tittelen kommer her')).toBeNull();
});

test('the live preview lets «Trenger hjelp» drop under the eyebrow instead of past the card edge (large text, 2026-11-18)', async () => {
  const { StyleSheet } = jest.requireActual('react-native');
  const { MiniPreview } = jest.requireActual('@/screens/LeggUt/MiniPreview');
  const listing = { title: 'Male gjerdet', category: { slug: 'hage' }, images: [], location: { municipality: 'Lillehammer' }, task: {} };
  await renderWithProviders(<MiniPreview listing={listing as never} />);
  let row = screen.getByText('Slik ser naboene det').parent;
  while (row && StyleSheet.flatten(row.props.style)?.flexDirection !== 'row') row = row.parent;
  expect(StyleSheet.flatten(row?.props.style).flexWrap).toBe('wrap');
});

test('the «Tid på dagen» labels shrink to fit their tile instead of running past it (large text, 2026-11-18)', async () => {
  const expoRouter = jest.requireMock('expo-router');
  const real = expoRouter.useLocalSearchParams;
  expoRouter.useLocalSearchParams = () => ({ kopier: 'l-male-gjerdet' });
  try {
    await renderWithProviders(<LeggUtWizard />);
    expect(await screen.findByText('Steg 5 av 8')).toBeTruthy();
    const label = screen.getByText('Ettermiddag');
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.adjustsFontSizeToFit).toBe(true);
  } finally {
    expoRouter.useLocalSearchParams = real;
  }
});

test('category names in the tiles grow only a little with large text, so words are not split («Vinduspus / s», 2026-11-18)', async () => {
  await renderWithProviders(<LeggUtWizard />);
  const label = screen.getByText('Vinduspuss');
  expect(label.props.maxFontSizeMultiplier).toBe(1); // 1.1 still split «Arrangements- / hjelp» on a 360 dp phone
});

test('a heading and its hint wrap instead of the hint running off screen («F.eks. snømåking eller…», 2026-11-18)', async () => {
  const { StyleSheet } = jest.requireActual('react-native');
  const expoRouter = jest.requireMock('expo-router');
  const real = expoRouter.useLocalSearchParams;
  expoRouter.useLocalSearchParams = () => ({ kopier: 'l-male-gjerdet' });
  try {
    await renderWithProviders(<LeggUtWizard />);
    let row = (await screen.findByText('Gjentas oppdraget?')).parent;
    while (row && StyleSheet.flatten(row.props.style)?.flexDirection !== 'row') row = row.parent;
    expect(StyleSheet.flatten(row?.props.style).flexWrap).toBe('wrap');
  } finally {
    expoRouter.useLocalSearchParams = real;
  }
});

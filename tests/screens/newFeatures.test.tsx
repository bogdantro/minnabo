import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ListingQuestions } from '@/components/ListingQuestions';
import { HelperSlotsCard, NoOffersTips } from '@/components/ListingOwnerCards';
import { ProfileThanks, ThankCardSheet } from '@/components/ThankCards';
import { HelpScreen } from '@/screens/HelpScreen';
import { AgreedSumScreen } from '@/screens/AgreedSumScreen';
import { YearRecapScreen } from '@/screens/YearRecapScreen';
import { UpdateScreen, needsAppUpdate } from '@/components/AppGates';
import { isOlderVersion } from '@/domain/appVersion';
import { isNewHelper } from '@/domain/newHelper';
import { fitMap, mapClusters, MAX_ZOOM, mergeNearby, project } from '@/domain/mapClusters';
import { kommuneCentre } from '@/data/kommuner';
import type { Listing } from '@/domain/types';
import { extras } from '@mocks/mockClient';
import { profileRepository } from '@mocks/data/profileRepository';
import { renderWithProviders } from '../testUtils';

const HOUR = 60 * 60 * 1000;
const listing = (over: Partial<Listing> = {}) =>
  ({
    id: 'l-test',
    type: 'TASK_REQUEST',
    title: 'Klippe plenen',
    category: { id: 'c', slug: 'hage', label: 'Hage', icon: 'leaf' },
    priceMode: 'BY_AGREEMENT',
    location: { municipality: 'Lillehammer', place: 'Nordre Ål' },
    images: [],
    owner: { id: 'u-owner', displayName: 'Kari Holm', initials: 'KH', memberSince: '2026', location: { municipality: 'Lillehammer', place: '' }, verifications: [], isBusiness: false },
    createdAt: new Date(Date.now() - 72 * HOUR).toISOString(),
    status: 'PUBLISHED',
    ...over,
  }) as Listing;

beforeEach(() => extras.reset());

describe('Spørsmål fra naboer', () => {
  const props = { meId: 'me', isOwner: false, youth: false };
  const ago = () => new Date(Date.now() - 2 * 24 * HOUR).toISOString();

  test('before the first question the page says so and offers «Still et spørsmål»', async () => {
    await renderWithProviders(<ListingQuestions listing={listing()} {...props} />);
    expect(await screen.findByText('Spørsmål fra naboer')).toBeTruthy();
    expect(screen.getByText('Ingen spørsmål ennå.')).toBeTruthy();
    expect(screen.getByText('Still et spørsmål')).toBeTruthy();
  });

  test('the page previews an answered question beside its answer, and counts them all', async () => {
    extras.questions = [
      { id: 'q1', listingId: 'l-test', authorId: 'u1', body: 'Har du rake?', createdAt: ago() },
      { id: 'q2', listingId: 'l-test', authorId: 'u2', body: 'Kan du komme før kl. 7?', answer: 'Ja, fra kl. 06:30.', answeredAt: ago(), createdAt: ago() },
    ];
    await renderWithProviders(<ListingQuestions listing={listing()} {...props} />);
    expect(await screen.findByText('Kan du komme før kl. 7?')).toBeTruthy();
    expect(screen.getByText('Ja, fra kl. 06:30.')).toBeTruthy();
    expect(screen.getByText(/^Svar fra Kari · /)).toBeTruthy();
    expect(screen.getByText('2 spørsmål')).toBeTruthy();
  });

  test('a neighbour asks from the field at the bottom of the sheet: the key says «Send» and it publishes at once', async () => {
    await renderWithProviders(<ListingQuestions listing={listing()} {...props} meId={profileRepository.currentUserId} />);
    await fireEvent.press(await screen.findByText('Still et spørsmål'));
    expect(screen.getByText('Spørsmål og svar er synlige for alle. Personlige ting tar dere i meldinger.')).toBeTruthy();
    const field = screen.getByPlaceholderText('Spør Kari om noe …');
    expect(field.props.returnKeyType).toBe('send');
    await fireEvent.changeText(field, 'Har du med eget utstyr?');
    await fireEvent(field, 'submitEditing');
    await waitFor(() => expect(extras.questions).toHaveLength(1));
    expect((await screen.findAllByText('Har du med eget utstyr?')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Du spurte nå · Kari får varsel').length).toBeGreaterThan(0);
  });

  test('«Send» stays off under three characters, so an empty question is never published', async () => {
    await renderWithProviders(<ListingQuestions listing={listing()} {...props} />);
    await fireEvent.press(await screen.findByText('Still et spørsmål'));
    await fireEvent.changeText(screen.getByPlaceholderText('Spør Kari om noe …'), 'Hi');
    await fireEvent.press(screen.getByTestId('question-send'));
    expect(extras.questions).toHaveLength(0);
  });

  test('a youth account reads but is not offered to ask', async () => {
    extras.questions = [{ id: 'q1', listingId: 'l-test', authorId: 'u1', body: 'Har du rake?', answer: 'Ja.', createdAt: new Date().toISOString() }];
    await renderWithProviders(<ListingQuestions listing={listing()} {...props} youth />);
    await fireEvent.press(await screen.findByTestId('questions-row'));
    expect((await screen.findAllByText('Har du rake?')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Still et spørsmål')).toBeNull();
    expect(screen.queryByPlaceholderText('Spør Kari om noe …')).toBeNull();
  });

  test('the owner answers from the same sheet', async () => {
    extras.questions = [{ id: 'q1', listingId: 'l-test', authorId: 'u1', body: 'Har du rake?', createdAt: new Date().toISOString() }];
    await renderWithProviders(<ListingQuestions listing={listing()} meId="u-owner" isOwner youth={false} />);
    await fireEvent.press(await screen.findByTestId('questions-row'));
    await fireEvent.press(await screen.findByText('Svar'));
    await fireEvent.changeText(screen.getByPlaceholderText('Skriv svaret ditt'), 'Ja, den står i garasjen.');
    await fireEvent.press(screen.getByText('Publiser svar'));
    expect((await screen.findAllByText('Ja, den står i garasjen.')).length).toBeGreaterThan(0);
  });

  test('the owner is never offered to ask on their own post', async () => {
    await renderWithProviders(<ListingQuestions listing={listing()} meId="u-owner" isOwner youth={false} />);
    expect(await screen.findByText('Ingen spørsmål ennå.')).toBeTruthy();
    expect(screen.queryByText('Still et spørsmål')).toBeNull();
  });
});

describe('cards for the owner', () => {
  test('the tips show after 48 hours without a tilbud', async () => {
    await renderWithProviders(<NoOffersTips listing={listing()} offers={0} force={false} />);
    expect(screen.getByText('Ingen tilbud ennå')).toBeTruthy();
  });

  test('no tips on a new oppdrag or when there are tilbud', async () => {
    await renderWithProviders(<NoOffersTips listing={listing({ createdAt: new Date().toISOString() })} offers={0} force={false} />);
    expect(screen.queryByText('Ingen tilbud ennå')).toBeNull();
  });

  test('a photo tip only when there is no photo', async () => {
    await renderWithProviders(<NoOffersTips listing={listing({ images: [{ id: 'i', url: 'x' }] })} offers={0} force />);
    expect(screen.queryByText('Legg til et bilde. Da ser naboene hva jobben er.')).toBeNull();
  });

  test('two helpers: the owner sees how far it has come', async () => {
    extras.slots['l-test'] = { needed: 2, taken: 1 };
    await renderWithProviders(<HelperSlotsCard listing={listing({ helpersNeeded: 2 })} isOwner />);
    expect(await screen.findByText('1 av 2 hjelpere avtalt')).toBeTruthy();
    expect(screen.getByText('Jeg trenger ikke flere')).toBeTruthy();
  });

  test('other people only see how many are still needed, never who', async () => {
    extras.slots['l-test'] = { needed: 2, taken: 1 };
    await renderWithProviders(<HelperSlotsCard listing={listing({ helpersNeeded: 2 })} isOwner={false} />);
    expect(await screen.findByText('Trenger 1 hjelper til')).toBeTruthy();
  });

  test('one helper shows nothing', async () => {
    await renderWithProviders(<HelperSlotsCard listing={listing()} isOwner />);
    expect(screen.queryByText(/hjelpere avtalt/)).toBeNull();
  });
});

describe('takkekort', () => {
  test('«Reddet dagen» is picked first, another card can be chosen, and the preview is signed', async () => {
    extras.thankTo = 'u-helper';
    const onSent = jest.fn();
    await renderWithProviders(
      <ThankCardSheet visible onClose={() => undefined} proposalId="p1" toProfileId="u-helper" first="Jonas" fromFirst="Mari" onSent={onSent} />,
    );
    expect(screen.getByText('Send takkekort')).toBeTruthy();
    expect(screen.getByText('Vises på profilen til Jonas. Betyr mye for en nabo.')).toBeTruthy();
    expect(screen.getByText('Takk fra Mari for hjelpen')).toBeTruthy();
    // «Reddet dagen» is chosen from the start: on the chip and on the preview
    expect(screen.getAllByText('Reddet dagen')).toHaveLength(2);
    await fireEvent.press(screen.getByText('Kom presis'));
    expect(screen.getAllByText('Kom presis')).toHaveLength(2);
    await fireEvent.press(screen.getByText('Send kortet'));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(extras.thanks[0]).toMatchObject({ card: 'PRECISE' });
  });

  test('the profile shows nothing until there is a card', async () => {
    await renderWithProviders(<ProfileThanks profileId="u-helper" />);
    await waitFor(() => expect(screen.queryByText(/Takk fra naboer/)).toBeNull());
  });
});

describe('Hjelp', () => {
  test('the search finds an answer, hides «Søkeresultat» with no hits and says what was searched for', async () => {
    await renderWithProviders(<HelpScreen />);
    expect(screen.getAllByRole('header')).toHaveLength(1);
    // «Vanlige spørsmål» first; a topic tile filters
    expect(screen.getByText('VANLIGE SPØRSMÅL')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Konto og data, 3 spørsmål'));
    expect(screen.getByText('Jeg har mistet telefonen. Hva gjør jeg?')).toBeTruthy();

    await fireEvent.changeText(screen.getByPlaceholderText('Søk i hjelp'), 'adressen');
    expect(await screen.findByText('Hva ser andre av adressen min?')).toBeTruthy();
    expect(screen.getByText('SØKERESULTAT')).toBeTruthy();
    expect(screen.queryByText('Koster det noe å bruke MinNabo?')).toBeNull();
    await fireEvent.press(screen.getByText('Hva ser andre av adressen min?'));
    expect(screen.getByText(/Bare et omtrentlig område/)).toBeTruthy();

    await fireEvent.changeText(screen.getByPlaceholderText('Søk i hjelp'), 'xyzzy');
    expect(await screen.findByText('Ingen treff på «xyzzy»')).toBeTruthy();
    expect(screen.queryByText('SØKERESULTAT')).toBeNull();
    expect(screen.getByText('Kontakt oss')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Tøm søket'));
    expect(screen.queryByText('Ingen treff på «xyzzy»')).toBeNull();
  });
});

describe('my numbers', () => {
  test('«Avtalt sum» shows what is left to the limit, per person, with plurals and the payment note', async () => {
    extras.agreedSum = {
      year: 2026,
      totalMinor: 150000,
      jobs: 2,
      people: [{ name: 'Kari', minor: 150000, jobs: 2, items: [{ title: 'Måke innkjørsel', count: 2, minor: 150000 }] }],
    };
    await renderWithProviders(<AgreedSumScreen year={2026} />);
    expect(await screen.findByText('Kari')).toBeTruthy();
    expect(screen.getAllByRole('header')).toHaveLength(1);
    expect(screen.getByText('Avtalt på fullførte jobber i 2026')).toBeTruthy();
    expect(screen.getByText('2 fullførte jobber · 1 oppdragsgiver')).toBeTruthy();
    expect(screen.getByText(/^4.500 kr til 6 000 kr$/)).toBeTruthy();
    expect(screen.getByText(/^Bare for din oversikt\. Pris og betaling avtales direkte mellom dere\. MinNabo håndterer ikke betaling\.$/)).toBeTruthy();
    // the jobs open under the person
    await fireEvent.press(screen.getByLabelText(/^Kari, /));
    expect(screen.getByText('Måke innkjørsel, 2 ganger')).toBeTruthy();
    // «Om tallene» is an information sheet: it keeps its ✕
    await fireEvent.press(screen.getByLabelText('Om tallene'));
    expect(await screen.findByText('Du skriver inn summen selv')).toBeTruthy();
    expect(screen.getByText('Bare du ser dette')).toBeTruthy();
    expect(screen.getByText('Sjekk reglene hos Skatteetaten')).toBeTruthy();
    expect(screen.getAllByLabelText('Lukk').length).toBeGreaterThan(0);
  });

  test('one job and one oppdragsgiver are singular, and last year can be picked', async () => {
    extras.agreedSum = { year: 2026, totalMinor: 60000, jobs: 1, people: [{ name: 'Per', minor: 60000, jobs: 1 }] };
    await renderWithProviders(<AgreedSumScreen year={2026} />);
    expect(await screen.findByText('1 fullført jobb · 1 oppdragsgiver')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: '2025' }));
    expect(await screen.findByText('Avtalt på fullførte jobber i 2025')).toBeTruthy();
    expect(screen.getByText('Ingen fullførte jobber ennå')).toBeTruthy();
  });

  test('over the limit says so', async () => {
    extras.agreedSum = { year: 2026, totalMinor: 700000, jobs: 5, people: [{ name: 'Kari', minor: 700000, jobs: 5 }] };
    await renderWithProviders(<AgreedSumScreen year={2026} />);
    expect(await screen.findByText('Over 6 000 kr i år')).toBeTruthy();
  });

  test('«Avtalt sum» with no finished jobs shows an empty state, not a list of zeros', async () => {
    await renderWithProviders(<AgreedSumScreen year={2026} />);
    expect(await screen.findByText('Ingen fullførte jobber ennå')).toBeTruthy();
    expect(screen.getByText('Finn en småjobb')).toBeTruthy();
  });

  test('an empty year invites you to start, instead of showing zeros', async () => {
    await renderWithProviders(<YearRecapScreen year={2026} />);
    expect(await screen.findByText('Året ditt kommer')).toBeTruthy();
    expect(screen.getByText('Finn et oppdrag')).toBeTruthy();
  });

  test('a year with jobs plays the numbers page by page and ends on «Takk for 2026»', async () => {
    extras.recap = { year: 2026, helped: 12, gotHelp: 3, neighbours: 9, thanks: 4, topCategory: 'hage', topCategoryJobs: 5 };
    await renderWithProviders(<YearRecapScreen year={2026} />);
    expect(await screen.findByText('2026')).toBeTruthy();
    // «Året ditt» in the brand row is the screen's one header
    expect(screen.getAllByRole('header')).toHaveLength(1);
    expect(screen.getByRole('header').props.children).toBe('Året ditt');
    expect(screen.getByText('2026').props.maxFontSizeMultiplier).toBe(1.2);
    expect(screen.getByText('Side 1 av 7')).toBeTruthy();
    expect(screen.getByText('Trykk til høyre for neste')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Neste'));
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('jobber du gjorde for naboer')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Forrige'));
    expect(screen.getByText('Side 1 av 7')).toBeTruthy();
    for (let n = 0; n < 4; n++) await fireEvent.press(screen.getByLabelText('Neste'));
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByText(/^av jobbene var /)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Neste'));
    expect(screen.getByText('takkekort fra naboer')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Neste'));
    expect(screen.getByText(/^Takk for 2026/)).toBeTruthy();
    expect(screen.getByText('Nye naboer')).toBeTruthy();
    expect(screen.getByText('Del kortet')).toBeTruthy();
    await fireEvent.press(screen.getByText('Spill av igjen'));
    expect(screen.getByText('Side 1 av 7')).toBeTruthy();
  });

  test('pause holds the page and play goes on', async () => {
    extras.recap = { year: 2026, helped: 2, gotHelp: 0, neighbours: 1, thanks: 0 };
    await renderWithProviders(<YearRecapScreen year={2026} />);
    await fireEvent.press(await screen.findByLabelText('Pause'));
    expect(screen.getByLabelText('Spill av')).toBeTruthy();
  });

  test('a year with no takkekort and no top category skips those pages', async () => {
    extras.recap = { year: 2026, helped: 2, gotHelp: 0, neighbours: 1, thanks: 0 };
    await renderWithProviders(<YearRecapScreen year={2026} />);
    expect(await screen.findByText('Side 1 av 5')).toBeTruthy();
  });
});

describe('small rules', () => {
  test('versions compare as numbers: 1.10 is newer than 1.9', () => {
    expect(isOlderVersion('1.9.0', '1.10.0')).toBe(true);
    expect(isOlderVersion('1.10.0', '1.9.0')).toBe(false);
    expect(isOlderVersion('1.2.0', '1.2.0')).toBe(false);
    expect(isOlderVersion('1.2', '1.2.1')).toBe(true);
  });

  test('a typo in the minimum version stops nobody', () => {
    expect(needsAppUpdate('banan')).toBe(false);
    expect(needsAppUpdate('0.0.0')).toBe(false);
  });

  test('«Oppdater appen» says what to do', async () => {
    await renderWithProviders(<UpdateScreen />);
    expect(screen.getAllByText('Oppdater appen').length).toBeGreaterThan(0);
  });

  test('«Ny på MinNabo» is for the new, not for someone with a job behind them', () => {
    const now = new Date('2026-11-06');
    const fresh = { memberSinceDate: '2026-10-20', completedTasks: 0 };
    expect(isNewHelper(fresh, now)).toBe(true);
    expect(isNewHelper({ ...fresh, completedTasks: 1 }, now)).toBe(false);
    expect(isNewHelper({ ...fresh, memberSinceDate: '2026-01-01' }, now)).toBe(false);
  });

  test('the map groups by place and never uses more than the kommune centre', () => {
    const a = listing({ id: 'a' });
    const b = listing({ id: 'b' });
    const c = listing({ id: 'c', location: { municipality: 'Øyer', place: 'Tretten' } });
    const clusters = mapClusters([a, b, c]);
    expect(clusters).toHaveLength(2);
    expect(clusters.find((x) => x.place === 'Nordre Ål')?.listings).toHaveLength(2);
    // the first place sits on the kommune's centre, the next ones spread around it: never a real spot
    const lillehammer = clusters.find((x) => x.place === 'Nordre Ål')!;
    expect(lillehammer.lat).toBeCloseTo(kommuneCentre('Lillehammer')![0]);
    expect(lillehammer.lon).toBeCloseTo(kommuneCentre('Lillehammer')![1]);
  });

  test('the first view shows every circle, and the map can never zoom closer than a town', () => {
    const clusters = mapClusters([listing({ id: 'a' }), listing({ id: 'c', location: { municipality: 'Øyer', place: 'Tretten' } })]);
    const fit = fitMap(clusters, 390, 500);
    expect(fit.zoom).toBeLessThanOrEqual(MAX_ZOOM);
    const a = project(clusters[0].lat, clusters[0].lon, fit.zoom);
    const b = project(clusters[1].lat, clusters[1].lon, fit.zoom);
    expect(Math.abs(a.x - b.x)).toBeLessThan(390);
    expect(Math.abs(a.y - b.y)).toBeLessThan(500);
    expect(MAX_ZOOM).toBeLessThanOrEqual(12);
  });

  test('circles that would overlap become one, and keep all their posts', () => {
    const clusters = mapClusters([listing({ id: 'a' }), listing({ id: 'c', location: { municipality: 'Øyer', place: 'Tretten' } })]);
    const merged = mergeNearby(clusters, 5, 60);
    expect(merged).toHaveLength(1);
    expect(merged[0].listings).toHaveLength(2);
  });

  test('a post in a kommune the map does not know is left out, not misplaced', () => {
    expect(mapClusters([listing({ location: { municipality: 'Ukjent', place: 'Et sted' } })])).toEqual([]);
  });
});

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
  const open = async () => fireEvent.press(await screen.findByTestId('questions-row'));

  test('the row counts the questions: «Ingen ennå» before the first', async () => {
    await renderWithProviders(<ListingQuestions listing={listing()} meId="me" isOwner={false} youth={false} onContact={jest.fn()} />);
    expect(await screen.findByText('Spørsmål fra naboer')).toBeTruthy();
    expect(screen.getByText('Ingen ennå')).toBeTruthy();
  });

  test('a neighbour can ask, and the question shows for everyone', async () => {
    await renderWithProviders(<ListingQuestions listing={listing()} meId="me" isOwner={false} youth={false} onContact={jest.fn()} />);
    await open();
    expect(screen.getByText('Ingen spørsmål ennå.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Still et spørsmål'));
    await fireEvent.press(await screen.findByText('Still et offentlig spørsmål'));
    await fireEvent.changeText(screen.getByPlaceholderText('F.eks. Strør du også trappa?'), 'Har du med eget utstyr?');
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByText('Send spørsmålet'));
    expect(await screen.findByText('Har du med eget utstyr?')).toBeTruthy();
    expect(screen.getByText('Venter på svar')).toBeTruthy();
    expect(await screen.findByText('1 spørsmål')).toBeTruthy();
  });

  test('a question is not sent until the person has ticked that it is public', async () => {
    await renderWithProviders(<ListingQuestions listing={listing()} meId="me" isOwner={false} youth={false} onContact={jest.fn()} />);
    await open();
    await fireEvent.press(screen.getByText('Still et spørsmål'));
    await fireEvent.press(await screen.findByText('Still et offentlig spørsmål'));
    await fireEvent.changeText(screen.getByPlaceholderText('F.eks. Strør du også trappa?'), 'Hei, kan du komme på lørdag?');
    await fireEvent.press(screen.getByText('Send spørsmålet'));
    expect(await screen.findByText('Kryss av for å gå videre.')).toBeTruthy();
    expect(extras.questions).toHaveLength(0);
  });

  test('the first step offers the private chat, and that opens it instead of a question', async () => {
    const contact = jest.fn();
    await renderWithProviders(<ListingQuestions listing={listing()} meId="me" isOwner={false} youth={false} onContact={contact} />);
    await open();
    await fireEvent.press(screen.getByText('Still et spørsmål'));
    expect(await screen.findByText('Spørsmål her kan alle lese. Jobben avtaler dere privat.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Kontakt Kari'));
    expect(contact).toHaveBeenCalled();
  });

  test('a youth account reads but is not offered to ask', async () => {
    extras.questions = [{ id: 'q1', listingId: 'l-test', authorId: 'u1', body: 'Har du rake?', answer: 'Ja.', createdAt: new Date().toISOString() }];
    await renderWithProviders(<ListingQuestions listing={listing()} meId="me" isOwner={false} youth onContact={jest.fn()} />);
    await open();
    expect(await screen.findByText('Har du rake?')).toBeTruthy();
    expect(screen.queryByText('Still et spørsmål')).toBeNull();
  });

  test('the owner answers from the same list', async () => {
    extras.questions = [{ id: 'q1', listingId: 'l-test', authorId: 'u1', body: 'Har du rake?', createdAt: new Date().toISOString() }];
    await renderWithProviders(<ListingQuestions listing={listing()} meId="u-owner" isOwner youth={false} onContact={jest.fn()} />);
    await open();
    await fireEvent.press(await screen.findByText('Svar'));
    await fireEvent.changeText(screen.getByPlaceholderText('Skriv svaret ditt'), 'Ja, den står i garasjen.');
    await fireEvent.press(screen.getByText('Publiser svar'));
    expect(await screen.findByText('Ja, den står i garasjen.')).toBeTruthy();
  });

  test('the owner is never offered to ask on their own post', async () => {
    await renderWithProviders(<ListingQuestions listing={listing()} meId="u-owner" isOwner youth={false} onContact={jest.fn()} />);
    await open();
    expect(screen.getByText('Ingen spørsmål ennå.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Still et spørsmål')).toBeNull());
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
  test('pick a card, add a line, send', async () => {
    extras.thankTo = 'u-helper';
    const onSent = jest.fn();
    await renderWithProviders(<ThankCardSheet visible onClose={() => undefined} proposalId="p1" toProfileId="u-helper" first="Jonas" onSent={onSent} />);
    expect(screen.getByText('Takk Jonas')).toBeTruthy();
    // nothing is sent before a card is picked
    await fireEvent.press(screen.getByText('Send kortet'));
    expect(extras.thanks).toHaveLength(0);
    await fireEvent.press(screen.getByText('Reddet dagen'));
    await fireEvent.changeText(screen.getByPlaceholderText('Liten hilsen (valgfritt)'), 'Tusen takk!');
    await fireEvent.press(screen.getByText('Send kortet'));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(extras.thanks[0]).toMatchObject({ card: 'SAVED', message: 'Tusen takk!' });
  });

  test('the profile shows nothing until there is a card', async () => {
    await renderWithProviders(<ProfileThanks profileId="u-helper" />);
    await waitFor(() => expect(screen.queryByText(/Takk fra naboer/)).toBeNull());
  });
});

describe('Hjelp', () => {
  test('the search finds an answer, and says so when nothing fits', async () => {
    await renderWithProviders(<HelpScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('Søk i hjelpen'), 'adressen');
    expect(await screen.findByText('Hva ser andre av adressen min?')).toBeTruthy();
    expect(screen.queryByText('Koster det noe å bruke MinNabo?')).toBeNull();
    await fireEvent.changeText(screen.getByPlaceholderText('Søk i hjelpen'), 'xyzzy');
    expect(await screen.findByText('Fant ikke noe svar')).toBeTruthy();
    expect(screen.getByText('Kontakt oss')).toBeTruthy();
  });
});

describe('my numbers', () => {
  test('«Avtalt sum» shows what is left to the limit, per person, and says the numbers are only agreed prices', async () => {
    extras.agreedSum = { year: 2026, totalMinor: 150000, jobs: 2, people: [{ name: 'Kari', minor: 150000, jobs: 2 }] };
    await renderWithProviders(<AgreedSumScreen year={2026} />);
    expect(await screen.findByText('Kari')).toBeTruthy();
    expect(screen.getByText('2 fullførte jobber i 2026')).toBeTruthy();
    expect(screen.getByText(/^4.500 kr til 6 000 kr$/)).toBeTruthy();
    expect(screen.getByText('Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Om tallene og skatt'));
    expect(await screen.findByText(/Vi vet ikke hva som faktisk ble betalt/)).toBeTruthy();
    expect(screen.getByText('Sjekk reglene hos Skatteetaten')).toBeTruthy();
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

  test('a year with jobs plays the numbers page by page and ends on the card', async () => {
    extras.recap = { year: 2026, helped: 12, gotHelp: 3, neighbours: 9, thanks: 4, topCategory: 'hage' };
    await renderWithProviders(<YearRecapScreen year={2026} />);
    expect(await screen.findByText('2026')).toBeTruthy();
    expect(screen.getByText('Side 1 av 7')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Neste'));
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('jobber du gjorde for naboer')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Forrige'));
    expect(screen.getByText('Side 1 av 7')).toBeTruthy();
    for (let n = 0; n < 4; n++) await fireEvent.press(screen.getByLabelText('Neste'));
    expect(screen.getByText('var det du gjorde mest')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Neste'));
    expect(screen.getByText('takkekort fra naboer')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Neste'));
    expect(screen.getByText('Bare du ser dette til du deler det.')).toBeTruthy();
    expect(screen.getByText('nye naboer')).toBeTruthy();
    await fireEvent.press(screen.getByText('Se igjen'));
    expect(screen.getByText('Side 1 av 7')).toBeTruthy();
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

/** Fellesskap (0108): the new pages, the shared helper and farevarsler. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { toast } from '@/lib/toast';
import { apiClient } from '@/api/client';
import { community } from '@mocks/mockCommunity';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { ProjectsScreen } from '@/screens/felles/ProjectsScreen';
import { BuddiesScreen } from '@/screens/felles/BuddiesScreen';
import { SeasonScreen } from '@/screens/felles/SeasonScreen';
import { FellesSearchScreen } from '@/screens/felles/FellesSearchScreen';
import { OrganisationsScreen } from '@/screens/felles/OrganisationsScreen';
import { SharedStreetCard } from '@/components/SharedStreetCard';
import { levelOf, pickAlert } from '@/lib/metAlerts';
import { SEASON_TASKS, seasonOf } from '@/content/seasonChecklist';
import { safePush } from '@/lib/nav';
import type { Listing } from '@/domain/types';
import { renderWithProviders } from '../testUtils';

jest.mock('@/lib/nav', () => ({ safePush: jest.fn() }));

const YOUTH = { vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' };
const asYouth = () => jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(YOUTH);

beforeEach(() => {
  community._reset();
  noticeboardStore._reset();
  (safePush as jest.Mock).mockClear();
});
afterEach(() => jest.restoreAllMocks());

describe('Nabolagsprosjekter', () => {
  test('a new forslag is published, and supporting it is counted once', async () => {
    await renderWithProviders(<ProjectsScreen />);
    await fireEvent.press(await screen.findByLabelText('Start et prosjekt'));
    await fireEvent.press(await screen.findByRole('radio', { name: 'Forslag til kommunen' }));
    await fireEvent.changeText(screen.getByLabelText('Hva vil du få til?'), 'Lys i lysløypa');
    await fireEvent.changeText(screen.getByLabelText('Fortell litt mer'), 'Det er mørkt om kvelden.');
    await fireEvent.press(screen.getByTestId('project-publish'));
    await waitFor(() => expect(community.projects[0]).toMatchObject({ title: 'Lys i lysløypa', kind: 'PROPOSAL', steps: ['Samle 25 støttere', 'Lage PDF til kommunen', 'Sende forslaget'] }));
    const id = community.projects[0].id;
    // it lands under «Mine» with the «Ditt» badge
    expect(await screen.findByTestId(`project-mine-${id}`)).toBeTruthy();
    expect(await apiClient.supportProject(id, true, true)).toBe(1);
    expect(await apiClient.supportProject(id, true, true)).toBe(1);
    // the author sees the names of those who said yes to showing them
    expect((await apiClient.projectSupport(id)).names).toEqual(['Marius B.']);
  });

  test('«Start et prosjekt» needs a title and ten letters of description', async () => {
    await renderWithProviders(<ProjectsScreen />);
    await fireEvent.press(await screen.findByLabelText('Start et prosjekt'));
    await fireEvent.changeText(await screen.findByLabelText('Hva vil du få til?'), 'Ny benk');
    await fireEvent.changeText(screen.getByLabelText('Fortell litt mer'), 'For kort');
    await fireEvent.press(screen.getByTestId('project-publish'));
    expect(await screen.findByText('Skriv en tittel og minst 10 tegn.')).toBeTruthy();
    const before = community.projects.length;
    await fireEvent.changeText(screen.getByLabelText('Fortell litt mer'), 'Ti tegn nå');
    await fireEvent.press(screen.getByTestId('project-publish'));
    await waitFor(() => expect(community.projects.length).toBe(before + 1));
  });

  test('a finished project shows «Ferdig» instead of «Støtt», and its sheet thanks the supporters', async () => {
    community.projects[0].closedAt = new Date().toISOString();
    await renderWithProviders(<ProjectsScreen />);
    expect(await screen.findByText('Fartshump i Storgata ved skolen')).toBeTruthy();
    expect(screen.queryByText('Ny benk ved lekeplassen på Søre Ål')).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'Avsluttet' }));
    expect(await screen.findByTestId('project-done-cp-benk')).toBeTruthy();
    expect(screen.queryByTestId('project-support-cp-benk')).toBeNull();
    await fireEvent.press(screen.getByTestId('project-open-cp-benk'));
    expect(await screen.findByText('Prosjektet er ferdig. Takk til alle 2 som støttet!')).toBeTruthy();
    expect(screen.queryByTestId('project-sheet-support')).toBeNull();
  });

  test('card titles are level-2 headings under the one screen title', async () => {
    await renderWithProviders(<ProjectsScreen />);
    const title = await screen.findByText('Fartshump i Storgata ved skolen');
    expect(title.props['aria-level']).toBe(2);
    expect(screen.getAllByRole('header').filter((h) => !h.props['aria-level'])).toHaveLength(1);
  });
});

describe('Språkvenn og vennetjeneste', () => {
  test('a youth can sign up as språkvenn but is not offered the vennetjeneste', async () => {
    asYouth();
    await renderWithProviders(<BuddiesScreen />);
    expect(await screen.findByText('Vennetjenesten er for voksne.')).toBeTruthy();
    expect(screen.queryByTestId('buddy-VENNETJENESTE')).toBeNull();
    expect(screen.getByTestId('buddy-SPRAKVENN')).toBeTruthy();
  });

  test('«Meld meg på» asks which side you are on first, then shows that we are looking for a nabo', async () => {
    await renderWithProviders(<BuddiesScreen />);
    await fireEvent.press(await screen.findByTestId('buddy-open-SPRAKVENN'));
    // no side picked yet: the sheet's button waits
    expect(screen.getByTestId('buddy-signup').props.accessibilityState?.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId('buddy-role-GIVES'));
    await fireEvent.press(screen.getByTestId('buddy-signup'));
    expect(await screen.findByText('Du er påmeldt. Vi leter etter en nabo.')).toBeTruthy();
    expect(screen.getByTestId('buddy-status-SPRAKVENN')).toBeTruthy();
  });

  test('«Meld av» signs you off at once', async () => {
    await renderWithProviders(<BuddiesScreen />);
    await fireEvent.press(await screen.findByTestId('buddy-open-VENNETJENESTE'));
    await fireEvent.press(screen.getByTestId('buddy-role-WANTS'));
    await fireEvent.press(screen.getByTestId('buddy-signup'));
    await fireEvent.press(await screen.findByLabelText('Meld av Vennetjeneste'));
    await waitFor(() => expect(screen.queryByTestId('buddy-status-VENNETJENESTE')).toBeNull());
    expect(screen.getByTestId('buddy-open-VENNETJENESTE')).toBeTruthy();
  });
});

describe('Sesongsjekk', () => {
  test('«Få hjelp» opens Legg ut with the category and the task as the title', async () => {
    await renderWithProviders(<SeasonScreen />);
    const first = SEASON_TASKS[seasonOf(new Date())][0];
    await fireEvent.press(await screen.findByLabelText(`Få hjelp: ${first.title}`));
    expect(safePush).toHaveBeenCalledWith(`/legg-ut?kategori=${first.category}&tittel=${encodeURIComponent(first.title)}`);
  });

  test('with large text the «Få hjelp» button moves below instead of squeezing the task into a word-splitting column (2026-11-18)', async () => {
    const { StyleSheet } = jest.requireActual('react-native');
    await renderWithProviders(<SeasonScreen />);
    const first = SEASON_TASKS[seasonOf(new Date())][0];
    const title = await screen.findByText(first.title);
    let col = title.parent;
    while (col && StyleSheet.flatten(col.props.style)?.flex !== 1 && !StyleSheet.flatten(col.props.style)?.minWidth) col = col.parent;
    // big enough that words aren't split, small enough that «Få hjelp» stays on the right of an iPhone SE at normal text
    expect(StyleSheet.flatten(col?.props.style).minWidth).toBeGreaterThanOrEqual(90);
    expect(StyleSheet.flatten(col?.props.style).minWidth).toBeLessThanOrEqual(110);
    let row = col?.parent;
    while (row && StyleSheet.flatten(row.props.style)?.flexDirection !== 'row') row = row.parent;
    expect(StyleSheet.flatten(row?.props.style).flexWrap).toBe('wrap');
  });

  test('ticking every task of a season says the house is ready, and the ring counts along', async () => {
    await renderWithProviders(<SeasonScreen />);
    const tasks = SEASON_TASKS[seasonOf(new Date())];
    for (const t of tasks) await fireEvent.press(await screen.findByTestId(`season-check-${t.id}`));
    expect(await screen.findByText(`${tasks.length} av ${tasks.length} gjort`)).toBeTruthy();
    expect(screen.getByText('Alt er gjort. Godt jobbet!')).toBeTruthy();
    expect(screen.getByText(/^Huset er klart for /)).toBeTruthy();
    // a ticked task no longer offers «Få hjelp»
    expect(screen.queryByLabelText(`Få hjelp: ${tasks[0].title}`)).toBeNull();
  });

  test('the seasons follow the months', () => {
    expect(seasonOf(new Date(2026, 3, 1))).toBe('VAR');
    expect(seasonOf(new Date(2026, 6, 1))).toBe('SOMMER');
    expect(seasonOf(new Date(2026, 9, 1))).toBe('HOST');
    expect(seasonOf(new Date(2026, 0, 1))).toBe('VINTER');
  });
});

describe('Søk i Fellesskap', () => {
  test('one word finds lag, partners and oppslag together', async () => {
    await renderWithProviders(<FellesSearchScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Søk i Fellesskap'), 'korps');
    expect(await screen.findByText('Nordre Ål skolekorps')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Søk i Fellesskap'), 'nøkkelknippe');
    expect(await screen.findByText('Funnet: nøkkelknippe ved Søndre park')).toBeTruthy();
  });

  test('the «Lag» chip keeps only lag, and a scope with nothing names the word and the tab', async () => {
    await renderWithProviders(<FellesSearchScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Søk i Fellesskap'), 'korps');
    expect(await screen.findByText('Nordre Ål skolekorps')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Prosjekter' }));
    expect(await screen.findByText('Ingen treff på «korps» i prosjekter')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Lag' }));
    expect(await screen.findByText('Nordre Ål skolekorps')).toBeTruthy();
  });

  test('a word searched with the keyboard lands in «Nylige søk», and × removes it again', async () => {
    await renderWithProviders(<FellesSearchScreen />);
    expect(await screen.findByText('Ingen nylige søk.')).toBeTruthy();
    const field = screen.getByLabelText('Søk i Fellesskap');
    await fireEvent.changeText(field, 'korps');
    await fireEvent(field, 'submitEditing');
    expect(await screen.findByText('Nordre Ål skolekorps')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Tøm søket'));
    expect(await screen.findByLabelText('Søk etter korps')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Fjern «korps»'));
    expect(await screen.findByText('Ingen nylige søk.')).toBeTruthy();
  });

  test('has one hidden screen title and level-2 group headings', async () => {
    await renderWithProviders(<FellesSearchScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Søk i Fellesskap'), 'korps');
    await screen.findByText('Nordre Ål skolekorps');
    const headers = screen.getAllByRole('header');
    expect(headers.filter((h) => !h.props['aria-level']).map((h) => h.props.children)).toEqual(['Søk i Fellesskap']);
    expect(screen.getByRole('header', { name: 'Lag og foreninger' }).props['aria-level']).toBe(2);
  });

  test('no hits shows «Ingen treff» and «Spør naboene» opens a new oppslag', async () => {
    await renderWithProviders(<FellesSearchScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Søk i Fellesskap'), 'trampoline');
    expect(await screen.findByText('Ingen treff på «trampoline»')).toBeTruthy();
    await fireEvent.press(screen.getByText('Spør naboene'));
    expect(safePush).toHaveBeenCalledWith('/oppslagstavle?ny=1');
  });
});

describe('Lag og foreninger', () => {
  test('a lag opens a sheet with its coming arrangementer', async () => {
    await apiClient.createNoticeboardPost({ kind: 'GENERAL', title: 'Klubbkveld', body: 'Velkommen alle', place: 'Sentrum', municipality: 'Lillehammer', eventType: 'FEST', eventAt: new Date(Date.now() + 3 * 86_400_000).toISOString() });
    noticeboardStore._patch(noticeboardStore.list()[0].id, { organisationId: 'org-lil-il' });
    await renderWithProviders(<OrganisationsScreen />);
    await fireEvent.press(await screen.findByLabelText('Lillehammer IL, Idrett'));
    expect(await screen.findByText('KOMMENDE')).toBeTruthy();
    expect(screen.getByText('Klubbkveld')).toBeTruthy();
    expect(screen.getByText(/^Sentrum kl\. /)).toBeTruthy();
  });

  test('«Følg» is the navy button and «Følger» the soft one; the «Følger» chip lists only those', async () => {
    const ok = jest.spyOn(toast, 'success');
    await renderWithProviders(<OrganisationsScreen />);
    const btn = await screen.findByTestId('org-follow-org-lil-korps');
    expect(within(btn).getByText('Følg')).toBeTruthy();
    await fireEvent.press(btn);
    await waitFor(() => expect(within(screen.getByTestId('org-follow-org-lil-korps')).getByText('Følger')).toBeTruthy());
    expect(ok).toHaveBeenCalledWith('Du følger Nordre Ål skolekorps', expect.anything());
    expect(community.followedOrgs).toEqual(['org-lil-korps']);
    await fireEvent.press(screen.getByTestId('orgs-filter-fol'));
    expect(screen.getByText('Nordre Ål skolekorps')).toBeTruthy();
    expect(screen.queryByText('Lillehammer IL')).toBeNull();
    await fireEvent.press(screen.getByTestId('org-follow-org-lil-korps'));
    expect(await screen.findByText('Du følger ingen lag ennå')).toBeTruthy();
  });

  test('«Mangler et lag?» sends a tip with the lag\'s name once it has three letters', async () => {
    const tip = jest.spyOn(apiClient, 'tipBusiness');
    await renderWithProviders(<OrganisationsScreen />);
    expect(await screen.findByText('Si ifra, så legger vi det til.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('orgs-tip'));
    await fireEvent.changeText(await screen.findByLabelText('Navn på laget'), 'St');
    expect(screen.getByTestId('orgs-tip-send').props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.changeText(screen.getByLabelText('Navn på laget'), 'Strikkekafé');
    await fireEvent.press(screen.getByTestId('orgs-tip-send'));
    await waitFor(() => expect(tip).toHaveBeenCalledWith({ name: 'Strikkekafé', why: 'Lag eller forening', municipality: 'Lillehammer' }));
  });
});

describe('the shared helper for one street', () => {
  const listing = (over: Partial<Listing> = {}) =>
    ({ id: 'l-snow', title: 'Måke innkjørselen', status: 'PUBLISHED', sharedStreet: true, location: { municipality: 'Lillehammer', place: 'Søre Ål' }, ...over }) as Listing;

  test('a neighbour joins with a note, and the card counts it', async () => {
    await renderWithProviders(<SharedStreetCard listing={listing()} isOwner={false} />);
    await fireEvent.changeText(await screen.findByLabelText('Hvor er det? (omtrentlig)'), 'Nr. 14');
    await fireEvent.press(screen.getByText('Ta med min innkjørsel'));
    expect(await screen.findByText('1 nabo er med')).toBeTruthy();
    expect(community.joiners['l-snow']).toEqual([{ profileId: 'u-mb', note: 'Nr. 14' }]);
  });

  test('nothing shows on an oppdrag that was not shared', async () => {
    await renderWithProviders(<SharedStreetCard listing={listing({ sharedStreet: false })} isOwner={false} />);
    expect(screen.queryByTestId('shared-street')).toBeNull();
  });
});

describe('farevarsler', () => {
  test('the most serious warning is shown', () => {
    expect(levelOf('3; orange; Severe')).toBe('orange');
    expect(levelOf(undefined)).toBe('yellow');
    const a = pickAlert([
      { properties: { eventAwarenessName: 'Kuling', awareness_level: '2; yellow; Moderate' } },
      { properties: { eventAwarenessName: 'Kraftig snøfall', awareness_level: '3; orange; Severe' } },
    ]);
    expect(a).toMatchObject({ title: 'Kraftig snøfall', level: 'orange' });
    expect(pickAlert([])).toBeNull();
  });
});

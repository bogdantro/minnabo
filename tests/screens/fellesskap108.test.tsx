/** Fellesskap (0108): the new parts of the tab, the new pages and the rules they follow. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { community } from '@mocks/mockCommunity';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { FellesskapScreen } from '@/screens/FellesskapScreen';
import { NoticeboardScreen } from '@/screens/NoticeboardScreen';
import { moreRows } from '@/components/community/FellesTop';
import { safePush } from '@/lib/nav';
import { apiClient } from '@/api/client';
import { OrganisationsScreen } from '@/screens/felles/OrganisationsScreen';
import { renderWithProviders } from '../testUtils';

jest.mock('@/lib/nav', () => ({ safePush: jest.fn() }));


beforeEach(() => {
  community._reset();
  noticeboardStore._reset();
  (safePush as jest.Mock).mockClear();
});
afterEach(() => jest.restoreAllMocks());

describe('the Fellesskap tab', () => {
  test('«Denne uka i Lillehammer»: the help count opens Året ditt and the kr card opens the lag (final 2027)', async () => {
    await renderWithProviders(<FellesskapScreen />);
    expect(await screen.findByText('Denne uka i Lillehammer')).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('felles-week'));
    expect(safePush).toHaveBeenCalledWith('/aret-ditt');
    expect(screen.getByText('ganger hjalp naboer hverandre')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('felles-given'));
    expect(safePush).toHaveBeenCalledWith('/foreninger');
  });

  test('a week without help shows «Ingen hjelp registrert ennå denne uka» with «Legg ut»', async () => {
    community.summary = { ...community.summary, weekJobs: 0 };
    await renderWithProviders(<FellesskapScreen />);
    expect(await screen.findByText('Ingen hjelp registrert ennå denne uka')).toBeTruthy();
    await fireEvent.press(screen.getByText('Legg ut'));
    expect(safePush).toHaveBeenCalledWith('/legg-ut');
  });

  test('«Ukas bilde» and Utlån are shortcuts on Fellesskap (2027), with the rest of the neighbourhood', async () => {
    await renderWithProviders(<FellesskapScreen />);
    await fireEvent.press(await screen.findByTestId('felles-sc-photo'));
    expect(safePush).toHaveBeenCalledWith('/ukas-bilde');
    await fireEvent.press(screen.getByTestId('felles-sc-lend'));
    expect(safePush).toHaveBeenCalledWith('/utlan');
    await fireEvent.press(screen.getByTestId('felles-sc-partners'));
    expect(safePush).toHaveBeenCalledWith('/partnere');
  });

  test('a youth gets no Sesong shortcut (a home-owner thing)', async () => {
    jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' });
    await renderWithProviders(<FellesskapScreen />);
    expect(await screen.findByTestId('felles-sc-lend')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('felles-sc-season')).toBeNull());
  });

  test('«Jeg kan hjelpe i dag» and «Ditt år i Fellesskap» stay gone from Fellesskap', async () => {
    await renderWithProviders(<FellesskapScreen />);
    expect(await screen.findByTestId('felles-week')).toBeTruthy();
    expect(screen.queryByTestId('help-today')).toBeNull();
    expect(screen.queryByLabelText('Jeg kan hjelpe i dag')).toBeNull();
    expect(screen.queryByText('Ditt år i Fellesskap')).toBeNull();
  });

  test('Oppslagstavla (final 2027): the search opens Søk i Fellesskap, the map sits in «Vis oppslag fra»', async () => {
    // Utlån, Ukas bilde, lag and the rest are on Fellesskap's shortcut rail (the old ⋯ «Mer i nabolaget» is gone)
    await renderWithProviders(<NoticeboardScreen />);
    await fireEvent.press(await screen.findByLabelText('Søk i Fellesskap'));
    expect(safePush).toHaveBeenCalledWith('/fellesskap-sok');
    await fireEvent.press(screen.getByTestId('tavle-scope'));
    await fireEvent.press(await screen.findByText('Vis på kart'));
    expect(safePush).toHaveBeenCalledWith('/kart?mode=notice');
  });

  test('a vote for a lag counts once, and moving it moves the one vote (on Lag og foreninger since 2027)', async () => {
    await renderWithProviders(<OrganisationsScreen />);
    await fireEvent.press(await screen.findByLabelText('Lillehammer IL, Idrett'));
    await fireEvent.press(await screen.findByTestId('org-sheet-vote'));
    await waitFor(() => expect(within(screen.getByTestId('org-org-lil-il')).getByText('Din stemme')).toBeTruthy());
    expect(within(screen.getByTestId('org-sheet-vote')).getByText('Du har stemt')).toBeTruthy();
    expect((await apiClient.supportVoteState('Lillehammer')).counts['org-lil-il']).toBe(13);
    await fireEvent.press(screen.getByLabelText('Nordre Ål skolekorps, Korps'));
    await fireEvent.press(await screen.findByTestId('org-sheet-vote'));
    await waitFor(() => expect(within(screen.getByTestId('org-org-lil-korps')).getByText('Din stemme')).toBeTruthy());
    const counts = (await apiClient.supportVoteState('Lillehammer')).counts;
    expect([counts['org-lil-il'], counts['org-lil-korps']]).toEqual([12, 10]);
  });

  test('the menu rows: a youth gets no sesongsjekk', () => {
    expect(moreRows(false).map((r) => r.path)).toEqual(['/foreninger', '/prosjekter', '/naboskap', '/sesongsjekk']);
    expect(moreRows(true).map((r) => r.path)).toEqual(['/foreninger', '/prosjekter', '/naboskap']);
  });

});


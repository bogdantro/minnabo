/** Fellesskap (0108): the new parts of the tab, the new pages and the rules they follow. */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { community } from '@mocks/mockCommunity';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { FellesskapScreen } from '@/screens/FellesskapScreen';
import { NoticeboardScreen } from '@/screens/NoticeboardScreen';
import { moreRows } from '@/components/community/FellesTop';
import { safePush } from '@/lib/nav';
import { apiClient } from '@/api/client';
import { renderWithProviders } from '../testUtils';

jest.mock('@/lib/nav', () => ({ safePush: jest.fn() }));


beforeEach(() => {
  community._reset();
  noticeboardStore._reset();
  (safePush as jest.Mock).mockClear();
});
afterEach(() => jest.restoreAllMocks());

describe('the Fellesskap tab', () => {
  test('«Denne uka» opens this week in the kommune: the big number and three counts', async () => {
    await renderWithProviders(<FellesskapScreen />);
    await fireEvent.press(await screen.findByTestId('felles-week'));
    expect(await screen.findByText('Denne uka i Lillehammer')).toBeTruthy();
    expect(screen.getAllByText('jobber gjort').length).toBeGreaterThan(0);
    expect(screen.getByText('nye oppslag')).toBeTruthy();
    expect(screen.getByText('arrangementer')).toBeTruthy();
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

  test('Oppslagstavla keeps «Mer i nabolaget» behind ⋯: Utlån, Ukas bilde, lag and the rest', async () => {
    await renderWithProviders(<NoticeboardScreen />);
    await fireEvent.press(await screen.findByTestId('tavle-more'));
    expect(await screen.findByText('Ting naboene låner ut')).toBeTruthy();
    expect(screen.getByText('Ukas bilde')).toBeTruthy();
    expect(screen.getByText('Lag og foreninger')).toBeTruthy();
    await fireEvent.press(screen.getByText('Ting naboene låner ut'));
    expect(safePush).toHaveBeenCalledWith('/utlan');
  });

  test('the menu rows: a youth gets no sesongsjekk', () => {
    expect(moreRows(false).map((r) => r.path)).toEqual(['/foreninger', '/prosjekter', '/naboskap', '/sesongsjekk']);
    expect(moreRows(true).map((r) => r.path)).toEqual(['/foreninger', '/prosjekter', '/naboskap']);
  });

  test('a vote for a lag counts once, and moving it moves the one vote', async () => {
    await renderWithProviders(<FellesskapScreen />);
    // «Støtte til lag» is a row on Fellesskap that opens the vote in a sheet
    await fireEvent.press(await screen.findByTestId('felles-support'));
    expect(await screen.findByTestId('support-card')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Stem: Lillehammer IL'));
    await waitFor(() => expect(screen.getByText('13 stemmer')).toBeTruthy());
    await fireEvent.press(screen.getByLabelText('Stem: Nordre Ål skolekorps'));
    await waitFor(() => expect(screen.getByText('12 stemmer')).toBeTruthy());
    expect(screen.getByText('10 stemmer')).toBeTruthy();
  });
});


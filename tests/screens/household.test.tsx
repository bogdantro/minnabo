/** Husstand (0101 + 0105, final 2027 Ny-Husstand): the code, joining, the avtaler for both, and leaving. */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import { extras } from '@mocks/mockClient';
import { cleanCode, codeDaysLeft, filterWho, householdDays, type HouseholdAgreement } from '@/domain/household';
import { HouseholdScreen } from '@/screens/HouseholdScreen';
import { toast } from '@/lib/toast';
import { renderWithProviders } from '../testUtils';

beforeEach(() => extras.reset());

const row = (over: Partial<HouseholdAgreement>): HouseholdAgreement => ({ proposalId: 'p', title: 'Snømåking', with: 'Jonas Berg', ...over });

describe('the helpers', () => {
  test('a typed or pasted code is cleaned to six letters and digits', () => {
    expect(cleanCode(' k7p 2-qx ')).toBe('K7P2QX');
    expect(cleanCode('abc1234567')).toBe('ABC123');
  });

  test('days left on a code never go below zero', () => {
    const now = new Date(2026, 10, 13, 12);
    expect(codeDaysLeft(new Date(2026, 10, 20, 12, 30).toISOString(), now)).toBe(7);
    expect(codeDaysLeft(new Date(2026, 10, 13, 20).toISOString(), now)).toBe(0);
    expect(codeDaysLeft(new Date(2026, 10, 20, 11, 59).toISOString(), now)).toBe(7); // a fresh code, a moment later
    expect(codeDaysLeft(new Date(2026, 10, 10).toISOString(), now)).toBe(0);
  });

  test('«Mine» shows mine and ours, the partner filter theirs and ours; a row without who is the partner\'s', () => {
    const list = [row({ proposalId: 'a', who: 'me' }), row({ proposalId: 'b', who: 'partner' }), row({ proposalId: 'c', who: 'both' }), row({ proposalId: 'd' })];
    expect(filterWho(list, 'me').map((a) => a.proposalId)).toEqual(['a', 'c']);
    expect(filterWho(list, 'partner').map((a) => a.proposalId)).toEqual(['b', 'c', 'd']);
    expect(filterWho(list, 'all')).toHaveLength(4);
  });

  test('days come in time order as I dag, I morgen, a date, and the ones without a time last', () => {
    const now = new Date(2026, 10, 13, 9);
    const at = (d: number, h: number) => new Date(2026, 10, 13 + d, h).toISOString();
    const days = householdDays(
      [row({ proposalId: 'x', scheduledText: 'En dag neste uke' }), row({ proposalId: 'c', scheduledAt: at(3, 10) }), row({ proposalId: 'b', scheduledAt: at(1, 17) }), row({ proposalId: 'a', scheduledAt: at(1, 7) }), row({ proposalId: 't', scheduledAt: at(0, 15) })],
      { today: 'I dag', tomorrow: 'I morgen', noTime: 'Uten fast tid', date: () => 'Mon 16. nov' },
      now,
    );
    expect(days.map((d) => d.label)).toEqual(['I dag', 'I morgen', 'Mon 16. nov', 'Uten fast tid']);
    expect(days[1].items.map((a) => a.proposalId)).toEqual(['a', 'b']);
  });
});

describe('the screen (final 2027 Ny-Husstand)', () => {
  test('a code is made, shown as six cells with copy and share, and can be taken back', async () => {
    const spy = jest.spyOn(toast, 'success');
    await renderWithProviders(<HouseholdScreen />);
    expect(await screen.findByText('Én husstand, én oversikt')).toBeTruthy();
    expect(screen.getByText('Ledig plass')).toBeTruthy();
    expect(screen.getByText('Én voksen til')).toBeTruthy();
    expect(screen.getByText(/ikke meldinger\.$/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Lag invitasjonskode'));
    expect(await screen.findByLabelText('Koden er K 7 P 2 Q X')).toBeTruthy();
    expect(spy).toHaveBeenCalledWith('Koden er klar til å deles', expect.anything());
    expect(screen.getByText('Venter på at koden brukes')).toBeTruthy();
    // the mock code lasts a week: whole days, not 168 hours
    expect(screen.getByText('Invitasjonskode · gjelder i 7 dager')).toBeTruthy();
    expect(screen.getByText('Kopier')).toBeTruthy();
    expect(screen.getByText('Del koden')).toBeTruthy();
    // «Lag invitasjonskode» goes once there is a code; «Jeg har en kode» stays
    expect(screen.queryByText('Lag invitasjonskode')).toBeNull();
    expect(screen.getByText('Jeg har en kode')).toBeTruthy();
    await fireEvent.press(screen.getByText('Trekk tilbake'));
    await waitFor(() => expect(extras.household.inHousehold).toBe(false));
    expect(await screen.findByText('Lag invitasjonskode')).toBeTruthy();
    expect(spy).toHaveBeenCalledWith('Invitasjonen er tatt tilbake', expect.anything());
    spy.mockRestore();
  });

  test('a code close to running out counts hours', async () => {
    extras.household = { inHousehold: true, listings: [], agreements: [], code: { code: 'K7M2QX', expiresAt: new Date(Date.now() + 47.5 * 3600_000).toISOString() } };
    await renderWithProviders(<HouseholdScreen />);
    expect(await screen.findByText('Invitasjonskode · gjelder i 48 timer')).toBeTruthy();
  });

  test('joining with a code shows «Du og Emma» and the avtaler for both, with filters', async () => {
    await renderWithProviders(<HouseholdScreen />);
    await fireEvent.press(await screen.findByText('Jeg har en kode'));
    expect(screen.getByText('Skriv inn koden')).toBeTruthy();
    const field = screen.getByLabelText('Kode');
    expect(field.props.autoCapitalize).toBe('characters');
    expect(field.props.autoCorrect).toBe(false);
    expect(field.props.spellCheck).toBe(false);
    await fireEvent.changeText(field, 'abc 123');
    expect(screen.getByLabelText('Kode').props.value).toBe('ABC123');
    await fireEvent.press(screen.getByText('Bli med'));
    expect(await screen.findByText('Du og Emma')).toBeTruthy();
    expect(screen.getByText('Emma Larsen')).toBeTruthy();
    expect(screen.getByText('Snømåking av oppkjørselen')).toBeTruthy();
    expect(screen.getByText('Montere hyller i boden')).toBeTruthy();
    expect(screen.getByText('Emma · med Jonas Berg')).toBeTruthy();
    expect(screen.getByText('Deg · med Andreas Holm')).toBeTruthy();
    expect(screen.getByText('Begge · med Nora Lie')).toBeTruthy();
    // no fixed time: «SENERE» in the date tile
    expect(screen.getByText('SENERE')).toBeTruthy();
    expect(screen.getByText('Emma sine oppdrag')).toBeTruthy();
    // «Mine»: mine and ours, not Emma's own
    await fireEvent.press(screen.getByRole('tab', { name: 'Mine' }));
    expect(screen.queryByText('Snømåking av oppkjørselen')).toBeNull();
    expect(screen.getByText('Montere hyller i boden')).toBeTruthy();
    expect(screen.getByText('Hundelufting')).toBeTruthy();
  });

  test('«Bli med» waits for all six letters, and a wrong code says so under the field', async () => {
    await renderWithProviders(<HouseholdScreen />);
    await fireEvent.press(await screen.findByText('Jeg har en kode'));
    await fireEvent.changeText(screen.getByLabelText('Kode'), 'ZZZ');
    await fireEvent.press(screen.getByText('Bli med'));
    expect(extras.household.inHousehold).toBe(false);
    expect(screen.queryByText('Koden stemmer ikke eller har gått ut.')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Kode'), 'ZZZZZZ');
    await fireEvent.press(screen.getByText('Bli med'));
    expect(await screen.findByText('Koden stemmer ikke eller har gått ut.')).toBeTruthy();
    expect(extras.household.inHousehold).toBe(false);
    // typing again clears the error
    await fireEvent.changeText(screen.getByLabelText('Kode'), 'ZZZZZ');
    expect(screen.queryByText('Koden stemmer ikke eller har gått ut.')).toBeNull();
  });

  test('leaving asks first, then the page is back to the start', async () => {
    await apiClient.householdJoin('ABC123');
    await renderWithProviders(<HouseholdScreen />);
    await fireEvent.press(await screen.findByText('Gå ut av husstanden'));
    expect(await screen.findByText('Dere ser ikke lenger hverandres oppdrag og avtaler. Emma får beskjed.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Gå ut'));
    await waitFor(() => expect(extras.household.inHousehold).toBe(false));
    expect(await screen.findByText('Én husstand, én oversikt')).toBeTruthy();
  });

  test('a youth sees it is for adults, and nothing to press but back', async () => {
    const spy = jest
      .spyOn(apiClient, 'getMyAccount')
      .mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '+47 ••• •• 518' });
    await renderWithProviders(<HouseholdScreen />);
    expect(await screen.findByText('Husstand er for voksne')).toBeTruthy();
    expect(screen.getByText('Du kan koble deg til når du fyller 18.')).toBeTruthy();
    expect(screen.queryByText('Lag invitasjonskode')).toBeNull();
    spy.mockRestore();
  });
});

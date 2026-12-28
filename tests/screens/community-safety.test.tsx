import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { FellesskapScreen } from '@/screens/FellesskapScreen';
import { PartnersScreen } from '@/screens/PartnersScreen';
import { RapporterScreen } from '@/screens/RapporterScreen';
import { BlockedListScreen } from '@/screens/BlockedListScreen';
import { TrustedContactsScreen } from '@/screens/TrustedContactsScreen';
import { safetyStore } from '@mocks/data/safetyStore';
import { trustedContacts } from '@/lib/trustedContacts';
import { chatRepository } from '@mocks/data/chatRepository';
import { renderWithProviders } from '../testUtils';

beforeEach(() => {
  safetyStore._reset();
  trustedContacts._reset();
});

test('Fellesskap shows the local partners and «Støtte til lag» – and nothing about Røde Kors', async () => {
  await renderWithProviders(<FellesskapScreen />);
  expect(await screen.findByText('Lokale partnere')).toBeTruthy();
  expect(screen.getByText('De holder MinNabo gratis for deg.')).toBeTruthy();
  expect(screen.getByText('Støtte til lag')).toBeTruthy();
  expect(screen.queryByText(/Røde Kors/)).toBeNull();
});

test('Lokale partnere shows MAIN partners always but hides out-of-kommune LOCAL partners', async () => {
  await renderWithProviders(<PartnersScreen />);
  expect(await screen.findByText('Fjellbygg AS')).toBeTruthy(); // MAIN, always shown
  // demo user is in Lillehammer; every LOCAL partner sits in another kommune
  await waitFor(() => expect(screen.queryByText('Mjøsa Elektro')).toBeNull());
  expect(screen.queryByText('Lokale støttespillere')).toBeNull();
});

test('a hovedpartner opens its own page; a lokal helt opens the short sheet', async () => {
  const { adminStore } = require('@mocks/data/adminStore');
  const nav = jest.requireActual('@/lib/nav');
  const push = jest.spyOn(nav, 'safePush').mockImplementation(() => undefined);
  // Fjellbygg AS is the Lillehammer demo user's local hovedpartner; make it a lokal helt instead
  adminStore.setMain([], 'p-main-2', false);
  adminStore.setHero('p-main-2', true);
  try {
    await renderWithProviders(<PartnersScreen />);
    await fireEvent.press(await screen.findByLabelText(/^Innlandet Sparebank, hovedpartner/));
    expect(push).toHaveBeenCalledWith('/partner/p-main-1');

    expect(screen.getAllByText('Lokale helter').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByLabelText(/^Fjellbygg AS, lokal helt/));
    expect(await screen.findByText('Lokal helt')).toBeTruthy();
    expect(screen.getByText('Takk')).toBeTruthy();
    expect(push).toHaveBeenCalledTimes(1);
  } finally {
    adminStore._reset();
    push.mockRestore();
  }
});

test('blocking a user hides their conversations', () => {
  const before = chatRepository.listConversations().length;
  safetyStore.toggleBlock('u-emma');
  expect(chatRepository.listConversations().length).toBe(before - 1);
});

test('the blocked list shows blocked users and can unblock them', async () => {
  safetyStore.toggleBlock('u-emma');
  await renderWithProviders(<BlockedListScreen />);

  await waitFor(() => expect(screen.getByText('Emma Larsen')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Opphev blokkering av Emma Larsen'));

  await waitFor(() => expect(safetyStore.isBlocked('u-emma')).toBe(false));
  await waitFor(() => expect(screen.getByText('Du har ikke blokkert noen')).toBeTruthy());
});

test('a trusted contact needs a name and 8 digits, then is listed with its relation', async () => {
  await renderWithProviders(<TrustedContactsScreen />);
  expect(screen.getByText('Ingen trygge kontakter ennå')).toBeTruthy();

  await fireEvent.press(screen.getByText('Legg til kontakt'));
  await fireEvent.changeText(await screen.findByLabelText('Navn'), 'Ola Haugen');
  await fireEvent.changeText(screen.getByLabelText('Mobilnummer'), '9241');
  await fireEvent.press(screen.getByRole('button', { name: 'Legg til' }));
  expect(screen.getByText('Skriv inn 8 siffer')).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Mobilnummer'), '92411380');
  await fireEvent.press(screen.getByText('Venn'));
  await fireEvent.press(screen.getByRole('button', { name: 'Legg til' }));

  await waitFor(() => expect(trustedContacts.list()).toHaveLength(1));
  expect(trustedContacts.list()[0]).toMatchObject({ name: 'Ola Haugen', phone: '+47 924 11 380', relation: 'Venn' });
  expect(await screen.findByText('Venn · +47 924 11 380')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Fjern Ola Haugen'));
  expect(await screen.findByText('Fjerne Ola?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Fjern'));
  await waitFor(() => expect(trustedContacts.list()).toHaveLength(0));
});

test('Rapporter: 3 steps, then a case number; svindel pre-selects "Blokker også"', async () => {
  await renderWithProviders(<RapporterScreen profileId="u-emma" />);
  expect(await screen.findByText('Hva vil du rapportere?')).toBeTruthy();
  expect(await screen.findByText('Emma Larsen')).toBeTruthy();
  await fireEvent.press(screen.getByText('Neste'));

  expect(screen.getByText('Hva er galt?')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Svindel eller krav om forhåndsbetaling' }));
  await fireEvent.press(screen.getByText('Neste'));

  expect(screen.getByText('Fortell litt mer')).toBeTruthy();
  expect(screen.getByLabelText('Blokker også brukeren').props.accessibilityState).toMatchObject({ checked: true });
  await fireEvent.press(screen.getByText('Send rapport'));

  expect(await screen.findByText('Takk – vi ser på saken')).toBeTruthy();
  expect(screen.getByText(/^Saksnr\. MN-/)).toBeTruthy();
  expect(safetyStore.listReports()[0]).toMatchObject({ targetType: 'USER', targetId: 'u-emma', reason: 'Svindel eller krav om forhåndsbetaling' });
  await waitFor(() => expect(safetyStore.isBlocked('u-emma')).toBe(true));
});

test('Rapporter: "Annet" and general reports need details', async () => {
  const before = safetyStore.listReports().length;
  await renderWithProviders(<RapporterScreen />);
  expect(await screen.findByText(/Velg hva rapporten gjelder/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByRole('radio', { name: 'Annet' }));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Send rapport'));
  expect(screen.getByText('Beskriv kort hva som skjedde')).toBeTruthy();
  expect(safetyStore.listReports()).toHaveLength(before);

  await fireEvent.changeText(screen.getByLabelText('Detaljer'), 'Noen deler falske oppdrag i nabolaget.');
  await fireEvent.press(screen.getByText('Send rapport'));
  expect(await screen.findByText('Takk – vi ser på saken')).toBeTruthy();
});

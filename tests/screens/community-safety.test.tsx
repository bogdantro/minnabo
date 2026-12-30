import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { FellesskapScreen } from '@/screens/FellesskapScreen';
import { PartnersScreen } from '@/screens/PartnersScreen';
import { RapporterScreen } from '@/screens/RapporterScreen';
import { BlockedListScreen } from '@/screens/BlockedListScreen';
import { TrustedContactsScreen } from '@/screens/TrustedContactsScreen';
import { safetyStore } from '@mocks/data/safetyStore';
import { trustedContacts } from '@/lib/trustedContacts';
import { chatRepository } from '@mocks/data/chatRepository';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

beforeEach(() => {
  safetyStore._reset();
  trustedContacts._reset();
});

test('Fellesskap shows the local partners – and nothing about Røde Kors', async () => {
  await renderWithProviders(<FellesskapScreen />);
  expect(await screen.findByText('Lokale partnere')).toBeTruthy();
  expect(screen.getByText('De gjør MinNabo gratis for naboene')).toBeTruthy();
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
    await fireEvent.press((await screen.findAllByLabelText('Innlandet Sparebank'))[0]);
    expect(push).toHaveBeenCalledWith('/partner/p-main-1');

    expect(screen.getAllByText('Lokale helter').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByLabelText('Fjellbygg AS'));
    expect(await screen.findByText('Lokal helt')).toBeTruthy();
    expect(screen.getAllByText('Takk').length).toBeGreaterThan(0);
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
  expect(await screen.findByText(/ · blokkert \d+\. /)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Opphev blokkering av Emma Larsen'));
  // asks first, like Profil
  expect(await screen.findByText('Oppheve blokkering av Emma Larsen?')).toBeTruthy();
  expect(screen.getByText('Emma kan se profilen din og skrive til deg igjen.')).toBeTruthy();
  expect(safetyStore.isBlocked('u-emma')).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Opphev' }));

  await waitFor(() => expect(safetyStore.isBlocked('u-emma')).toBe(false));
  await waitFor(() => expect(screen.getByText('Du har ikke blokkert noen')).toBeTruthy());
});

test('a trusted contact needs a name and a Norwegian mobile number, then is listed with its relation', async () => {
  await renderWithProviders(<TrustedContactsScreen />);
  expect(screen.getByText('Ingen trygge kontakter')).toBeTruthy();
  expect(screen.getByText('0 av inntil 5')).toBeTruthy();

  await fireEvent.press(screen.getByText('Legg til kontakt'));
  const name = await screen.findByLabelText('Navn');
  // change log › text fields: name autofill + capitals, phone keypad
  expect(name.props).toMatchObject({ textContentType: 'name', autoCapitalize: 'words' });
  expect(screen.getByLabelText('Mobilnummer').props).toMatchObject({ keyboardType: 'phone-pad', textContentType: 'telephoneNumber' });
  await fireEvent.changeText(name, 'Ola Haugen');
  await fireEvent.changeText(screen.getByLabelText('Mobilnummer'), '12345678');
  await fireEvent.press(screen.getByRole('button', { name: 'Legg til' }));
  expect(screen.getByText('Skriv et norsk mobilnummer med 8 siffer.')).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Mobilnummer'), '924 11 380');
  await fireEvent.press(screen.getByText('Familie'));
  await fireEvent.press(screen.getByRole('button', { name: 'Legg til' }));

  await waitFor(() => expect(trustedContacts.list()).toHaveLength(1));
  expect(trustedContacts.list()[0]).toMatchObject({ name: 'Ola Haugen', phone: '+47 924 11 380', relation: 'Familie' });
  expect(await screen.findByText('Familie · +47 924 11 380')).toBeTruthy();
  expect(screen.getByText('1 av inntil 5')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Fjerne Ola Haugen'));
  expect(await screen.findByText('Fjerne Ola?')).toBeTruthy();
  expect(screen.getByText('De får ikke lenger SMS når du starter Trygg tur.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Fjern'));
  await waitFor(() => expect(trustedContacts.list()).toHaveLength(0));
});

test('Rapporter: three steps, then «Rapport sendt» with «Blokker …»', async () => {
  await renderWithProviders(<RapporterScreen profileId="u-emma" />);
  expect(await screen.findByText('Hva gjelder det?')).toBeTruthy();
  expect(levelOneHeaders()).toHaveLength(1);
  expect(screen.getByText('Steg 1 av 3')).toBeTruthy();
  // only the profile can be reported here, so it is picked already
  expect(screen.getByText('En bruker')).toBeTruthy();
  await fireEvent.press(screen.getByText('Neste'));

  expect(screen.getByText('Hva skjedde?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Velg ett alternativ.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Svindel' }));
  expect(screen.queryByText('Velg ett alternativ.')).toBeNull();
  await fireEvent.press(screen.getByText('Neste'));

  expect(screen.getByText('Fortell litt mer')).toBeTruthy();
  expect(screen.getByText('Valgfritt, men det hjelper oss.')).toBeTruthy();
  expect(screen.getByText('Er du i akutt fare, ring 112.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Send rapport'));

  expect(await screen.findByText('Rapport sendt')).toBeTruthy();
  expect(safetyStore.listReports()[0]).toMatchObject({ targetType: 'USER', targetId: 'u-emma', reason: 'Svindel' });
  expect(safetyStore.isBlocked('u-emma')).toBe(false);
  await fireEvent.press(screen.getByText('Blokker Emma Larsen'));
  await waitFor(() => expect(safetyStore.isBlocked('u-emma')).toBe(true));
  expect(await screen.findByText('Emma Larsen er blokkert')).toBeTruthy();
});

test('Rapporter: a general report asks what it is about and needs a few words', async () => {
  const before = safetyStore.listReports().length;
  await renderWithProviders(<RapporterScreen />);
  expect(await screen.findByText('Hva gjelder det?')).toBeTruthy();
  for (const k of ['En oppføring', 'En melding', 'En bruker', 'Et tilbud', 'En vurdering']) expect(screen.getByText(k)).toBeTruthy();
  await fireEvent.press(screen.getByText('Neste'));
  expect(screen.getByText('Velg ett alternativ.')).toBeTruthy();
  await fireEvent.press(screen.getByText('En oppføring'));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByRole('radio', { name: 'Noe annet' }));
  await fireEvent.press(screen.getByText('Neste'));
  await fireEvent.press(screen.getByText('Send rapport'));
  expect(screen.getByText('Skriv minst 10 tegn, så vi vet hvem eller hva det gjelder.')).toBeTruthy();
  expect(safetyStore.listReports()).toHaveLength(before);

  await fireEvent.changeText(screen.getByLabelText('Hva skjedde?'), 'Noen deler falske oppdrag i nabolaget.');
  await fireEvent.press(screen.getByText('Send rapport'));
  expect(await screen.findByText('Rapport sendt')).toBeTruthy();
  expect(screen.queryByText(/^Blokker/)).toBeNull();
});


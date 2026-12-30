import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { VerifiseringssenterScreen } from '@/screens/VerifiseringssenterScreen';
import { BedriftRegistreringScreen } from '@/screens/BedriftRegistreringScreen';
import { profileRepository } from '@mocks/data/profileRepository';
import { safetyStore } from '@mocks/data/safetyStore';
import { _resetFlagOverrides, setFlagOverride } from '@/config/featureFlags';
import { renderWithProviders } from '../testUtils';

afterEach(() => _resetFlagOverrides());

const settle = () => new Promise((r) => setTimeout(r, 400));

test('Verifisering shows what Vipps checked, the rating and the «Profilen din» checklist', async () => {
  profileRepository._reset();
  await renderWithProviders(<VerifiseringssenterScreen />);
  expect(await screen.findByText('Du er verifisert')).toBeTruthy();
  expect(screen.getAllByRole('header')).toHaveLength(1);
  expect(screen.getByText('Navn fra Vipps: Marius B.')).toBeTruthy();
  expect(screen.getByText('Over 18 år')).toBeTruthy();
  expect(screen.queryByText('BankID')).toBeNull(); // rule 3: Vipps only
  // seed: Marius has phone + e-mail verified → no «Bekreft» buttons
  expect(screen.queryByLabelText('Bekreft Telefon')).toBeNull();
  // removed on request 2026-11-07
  expect(screen.queryByLabelText(/^Bedrift/)).toBeNull();

  // Vipps + the six profile steps; photo, presentation and categories are done in the seed
  expect(screen.getByText('Profilen din')).toBeTruthy();
  expect(screen.getByText('4 av 7')).toBeTruthy();
  expect(screen.getAllByLabelText('Ikke gjort ennå')).toHaveLength(3);
  expect(screen.getByLabelText('Legg inn: Legg inn hjemmenotater')).toBeTruthy();

  await fireEvent.press(screen.getByText('Slik fungerer vurderinger'));
  expect(await screen.findByText(/Vurderingene vises først når begge har svart/)).toBeTruthy();
});

test('Verifisering: an unconfirmed phone gets a «Bekreft» button that confirms it', async () => {
  profileRepository._reset();
  const id = profileRepository.currentUserId;
  const p = profileRepository.getProfile(id)!;
  p.verifications = p.verifications.map((x) => (x.kind === 'PHONE' ? { ...x, verified: false, verifiedAt: undefined } : x));
  await renderWithProviders(<VerifiseringssenterScreen />);
  await fireEvent.press(await screen.findByLabelText('Bekreft Telefon'));
  await waitFor(() => expect(profileRepository.getProfile(id)!.verifications.find((x) => x.kind === 'PHONE')?.verified).toBe(true));
});

test('For bedrifter shows only the information card while the form is switched off', async () => {
  await renderWithProviders(<BedriftRegistreringScreen />);
  expect(await screen.findByText('For bedrifter')).toBeTruthy();
  expect(screen.queryByText('Send til verifisering')).toBeNull();
  expect(screen.queryByLabelText('Organisasjonsnummer')).toBeNull();
});

test('Bedrift: an approved business sees «Bedriften er verifisert» and no form', async () => {
  setFlagOverride('businessForm', true);
  const { businessStore } = require('@mocks/data/businessStore');
  const me = profileRepository.currentUserId;
  businessStore.submit(me, { orgNr: '923609016', companyName: 'Testfirma AS', contactPerson: 'Marius B.', email: 'm@test.no', phone: '', categorySlugs: [] });
  businessStore.decide(me, true);
  try {
    await renderWithProviders(<BedriftRegistreringScreen />);
    expect(await screen.findByText('Bedriften er verifisert')).toBeTruthy();
    expect(screen.getByText('Merket vises nå på profilen din.')).toBeTruthy();
    expect(screen.queryByLabelText('Organisasjonsnummer')).toBeNull();
  } finally {
    businessStore._reset();
  }
});

test('Bedrift: org.nr is checked (length, format, Enhetsregisteret), then it is sent and shows «Til verifisering»', async () => {
  setFlagOverride('businessForm', true);
  const { businessStore } = require('@mocks/data/businessStore');
  const realFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({
      organisasjonsnummer: '923609016',
      navn: 'TESTFIRMA AS',
      organisasjonsform: { beskrivelse: 'Aksjeselskap' },
      forretningsadresse: { adresse: ['Storgata 1'], postnummer: '2609', poststed: 'LILLEHAMMER' },
    }),
  }) as unknown as typeof fetch;
  try {
    await renderWithProviders(<BedriftRegistreringScreen />);
    expect(screen.getAllByRole('header')).toHaveLength(1);
    const field = await screen.findByLabelText('Organisasjonsnummer');
    expect(field.props.keyboardType).toBe('number-pad');
    expect(field.props.maxLength).toBe(11);
    expect(field.props.autoComplete).toBe('off');

    await fireEvent.press(screen.getByText('Send til verifisering'));
    expect(screen.getByText('Organisasjonsnummeret har 9 siffer.')).toBeTruthy();

    await fireEvent.changeText(field, '123456789');
    expect(screen.getByText('Organisasjonsnummer starter med 8 eller 9.')).toBeTruthy();

    await fireEvent.changeText(field, '923 609 016');
    expect(await screen.findByText('Fant: TESTFIRMA AS · Lillehammer')).toBeTruthy();
    await fireEvent.press(screen.getByText('Send til verifisering'));

    expect(await screen.findByText('Til verifisering')).toBeTruthy();
    expect(screen.queryByLabelText('Organisasjonsnummer')).toBeNull();
    const me = profileRepository.currentUserId;
    expect(businessStore.get(me)).toMatchObject({ orgNr: '923609016', companyName: 'TESTFIRMA AS', status: 'PENDING' });
  } finally {
    global.fetch = realFetch;
  }
});

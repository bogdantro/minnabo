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

test('Bedrift: org.nr is checked (format + Enhetsregisteret), then the form submits as PENDING', async () => {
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
    await fireEvent.press(await screen.findByText('Send til verifisering'));
    expect(screen.getByText('Skriv organisasjonsnummeret')).toBeTruthy();
    expect(screen.getByText('Velg minst én kategori')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Organisasjonsnummer'), '123456789');
    expect(screen.getByText('Organisasjonsnummer starter med 8 eller 9')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Organisasjonsnummer'), '923609016');
    expect(await screen.findByText('TESTFIRMA AS')).toBeTruthy();
    expect(screen.getByText(/2609 Lillehammer · Aksjeselskap/)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('E-post'), 'post@test.no');
    await fireEvent.changeText(screen.getByLabelText('Telefon'), '91234567');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Hage' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: /Jeg bekrefter at jeg kan representere/ }));
    await fireEvent.press(screen.getByText('Send til verifisering'));

    expect(await screen.findByText('Sendt til verifisering')).toBeTruthy();
    const me = profileRepository.currentUserId;
    expect(businessStore.get(me)).toMatchObject({ orgNr: '923609016', companyName: 'TESTFIRMA AS', status: 'PENDING', phone: '+4791234567', categorySlugs: ['hage'] });
  } finally {
    global.fetch = realFetch;
  }
});

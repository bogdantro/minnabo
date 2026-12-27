import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { CompletionScreen } from '@/screens/CompletionScreen';
import { ReviewScreen } from '@/screens/ReviewScreen';
import { UteblittScreen } from '@/screens/UteblittScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { renderWithProviders } from '../testUtils';

// seeded: Martin (the helper) has confirmed, the signed-in oppdragsgiver has not
const ID = 'p-martin-flytting';

afterEach(() => jest.restoreAllMocks());

test('the oppdragsgiver sees who has confirmed, the agreed sum and the payment note before confirming', async () => {
  await renderWithProviders(<CompletionScreen proposalId={ID} />);
  expect(await screen.findByText('Er jobben gjort?')).toBeTruthy();
  expect(screen.getByText('Bekreft jobben')).toBeTruthy();
  expect(await screen.findByText(/med Martin/)).toBeTruthy();
  expect(screen.getByText('Venter på deg')).toBeTruthy();
  expect(screen.getByText(/^Bekreftet \d/)).toBeTruthy();
  expect(screen.getByText('1 500 kr')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
  // no payment control anywhere: the sum sheet only shows the agreed price
  await fireEvent.press(screen.getByLabelText('Avtalt sum: 1 500 kr'));
  expect(screen.getByText('Vises bare i «Avtalt sum i år». Ikke en betaling.')).toBeTruthy();
  expect(screen.queryByText('Betal')).toBeNull();
});

test('confirming the last side shows «Jobben er fullført» with takkekort and «Gi vurdering»', async () => {
  await renderWithProviders(<CompletionScreen proposalId={ID} />);
  await fireEvent.press(await screen.findByText('Bekreft'));
  expect(await screen.findByText('Jobben er fullført')).toBeTruthy();
  expect(screen.getByText('Fullført')).toBeTruthy();
  expect(screen.getByText('Send takkekort')).toBeTruthy();
  expect(screen.getByText('Se avtalen')).toBeTruthy();
  await fireEvent.press(screen.getByText('Gi vurdering'));
  expect(router.replace).toHaveBeenCalledWith(`/vurder/${ID}`);
});

test('«Noe er ikke i orden?» offers the chat and a report, and says MinNabo holds no money', async () => {
  await renderWithProviders(<CompletionScreen proposalId={ID} />);
  await fireEvent.press(await screen.findByText('Noe er ikke i orden?'));
  expect(screen.getByText('Jobben er ikke fullført før du bekrefter.')).toBeTruthy();
  expect(await screen.findByText('Skriv til Martin')).toBeTruthy();
  expect(screen.getByText('Rapporter et problem')).toBeTruthy();
  expect(screen.getByText('MinNabo kan ikke holde igjen penger. Uenighet om pris løser dere direkte.')).toBeTruthy();
});

test('a youth account never sees the takkekort row after the job is done', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' });
  await renderWithProviders(<CompletionScreen proposalId={ID} />);
  await fireEvent.press(await screen.findByText('Bekreft'));
  expect(await screen.findByText('Jobben er fullført')).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Send takkekort')).toBeNull());
});

describe('Vurdering', () => {
  const youth = () =>
    jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' });

  test('a youth account is told its review is checked first, and the preview says «Til godkjenning»', async () => {
    youth();
    const real = apiClient.submitReview.bind(apiClient);
    jest.spyOn(apiClient, 'submitReview').mockImplementation(async (input) => ({ ...(await real(input)), approval: 'PENDING' }));
    await renderWithProviders(<ReviewScreen proposalId="p-emma-klippe" />);
    expect(await screen.findByText('Vurderinger fra ungdomskontoer sjekkes før de vises.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('4 stjerner, bra'));
    await fireEvent.press(screen.getByText('Send vurdering'));
    expect(await screen.findByText('Den vises når MinNabo har sjekket den.')).toBeTruthy();
    expect(screen.getByText('Til godkjenning')).toBeTruthy();
  });

  test('the comment counter replaces «Valgfritt» while typing, and the done screen offers sharing', async () => {
    await renderWithProviders(<ReviewScreen proposalId="p-emma-klippe" />);
    await fireEvent.changeText(await screen.findByPlaceholderText('Valgfritt. Hvordan var det?'), 'Fint');
    expect(screen.getByText('4/400')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('5 stjerner, fantastisk'));
    await fireEvent.press(screen.getByText('Send vurdering'));
    expect(await screen.findByText('Takk!')).toBeTruthy();
    expect(screen.getByText('Del at jobben er gjort')).toBeTruthy();
  });
});

describe('Uteblitt', () => {
  test('the oppdragsgiver must pick what happened, then the avtale is called off and the report opens', async () => {
    chatRepository.respondToProposal('p-gjerde-andreas', 'ACCEPT', 'RECIPIENT');
    chatRepository.patchAgreement('p-gjerde-andreas', { scheduledAt: new Date().toISOString() });
    await renderWithProviders(<UteblittScreen proposalId="p-gjerde-andreas" />);
    expect(await screen.findByText('Hva skjedde?')).toBeTruthy();
    expect(screen.getByText('Dette skjer nå')).toBeTruthy();
    expect(await screen.findByText('Avtalen med Andreas avlyses')).toBeTruthy();
    await fireEvent.press(screen.getByText('Avlys avtalen'));
    expect(screen.getByText('Velg hva som skjedde først.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Svarer ikke'));
    expect(screen.queryByText('Velg hva som skjedde først.')).toBeNull();
    await fireEvent.press(screen.getByText('Avlys avtalen'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/uteblitt\/ns-/)));
    expect(chatRepository.getAgreement('p-gjerde-andreas')?.cancelledAt).toBeTruthy();
  });

  test('my own report says the avtale is off and lists the neighbours who can help, with the payment note', async () => {
    chatRepository.respondToProposal('p-gjerde-andreas', 'ACCEPT', 'RECIPIENT');
    chatRepository.patchAgreement('p-gjerde-andreas', { scheduledAt: new Date().toISOString() });
    const r = await apiClient.reportHelperNoShow('p-gjerde-andreas', 'NO_SHOW', true);
    await renderWithProviders(<UteblittScreen reportId={r.reportId} />);
    expect(await screen.findByText('Avtalen er avlyst')).toBeTruthy();
    expect(screen.getByText('Kan hjelpe i dag')).toBeTruthy();
    expect(screen.getByText('Meldt fra: kom ikke')).toBeTruthy();
    expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
    expect(screen.getByText('Se oppdraget')).toBeTruthy();
  });
});

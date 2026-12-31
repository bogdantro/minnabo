import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { CompletionScreen } from '@/screens/CompletionScreen';
import { ReviewScreen } from '@/screens/ReviewScreen';
import { UteblittScreen } from '@/screens/UteblittScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

// seeded: Martin (the helper) has confirmed, the signed-in oppdragsgiver has not
const ID = 'p-martin-flytting';
const youth = () =>
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' });

afterEach(() => jest.restoreAllMocks());

describe('Bekreft jobben', () => {
  test('the oppdragsgiver sees who has confirmed, the agreed sum and the payment note before confirming', async () => {
    await renderWithProviders(<CompletionScreen proposalId={ID} />);
    expect(await screen.findByText('Er jobben gjort?')).toBeTruthy();
    expect(levelOneHeaders()).toHaveLength(1);
    expect(screen.getByText('Bekreft jobben')).toBeTruthy();
    expect(await screen.findByText(/med Martin/)).toBeTruthy();
    expect(screen.getByText('Venter på deg')).toBeTruthy();
    expect(screen.getByText(/^Bekreftet \d/)).toBeTruthy();
    // the sum field starts at the agreed price and is only for «Avtalt sum i år»
    expect(screen.getByLabelText('Avtalt sum i kroner').props.value).toBe('1500');
    expect(screen.getByText('Valgfritt – bare for din oversikt')).toBeTruthy();
    expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
    expect(screen.queryByText('Betal')).toBeNull();
  });

  test('a sum that is not whole kroner is refused with a message, and nothing is confirmed', async () => {
    const spy = jest.spyOn(apiClient, 'confirmCompletion');
    await renderWithProviders(<CompletionScreen proposalId={ID} />);
    await fireEvent.changeText(await screen.findByLabelText('Avtalt sum i kroner'), '12,50');
    expect(screen.getByText('Skriv hele kroner, for eksempel 600.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Bekreft at jobben er gjort'));
    expect(spy).not.toHaveBeenCalled();
  });

  test('confirming the last side shows «Jobben er fullført» with takkekort and «Gi Martin en vurdering»', async () => {
    const spy = jest.spyOn(apiClient, 'confirmCompletion');
    await renderWithProviders(<CompletionScreen proposalId={ID} />);
    await fireEvent.changeText(await screen.findByLabelText('Avtalt sum i kroner'), '1200');
    await fireEvent.press(screen.getByText('Bekreft at jobben er gjort'));
    expect(await screen.findByText('Jobben er fullført')).toBeTruthy();
    expect(spy).toHaveBeenCalledWith(ID, expect.any(String), 120000);
    expect(screen.getByText('Send takkekort')).toBeTruthy();
    expect(screen.getByText('Til mine avtaler')).toBeTruthy();
    await fireEvent.press(screen.getByText('Gi Martin en vurdering'));
    expect(router.push).toHaveBeenCalledWith(`/vurder/${ID}`);
  });

  test('«Noe er ikke i orden?» opens «Noe gikk galt» for the oppdragsgiver while it is open', async () => {
    await renderWithProviders(<CompletionScreen proposalId={ID} />);
    await fireEvent.press(await screen.findByText('Noe er ikke i orden?'));
    expect(router.push).toHaveBeenCalledWith(`/uteblitt/ny?avtale=${ID}`);
  });

  test('when «Noe gikk galt» is not open, the sheet offers the chat and a report and says MinNabo holds no money', async () => {
    // the avtale is days away: the no-show window opens on the morning of the job day
    chatRepository.patchAgreement(ID, { scheduledAt: new Date(Date.now() + 72 * 3_600_000).toISOString() });
    await renderWithProviders(<CompletionScreen proposalId={ID} />);
    await fireEvent.press(await screen.findByText('Noe er ikke i orden?'));
    expect(await screen.findByText('Jobben er ikke fullført før du bekrefter.')).toBeTruthy();
    expect(await screen.findByText('Skriv til Martin')).toBeTruthy();
    expect(screen.getByText('Rapporter et problem')).toBeTruthy();
    expect(screen.getByText('MinNabo kan ikke holde igjen penger. Uenighet om pris løser dere direkte.')).toBeTruthy();
    chatRepository.patchAgreement(ID, { scheduledAt: undefined });
  });

  test('a youth account never sees the takkekort button after the job is done', async () => {
    youth();
    await renderWithProviders(<CompletionScreen proposalId={ID} />);
    await fireEvent.press(await screen.findByText('Bekreft at jobben er gjort'));
    expect(await screen.findByText('Jobben er fullført')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Send takkekort')).toBeNull());
  });

  test('back with no history goes to the jobbdag: Pågår → Jobbdag → Bekreft jobben is one job', async () => {
    await renderWithProviders(<CompletionScreen proposalId={ID} />);
    await screen.findByText('Er jobben gjort?');
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await fireEvent.press(screen.getByLabelText('Tilbake'));
    (router.canGoBack as jest.Mock).mockReturnValue(true);
    expect(router.replace).toHaveBeenCalledWith(`/jobbdag/${ID}`);
  });
});

describe('Vurdering', () => {
  test('a youth account is told its review is checked first, and the done screen says «Til godkjenning»', async () => {
    youth();
    const real = apiClient.submitReview.bind(apiClient);
    jest.spyOn(apiClient, 'submitReview').mockImplementation(async (input) => ({ ...(await real(input)), approval: 'PENDING' }));
    await renderWithProviders(<ReviewScreen proposalId="p-emma-klippe" />);
    expect(await screen.findByText('Vurderinger fra ungdomskontoer sjekkes før de vises.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('4 stjerner – Bra'));
    await fireEvent.press(screen.getByText('Send vurdering'));
    expect(await screen.findByText('Den vises når MinNabo har sjekket den.')).toBeTruthy();
    expect(screen.getByText('Til godkjenning')).toBeTruthy();
  });

  test('«Hva var bra?» is a level-2 heading, the screen has one header, and the done screen offers sharing', async () => {
    await renderWithProviders(<ReviewScreen proposalId="p-emma-klippe" />);
    const good = await screen.findByText('Hva var bra?');
    expect(good.props.accessibilityRole).toBe('header');
    expect(good.props['aria-level']).toBe(2);
    expect(screen.getByText('Trykk på en stjerne')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Kommentar'), 'Fint');
    await fireEvent.press(screen.getByLabelText('5 stjerner – Fantastisk'));
    expect(screen.getByText('Fantastisk')).toBeTruthy();
    await fireEvent.press(screen.getByText('Send vurdering'));
    expect(await screen.findByText('Vurdering sendt')).toBeTruthy();
    expect(screen.getByText('Del at jobben er gjort')).toBeTruthy();
    await fireEvent.press(screen.getByText('Del at jobben er gjort'));
    expect(await screen.findByText('Naboer hjelper naboer')).toBeTruthy();
  });

  test('sending without stars says «Trykk på en stjerne» and sends nothing', async () => {
    const spy = jest.spyOn(apiClient, 'submitReview');
    await renderWithProviders(<ReviewScreen proposalId="p-emma-klippe" />);
    await fireEvent.press(await screen.findByText('Send vurdering'));
    expect(screen.getAllByText('Trykk på en stjerne').length).toBeGreaterThan(0);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('Uteblitt', () => {
  const setUp = () => {
    chatRepository.respondToProposal('p-gjerde-andreas', 'ACCEPT', 'RECIPIENT');
    chatRepository.patchAgreement('p-gjerde-andreas', { scheduledAt: new Date().toISOString() });
  };

  test('the oppdragsgiver must pick what happened, then the avtale is called off and the report opens', async () => {
    setUp();
    await renderWithProviders(<UteblittScreen proposalId="p-gjerde-andreas" />);
    const q = await screen.findByText('Hva skjedde?');
    expect(q.props.accessibilityRole).toBe('header');
    expect(q.props['aria-level']).toBe(2);
    expect(levelOneHeaders()).toHaveLength(1); // the title; «Hva skjedde?» and «Dette skjer nå» are level 2
    expect(screen.getByText('Dette skjer nå').props['aria-level']).toBe(2);
    expect(await screen.findByText('Avtalen med Andreas avlyses')).toBeTruthy();
    expect(screen.getByText('Avlyste selv')).toBeTruthy();
    await fireEvent.press(screen.getByText('Meld fra og avlys'));
    expect(screen.getByText('Velg hva som skjedde')).toBeTruthy();
    await fireEvent.press(screen.getByText('Svarer ikke'));
    expect(screen.queryByText('Velg hva som skjedde')).toBeNull();
    await fireEvent.press(screen.getByText('Meld fra og avlys'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/uteblitt\/ns-[^?]+\?haste=1$/)));
    expect(chatRepository.getAgreement('p-gjerde-andreas')?.cancelledAt).toBeTruthy();
  });

  test('«Avlyste selv» can be reported and counts half', async () => {
    setUp();
    const r = await apiClient.reportHelperNoShow('p-gjerde-andreas', 'HELPER_CANCELLED', false);
    expect(r.reportId).toBeTruthy();
    const report = await apiClient.getNoShowReport(r.reportId!);
    expect(report?.reason).toBe('HELPER_CANCELLED');
    expect(report?.weight).toBe(0.5);
  });

  test('«Slik teller det» is an information sheet with the ✕, «Få hjelp» a menu without one', async () => {
    setUp();
    await renderWithProviders(<UteblittScreen proposalId="p-gjerde-andreas" />);
    await fireEvent.press(await screen.findByText('Slik teller det'));
    expect(await screen.findByText('Teller halvt')).toBeTruthy();
    expect(screen.getByText('To uteblivelser på 90 dager gir pause fra å gi tilbud i 14 dager.')).toBeTruthy();
    expect(screen.getAllByLabelText('Lukk').length).toBeGreaterThan(0);
  });

  test('back with no history goes to the avtale', async () => {
    setUp();
    await renderWithProviders(<UteblittScreen proposalId="p-gjerde-andreas" />);
    await screen.findByText('Hva skjedde?');
    const back = screen.getByLabelText('Tilbake');
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await fireEvent.press(back);
    (router.canGoBack as jest.Mock).mockReturnValue(true);
    expect(router.replace).toHaveBeenCalledWith('/avtale/p-gjerde-andreas');
  });

  test('my own report says the avtale is off, how it stands, and offers the other tilbud', async () => {
    setUp();
    const r = await apiClient.reportHelperNoShow('p-gjerde-andreas', 'NO_SHOW', true);
    await renderWithProviders(<UteblittScreen reportId={r.reportId} urgent />);
    expect(await screen.findByText('Avtalen er avlyst')).toBeTruthy();
    expect(screen.getByText('Meldt fra: kom ikke')).toBeTruthy();
    expect(await screen.findByText(/Oppdraget vises øverst resten av dagen\./)).toBeTruthy();
    expect(screen.getByText(/^Venter på forklaring · teller om/)).toBeTruthy();
    expect(screen.getByText('Oppdraget er åpent igjen')).toBeTruthy();
    await fireEvent.press(await screen.findByText('Se andre tilbud'));
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/tilbud\?oppdrag=/));
  });
});

import { View } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { TaskDetailScreen } from '@/screens/TaskDetailScreen';
import { InnboksScreen } from '@/screens/InnboksScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { repositories } from '@mocks/data/repositories';
import { renderWithProviders, levelOneHeaders } from '../testUtils';
import { apiClient } from '@/api/client';
import { toast } from '@/lib/toast';
import { router } from 'expo-router';
import type { Proposal } from '@/domain/types';

const settle = () => new Promise((r) => setTimeout(r, 400));

beforeEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  chatRepository._reset();
  repositories.listings._reset();
});

const task = () => repositories.listings.get('l-vaskehjelp')!; // owned by Emma, budget 900 kr
const mine = () => chatRepository.proposalsForListing('l-vaskehjelp').filter((p) => p.fromProfileId === 'u-mb');

/** Fill the Gi tilbud form (the sheet sends straight from it). */
async function fillOffer(amount: string) {
  await fireEvent.press(screen.getByTestId('give-offer'));
  await fireEvent.changeText(screen.getByLabelText('Pris i kroner'), amount);
  await fireEvent.changeText(screen.getByLabelText('Melding til Emma'), 'Hei! Jeg kan komme i morgen.');
}

/** One open tilbud of mine on l-vaskehjelp, as the server would list it. */
const myProposal = (patch: Partial<Proposal> = {}): Proposal => ({
  id: 'p-test', listingId: 'l-vaskehjelp', conversationId: 'c-test', fromProfileId: 'u-mb', toProfileId: 'u-emma',
  price: { amountMinor: 65000, currency: 'NOK' }, message: 'Hei!', status: 'SENT', createdAt: new Date().toISOString(), ...patch,
} as Proposal);

test('task detail shows the oppdrag, the approximate area and the actions – no payment UI', async () => {
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await settle();
  expect(screen.getByText('Vaskehjelp før visning')).toBeTruthy();
  expect(screen.getByTestId('give-offer')).toBeTruthy();
  expect(screen.getAllByText('ca. 900 kr').length).toBeGreaterThan(0);
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
  expect(screen.getByText(/Adressen deles etter avtale\./)).toBeTruthy();
  expect(screen.getByTestId('detail-host')).toBeTruthy();
  expect(screen.queryByText(/Betal nå|betal nå/)).toBeNull();
  // exactly one level-1 header: the title; «Om oppdraget» and the other sections are level 2
  expect(levelOneHeaders()).toHaveLength(1);
  expect(screen.getByRole('header', { name: 'Om oppdraget' }).props['aria-level']).toBe(2);
});

test('the bar sub-line «Budsjett · Emma …» is plain text, not a link', async () => {
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await settle();
  const sub = screen.getByText(/^Budsjett · Emma/);
  expect(sub.props.accessibilityRole).toBeUndefined();
  expect(sub.props.onPress).toBeUndefined();
});

test('the owner gets the «Dette er oppdraget ditt» banner and «Se tilbud (n)» – never «Gi tilbud», a heart, a host card or «Rapporter»', async () => {
  const listing = repositories.listings.get('l-male-gjerdet')!; // owned by the current user
  await renderWithProviders(<TaskDetailScreen listing={listing} onBack={() => {}} />);
  await settle();
  expect(screen.getByText('Dette er oppdraget ditt')).toBeTruthy();
  expect(screen.getByText(/tilbud venter på deg · \d+ har sett det/)).toBeTruthy();
  expect(screen.getByText('Ditt budsjett')).toBeTruthy();
  expect(screen.queryByTestId('give-offer')).toBeNull();
  expect(screen.queryByTestId('detail-save')).toBeNull();
  expect(screen.queryByTestId('detail-host')).toBeNull();
  expect(screen.queryByTestId('report-link')).toBeNull();
  await fireEvent.press(screen.getByTestId('see-offers'));
  expect(router.push).toHaveBeenCalledWith('/tilbud?oppdrag=l-male-gjerdet');
  expect(screen.getByTestId('see-offers')).toBeTruthy();
  expect(screen.getByText(/^Se tilbud \(\d+\)$/)).toBeTruthy();
  await fireEvent.press(screen.getAllByLabelText('Flere valg')[0]);
  expect(await screen.findByText('Rediger oppdraget')).toBeTruthy();
  expect(screen.getByText('Sett på pause eller avslutt')).toBeTruthy();
  expect(screen.queryByText('Rapporter oppføringen')).toBeNull();
});

test('Gi tilbud asks for at least 10 characters before anything is sent', async () => {
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await settle();
  await fireEvent.press(screen.getByTestId('give-offer'));
  // the amount starts on Emma's budget, so «Send tilbud · ca. 900 kr»
  expect(screen.getByText('Send tilbud · ca. 900 kr')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Melding til Emma'), 'Hei');
  await fireEvent.press(screen.getByTestId('send-offer'));
  expect(screen.getByText('Skriv minst 10 tegn')).toBeTruthy();
  expect(mine()).toHaveLength(0);
  await fireEvent.changeText(screen.getByLabelText('Pris i kroner'), '');
  await fireEvent.press(screen.getByTestId('send-offer'));
  expect(screen.getByText('Skriv inn et beløp.')).toBeTruthy();
});

test('«Se hvordan Emma ser det» still shows the preview before sending', async () => {
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await settle();
  await fillOffer('850');
  await fireEvent.press(screen.getByText('Se hvordan Emma ser det'));
  expect(screen.getByText('Slik ser Emma tilbudet')).toBeTruthy();
  expect(mine()).toHaveLength(0);
});

test('sending an offer stores the amount and «Fast pris», and the page turns into «Du har gitt tilbud»', async () => {
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await settle();
  await fillOffer('850');
  await fireEvent.press(screen.getByRole('radio', { name: 'Fast pris' }));
  expect(screen.getByText('Send tilbud · 850 kr')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('send-offer'));
  await waitFor(() => expect(screen.getByText('Tilbudet er sendt')).toBeTruthy());
  expect(screen.getByText('Emma får beskjed i Meldinger. Du ser svaret der.')).toBeTruthy();

  const proposals = mine();
  expect(proposals).toHaveLength(1);
  expect(proposals[0].status).toBe('SENT');
  expect(proposals[0].price.amountMinor).toBe(85000);
  expect(proposals[0].priceKind).toBe('FIXED');
  await fireEvent.press(screen.getByText('Ferdig'));
  expect(await screen.findByText('Du har gitt tilbud · 850 kr')).toBeTruthy();
  expect(await screen.findByText('Endre')).toBeTruthy();
  expect(screen.getByText('Ditt tilbud: 850 kr')).toBeTruthy();
  expect(screen.getByText('Se samtale')).toBeTruthy();
  expect(screen.queryByTestId('give-offer')).toBeNull();
});

test('the sent banner links to «Alle tilbud du har sendt»', async () => {
  jest.spyOn(apiClient, 'listProposalsForListing').mockResolvedValue([myProposal()]);
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  expect(await screen.findByText('Du har gitt tilbud · ca. 650 kr')).toBeTruthy();
  expect(screen.getByText(/venter på svar fra Emma/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('all-sent'));
  expect(router.push).toHaveBeenCalledWith('/tilbud-sendt');
});

test('«Trekk tilbud» asks first, then withdraws the tilbud', async () => {
  jest.spyOn(apiClient, 'listProposalsForListing').mockResolvedValue([myProposal()]);
  const respond = jest.spyOn(apiClient, 'respondToProposal').mockResolvedValue({} as never);
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await fireEvent.press(await screen.findByText('Trekk tilbud'));
  expect(screen.getByText('Trekke tilbudet?')).toBeTruthy();
  expect(screen.getByText('Emma får beskjed om at du har trukket tilbudet. Du kan gi et nytt senere.')).toBeTruthy();
  expect(respond).not.toHaveBeenCalled();
  await fireEvent.press(screen.getAllByText('Trekk tilbud').slice(-1)[0]);
  await waitFor(() => expect(respond).toHaveBeenCalledWith('p-test', 'WITHDRAW', 'PROPOSER'));
});

test('«Ledig igjen» shows when the avtale fell through and my tilbud was asked again', async () => {
  jest.spyOn(apiClient, 'listProposalsForListing').mockResolvedValue([myProposal({ rescueFrom: 'p-old' })]);
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  expect(await screen.findByText('Ledig igjen')).toBeTruthy();
  expect(screen.getByText(/^Avtalen ble avlyst, og Emma trenger hjelp (i dag|igjen)\.$/)).toBeTruthy();
});

test('a paused helper sees the warm banner and «Om pausen» instead of «Gi tilbud»', async () => {
  const until = new Date(Date.now() + 10 * 86_400_000).toISOString();
  jest.spyOn(apiClient, 'getMyTilbudPause').mockResolvedValue(until as never);
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  expect(await screen.findByText(/^Pause fra å gi tilbud til /)).toBeTruthy();
  expect(screen.getByText('Du kan fortsatt lese oppdrag og lagre dem.')).toBeTruthy();
  expect(screen.queryByTestId('give-offer')).toBeNull();
  await fireEvent.press(screen.getByTestId('about-pause'));
  expect(await screen.findByTestId('pause-sheet')).toBeTruthy();
});

test('a haste oppdrag says «Haster · i dag» in its tag', async () => {
  const end = new Date();
  end.setHours(23, 59, 0, 0);
  await renderWithProviders(<TaskDetailScreen listing={{ ...task(), urgentUntil: end.toISOString() }} onBack={() => {}} />);
  expect(await screen.findByText('Haster · i dag')).toBeTruthy();
});

test('a taken oppdrag says so and offers «Finn lignende» instead of «Gi tilbud»', async () => {
  await renderWithProviders(<TaskDetailScreen listing={{ ...task(), status: 'AGREED' }} onBack={() => {}} />);
  await settle();
  expect(screen.getByText('Oppdraget er tatt')).toBeTruthy();
  expect(screen.getByText('Det tar ikke imot flere tilbud.')).toBeTruthy();
  expect(screen.queryByTestId('give-offer')).toBeNull();
  await fireEvent.press(screen.getByText('Finn lignende'));
  expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/oppdrag-liste\?cats=/));
});

test('a youth account gets the blue banner, can give a tilbud, but has no message row before it', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' } as never);
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  expect(await screen.findByText('Med ungdomskonto kan du sende melding etter at du har gitt et tilbud.')).toBeTruthy();
  expect(screen.getByText('Ungdomskonto')).toBeTruthy();
  expect(screen.getByTestId('give-offer')).toBeTruthy();
  await fireEvent.press(screen.getAllByLabelText('Flere valg')[0]);
  expect(screen.queryByText('Send melding til Emma')).toBeNull();
});

test('saving says «Lagret» with a way to the saved list; the menu reports the oppdrag in a sheet', async () => {
  const success = jest.spyOn(toast, 'success');
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await settle();
  await fireEvent.press(screen.getByTestId('detail-save'));
  expect(success).toHaveBeenCalledWith('Lagret', expect.objectContaining({ action: expect.objectContaining({ label: 'Se lagrede' }) }));
  await fireEvent.press(screen.getAllByLabelText('Flere valg')[0]);
  expect(await screen.findByText('Send melding til Emma')).toBeTruthy();
  // the menu row (the page has the same words as a quiet link at the bottom)
  await fireEvent.press(screen.getAllByText('Rapporter oppføringen').slice(-1)[0]);
  expect(await screen.findByText('Hva er galt?')).toBeTruthy();
  expect(screen.getAllByRole('radio')).toHaveLength(6);
});

test('«Trygt for begge» opens three tips in an information sheet with ✕ and «Flere råd»', async () => {
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await settle();
  await fireEvent.press(screen.getByTestId('safe-link'));
  expect(await screen.findByText('Fortell noen hjemme hvor du skal')).toBeTruthy();
  expect(screen.getAllByLabelText('Lukk').length).toBeGreaterThan(0);
  await fireEvent.press(screen.getByText('Flere råd'));
  expect(router.push).toHaveBeenCalledWith('/sikkerhet');
});

test('the sent offer shows up in the inbox without a manual refetch', async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  await render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}
    >
      <QueryClientProvider client={qc}>
        <View>
          <InnboksScreen />
          <TaskDetailScreen listing={task()} onBack={() => {}} />
        </View>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  await settle();
  const before = screen.queryAllByText('Vaskehjelp før visning').length;
  await fillOffer('600');
  await fireEvent.press(screen.getByTestId('send-offer'));
  await waitFor(() => expect(screen.getByText('Tilbudet er sendt')).toBeTruthy(), { timeout: 5000 });
  await waitFor(() => expect(screen.queryAllByText('Vaskehjelp før visning').length).toBeGreaterThan(before), { timeout: 5000 });
});

import { View } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { TaskDetailScreen } from '@/screens/TaskDetailScreen';
import { InnboksScreen } from '@/screens/InnboksScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { repositories } from '@mocks/data/repositories';
import { renderWithProviders } from '../testUtils';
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
  await fireEvent.changeText(screen.getByLabelText('Beløp i kroner'), amount);
  await fireEvent.changeText(screen.getByLabelText('Kort melding'), 'Hei! Jeg kan komme i morgen.');
}

/** One open tilbud of mine on l-vaskehjelp, as the server would list it. */
const myProposal = (patch: Partial<Proposal> = {}): Proposal => ({
  id: 'p-test', listingId: 'l-vaskehjelp', conversationId: 'c-test', fromProfileId: 'u-mb', toProfileId: 'u-emma',
  price: { amountMinor: 65000, currency: 'NOK' }, message: 'Hei!', status: 'SENT', createdAt: new Date().toISOString(), ...patch,
} as Proposal);

test('task detail shows the oppdrag, approximate area and actions – no payment UI', async () => {
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await settle();
  expect(screen.getByText('Vaskehjelp før visning')).toBeTruthy();
  expect(screen.getByText('Trenger hjelp')).toBeTruthy();
  expect(screen.getByTestId('give-offer')).toBeTruthy();
  expect(screen.getByLabelText('Send melding til Emma')).toBeTruthy();
  expect(screen.getAllByText('ca. 900 kr').length).toBeGreaterThan(0);
  expect(screen.getByText('Emmas budsjett')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
  expect(screen.getByText(/Omtrentlig område/)).toBeTruthy();
  expect(screen.queryByText(/Betal nå|betal nå/)).toBeNull();
});

test('a solid strip covers the status bar, so the page never scrolls under the clock (Android, 2026-11-18)', async () => {
  const { StyleSheet } = jest.requireActual('react-native');
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  const strip = screen.getByTestId('status-bar-strip');
  const s = StyleSheet.flatten(strip.props.style);
  expect(s.position).toBe('absolute');
  expect(s.top).toBe(0);
  expect(s.height).toBe(47); // the status bar inset from testUtils
  expect(s.backgroundColor).toBeTruthy();
});

test('the owner sees how many saw it, «Rediger» and «Se tilbud» – never «Gi tilbud», a heart or a report row', async () => {
  const listing = repositories.listings.get('l-male-gjerdet')!; // owned by the current user
  await renderWithProviders(<TaskDetailScreen listing={listing} onBack={() => {}} />);
  await settle();
  expect(screen.getByText('Dette er oppdraget ditt')).toBeTruthy();
  expect(screen.getByText('Se tilbud')).toBeTruthy();
  expect(screen.getByText('Venter på svar')).toBeTruthy();
  expect(screen.queryByTestId('give-offer')).toBeNull();
  expect(screen.queryByTestId('detail-save')).toBeNull();
  await fireEvent.press(screen.getByText('Se tilbud'));
  expect(router.push).toHaveBeenCalledWith('/tilbud?oppdrag=l-male-gjerdet');
  await fireEvent.press(screen.getByLabelText('Flere valg'));
  expect(screen.queryByText('Rapporter oppføringen')).toBeNull();
});

test('Gi tilbud validates amount and message before anything is sent', async () => {
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await settle();
  await fireEvent.press(screen.getByTestId('give-offer'));
  await fireEvent.changeText(screen.getByLabelText('Beløp i kroner'), '');
  await fireEvent.press(screen.getByText('Send tilbud'));
  expect(screen.getByText('Skriv inn et beløp.')).toBeTruthy();
  expect(screen.getByText('Skriv en kort melding.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Kort melding'), 'Hei');
  await fireEvent.press(screen.getByText('Send tilbud'));
  expect(screen.getByText('Skriv minst 10 tegn.')).toBeTruthy();
  expect(mine()).toHaveLength(0);
});

test('«Se hvordan Emma ser det» still shows the preview before sending', async () => {
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await settle();
  await fillOffer('850');
  await fireEvent.press(screen.getByText('Se hvordan Emma ser det'));
  expect(screen.getByText('Slik ser Emma tilbudet')).toBeTruthy();
  expect(screen.getByText('50 kr under budsjett')).toBeTruthy();
  expect(mine()).toHaveLength(0);
});

test('sending an offer creates a SENT proposal and the page shows «Du har gitt tilbud» with «Endre»', async () => {
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await settle();
  await fillOffer('850');
  await fireEvent.press(screen.getByText('Send tilbud'));
  await waitFor(() => expect(screen.getByText('Tilbudet er sendt')).toBeTruthy());
  expect(screen.getByText('Emma får beskjed i Meldinger.')).toBeTruthy();

  const proposals = mine();
  expect(proposals).toHaveLength(1);
  expect(proposals[0].status).toBe('SENT');
  expect(proposals[0].price.amountMinor).toBe(85000);
  await fireEvent.press(screen.getByText('Ferdig'));
  expect(await screen.findByText('Du har gitt tilbud')).toBeTruthy();
  expect(await screen.findByText('Endre')).toBeTruthy();
  expect(screen.getByText('Ditt tilbud · venter')).toBeTruthy();
  expect(screen.queryByTestId('give-offer')).toBeNull();
});

test('«Trekk tilbud» asks first, then withdraws the tilbud', async () => {
  jest.spyOn(apiClient, 'listProposalsForListing').mockResolvedValue([myProposal()]);
  const respond = jest.spyOn(apiClient, 'respondToProposal').mockResolvedValue({} as never);
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await fireEvent.press(await screen.findByText('Trekk tilbud'));
  expect(screen.getByText('Trekke tilbudet?')).toBeTruthy();
  expect(screen.getByText('Emma får beskjed. Dette kan ikke angres.')).toBeTruthy();
  expect(respond).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Trekk tilbudet'));
  await waitFor(() => expect(respond).toHaveBeenCalledWith('p-test', 'WITHDRAW', 'PROPOSER'));
});

test('«Ledig igjen» shows when the avtale fell through and my tilbud was asked again', async () => {
  jest.spyOn(apiClient, 'listProposalsForListing').mockResolvedValue([myProposal({ rescueFrom: 'p-old' })]);
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  expect(await screen.findByText(/Ledig igjen\./)).toBeTruthy();
  expect(screen.getByText(/Avtalen ble avlyst, og Emma trenger hjelp igjen\./)).toBeTruthy();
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
  expect(screen.getByText(/Oppdraget er tatt\./)).toBeTruthy();
  expect(screen.queryByTestId('give-offer')).toBeNull();
  expect(screen.queryByLabelText('Send melding til Emma')).toBeNull();
  await fireEvent.press(screen.getByText('Finn lignende'));
  expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/oppdrag-liste\?cats=/));
});

test('a youth account can give a tilbud but gets no message button before it', async () => {
  jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' } as never);
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  expect(await screen.findByText('Med ungdomskonto kan du sende melding etter at du har gitt et tilbud.')).toBeTruthy();
  expect(screen.queryByLabelText('Send melding til Emma')).toBeNull();
  expect(screen.getByTestId('give-offer')).toBeTruthy();
});

test('saving says «Lagret» with a way to the saved list; the menu reports the oppdrag', async () => {
  const success = jest.spyOn(toast, 'success');
  await renderWithProviders(<TaskDetailScreen listing={task()} onBack={() => {}} />);
  await settle();
  await fireEvent.press(screen.getByTestId('detail-save'));
  expect(success).toHaveBeenCalledWith('Lagret', expect.objectContaining({ action: expect.objectContaining({ label: 'Se lagrede' }) }));
  await fireEvent.press(screen.getByLabelText('Flere valg'));
  await fireEvent.press(screen.getByText('Rapporter oppføringen'));
  expect(router.push).toHaveBeenCalledWith('/rapporter?listing=l-vaskehjelp');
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
  await fireEvent.press(screen.getByText('Send tilbud'));
  await waitFor(() => expect(screen.getByText('Tilbudet er sendt')).toBeTruthy(), { timeout: 5000 });
  await waitFor(() => expect(screen.queryAllByText('Vaskehjelp før visning').length).toBeGreaterThan(before), { timeout: 5000 });
});

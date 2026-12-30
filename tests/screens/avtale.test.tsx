import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AvtaleSammendragScreen } from '@/screens/AvtaleSammendragScreen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { trustedContacts } from '@/lib/trustedContacts';
import { chatRepository } from '@mocks/data/chatRepository';
import { repositories } from '@mocks/data/repositories';
import { renderWithProviders } from '../testUtils';

beforeEach(async () => {
  chatRepository._reset();
  repositories.listings._reset();
  await AsyncStorage.clear();
  trustedContacts._reset();
});

// p-martin-flytting: Martin's accepted offer on my "Hjelp med flytting"
const ID = 'p-martin-flytting';
const inDays = (n: number, h = 10) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(h, 0, 0, 0);
  return d.toISOString();
};

test('shows the ink hero, the four tiles, the job, the facts and Martin with «Chat»', async () => {
  chatRepository.patchAgreement(ID, { scheduledAt: inDays(3) });
  await renderWithProviders(<AvtaleSammendragScreen proposalId={ID} />);
  expect(await screen.findByText('Avtalen er klar')).toBeTruthy();
  expect(await screen.findByText(/^Martin hjelper deg \S+ kl\. 10:00$/)).toBeTruthy();
  expect(screen.getByText('Om 3 dager. Vi minner deg på det kvelden før.')).toBeTruthy();
  for (const tile of ['Kalender', 'Del trygt', 'Ny tid', 'Gjør fast']) expect(screen.getByLabelText(tile)).toBeTruthy();
  expect(screen.getByText(/^Låst avtale · inngått /)).toBeTruthy();
  expect(await screen.findByText('Martin Solberg')).toBeTruthy();
  expect(screen.getByText('Adressen ligger i chatten')).toBeTruthy();
  expect(screen.getByText('ca. 1 500 kr')).toBeTruthy();
  expect(screen.getByText('Betales direkte til Martin etter jobben')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
  expect(screen.getByLabelText('Åpne chat')).toBeTruthy();
});

test('before the job day «Jobbdagen» is not a link and says when it opens', async () => {
  chatRepository.patchAgreement(ID, { scheduledAt: inDays(3) });
  await renderWithProviders(<AvtaleSammendragScreen proposalId={ID} />);
  expect(await screen.findByTestId('av-jobday-soon')).toBeTruthy();
  // findBy: under a loaded full run the opening line can arrive one render after the card
  expect(await screen.findByText(/^Åpner \S+ morgen – da ser du når Martin er på vei og framme\.$/, {}, { timeout: 5000 })).toBeTruthy();
  expect(screen.queryByTestId('av-jobday')).toBeNull();
});

test('on the job day «Jobbdagen» opens the live view', async () => {
  chatRepository.patchAgreement(ID, { scheduledAt: inDays(0, 23) });
  await renderWithProviders(<AvtaleSammendragScreen proposalId={ID} />);
  expect(await screen.findByText('Se når Martin er på vei og framme')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('av-jobday'));
  expect(router.push).toHaveBeenCalledWith(`/jobbdag/${ID}`);
});

test('«Del trygt» lists the saved trusted contacts and can add one', async () => {
  jest.spyOn(Date, 'now').mockReturnValueOnce(1).mockReturnValueOnce(2);
  trustedContacts.add('Ola Bakken', '900 00 000', 'Familie');
  trustedContacts.add('Nora Sand', '911 11 111', 'Venn');
  await renderWithProviders(<AvtaleSammendragScreen proposalId={ID} />);
  await screen.findByText('Avtalen er klar');
  await fireEvent.press(screen.getByLabelText('Del trygt'));
  expect(screen.getByText('Del med trygg kontakt')).toBeTruthy();
  expect(screen.getByText('Trygg kontakt · familie')).toBeTruthy();
  expect(screen.getByText('Ikke del')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Ola Bakken'));
  expect(screen.getByText('Del med 1 kontakt')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('share-go'));
  await waitFor(() => expect(screen.getByLabelText('Delt')).toBeTruthy());

  await fireEvent.press(screen.getByLabelText('Delt'));
  await fireEvent.press(screen.getByText('Legg til trygg kontakt'));
  expect(router.push).toHaveBeenCalledWith('/trygge-kontakter');
});

test('«Avlys avtalen» in «…» needs a reason, then cancels and shows the grey hero', async () => {
  await renderWithProviders(<AvtaleSammendragScreen proposalId={ID} />);
  await screen.findByText('Avtalen er klar');
  await fireEvent.press(screen.getByLabelText('Flere valg'));
  expect(screen.getByText('Lagre som PDF')).toBeTruthy();
  expect(await screen.findByText('Se tilbudet fra Martin', {}, { timeout: 5000 })).toBeTruthy();
  await fireEvent.press(await screen.findByText('Avlys avtalen'));
  expect(await screen.findByText('Avlyse avtalen?')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('cancel-go'));
  expect(screen.getByText('Velg en grunn')).toBeTruthy();
  expect(chatRepository.getProposal(ID)?.status).toBe('ACCEPTED');
  await fireEvent.press(screen.getByText('Planene er endret'));
  await fireEvent.press(screen.getByTestId('cancel-go'));
  await waitFor(() => expect(chatRepository.getProposal(ID)?.status).toBe('CANCELLED'));
  expect(chatRepository.getAgreement(ID)?.cancelReason).toBe('Planene er endret');
  expect(await screen.findByText('Avtalen er avlyst')).toBeTruthy();
  expect(screen.getByText(/^Avlyst .* · planene er endret$/)).toBeTruthy();
  // a cancelled avtale has no tiles and no Jobbdagen
  expect(screen.queryByText('Jobbdagen')).toBeNull();
  expect(screen.queryByLabelText('Ny tid')).toBeNull();
  await fireEvent.press(screen.getByText('Se andre tilbud'));
  expect(router.replace).toHaveBeenCalledWith(`/tilbud?oppdrag=${chatRepository.getProposal(ID)!.listingId}`);
});

test('«Gjør fast» asks how often and until when, and sends it to Martin', async () => {
  chatRepository.patchAgreement(ID, { scheduledAt: inDays(3) });
  await renderWithProviders(<AvtaleSammendragScreen proposalId={ID} />);
  await screen.findByText('Avtalen er klar');
  await fireEvent.press(screen.getByLabelText('Gjør fast'));
  expect(screen.getByText('Gjør avtalen fast')).toBeTruthy();
  expect(screen.getByText('Hver uke')).toBeTruthy();
  expect(screen.getByText('Ingen sluttdato')).toBeTruthy();
  await fireEvent.press(screen.getByText('Annenhver'));
  await fireEvent.press(screen.getByText('Send til Martin'));
  await waitFor(() => expect(chatRepository.getAgreement(ID)?.repeatEveryDays).toBe(14));
});

test('a finished job says «Jobben er gjort» and asks for a review', async () => {
  repositories.listings.setStatus(chatRepository.getProposal(ID)!.listingId, 'COMPLETED');
  await renderWithProviders(<AvtaleSammendragScreen proposalId={ID} />);
  expect(await screen.findByText('Jobben er gjort')).toBeTruthy();
  expect(await screen.findByText(/^Martin hjalp deg /)).toBeTruthy();
  await fireEvent.press(screen.getByText('Gi vurdering'));
  expect(router.push).toHaveBeenCalledWith(`/vurder/${ID}`);
});

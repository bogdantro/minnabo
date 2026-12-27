import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { MottatteTilbudScreen } from '@/screens/MottatteTilbudScreen';
import { SammenlignTilbudScreen } from '@/screens/SammenlignTilbudScreen';
import { TilbudDetaljScreen } from '@/screens/TilbudDetaljScreen';
import { AvtaleSammendragScreen } from '@/screens/AvtaleSammendragScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { CURRENT_USER_ID } from '@mocks/data/seedChat';
import { repositories } from '@mocks/data/repositories';
import { renderWithProviders } from '../testUtils';

const settle = () => new Promise((r) => setTimeout(r, 400));

test('Mottatte tilbud opens on the oppdrag with new tilbud and lists them with the payment note', async () => {
  await renderWithProviders(<MottatteTilbudScreen />);
  await settle();
  expect(screen.getAllByText('Mottatte tilbud').length).toBeGreaterThan(0);
  expect(screen.getByText('Male gjerdet')).toBeTruthy();
  expect(screen.getByText('3 tilbud · 3 nye')).toBeTruthy();
  expect(screen.getByText('Velg to eller tre for å sammenligne.')).toBeTruthy();
  expect(await screen.findByLabelText(/^Tilbud fra Martin.*nytt$/)).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
});

test('Mottatte tilbud: ticking two tilbud shows the compare bar, which opens Sammenlign with just those', async () => {
  const { router } = jest.requireMock('expo-router');
  await renderWithProviders(<MottatteTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  await fireEvent.press(screen.getByLabelText(/^Sammenlign Martin/));
  expect(screen.getByText('1 valgt')).toBeTruthy();
  expect(screen.getByText('Velg én til')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(/^Sammenlign Emma/));
  expect(screen.getByText('2 valgt')).toBeTruthy();
  await fireEvent.press(screen.getByText('Sammenlign 2'));
  expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/tilbud\/sammenlign\/l-male-gjerdet\?valgt=p-gjerde-martin,p-gjerde-emma$/));
});

test('Mottatte tilbud: «Lavest pris» puts the cheapest tilbud first, and «Nye» with none new shows «Vis alle»', async () => {
  await renderWithProviders(<MottatteTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  await fireEvent.press(screen.getByLabelText('Sorter, nå Anbefalt'));
  await fireEvent.press(screen.getByLabelText('Lavest pris'));
  const rows = screen.getAllByLabelText(/^Tilbud fra /).map((r) => r.props.accessibilityLabel as string);
  expect(rows[0]).toMatch(/Martin/);
  expect(rows[rows.length - 1]).toMatch(/Emma/);
  await fireEvent.press(screen.getByRole('tab', { name: 'Besvart' }));
  expect(screen.getByText('Ingen besvarte tilbud')).toBeTruthy();
  await fireEvent.press(screen.getByText('Vis alle'));
  expect(screen.getAllByLabelText(/^Tilbud fra /)).toHaveLength(3);
});

test('Mottatte tilbud: «Bytt oppdrag» in the menu switches to another of my oppdrag', async () => {
  const gjerde = repositories.listings.get('l-male-gjerdet')!;
  repositories.listings.add({ ...gjerde, id: 'l-test-ved', title: 'Bære inn ved', status: 'PUBLISHED' });
  await renderWithProviders(<MottatteTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  await fireEvent.press(screen.getByLabelText('Flere valg'));
  await fireEvent.press(screen.getByText('Bytt oppdrag'));
  expect(screen.getByText('Dine oppdrag')).toBeTruthy();
  const rows = screen.getAllByLabelText(/, (\d+ tilbud|Ingen tilbud ennå|Fullført)/);
  expect(rows.length).toBeGreaterThan(1);
  await fireEvent.press(screen.getByLabelText('Bære inn ved, Ingen tilbud ennå'));
  expect(screen.queryByText('Male gjerdet')).toBeNull();
  expect(screen.getByText('Ingen tilbud ennå')).toBeTruthy();
  expect(screen.getByText('Få flere tilbud')).toBeTruthy();
});

test('Sammenlign shows the open tilbud side by side and ticks the lowest price', async () => {
  await renderWithProviders(<SammenlignTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  expect(screen.getAllByText('Sammenlign').length).toBeGreaterThan(0);
  expect(screen.getByText('Male gjerdet')).toBeTruthy();
  expect(screen.getAllByRole('radio')).toHaveLength(3);
  expect(screen.getByText(/1.900.kr/)).toBeTruthy();
  expect(screen.getByText(/2.600.kr/)).toBeTruthy();
  expect(screen.getAllByLabelText('Best').length).toBeGreaterThan(0);
  expect(screen.getByText('Fullførte jobber')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
});

test('Sammenlign shows only the tilbud ticked on Mottatte tilbud', async () => {
  await renderWithProviders(<SammenlignTilbudScreen listingId="l-male-gjerdet" picked={['p-gjerde-martin', 'p-gjerde-emma']} />);
  await settle();
  expect(screen.getAllByRole('radio')).toHaveLength(2);
  expect(screen.queryByText(/2.200.kr/)).toBeNull();
});

test('Sammenlign: picking a neighbour enables «Godta …», which accepts right there', async () => {
  await renderWithProviders(<SammenlignTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  expect(screen.getByText('Velg ett tilbud')).toBeTruthy();
  await fireEvent.press(await screen.findByLabelText(/^Martin.*1.900.kr$/));
  await fireEvent.press(screen.getByText('Godta Martin'));
  expect(screen.getByText('Godta Martin?')).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox'));
  await fireEvent.press(screen.getByLabelText('Bekreft og godta'));
  await waitFor(() => expect(chatRepository.getProposal('p-gjerde-martin')?.status).toBe('ACCEPTED'));
  await waitFor(() => expect(screen.getByText('Avtalen er inngått')).toBeTruthy());
});

test('Godta needs the acknowledgement, then creates an agreement and shows the success screen', async () => {
  await renderWithProviders(<TilbudDetaljScreen proposalId="p-gjerde-martin" />);
  await settle();
  expect(await screen.findByText('Tilbud fra Martin')).toBeTruthy();
  await fireEvent.press(screen.getByText('Godta tilbud'));
  expect(screen.getByText('Godta tilbudet?')).toBeTruthy();
  expect(screen.getAllByText(/MinNabo håndterer ikke betaling/).length).toBeGreaterThan(1);

  await fireEvent.press(screen.getByLabelText('Bekreft og godta'));
  expect(screen.getByText('Kryss av for å bekrefte.')).toBeTruthy();
  expect(chatRepository.getProposal('p-gjerde-martin')?.status).toBe('SENT');

  await fireEvent.press(screen.getByRole('checkbox'));
  await fireEvent.press(screen.getByLabelText('Bekreft og godta'));
  await waitFor(() => expect(chatRepository.getProposal('p-gjerde-martin')?.status).toBe('ACCEPTED'));
  await waitFor(() => expect(screen.getByText('Avtalen er inngått')).toBeTruthy());
  expect(chatRepository.getAgreement('p-gjerde-martin')).toBeDefined();

  await renderWithProviders(<AvtaleSammendragScreen proposalId="p-gjerde-martin" />);
  await settle();
  expect(screen.getByText('Avtalen er klar')).toBeTruthy();
});

test('Be om endring needs a topic, then moves the proposal to REVISION_PENDING', async () => {
  await renderWithProviders(<TilbudDetaljScreen proposalId="p-gjerde-emma" />);
  await settle();
  // «Be om endring» moved into the «…» menu (2027)
  await fireEvent.press(screen.getByLabelText('Flere valg'));
  await fireEvent.press(screen.getByText('Be om endring'));
  await fireEvent.press(screen.getByText('Send'));
  expect(screen.getByText('Velg minst én.')).toBeTruthy();

  await fireEvent.press(screen.getByText('Pris'));
  await fireEvent.changeText(screen.getByLabelText('Melding til Emma'), 'Lavere pris takk');
  await fireEvent.press(screen.getByText('Send'));
  await waitFor(() => expect(chatRepository.getProposal('p-gjerde-emma')?.status).toBe('REVISION_PENDING'));
});

test('Avslå is held for "Angre" and only then sent', async () => {
  jest.useFakeTimers();
  try {
    await renderWithProviders(<TilbudDetaljScreen proposalId="p-gjerde-andreas" />);
    await jest.advanceTimersByTimeAsync(400);
    await fireEvent.press(screen.getByText('Avslå'));
    await fireEvent.press(screen.getByText('Prisen passer ikke'));
    await fireEvent.press(screen.getAllByText('Avslå').at(-1)!);
    expect(screen.getByText('Du avslo tilbudet')).toBeTruthy();
    expect(chatRepository.getProposal('p-gjerde-andreas')?.status).toBe('SENT');

    await jest.advanceTimersByTimeAsync(6000);
    await waitFor(() => expect(chatRepository.getProposal('p-gjerde-andreas')?.status).toBe('DECLINED'));
  } finally {
    jest.useRealTimers();
  }
});

test('Sammenlign shows who turns up, and «Flere detaljer» where they live and who can today', async () => {
  chatRepository.patchProposal('p-gjerde-emma', { availableTodayAt: new Date().toISOString() });
  await renderWithProviders(<SammenlignTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  expect(screen.getByText('Møter opp')).toBeTruthy();
  expect(screen.getByText('Kan i dag')).toBeTruthy();
  await fireEvent.press(screen.getByText('Flere detaljer'));
  expect(screen.getByText('Bor i')).toBeTruthy();
  expect(screen.getByText(/^Prisspenn ca\. 1.900–2.600 kr/)).toBeTruthy();
});

test('the header handles the status bar, so the page never scrolls under the clock (Android, 2026-11-18)', async () => {
  await renderWithProviders(<TilbudDetaljScreen proposalId="p-gjerde-emma" />);
  // the title sits in the fixed header above the scroll view, not inside it
  const title = await screen.findByText('Tilbud fra Emma');
  let n = title.parent;
  let inScroll = false;
  while (n) {
    if (n.type === 'RCTScrollView') inScroll = true;
    n = n.parent;
  }
  expect(inScroll).toBe(false);
});

test('the recipient sees the price, «Når og hvor» with the forbehold, and that the address is shared in the chat', async () => {
  await renderWithProviders(<TilbudDetaljScreen proposalId="p-gjerde-andreas" />);
  await settle();
  expect(screen.getByText(/^Hele jobben/)).toBeTruthy();
  expect(screen.getByText('Når og hvor')).toBeTruthy();
  expect(screen.getByText('Forutsetter tørt vær')).toBeTruthy();
  expect(screen.getByText('Adressen deler du i chatten')).toBeTruthy();
  expect(screen.getByText('Still et spørsmål')).toBeTruthy();
});

test('a sender sees «Trekk» and «Endre tilbudet», and withdrawing asks first', async () => {
  chatRepository.patchProposal('p-gjerde-emma', { fromProfileId: CURRENT_USER_ID, toProfileId: 'u-emma' });
  await renderWithProviders(<TilbudDetaljScreen proposalId="p-gjerde-emma" />);
  await settle();
  expect(screen.getByText('Ditt tilbud')).toBeTruthy();
  expect(screen.getByText('Endre tilbudet')).toBeTruthy();
  expect(screen.queryByText('Godta tilbud')).toBeNull();
  await fireEvent.press(screen.getByText('Trekk'));
  expect(screen.getByText('Trekke tilbudet?')).toBeTruthy();
  expect(chatRepository.getProposal('p-gjerde-emma')?.status).toBe('SENT');
  await fireEvent.press(screen.getAllByText('Trekk').at(-1)!);
  await waitFor(() => expect(chatRepository.getProposal('p-gjerde-emma')?.status).toBe('WITHDRAWN'));
});

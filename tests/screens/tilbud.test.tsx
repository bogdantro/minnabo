import { screen, waitFor, fireEvent } from '@testing-library/react-native';
import { MottatteTilbudScreen } from '@/screens/MottatteTilbudScreen';
import { SammenlignTilbudScreen } from '@/screens/SammenlignTilbudScreen';
import { TilbudDetaljScreen } from '@/screens/TilbudDetaljScreen';
import { AvtaleSammendragScreen } from '@/screens/AvtaleSammendragScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { CURRENT_USER_ID } from '@mocks/data/seedChat';
import { repositories } from '@mocks/data/repositories';
import { profileRepository } from '@mocks/data/profileRepository';
import { renderWithProviders } from '../testUtils';

const settle = () => new Promise((r) => setTimeout(r, 400));

test('Mottatte tilbud opens on the oppdrag with new tilbud and lists them with the payment note', async () => {
  await renderWithProviders(<MottatteTilbudScreen />);
  await settle();
  expect(screen.getByText('Mottatte tilbud')).toBeTruthy();
  expect(screen.getByText('Male gjerdet')).toBeTruthy();
  expect(screen.getByText('3 tilbud · 3 nye')).toBeTruthy();
  expect(screen.getByText('Sortert: anbefalt')).toBeTruthy();
  expect(await screen.findByLabelText(/^Tilbud fra Martin.*nytt$/)).toBeTruthy();
  expect(screen.getAllByText('Nytt').length).toBe(3);
  expect(screen.getByText('Anbefalt')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
});

test('Mottatte tilbud: «Sammenlign» turns on ticking, and two ticked open Sammenlign with just those', async () => {
  const { router } = jest.requireMock('expo-router');
  await renderWithProviders(<MottatteTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  await fireEvent.press(screen.getByTestId('mt-cmp-toggle'));
  expect(screen.getByText('Velg to eller tre tilbud')).toBeTruthy();
  expect(screen.getByText('Velg to eller tre')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(/^Velg Martin/));
  expect(screen.getByText('1 valgt · velg én til')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('mt-cmp-go'));
  expect(router.push).not.toHaveBeenCalledWith(expect.stringMatching(/sammenlign/));
  await fireEvent.press(screen.getByLabelText(/^Velg Emma/));
  expect(screen.getByText('2 valgt')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('mt-cmp-go'));
  expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/tilbud\/sammenlign\/l-male-gjerdet\?valgt=p-gjerde-martin,p-gjerde-emma$/));
});

test('Mottatte tilbud: «Lavest pris» puts the cheapest tilbud first', async () => {
  await renderWithProviders(<MottatteTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  await fireEvent.press(screen.getByLabelText('Sorter: Anbefalt'));
  expect(screen.getByText('Sorter tilbudene')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Lavest pris'));
  expect(screen.getByText('Sortert: lavest pris')).toBeTruthy();
  const rows = screen.getAllByLabelText(/^Tilbud fra /).map((r) => r.props.accessibilityLabel as string);
  expect(rows[0]).toMatch(/Martin/);
  expect(rows[rows.length - 1]).toMatch(/Emma/);
});

test('Mottatte tilbud: the oppdrag card switches to another of my oppdrag', async () => {
  const gjerde = repositories.listings.get('l-male-gjerdet')!;
  repositories.listings.add({ ...gjerde, id: 'l-test-ved', title: 'Bære inn ved', status: 'PUBLISHED' });
  await renderWithProviders(<MottatteTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  await fireEvent.press(screen.getByLabelText('Bytt oppdrag. Nå: Male gjerdet'));
  expect(screen.getByText('Dine oppdrag')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Bære inn ved, Ingen tilbud ennå'));
  expect(screen.queryByText('Male gjerdet')).toBeNull();
  expect(screen.getByText('Ingen tilbud ennå')).toBeTruthy();
  await fireEvent.press(screen.getByText('Få flere tilbud'));
  expect(screen.getByText('Gjør det til hasteoppdrag')).toBeTruthy();
  expect(screen.getByText('Del oppdraget')).toBeTruthy();
  expect(screen.getByText('Spør en nabo direkte')).toBeTruthy();
});

test('Mottatte tilbud: «Gjør det til hasteoppdrag» puts the oppdrag on top for the rest of today', async () => {
  const gjerde = repositories.listings.get('l-male-gjerdet')!;
  repositories.listings.add({ ...gjerde, id: 'l-test-haste', title: 'Rake løv', status: 'PUBLISHED', urgentUntil: undefined });
  await renderWithProviders(<MottatteTilbudScreen listingId="l-test-haste" />);
  await settle();
  await fireEvent.press(screen.getByLabelText('Flere valg'));
  await fireEvent.press(screen.getByLabelText('Få flere tilbud, Del oppdraget eller gjør det til hasteoppdrag'));
  await fireEvent.press(screen.getByText('Gjør det til hasteoppdrag'));
  await waitFor(() => expect(repositories.listings.get('l-test-haste')?.urgentUntil).toBeTruthy());
});

test('Mottatte tilbud: back goes to Mine oppføringer when there is no history, and «Slik fungerer tilbud» has a ✕', async () => {
  const { router } = jest.requireMock('expo-router');
  router.canGoBack.mockReturnValueOnce(false);
  await renderWithProviders(<MottatteTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  await fireEvent.press(screen.getByLabelText('Tilbake'));
  expect(router.replace).toHaveBeenCalledWith('/mine');
  await fireEvent.press(screen.getByLabelText('Flere valg'));
  await fireEvent.press(screen.getByText('Slik fungerer tilbud'));
  expect(screen.getByText('1. Naboer gir tilbud')).toBeTruthy();
  expect(screen.getByLabelText('Lukk')).toBeTruthy();
});

test('Sammenlign shows the open tilbud side by side and marks the lowest price, the earliest time and the best rating', async () => {
  await renderWithProviders(<SammenlignTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  expect(screen.getByText('Sammenlign tilbud')).toBeTruthy();
  expect(screen.getByText('Male gjerdet · trykk på en nabo for å velge')).toBeTruthy();
  expect(screen.getAllByRole('radio')).toHaveLength(3);
  expect(screen.getAllByText(/1.900.kr/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/2.600.kr/).length).toBeGreaterThan(0);
  expect(screen.getByText('Lavest')).toBeTruthy();
  for (const row of ['Pris', 'Tidspunkt', 'Varighet', 'Vurdering', 'Fullførte jobber', 'Møter opp', 'Forbehold', 'Bekreftet med Vipps']) {
    expect(screen.getByText(row)).toBeTruthy();
  }
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
});

test('Sammenlign shows only the tilbud ticked on Mottatte tilbud', async () => {
  await renderWithProviders(<SammenlignTilbudScreen listingId="l-male-gjerdet" picked={['p-gjerde-martin', 'p-gjerde-emma']} />);
  await settle();
  expect(screen.getAllByRole('radio')).toHaveLength(2);
  expect(screen.queryByText(/2.200.kr/)).toBeNull();
});

test('Sammenlign: «Godta» waits for a pick, then accepts right there and ends with «Avtalen er klar»', async () => {
  await renderWithProviders(<SammenlignTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  expect(screen.getByText('Velg ett tilbud')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('sm-godta'));
  expect(screen.queryByText('Godta tilbudet fra Martin?')).toBeNull();
  await fireEvent.press(await screen.findByLabelText(/^Martin.*1.900.kr$/));
  expect(screen.getByText(/^Martin · /)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('sm-godta'));
  expect(screen.getByText('Godta tilbudet fra Martin?')).toBeTruthy();
  expect(screen.getByText('De andre får beskjed om at du har valgt en annen.')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('pay-tick'));
  await fireEvent.press(screen.getByTestId('godta-confirm'));
  await waitFor(() => expect(chatRepository.getProposal('p-gjerde-martin')?.status).toBe('ACCEPTED'));
  await waitFor(() => expect(screen.getByText('Martin har fått beskjed.')).toBeTruthy());
});

test('Godta needs the payment tick, then creates the agreement and ends with «Avtalen er klar» in the same sheet', async () => {
  await renderWithProviders(<TilbudDetaljScreen proposalId="p-gjerde-martin" />);
  await settle();
  expect(await screen.findByText('Tilbud fra Martin')).toBeTruthy();
  expect(screen.getByText('Venter på ditt svar')).toBeTruthy();
  await fireEvent.press(screen.getByText('Godta tilbud'));
  expect(screen.getByText('Godta tilbudet fra Martin?')).toBeTruthy();
  expect(screen.getByText('De andre som ga tilbud får beskjed om at du har valgt en annen.')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('godta-confirm'));
  expect(screen.getByText('Kryss av for å gå videre')).toBeTruthy();
  expect(chatRepository.getProposal('p-gjerde-martin')?.status).toBe('SENT');

  await fireEvent.press(screen.getByTestId('pay-tick'));
  await fireEvent.press(screen.getByTestId('godta-confirm'));
  await waitFor(() => expect(chatRepository.getProposal('p-gjerde-martin')?.status).toBe('ACCEPTED'));
  await waitFor(() => expect(screen.getByTestId('godta-done')).toBeTruthy());
  expect(screen.getByText('Martin har fått beskjed. Del adressen i chatten.')).toBeTruthy();
  expect(chatRepository.getAgreement('p-gjerde-martin')).toBeDefined();
});

test('Be om endring (in the «…» menu) sends once a topic is picked and moves the tilbud to REVISION_PENDING', async () => {
  await renderWithProviders(<TilbudDetaljScreen proposalId="p-gjerde-emma" />);
  await settle();
  await fireEvent.press(screen.getByLabelText('Flere valg'));
  await fireEvent.press(screen.getByText('Be om endring'));
  // nothing picked and no message: the button is off
  expect(screen.getByText('Send forespørsel')).toBeTruthy();
  await fireEvent.press(screen.getByText('Send forespørsel'));
  expect(chatRepository.getProposal('p-gjerde-emma')?.status).toBe('SENT');

  await fireEvent.press(screen.getByText('Pris'));
  await fireEvent.changeText(screen.getByLabelText('Melding til Emma'), 'Lavere pris takk');
  await fireEvent.press(screen.getByText('Send forespørsel'));
  await waitFor(() => expect(chatRepository.getProposal('p-gjerde-emma')?.status).toBe('REVISION_PENDING'));
  await waitFor(() => expect(screen.getByText('Endring forespurt')).toBeTruthy());
});

test('Avslå is a confirm sheet with an optional reason, held for «Angre» and only then sent', async () => {
  jest.useFakeTimers();
  try {
    await renderWithProviders(<TilbudDetaljScreen proposalId="p-gjerde-andreas" />);
    await jest.advanceTimersByTimeAsync(400);
    await fireEvent.press(screen.getByText('Avslå'));
    expect(screen.getByText('Avslå tilbudet?')).toBeTruthy();
    // a confirm sheet: no ✕
    expect(screen.queryByLabelText('Lukk')).toBeNull();
    await fireEvent.press(screen.getByText('Prisen passer ikke'));
    await fireEvent.press(screen.getByTestId('avsla-confirm'));
    expect(screen.getByText('Du avslo tilbudet')).toBeTruthy();
    expect(chatRepository.getProposal('p-gjerde-andreas')?.status).toBe('SENT');

    await jest.advanceTimersByTimeAsync(6000);
    await waitFor(() => expect(chatRepository.getProposal('p-gjerde-andreas')?.status).toBe('DECLINED'));
  } finally {
    jest.useRealTimers();
  }
});

test('Historikk is an information sheet with a ✕ and lists when the tilbud was sent and seen', async () => {
  await renderWithProviders(<TilbudDetaljScreen proposalId="p-gjerde-andreas" />);
  await settle();
  expect(screen.getByLabelText(/^Historikk, Sendt /)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('td-hist'));
  expect(screen.getByText('Andreas sendte tilbudet')).toBeTruthy();
  expect(screen.getByLabelText('Lukk')).toBeTruthy();
});

test('the helper card shows rating and jobs from the same profile record as everywhere else', async () => {
  await renderWithProviders(<TilbudDetaljScreen proposalId="p-gjerde-martin" />);
  await settle();
  const martin = profileRepository.getProfile('u-martin');
  if (martin?.rating?.count) {
    expect(screen.getByText(new RegExp(`★ ${martin.rating.average.toFixed(1).replace('.', ',')} \\(${martin.rating.count}\\)`))).toBeTruthy();
  }
  expect(screen.getAllByText(/Bekreftet med Vipps/).length).toBeGreaterThan(0);
});

test('Sammenlign shows who turns up and who can come today', async () => {
  chatRepository.patchProposal('p-gjerde-emma', { availableTodayAt: new Date().toISOString() });
  await renderWithProviders(<SammenlignTilbudScreen listingId="l-male-gjerdet" />);
  await settle();
  expect(screen.getByText('Møter opp')).toBeTruthy();
  expect(screen.getByText('Kan i dag')).toBeTruthy();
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

test('the recipient sees the price, the facts with the forbehold, and that the address is shared in the chat', async () => {
  await renderWithProviders(<TilbudDetaljScreen proposalId="p-gjerde-andreas" />);
  await settle();
  expect(screen.getByText(/^Hele jobben/)).toBeTruthy();
  expect(screen.getByText('Forbehold')).toBeTruthy();
  expect(screen.getByText('Forutsetter tørt vær')).toBeTruthy();
  expect(screen.getByText('Adressen deler du i chatten etter avtale')).toBeTruthy();
  expect(screen.getByText(/MinNabo håndterer ikke betaling/)).toBeTruthy();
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

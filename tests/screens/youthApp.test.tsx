import { screen, waitFor, fireEvent, within } from '@testing-library/react-native';
import { YouthAppScreen } from '@/screens/youth/YouthAppScreen';
import { TaskDetailScreen } from '@/screens/TaskDetailScreen';
import { repositories } from '@mocks/data/repositories';
import { extras } from '@mocks/mockClient';
import { apiClient } from '@/api/client';
import nb from '@/i18n/nb';
import { renderWithProviders, levelOneHeaders } from '../testUtils';

beforeEach(() => {
  jest
    .spyOn(apiClient, 'getMyAccount')
    .mockResolvedValue({ vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '+47 ••• •• 518' });
});
afterEach(() => jest.restoreAllMocks());

/** Meg in the youth bar (the bar is drawn last, so its label is the last match). */
async function openMeg() {
  await fireEvent.press(screen.getAllByText('Meg').at(-1)!);
  await screen.findByText('Mitt');
}

test('youth bar (final 2027): Oppdrag · Fellesskap · Meldinger · Meg – no raised «+», no Legg ut', async () => {
  await renderWithProviders(<YouthAppScreen />);
  for (const t of ['Oppdrag', 'Fellesskap', 'Meldinger', 'Meg']) {
    expect(screen.getAllByText(t).length).toBeGreaterThan(0);
  }
  expect(screen.queryByText('Legg ut')).toBeNull();
  expect(screen.queryByLabelText('Legg ut')).toBeNull();
  expect(screen.getAllByText('Ungdomskonto').length).toBeGreaterThan(0);
  // the greeting is the one header on Hjem
  expect(levelOneHeaders()).toHaveLength(1);
});

test('tapping an oppdrag opens its own page, not a popup', async () => {
  const { router } = require('expo-router');
  const push = jest.spyOn(router, 'push');
  await renderWithProviders(<YouthAppScreen />);
  await fireEvent.press(await screen.findByTestId('youth-job-l-klippe-plen'));
  expect(push).toHaveBeenCalledWith('/oppdrag/l-klippe-plen');
  push.mockRestore();
});

test('on the oppdrag page a youth gets «Gi tilbud» and the note, never «Send melding»', async () => {
  const listing = repositories.listings.get('l-klippe-plen')!;
  await renderWithProviders(<TaskDetailScreen listing={listing} onBack={() => {}} />);
  expect(await screen.findByText(nb.youth.msgAfterOffer)).toBeTruthy();
  expect(screen.getAllByText('Gi tilbud').length).toBeGreaterThan(0);
  expect(screen.queryByText('Send melding')).toBeNull();
});

/** A tilbud this youth has already sent, the way «Gi tilbud» on the oppdrag page leaves it. */
async function sentOffer() {
  const conv = await apiClient.startConversationForListing('l-klippe-plen');
  await apiClient.sendProposal({ conversationId: conv.id, listingId: 'l-klippe-plen', priceAmountMinor: 35000, message: 'Jeg har klipt plen mange ganger før.', scheduledText: 'Fleksibelt', scheduledAt: null });
}

test('Hjem marks an oppdrag with a sent tilbud and counts it under «Mine tilbud»', async () => {
  await sentOffer();
  await renderWithProviders(<YouthAppScreen />);
  const row = await screen.findByTestId('youth-job-l-klippe-plen');
  await waitFor(() => expect(within(row).getByText('Tilbud sendt')).toBeTruthy());
  expect(screen.getByText('1 venter')).toBeTruthy();
});

test('a sent tilbud shows under Mine tilbud and is withdrawn after one confirm', async () => {
  await sentOffer();
  await renderWithProviders(<YouthAppScreen />);
  await openMeg();
  await fireEvent.press(screen.getAllByText('Mine tilbud').at(-1)!);
  expect(await screen.findByText('Klippe plen')).toBeTruthy();
  expect(levelOneHeaders()).toHaveLength(1);
  const withdraw = jest.spyOn(apiClient, 'respondToProposal');
  const id = (await apiClient.listSentProposals())[0].id;
  await fireEvent.press(screen.getByTestId(`youth-withdraw-${id}`));
  expect(await screen.findByText('Trekke tilbudet?')).toBeTruthy();
  expect(withdraw).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Trekk tilbudet nå'));
  await waitFor(() => expect(withdraw).toHaveBeenCalled());
});

test('«Avbryt» on the withdraw question leaves the tilbud alone', async () => {
  await sentOffer();
  await renderWithProviders(<YouthAppScreen />);
  await openMeg();
  await fireEvent.press(screen.getAllByText('Mine tilbud').at(-1)!);
  await screen.findByText('Klippe plen');
  const id = (await apiClient.listSentProposals())[0].id;
  await fireEvent.press(screen.getByTestId(`youth-withdraw-${id}`));
  const withdraw = jest.spyOn(apiClient, 'respondToProposal');
  await fireEvent.press(await screen.findByText('Avbryt'));
  expect(withdraw).not.toHaveBeenCalled();
});

test('«Tilby hjelp» in «Ditt» opens the offer wizard', async () => {
  const { router } = require('expo-router');
  const push = jest.spyOn(router, 'push');
  await renderWithProviders(<YouthAppScreen />);
  await fireEvent.press(await screen.findByText('Tilby hjelp'));
  expect(push).toHaveBeenCalledWith('/legg-ut/tilbyr');
  push.mockRestore();
});

test('«Låst til 18» opens one sheet listing what opens at 18', async () => {
  await renderWithProviders(<YouthAppScreen />);
  await fireEvent.press((await screen.findAllByText('Låst til 18'))[0]);
  const sheet = await screen.findByTestId('youth-lock-sheet');
  for (const r of nb.xUng.lock.rows) expect(within(sheet).getByText(r)).toBeTruthy();
});

test('the area switcher offers own kommune, neighbours and the whole fylke', async () => {
  await renderWithProviders(<YouthAppScreen />);
  await fireEvent.press(await screen.findByLabelText(/Endre område/));
  const sheet = await screen.findByTestId('youth-area-sheet');
  expect(within(sheet).getByText('Bare min kommune')).toBeTruthy();
  expect(within(sheet).getByText('Alle kommuner i fylket')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('youth-reach-2'));
  expect(await screen.findByText('Hele Innlandet')).toBeTruthy();
});

/** The signed-in profile as it is for a youth account: no kommune, since Oppsett is skipped. */
function withoutKommune() {
  const real = apiClient.getProfile.bind(apiClient);
  jest.spyOn(apiClient, 'getProfile').mockImplementation(async (id: string) => {
    const p = await real(id);
    return { ...p, location: { ...p.location, municipality: '', place: '' } };
  });
}

test('a youth account without a kommune is asked for one straight away, not shown oppdrag from everywhere', async () => {
  withoutKommune();
  const list = jest.spyOn(apiClient, 'listListings');
  await renderWithProviders(<YouthAppScreen />);
  expect(await screen.findByText('Hvor vil du se oppdrag?')).toBeTruthy();
  // no unfiltered fetch of every oppdrag in the country while the kommune is missing
  expect(list.mock.calls.every(([params]) => (params?.filter?.municipalities?.length ?? 0) > 0)).toBe(true);
});

// ------------------------------------------------------------
// Ung · Meg (Ny-UngProfil)
// ------------------------------------------------------------
test('Meg: the name is the one header; Mitt and Trygghet hold the rows; Lagrede søk and Utlån open', async () => {
  const { router } = jest.requireMock('expo-router');
  await renderWithProviders(<YouthAppScreen />);
  await openMeg();
  expect(levelOneHeaders()).toHaveLength(1);
  for (const r of ['Mine tilbud', 'Det jeg tilbyr', 'Vurderinger', 'Lagrede søk', 'Utlån', 'Foresatt', 'Personvern', 'Logg ut']) {
    expect(screen.getAllByText(r).length).toBeGreaterThan(0);
  }
  await fireEvent.press(screen.getByText('Lagrede søk'));
  expect(router.push).toHaveBeenCalledWith('/lagrede');
  await fireEvent.press(screen.getByText('Utlån'));
  expect(router.push).toHaveBeenCalledWith('/utlan');
});

test('Meg › «Det jeg tilbyr» opens the offers tab inside the youth app', async () => {
  await renderWithProviders(<YouthAppScreen />);
  await openMeg();
  await fireEvent.press(screen.getByText('Det jeg tilbyr'));
  expect(await screen.findByText('Tilby noe nytt')).toBeTruthy();
});

test('Logg ut asks first', async () => {
  const signOut = jest.spyOn(require('@/auth/session'), 'signOut');
  await renderWithProviders(<YouthAppScreen />);
  await openMeg();
  await fireEvent.press(screen.getByText('Logg ut'));
  expect(await screen.findByText(nb.xUng.meg.logoutTitle)).toBeTruthy();
  expect(signOut).not.toHaveBeenCalled();
});

test('a review waiting for a moderator shows «Til kontroll» without its words', async () => {
  extras.pendingReviews = [{ id: 'r-wait', fromProfileId: 'u-kari', listingId: 'l-klippe-plen', createdAt: new Date().toISOString() }];
  await renderWithProviders(<YouthAppScreen />);
  await openMeg();
  expect(await screen.findByText('1 til kontroll')).toBeTruthy();
  await fireEvent.press(screen.getByText('Vurderinger'));
  const sheet = await screen.findByTestId('youth-reviews-sheet');
  expect(within(sheet).getByText('Til kontroll')).toBeTruthy();
  expect(within(sheet).getByText(nb.xUng.meg.checkingBody)).toBeTruthy();
});

test('Foresatt › «Fjern koblingen» asks first, says «Hen» and only then unlinks', async () => {
  extras.guardian = { youth: true, guardians: [{ id: 'link-g', name: 'Frida Foresatt' }], youths: [] };
  const unlink = jest.spyOn(apiClient, 'unlinkGuardian');
  await renderWithProviders(<YouthAppScreen />);
  await openMeg();
  expect(await screen.findByText('Frida Foresatt får beskjed')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('youth-guardian-row'));
  await fireEvent.press(await screen.findByTestId('youth-unlink-link-g'));
  expect(await screen.findByText('Fjerne koblingen til foresatt?')).toBeTruthy();
  expect(screen.getByText(nb.xUng.meg.rmBody('Frida Foresatt'))).toBeTruthy();
  expect(nb.xUng.meg.rmBody('Frida Foresatt')).toContain('Hen får vite');
  expect(unlink).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Fjern'));
  await waitFor(() => expect(unlink).toHaveBeenCalledWith('link-g'));
});

test('Foresatt without a link: a code for a parent is made in the sheet', async () => {
  const make = jest.spyOn(apiClient, 'createGuardianCode');
  await renderWithProviders(<YouthAppScreen />);
  await openMeg();
  await fireEvent.press(screen.getByTestId('youth-guardian-row'));
  await fireEvent.press(await screen.findByText('Lag kode til en forelder'));
  await waitFor(() => expect(make).toHaveBeenCalled());
  expect(await screen.findByText('ABC 234')).toBeTruthy();
});

test('the profile picture sheet has «Ta bilde» and «Velg fra bilder», and a picked photo is saved at once', async () => {
  const uploads = require('@/lib/uploads');
  jest.spyOn(uploads, 'pickAndUpload').mockResolvedValue({ path: 'u-mb/meg.jpg', publicUrl: 'https://example.invalid/meg.jpg' });
  const update = jest.spyOn(apiClient, 'updateProfile');
  await renderWithProviders(<YouthAppScreen />);
  await openMeg();
  await fireEvent.press(await screen.findByLabelText('Endre profilbilde'));
  const sheet = await screen.findByTestId('youth-photo-sheet');
  expect(within(sheet).getByText('Ta bilde')).toBeTruthy();
  await fireEvent.press(within(sheet).getByText('Velg fra bilder'));
  await waitFor(() => expect(update).toHaveBeenCalledWith({ avatarPath: 'u-mb/meg.jpg' }));
});

// ------------------------------------------------------------
// Meldinger
// ------------------------------------------------------------
test('a chat a nabo started on the youth’s own offer shows in Meldinger', async () => {
  const real = apiClient.listConversations.bind(apiClient);
  jest.spyOn(apiClient, 'listConversations').mockImplementation(async (opts) => {
    const list = await real(opts);
    const base = list[0];
    return [
      ...list,
      {
        ...base,
        id: 'conv-offer-1',
        listing: { ...base.listing, id: 'l-offer-1', title: 'Jeg lufter hunder', type: 'SERVICE_OFFER' },
        counterpart: { ...base.counterpart, displayName: 'Kari H.' },
        lastMessagePreview: 'Kan du lufte Bamse på lørdag?',
        lastMessageMine: false,
        unread: true,
      },
    ];
  });
  await renderWithProviders(<YouthAppScreen />);
  await fireEvent.press(screen.getAllByText('Meldinger').at(-1)!);
  await waitFor(() => expect(screen.getByText('Jeg lufter hunder')).toBeTruthy());
  expect(screen.getByText('Kan du lufte Bamse på lørdag?')).toBeTruthy();
  expect(screen.getByText('Spør deg om hjelp')).toBeTruthy();
});

test('coming back from a shared page with ?vis=profil opens Meg (the youth bar on Varsler, Oppslagstavla …)', async () => {
  const router = jest.requireMock('expo-router') as { useLocalSearchParams: () => Record<string, string> };
  const spy = jest.spyOn(router, 'useLocalSearchParams').mockReturnValue({ vis: 'profil' });
  await renderWithProviders(<YouthAppScreen />);
  expect(await screen.findByText('Mitt')).toBeTruthy();
  spy.mockRestore();
});

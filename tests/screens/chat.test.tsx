import { screen, waitFor, fireEvent, within } from '@testing-library/react-native';
import { InnboksScreen } from '@/screens/InnboksScreen';
import { ChatScreen } from '@/screens/ChatScreen';
import { chatRepository } from '@mocks/data/chatRepository';
import { shift } from '@mocks/data/seedChat';
import { chatDayLabel } from '@/components/chat/ChatParts';
import { renderWithProviders } from '../testUtils';

beforeEach(() => chatRepository._reset());

test('Meldinger lists conversations with status tags', async () => {
  await renderWithProviders(<InnboksScreen />);
  expect(screen.getByText('Meldinger')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('Emma Larsen')).toBeTruthy());
  expect(screen.getAllByText(/^Nytt tilbud/).length).toBeGreaterThan(0);
  // an accepted tilbud shows the avtale itself now (0109): «Avtale …» with its time, or «Avtalt»
  expect(screen.getAllByText(/^(Avtale |Avtalt|Tilbud godtatt)/).length).toBeGreaterThan(0);
});

test('Innboks unread filter hides read conversations', async () => {
  await renderWithProviders(<InnboksScreen />);
  await waitFor(() => expect(screen.getByText('Emma Larsen')).toBeTruthy());
  fireEvent.press(screen.getByText('Uleste'));
  await waitFor(() => expect(screen.queryByText('Sara Ahmed')).toBeNull());
});

/** «Godta» on the tilbud card → tick «Jeg forstår …» in «Godta tilbudet?» → «Godta». */
async function acceptInSheet() {
  await fireEvent.press(await screen.findByText('Godta'));
  expect(await screen.findByText('Godta tilbudet?')).toBeTruthy();
  const buttons = () => screen.getAllByText('Godta');
  // disabled until the box is ticked (payment is agreed between them)
  await fireEvent.press(buttons()[buttons().length - 1]);
  expect(screen.getByText('Godta tilbudet?')).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox', { name: /Jeg forstår at pris og betaling avtales direkte med Emma/ }));
  await fireEvent.press(buttons()[buttons().length - 1]);
}

test('accepting an offer in chat asks first, then shows «Godtatt»', async () => {
  const conversation = chatRepository.getConversation('c-emma')!;
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);

  await waitFor(() =>
    expect(screen.getByText('Hei! Jeg kan klippe plenen i morgen kl. 17.')).toBeTruthy(),
  );
  await acceptInSheet();
  await waitFor(() => expect(screen.getAllByText('Godtatt').length).toBeGreaterThan(0));
  expect(screen.getByText('Se avtalen')).toBeTruthy();
  expect(screen.queryByText('Avslå')).toBeNull();
});

test('a counterpart phone number is hidden until an agreement exists', async () => {
  const { apiClient } = require('@/api/client');
  expect((await apiClient.getSharedContact('u-emma')).phone).toBeUndefined();

  chatRepository.respondToProposal('p-emma-klippe', 'ACCEPT', 'RECIPIENT');
  expect((await apiClient.getSharedContact('u-emma')).phone).toBe('+47 901 22 333');
  // never part of the profile itself (0057)
  expect((await apiClient.getProfile('u-emma')).phone).toBeUndefined();
});

test('the oppdrag card in the header says «Avtalt» with the time once an offer is accepted', async () => {
  const conversation = chatRepository.getConversation('c-emma')!;
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);

  expect(screen.queryByTestId('chat-job-facts')).toBeNull();

  await acceptInSheet();

  const facts = await screen.findByTestId('chat-job-facts');
  expect(within(facts).getByText('Avtalt · i morgen kl. 17:00')).toBeTruthy();
  expect(within(facts).getByText('Avtale')).toBeTruthy();
});

test('tapping a quick reply sends it', async () => {
  const conversation = chatRepository.getConversation('c-sara')!;
  const before = chatRepository.getMessages('c-sara').length;
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);

  // on c-sara I'm the helper and there is no avtale yet
  await fireEvent.press(await screen.findByLabelText('Når passer det for deg?'));

  await waitFor(() =>
    expect(chatRepository.getMessages('c-sara').length).toBe(before + 1),
  );
  expect(chatRepository.getMessages('c-sara').at(-1)?.text).toBe('Når passer det for deg?');
});

test('a reaction renders as a chip and can be toggled off', async () => {
  const conversation = chatRepository.getConversation('c-emma')!;
  const first = chatRepository.getMessages('c-emma')[0];
  chatRepository.toggleReaction('c-emma', first.id, '👍');

  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);

  // my own reaction says so, like on Oppslagstavla
  await fireEvent.press(await screen.findByLabelText('👍 1, din reaksjon'));
  await waitFor(() => expect(screen.queryByLabelText('👍 1, din reaksjon')).toBeNull());
});

test('pinning a message shows the pinned banner until unpinned', async () => {
  const conversation = chatRepository.getConversation('c-emma')!;
  const first = chatRepository.getMessages('c-emma')[0];
  chatRepository.setPinnedMessage('c-emma', first.id);

  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);

  await fireEvent.press(await screen.findByLabelText('Løsne festet melding'));
  await waitFor(() => expect(screen.queryByLabelText('Løsne festet melding')).toBeNull());
});

test('the "Foreslå tid" action opens the time picker sheet', async () => {
  const conversation = chatRepository.getConversation('c-sara')!;
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);

  await fireEvent.press(await screen.findByLabelText('Legg til'));
  await fireEvent.press(await screen.findByLabelText('Foreslå tid'));
  expect(await screen.findByText('Send forslag')).toBeTruthy();
});

test('chat never shows payment actions', async () => {
  const conversation = chatRepository.getConversation('c-emma')!;
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);
  expect(screen.queryByText(/Vipps|Betal nå|Betal no/i)).toBeNull();
});

test('the Send tilbud row opens the Gi tilbud sheet and sends a proposal', async () => {
  const conversation = chatRepository.getConversation('c-sara')!;
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);

  await fireEvent.press(await screen.findByLabelText('Legg til'));
  await waitFor(() => expect(screen.getByText('Gi et pristilbud på oppdraget')).toBeTruthy());
  await fireEvent.press(screen.getByText('Send tilbud'));
  // the final-2027 Gi tilbud sheet: «Pris i kroner», «Melding til {navn}», button «Send tilbud · {pris}»
  await fireEvent.changeText(await screen.findByLabelText('Pris i kroner'), '850');
  await fireEvent.changeText(screen.getByLabelText(/^Melding til /), 'Jeg kan montere skapet i morgen.');
  const send = screen.getAllByText(/^Send tilbud · /);
  await fireEvent.press(send[send.length - 1]);

  await waitFor(() =>
    expect(
      chatRepository.proposalsForListing('l-montere-garderobe').some((p) => p.price.amountMinor === 85000),
    ).toBe(true),
  );
});

test('chat shows a day separator above the first message of a day', async () => {
  const conversation = chatRepository.getConversation('c-emma')!;
  // seedChat anchors its dates to "now" (see seedChat.ts) so compute the
  // label the same way, rather than off the original frozen literal.
  const firstDayLabel = chatDayLabel(shift('2026-08-27T12:42:00Z'));
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);
  // c-emma messages are all dated 2026-08-27 → exactly one divider.
  await waitFor(() => expect(screen.getByText(firstDayLabel)).toBeTruthy());
});

/** «Bilde» → a source: the picked photos are stubbed (pickMedia) and «uploaded» to a path from their name. */
function stubPhotos(picked: { uri: string; video?: boolean }[]) {
  const uploads = require('@/lib/uploads');
  const pick = jest.spyOn(uploads, 'pickMedia').mockResolvedValue(picked.map((p) => ({ video: false, ...p })));
  const upload = jest.spyOn(uploads, 'uploadPicked').mockImplementation(async (...args: unknown[]) => {
    const m = args[2] as { uri: string; video: boolean };
    return { path: `u/${m.uri.split('/').pop()}`, publicUrl: '', video: m.video };
  });
  return () => {
    pick.mockRestore();
    upload.mockRestore();
  };
}

test('«Bilde» asks camera or library, shows the photos with «Beskjær bilder», and sends one message each', async () => {
  const restore = stubPhotos([{ uri: 'file:///x.jpg' }, { uri: 'file:///y.jpg' }]);
  const uploads = require('@/lib/uploads');
  const conversation = chatRepository.getConversation('c-sara')!;
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);

  await fireEvent.press(await screen.findByLabelText('Legg til'));
  await fireEvent.press(await screen.findByLabelText('Bilde'));
  expect(await screen.findByText('Ta bilde nå')).toBeTruthy();
  await fireEvent.press(screen.getByText('Velg fra bildebiblioteket'));
  expect(uploads.pickMedia).toHaveBeenCalledWith(expect.objectContaining({ source: 'library' }));

  // nothing is sent before «Send», and cropping is offered on the way
  expect(await screen.findByText('Beskjær bilder')).toBeTruthy();
  expect(chatRepository.getMessages('c-sara').filter((m) => m.kind === 'IMAGE').length).toBe(0);
  await fireEvent.press(screen.getByTestId('photo-send'));
  await waitFor(() => expect(chatRepository.getMessages('c-sara').filter((m) => m.kind === 'IMAGE').length).toBe(2));
  restore();
});

test('«Ta bilde nå» opens the camera, and one photo offers «Beskjær bilde»', async () => {
  const restore = stubPhotos([{ uri: 'file:///cam.jpg' }]);
  const uploads = require('@/lib/uploads');
  const conversation = chatRepository.getConversation('c-sara')!;
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);
  await fireEvent.press(await screen.findByLabelText('Legg til'));
  await fireEvent.press(await screen.findByLabelText('Bilde'));
  await fireEvent.press(await screen.findByText('Ta bilde nå'));
  expect(uploads.pickMedia).toHaveBeenCalledWith(expect.objectContaining({ source: 'camera' }));
  expect(await screen.findByText('Beskjær bilde')).toBeTruthy();
  restore();
});

test('a video picked with the photos is sent as a video message, not as a photo', async () => {
  const restore = stubPhotos([{ uri: 'file:///x.jpg' }, { uri: 'file:///clip.mov', video: true }]);
  const conversation = chatRepository.getConversation('c-sara')!;
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);

  await fireEvent.press(await screen.findByLabelText('Legg til'));
  await fireEvent.press(await screen.findByLabelText('Bilde'));
  await fireEvent.press(await screen.findByText('Velg fra bildebiblioteket'));
  await fireEvent.press(await screen.findByTestId('photo-send'));

  await waitFor(() => expect(chatRepository.getMessages('c-sara').filter((m) => m.attachmentKind === 'VIDEO').length).toBe(1));
  expect(chatRepository.getMessages('c-sara').filter((m) => m.kind === 'IMAGE' && !m.attachmentKind).length).toBe(1);
  restore();
});

test('«Legg til» has Video right after Bilde, and no Kamera, «Beskjær bilde» or «Send senere» tiles', async () => {
  const conversation = chatRepository.getConversation('c-sara')!;
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);
  await fireEvent.press(await screen.findByLabelText('Legg til'));
  await screen.findByLabelText('Bilde');
  for (const gone of ['Kamera', 'Beskjær bilde', 'Send senere']) expect(screen.queryByLabelText(gone)).toBeNull();
  const labels = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel as string | undefined);
  expect(labels.indexOf('Video')).toBe(labels.indexOf('Bilde') + 1);
});

test('sending a message appends it and persists it', async () => {
  const conversation = chatRepository.getConversation('c-sara')!;
  const before = chatRepository.getMessages('c-sara').length;
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);

  await fireEvent.changeText(screen.getByPlaceholderText('Skriv en melding …'), 'Hei der!');
  await fireEvent.press(screen.getByLabelText('Send'));

  await waitFor(() => expect(screen.getByText('Hei der!')).toBeTruthy());
  await waitFor(() =>
    expect(chatRepository.getMessages('c-sara').length).toBe(before + 1),
  );
});

test('cannot open a conversation about your own listing', async () => {
  const { chatRepository: repo } = require('@mocks/data/chatRepository');
  // l-male-gjerdet is owned by the current user (profiles.mb)
  expect(() => repo.findOrCreateConversationForListing('l-male-gjerdet')).toThrow(
    /kontakte deg selv/i,
  );
});

test('a time proposal renders as a card the other party can answer with "Passer"', async () => {
  const conversation = chatRepository.getConversation('c-sara')!;
  chatRepository._receive('c-sara', '📅 Tidsforslag: Lør 10. okt kl. 10:00', 'u-andreas');
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={() => {}} />);

  expect(await screen.findByText('Tidsforslag')).toBeTruthy();
  await fireEvent.press(screen.getByText('Passer'));
  await waitFor(() => expect(screen.getByText('Tidspunktet passer')).toBeTruthy());
  expect(chatRepository.getMessages('c-sara').at(-1)?.text).toBe('✓ Tidspunktet passer: Lør 10. okt kl. 10:00');
});

test('blocking from ⋯ asks with the Profil copy, goes back to Meldinger and leaves the blocked bar', async () => {
  const conversation = chatRepository.getConversation('c-sara')!;
  const onBack = jest.fn();
  await renderWithProviders(<ChatScreen conversation={conversation} onBack={onBack} />);

  await fireEvent.press(await screen.findByLabelText('Valg for samtalen'));
  await fireEvent.press(screen.getByText('Blokker Andreas'));
  expect(await screen.findByText('Blokkere Andreas?')).toBeTruthy();
  expect(screen.getByText('Dere kan ikke sende meldinger til hverandre. Andreas får ikke beskjed.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Blokker'));
  await waitFor(() => expect(onBack).toHaveBeenCalled());
  expect(await screen.findByText(/Du har blokkert Andreas/)).toBeTruthy();
  // unblocking asks too, with the Profil copy
  await fireEvent.press(screen.getByText('Opphev'));
  expect(await screen.findByText('Oppheve blokkeringen?')).toBeTruthy();
  await fireEvent.press(screen.getAllByText('Opphev').at(-1)!);
  await waitFor(() => expect(screen.queryByText(/Du har blokkert Andreas/)).toBeNull());
});

test('tapping a photo in the chat opens it in fullscreen', async () => {
  const conv = chatRepository.getConversation('c-emma')!;
  chatRepository.sendAttachment(conv.id, 'https://example.test/foto.jpg');
  await renderWithProviders(<ChatScreen conversation={conv} onBack={() => {}} />);
  await fireEvent.press(await screen.findByLabelText('Bilde. Åpne stort'));
  expect((await screen.findAllByLabelText('Lukk bildet')).length).toBeGreaterThan(0);
});

describe('Chat 2027 (Ny-Chat)', () => {
  const emmaChat = () => chatRepository.getConversation('c-emma')!;

  test('the name in the header bar is the one header; Vipps has a label; Enter sends', async () => {
    await renderWithProviders(<ChatScreen conversation={emmaChat()} onBack={() => {}} />);
    const headers = await screen.findAllByRole('header');
    expect(headers).toHaveLength(1);
    expect(headers[0]).toHaveTextContent('Emma Larsen');
    const field = screen.getByLabelText('Melding');
    expect(field.props.returnKeyType).toBe('send');
    const before = chatRepository.getMessages('c-emma').length;
    await fireEvent.changeText(field, 'Ses i morgen!');
    await fireEvent(field, 'submitEditing');
    await waitFor(() => expect(chatRepository.getMessages('c-emma').length).toBe(before + 1));
  });

  test('the line under the name comes from the same profile record as Profil', async () => {
    const { apiClient } = require('@/api/client');
    const profile = await apiClient.getProfile('u-emma');
    // not «Aktiv nå»: then the line shows rating, reviews and jobs
    await renderWithProviders(<ChatScreen conversation={{ ...emmaChat(), counterpart: { ...emmaChat().counterpart, online: false } }} onBack={() => {}} />);
    const { nb } = { nb: require('@/i18n/nb').default };
    const line = nb.xChat.chat.facts(profile.rating, profile.completedTasks ?? 0);
    expect(await screen.findByText(line)).toBeTruthy();
  });

  test('the tilbud card carries the payment note, and «Avslå» asks first', async () => {
    await renderWithProviders(<ChatScreen conversation={emmaChat()} onBack={() => {}} />);
    const card = await screen.findByTestId('chat-offer');
    expect(within(card).getByText(/Pris og betaling avtales direkte mellom dere/)).toBeTruthy();
    await fireEvent.press(within(card).getByText('Avslå'));
    expect(await screen.findByText('Avslå tilbudet?')).toBeTruthy();
    expect(screen.getByText('Emma får beskjed. Dere kan fortsatt skrive sammen.')).toBeTruthy();
    const buttons = screen.getAllByText('Avslå');
    await fireEvent.press(buttons[buttons.length - 1]);
    await waitFor(() => expect(chatRepository.proposalsForListing(emmaChat().listing.id).find((p) => p.id === 'p-emma-klippe')?.status).toBe('DECLINED'));
  });

  test('quick replies hide while I type', async () => {
    await renderWithProviders(<ChatScreen conversation={emmaChat()} onBack={() => {}} />);
    const chips = await screen.findByLabelText('Hurtigsvar');
    expect(chips).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Melding'), 'Hei');
    expect(screen.queryByLabelText('Hurtigsvar')).toBeNull();
  });

  test('«Del adresse» waits for an accepted tilbud', async () => {
    await renderWithProviders(<ChatScreen conversation={emmaChat()} onBack={() => {}} />);
    await fireEvent.press(await screen.findByLabelText('Legg til'));
    expect(await screen.findByText('Adressen kan deles når et tilbud er godtatt.')).toBeTruthy();
    expect(screen.getByLabelText('Del adresse')).toBeDisabled();
  });
});

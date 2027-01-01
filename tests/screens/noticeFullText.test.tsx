/** Oppslagstavla: a long oppslag can always be read in full (TestFlight, 2027-01-01). */
import { fireEvent, screen } from '@testing-library/react-native';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { NoticeboardScreen } from '@/screens/NoticeboardScreen';
import { renderWithProviders } from '../testUtils';

jest.mock('@/lib/nav', () => ({ safePush: jest.fn(), safeNavigate: jest.fn(), safeBack: jest.fn() }));

const BODY = 'Svart, uttrekkbart spisebord med 6 stoler. Bordet er godt brukt og stødig, med riper og småskader som kan skjules med duk.';

beforeEach(() => noticeboardStore._reset());

test('«Se mer» shows on a long oppslag even when the cut text only reports its four visible lines, as on iPhone', async () => {
  const post = noticeboardStore.create({ kind: 'GENERAL', title: 'Spisebord selges', body: BODY, place: 'Vingnes', municipality: 'Lillehammer' });
  post.authorProfileId = 'u-emma';
  await renderWithProviders(<NoticeboardScreen />);
  await screen.findByText('Spisebord selges');
  // iOS: a text cut with numberOfLines reports only the lines it shows; an uncut one reports all six
  for (const node of screen.getAllByText(BODY, { includeHiddenElements: true })) {
    const lines = node.props.numberOfLines ? 4 : 6;
    fireEvent(node, 'textLayout', { nativeEvent: { lines: Array.from({ length: lines }, () => ({})) } });
  }
  await fireEvent.press(await screen.findByText('Se mer'));
  expect(screen.getByText('Vis mindre')).toBeTruthy();
});

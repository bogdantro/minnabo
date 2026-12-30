/**
 * Small phone or large text (the 300 pt check in stress round 4): rows make room instead of breaking words or running
 * off the card.
 */
import { fireEvent, screen, within } from '@testing-library/react-native';
import { extras } from '@mocks/mockClient';
import { softBreakAfterSlash } from '@/screens/LeggUt/wzKit';
import { PartnersScreen } from '@/screens/PartnersScreen';
import { HouseholdScreen } from '@/screens/HouseholdScreen';
import { renderWithProviders } from '../testUtils';

beforeEach(() => extras.reset());

// the bits of a rendered element these checks read
type Node = { parent: Node | null; props: { style?: unknown }; children: unknown[] };

const flat = (s: unknown): Record<string, unknown> => Object.assign({}, ...[s].flat(Infinity).filter(Boolean));

test('a category name with a slash may wrap after the slash, and reads the same', () => {
  expect(softBreakAfterSlash('Flytting/bæring')).toBe('Flytting/\u200Bbæring');
  expect(softBreakAfterSlash('Flytting/bæring').replace(/\u200B/g, '')).toBe('Flytting/bæring');
  expect(softBreakAfterSlash('Hage')).toBe('Hage');
});

test('a partner package row may wrap, so the price goes under «Hovedpartner» instead of breaking the word', async () => {
  await renderWithProviders(<PartnersScreen />);
  const name = within(await screen.findByTestId('partner-cta')).getByText('Hovedpartner');
  // the name sits in a column with a real minimum width, inside a row that is allowed to wrap
  const styles: Record<string, unknown>[] = [];
  for (let n = (name as unknown as Node).parent; n && styles.length < 8; n = n.parent) styles.push(flat(n.props.style));
  const column = styles.findIndex((st) => typeof st.flexBasis === 'number');
  expect(column).toBeGreaterThanOrEqual(0);
  expect(styles[column].flexBasis).toBeGreaterThanOrEqual(120);
  expect(styles.slice(column + 1).some((st) => st.flexWrap === 'wrap')).toBe(true);
});

test('the six code boxes may shrink below their design width, so they stay inside the card', async () => {
  await renderWithProviders(<HouseholdScreen />);
  await fireEvent.press(await screen.findByText('Lag invitasjonskode'));
  const code = await screen.findByLabelText('Koden er K 7 P 2 Q X');
  const box = flat(((code as unknown as Node).children[0] as Node).props.style);
  expect(box.width).toBeUndefined();
  expect(box).toMatchObject({ flexShrink: 1 });
});

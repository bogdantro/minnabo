/**
 * The Android back button (and Escape on web) closes the sheet on top instead of leaving the screen under it.
 */
import { useState } from 'react';
import { BackHandler, Text } from 'react-native';
import { act, screen } from '@testing-library/react-native';
import { Sheet } from '@/components/ui/Sheet';
import { renderWithProviders } from '../testUtils';

type Handler = () => boolean | null | undefined;

// Collect the back handlers the way React Native calls them: newest first, stop at the first `true`.
let handlers: Handler[] = [];
beforeEach(() => {
  handlers = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    handlers.push(handler as Handler);
    return { remove: () => { handlers = handlers.filter((h) => h !== handler); } };
  });
});
afterEach(() => jest.restoreAllMocks());

const pressBack = async () => {
  let handled = false;
  await act(async () => {
    handled = [...handlers].reverse().some((h) => h() === true);
  });
  return handled;
};

function Two({ dismissible = true }: { dismissible?: boolean }) {
  const [outer, setOuter] = useState(true);
  const [inner, setInner] = useState(true);
  return (
    <>
      <Sheet visible={outer} onClose={() => setOuter(false)} title="Ytre">
        <Text>Ytre innhold</Text>
      </Sheet>
      <Sheet visible={inner} onClose={() => setInner(false)} title="Indre" dismissible={dismissible}>
        <Text>Indre innhold</Text>
      </Sheet>
    </>
  );
}

test('back closes only the sheet on top, then the one under it, then lets the screen go back', async () => {
  await renderWithProviders(<Two />);
  expect(screen.getByText('Indre innhold')).toBeTruthy();
  expect(await pressBack()).toBe(true);
  expect(screen.queryByText('Indre innhold')).toBeNull();
  expect(screen.getByText('Ytre innhold')).toBeTruthy();
  expect(await pressBack()).toBe(true);
  expect(screen.queryByText('Ytre innhold')).toBeNull();
  // no sheet left: the press is the screen's again
  expect(await pressBack()).toBe(false);
});

test('a sheet that may not be dismissed stays open on back, and the one under it does too', async () => {
  await renderWithProviders(<Two dismissible={false} />);
  await pressBack();
  expect(screen.getByText('Indre innhold')).toBeTruthy();
  expect(screen.getByText('Ytre innhold')).toBeTruthy();
});

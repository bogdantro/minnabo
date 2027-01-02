/**
 * An entrance animation can stall on a phone (the screen was in the background, or a re-render reset the
 * animated style), and then the card stayed at opacity 0: a blank gap where «Du har et utkast» should be.
 * Here the animation never moves, as on those phones; the content must still end up fully visible.
 */
import { StyleSheet, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { FadeInView, FadeUp, ScaleIn, SlideIn } from '@/components/ui/Motion';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  // a stalled animation: the value stays where it started
  return { __esModule: true, ...actual, default: actual.default, withDelay: () => 0, withTiming: () => 0, withSpring: () => 0 };
});

const opacityOf = (id: string) => {
  const style = StyleSheet.flatten(screen.getByTestId(id).props.style) as { opacity?: number };
  return style.opacity ?? 1;
};

describe('entrance animations', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([
    ['FadeUp', FadeUp],
    ['FadeInView', FadeInView],
    ['ScaleIn', ScaleIn],
    ['SlideIn', SlideIn],
  ])('%s content is fully visible once its time is up, even when the animation stalls', async (_name, Motion) => {
    await render(
      <Motion testID="m" delay={100}>
        <Text>Du har et utkast</Text>
      </Motion>,
    );
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(opacityOf('m')).toBe(1);
  });
});

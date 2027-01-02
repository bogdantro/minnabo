import { useEffect, useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { motion } from '@/theme/theme';

/**
 * Entrance animations from mn.css (`.au`, `.ai`, `.as`) driven by shared values.
 * They animate only opacity/transform, so layout is never affected (Reanimated's
 * layout `entering` animations can leave views absolutely positioned on web).
 * Respect "reduce motion": content just appears.
 *
 * `delay` follows the design's `.dN` classes: d1 = 50 ms … d8 = 400, d9 = 500, d10 = 600.
 */
type MotionProps = {
  children?: ReactNode;
  delay?: number;
  /** Change to replay the animation (e.g. slide index). */
  playKey?: string | number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const ease = Easing.bezier(...motion.ease);

// Time after the animation should have ended before the content is shown plainly (see useSettled)
const SETTLE_MARGIN_MS = 150;
// A spring has no fixed length; the design spring is at rest well before this
const SPRING_MS = 800;
const SHOWN: ViewStyle = { opacity: 1, transform: [] };

/**
 * True once an entrance animation should be over. On phones an animation can stall (it started while the screen
 * was in the background, or a re-render put the start style back), which left a card at opacity 0: a blank gap
 * instead of «Du har et utkast». After its time the content gets a plain, fully visible style, so being seen
 * never depends on the animation finishing.
 */
function useSettled(totalMs: number, playKey: string | number | undefined, reduced: boolean) {
  // which run has settled: a new playKey starts a new run, so it is hidden again until that one is over
  const run = `${playKey ?? ''}|${totalMs}`;
  const [settledRun, setSettledRun] = useState<string | null>(null);
  useEffect(() => {
    if (reduced) return;
    const id = setTimeout(() => setSettledRun(run), totalMs + SETTLE_MARGIN_MS);
    return () => clearTimeout(id);
  }, [run, totalMs, reduced]);
  return reduced || settledRun === run;
}

/** `.au` – fade up 16 px over 550 ms. */
export function FadeUp({ children, delay = 0, playKey, style, testID }: MotionProps) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  const settled = useSettled(motion.durations.fadeUp + delay, playKey, reduced);
  useEffect(() => {
    if (reduced) return;
    p.set(0);
    p.set(withDelay(delay, withTiming(1, { duration: motion.durations.fadeUp, easing: ease })));
  }, [delay, playKey, reduced, p]);
  const anim = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * motion.fadeUpDistance }],
  }));
  return (
    <Animated.View style={[style, settled ? SHOWN : anim]} testID={testID}>
      {children}
    </Animated.View>
  );
}

/** `.ai` – fade in over 500 ms. */
export function FadeInView({ children, delay = 0, playKey, style, testID }: MotionProps) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  const settled = useSettled(500 + delay, playKey, reduced);
  useEffect(() => {
    if (reduced) return;
    p.set(0);
    p.set(withDelay(delay, withTiming(1, { duration: 500 })));
  }, [delay, playKey, reduced, p]);
  const anim = useAnimatedStyle(() => ({ opacity: p.value }));
  return (
    <Animated.View style={[style, settled ? SHOWN : anim]} testID={testID}>
      {children}
    </Animated.View>
  );
}

/** `.as` – scale in from .6 with the design spring. */
export function ScaleIn({ children, delay = 0, playKey, style, testID }: MotionProps) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  const settled = useSettled(SPRING_MS + delay, playKey, reduced);
  useEffect(() => {
    if (reduced) return;
    p.set(0);
    p.set(withDelay(delay, withSpring(1, motion.spring)));
  }, [delay, playKey, reduced, p]);
  const anim = useAnimatedStyle(() => ({
    opacity: Math.min(p.value * 2, 1),
    transform: [{ scale: 0.6 + 0.4 * p.value }],
  }));
  return (
    <Animated.View style={[style, settled ? SHOWN : anim]} testID={testID}>
      {children}
    </Animated.View>
  );
}

/** `.slideL` / `.slideR` – wizard step enters from the right (forward) or left (back), 400 ms. */
export function SlideIn({
  children,
  direction = 'forward',
  playKey,
  style,
  testID,
}: MotionProps & { direction?: 'forward' | 'back' }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  const settled = useSettled(400, playKey, reduced);
  useEffect(() => {
    if (reduced) return;
    p.set(0);
    p.set(withTiming(1, { duration: 400, easing: ease }));
  }, [playKey, reduced, p]);
  const from = direction === 'forward' ? 40 : -40;
  const anim = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateX: (1 - p.value) * from }],
  }));
  return (
    <Animated.View style={[style, settled ? SHOWN : anim]} testID={testID}>
      {children}
    </Animated.View>
  );
}

/** `.shA` / `.shB` – horizontal shake (400 ms) each time `shakeKey` changes (not on mount). */
export function Shake({ children, shakeKey = 0, style, testID }: { children?: ReactNode; shakeKey?: number; style?: StyleProp<ViewStyle>; testID?: string }) {
  const x = useSharedValue(0);
  useEffect(() => {
    if (!shakeKey) return;
    const t = { duration: 100 };
    x.set(withSequence(withTiming(-6, t), withTiming(5, t), withTiming(-3, t), withTiming(0, t)));
  }, [shakeKey, x]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View style={[style, anim]} testID={testID}>
      {children}
    </Animated.View>
  );
}

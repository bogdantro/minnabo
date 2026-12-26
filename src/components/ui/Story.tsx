/**
 * The Velkommen story (design/2027/screens/Main.dc.html): pages that play for 6.5 s each with progress
 * bars on top, a pause button, tap left/right to step, and a horizontal drag. `Stage` is the rounded
 * 400 px panel each page draws on; `StoryIn` staggers a page's pieces in when the page becomes active.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { colors, motion, radius } from '@/theme/theme';
import nb from '@/i18n/nb';
import { Icon } from './Icon';

const ease = Easing.bezier(...motion.ease);

/** A drag past this many points turns the page (`up()` in the design: 60 px). */
const SWIPE_MIN = 60;
/** The track follows the finger at most this far (`dx` clamp ±160). */
const DRAG_MAX = 160;

// ------------------------------------------------------------------
// Stage – the rounded panel a story page draws on
// ------------------------------------------------------------------

export type StageTone = 'navy' | 'lime' | 'paper';

const STAGE_BG: Record<StageTone, string> = { navy: colors.ink, lime: colors.lime, paper: colors.stagePaper };

/** `.st-stage` – 400 px (or `height`) panel, radius 32, flat colour. */
export function Stage({ tone, height = 400, children, style }: { tone: StageTone; height?: number; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.stage, { height, backgroundColor: STAGE_BG[tone] }, style]}>{children}</View>;
}

// ------------------------------------------------------------------
// StoryIn – `.e` staggered entrance (fade up 14 px over 600 ms) and `.pop` (scale in)
// ------------------------------------------------------------------

/** The design's `.e1`–`.e5` delays, in ms. */
export const STORY_DELAYS = [120, 500, 950, 1400, 1850] as const;

export function StoryIn({
  active,
  delay = 0,
  pop = false,
  children,
  style,
}: {
  active: boolean;
  delay?: number;
  /** `.pop` – scale .6 → 1 with the spring, 1.3 s in. */
  pop?: boolean;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      p.set(1);
      return;
    }
    if (!active) {
      // hidden again off screen, so the page plays its entrance next time it is shown
      cancelAnimation(p);
      p.set(0);
      return;
    }
    p.set(withDelay(pop ? 1300 : delay, pop ? withSpring(1, motion.spring) : withTiming(1, { duration: 600, easing: ease })));
  }, [active, delay, pop, reduced, p]);
  const anim = useAnimatedStyle(() =>
    pop
      ? { opacity: Math.min(1, p.value * 1.5), transform: [{ scale: 0.6 + 0.4 * p.value }] }
      : { opacity: p.value, transform: [{ translateY: (1 - p.value) * 14 }] },
  );
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

// ------------------------------------------------------------------
// StoryPager
// ------------------------------------------------------------------

/** One progress bar: full for pages before, empty after, filling (`t`) for the current one. */
function Bar({ k, index, t }: { k: number; index: number; t: SharedValue<number> }) {
  const anim = useAnimatedStyle(() => ({ width: `${(k < index ? 1 : k > index ? 0 : t.value) * 100}%` }));
  return (
    <View style={styles.bar}>
      <View style={styles.trk}>
        <Animated.View style={[styles.fill, anim]} />
      </View>
    </View>
  );
}

export type StoryPagerProps = {
  /** One render function per page; `active` tells it to play its entrance. */
  pages: ((active: boolean) => ReactNode)[];
  /** Milliseconds per page (6 500 in the design). */
  duration?: number;
  /** The row under the bars (logo left); gets the pause button to place on the right. */
  renderTop: (pauseButton: ReactNode) => ReactNode;
  /** Height of the page area. */
  height: number;
  /** Height of the stage on each page: the tap areas cover only the stage, not the text under it. */
  stageHeight: number;
  /** Width of one page (default: the screen width). */
  width?: number;
  /** Stops the clock without showing «paused», e.g. while a sheet covers the story. */
  hold?: boolean;
  testID?: string;
};

/**
 * `.st-bars` + `.st-track` – plays the pages in turn and stops on the last one. Reduce motion: starts
 * paused (the bar of the page you are on is full) and pages change without sliding.
 */
export function StoryPager({ pages, duration = motion.durations.storyPage, renderTop, height, stageHeight, width: w, hold = false, testID }: StoryPagerProps) {
  const screenW = useWindowDimensions().width;
  const width = w ?? screenW;
  const count = pages.length;
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(reduced);
  const [ended, setEnded] = useState(false);
  // the design's playing() also stops while a finger drags the pages, so a page never turns under it
  const [dragging, setDragging] = useState(false);
  const x = useSharedValue(0);
  // progress of the current page, 0 → 1 (drawn by the bar); the page itself turns on a JS timer, so a
  // pause keeps exactly the time that was left
  const t = useSharedValue(reduced ? 1 : 0);
  // time already played on a page; kept per page, so the old page's cleanup never counts for the new one
  const elapsed = useRef({ page: 0, ms: 0 });

  const go = useCallback(
    (n: number) => {
      // no reset of `elapsed` needed: it is stored under the old page's number, so a new page starts at 0
      const next = Math.max(0, Math.min(count - 1, n));
      setIndex(next);
      setEnded(false);
      cancelAnimation(t);
      t.set(reduced ? 1 : 0);
      x.set(reduced ? -next * width : withTiming(-next * width, { duration: motion.durations.storyTrack, easing: ease }));
    },
    [count, reduced, width, x, t],
  );

  useEffect(() => {
    if (paused || ended || hold || dragging) {
      cancelAnimation(t);
      return;
    }
    const played = elapsed.current.page === index ? elapsed.current.ms : 0;
    const left = Math.max(0, duration - played);
    const started = Date.now();
    t.set(withTiming(1, { duration: left, easing: Easing.linear }));
    const timer = setTimeout(() => {
      elapsed.current = { page: index, ms: duration };
      if (index < count - 1) go(index + 1);
      else setEnded(true);
    }, left);
    return () => {
      clearTimeout(timer);
      if (elapsed.current.page === index && elapsed.current.ms < duration) {
        elapsed.current = { page: index, ms: Math.min(duration, played + Date.now() - started) };
      }
      cancelAnimation(t);
    };
  }, [index, paused, ended, hold, dragging, duration, count, go, t]);

  const togglePlay = () => {
    if (ended) {
      go(0);
      setPaused(false);
    } else {
      setPaused((v) => !v);
    }
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-14, 14])
    .onStart(() => {
      runOnJS(setDragging)(true);
    })
    .onUpdate((e) => {
      const edge = (index === 0 && e.translationX > 0) || (index === count - 1 && e.translationX < 0);
      const d = Math.max(-DRAG_MAX, Math.min(DRAG_MAX, edge ? e.translationX / 3 : e.translationX));
      x.set(-index * width + d);
    })
    .onEnd((e) => {
      if (e.translationX < -SWIPE_MIN && index < count - 1) runOnJS(go)(index + 1);
      else if (e.translationX > SWIPE_MIN && index > 0) runOnJS(go)(index - 1);
      else x.set(withTiming(-index * width, { duration: 250, easing: ease }));
    })
    .onFinalize(() => {
      runOnJS(setDragging)(false);
    });

  const track = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const stopped = paused || ended;

  const pauseButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={stopped ? nb.welcome.play : nb.welcome.pause}
      onPress={togglePlay}
      style={styles.play}
      testID="story-play"
    >
      <Icon name={stopped ? 'play' : 'pause'} size={20} color={colors.ink} />
    </Pressable>
  );

  return (
    <View testID={testID}>
      <View style={styles.bars} accessible accessibilityRole="image" accessibilityLabel={nb.welcome.pageOf(index + 1, count)}>
        {pages.map((_, k) => (
          <Bar key={k} k={k} index={index} t={t} />
        ))}
      </View>
      {renderTop(pauseButton)}
      <View style={[styles.view, { height }]}>
        <GestureDetector gesture={pan}>
          <Animated.View style={[styles.track, { width: width * count }, track]}>
            {pages.map((render, k) => (
              <View
                key={k}
                style={{ width, height }}
                accessibilityElementsHidden={k !== index}
                importantForAccessibility={k === index ? 'auto' : 'no-hide-descendants'}
              >
                {render(k === index)}
                {/* `.st-tap` – the left third goes back, the rest goes on */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={nb.welcome.prev}
                  onPress={() => go(index - 1)}
                  style={[styles.tap, styles.tapL, { height: stageHeight }]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={nb.welcome.next}
                  onPress={() => (index < count - 1 ? go(index + 1) : undefined)}
                  style={[styles.tap, styles.tapR, { height: stageHeight }]}
                />
              </View>
            ))}
          </Animated.View>
        </GestureDetector>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { borderRadius: radius.stage, overflow: 'hidden' },
  bars: { flexDirection: 'row', gap: 6, paddingHorizontal: 20 },
  bar: { flex: 1, height: 24, justifyContent: 'center' },
  trk: { height: 3, borderRadius: 2, backgroundColor: colors.storyBarTrack, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2, backgroundColor: colors.ink },
  play: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  view: { overflow: 'hidden' },
  track: { flexDirection: 'row', height: '100%' },
  // only over the stage, so the text under it stays readable by touch
  tap: { position: 'absolute', top: 0, zIndex: 4 },
  tapL: { left: 0, width: '34%' },
  tapR: { right: 0, width: '66%' },
});

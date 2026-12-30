import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors, motion, radius, screenPadding, shadow, sizes } from '@/theme/theme';
import nb from '@/i18n/nb';

/** Opacity pulse 1 → .5 → 1 over 1.3 s – the flat stand-in for `.xsk`'s shimmer (no gradients in the app). */
function usePulse() {
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = withRepeat(
      withTiming(0.5, { duration: motion.durations.skeletonPulse / 2, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
    return () => cancelAnimation(o);
  }, [o]);
  return useAnimatedStyle(() => ({ opacity: o.value }));
}

export type SkeletonProps = {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

/** `.xsk` – line2 block (radius 8) that pulses. */
export function Skeleton({ width = '100%', height = 14, radius: r = SK_RADIUS, style }: SkeletonProps) {
  const pulse = usePulse();
  return (
    <Animated.View
      style={[{ width, height, borderRadius: r, backgroundColor: colors.skeleton }, pulse, style]}
    />
  );
}

/** Skeleton for `<ListingCard>` – same shape as the real card. */
export function ListingCardSkeleton() {
  return (
    <View style={[styles.card, shadow.card]}>
      <View style={styles.photo} />
      <View style={styles.body}>
        <Skeleton width={90} height={20} radius={10} />
        <Skeleton width={150} height={14} />
        <Skeleton width={110} height={12} />
        <Skeleton width={80} height={18} style={styles.price} />
      </View>
    </View>
  );
}

function SkeletonList({ count, children }: { count: number; children: () => ReactNode }) {
  return (
    <View style={styles.list} accessibilityRole="progressbar" accessibilityLabel={nb.state.loading}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i}>{children()}</View>
      ))}
    </View>
  );
}

/** `.ts-sk` (Tilstander «Laster») – one job row: 104 px photo tile and three lines (90 %, 60 %, 35 %). */
export function JobRowSkeleton() {
  return (
    <View style={styles.job}>
      <Skeleton width={JOB_PHOTO} height={JOB_PHOTO} radius={radius.thumb} />
      <View style={styles.jobLines}>
        <Skeleton width="90%" height={14} />
        <Skeleton width="60%" height={14} />
        <Skeleton width="35%" height={14} />
      </View>
    </View>
  );
}

/** Three (or `count`) `.ts-sk` rows, read out as «Laster». */
export function JobListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={nb.ui.loading} aria-busy>
      {Array.from({ length: count }).map((_, i) => (
        <JobRowSkeleton key={i} />
      ))}
    </View>
  );
}

export function ListingListSkeleton({ count = 4 }: { count?: number }) {
  return <SkeletonList count={count}>{() => <ListingCardSkeleton />}</SkeletonList>;
}

/** `.ts-sk` – one listing row while loading: 48 px tile + three lines. */
export function RowSkeleton({ divider = false }: { divider?: boolean }) {
  return (
    <View style={[styles.row, divider && styles.rowDivider]}>
      <Skeleton width={48} height={48} radius={radius.tile} />
      <View style={styles.rowBody}>
        <Skeleton width="72%" height={14} radius={7} />
        <Skeleton width="48%" height={12} radius={6} />
        <Skeleton width="28%" height={12} radius={6} />
      </View>
    </View>
  );
}

/** Tilstander «Laster» – a white group of skeleton rows. */
export function RowGroupSkeleton({ count = 4 }: { count?: number }) {
  return (
    <View style={[styles.group, shadow.sh1]} accessibilityRole="progressbar" accessibilityLabel={nb.state.loading}>
      {Array.from({ length: count }).map((_, i) => (
        <RowSkeleton key={i} divider={i > 0} />
      ))}
    </View>
  );
}

/** `.xsk` corner radius. */
const SK_RADIUS = 8;
/** `.xjob .ph` / `.ts-sk .a` – the job row photo. */
const JOB_PHOTO = 104;

const styles = StyleSheet.create({
  job: { flexDirection: 'row', gap: 14, paddingVertical: 14, paddingHorizontal: screenPadding },
  jobLines: { flex: 1, gap: 8, paddingTop: 4 },
  list: { gap: 12, paddingHorizontal: screenPadding },
  // the photo across the top, like every oppdrag card (2026-11-17)
  card: {
    gap: 12,
    padding: 10,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  photo: { width: '100%', aspectRatio: sizes.listingPhotoAspect, borderRadius: radius.thumb, backgroundColor: colors.skeleton },
  body: { gap: 10, paddingHorizontal: 4, paddingBottom: 4 },
  price: { marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 16 },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.line2 },
  rowBody: { flex: 1, gap: 9, paddingTop: 3 },
  group: { backgroundColor: colors.white, borderRadius: radius.l, overflow: 'hidden' },
});

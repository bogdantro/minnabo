import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors, fonts, hitSlopFor, motion, radius, screenPadding, shadow, sizes, text } from '@/theme/theme';
import { CountBadge } from './Badges';
import { Icon, type IconName } from './Icon';
import { haptics } from '@/lib/haptics';

/** Segmented labels and tab-bar labels are capped (change log round 12): both options must stay on one line. */
const SEG_CAP = 1.2;

/**
 * A segment is 36 (40 on `fill`) inside the 44 pt track: the extra hit area goes up and down into the track's
 * padding only, never sideways into the neighbouring segment.
 */
const vertical = (h: number) => ({ ...hitSlopFor(0, h), left: 0, right: 0 });
const SEG_HIT = vertical(sizes.segment);
const SEG_FILL_HIT = vertical(sizes.segmentFill);

export type SegmentOption<T extends string> = { value: T; label: string; count?: number; icon?: IconName };

export type SegmentedProps<T extends string> = {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel?: string;
  /** badge = red count bubble (default); inline = "Alle 6" with a faded number (Mottatte tilbud). */
  countStyle?: 'badge' | 'inline';
  /**
   * `ring` (default) = `.hj-seg`: white, 1 px #DCDDE3 ring, full radius, selected = ink with white text.
   * `fill` = `.od-seg`: line2 track, radius 12, selected = ink (Oppdrag detail).
   */
  tone?: 'ring' | 'fill';
  style?: StyleProp<ViewStyle>;
};

/** Segmented toggle (final 2027 `.hj-seg`) – 44 high, 4 px padding, selected = ink; labels 14.5/600, capped at 1.2×. */
export function Segmented<T extends string>({ options, value, onChange, accessibilityLabel, countStyle = 'badge', tone = 'ring', style }: SegmentedProps<T>) {
  const fill = tone === 'fill';
  return (
    <View style={[styles.seg, fill ? styles.segFill : shadow.ringIb, style]} accessibilityRole="tablist" accessibilityLabel={accessibilityLabel}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.count ? `${o.label}, ${o.count}` : o.label}
            onPress={() => {
              if (o.value !== value) haptics.select();
              onChange(o.value);
            }}
            hitSlop={fill ? SEG_FILL_HIT : SEG_HIT}
            style={[styles.segItem, fill && styles.segItemFill, on && styles.segOn]}
          >
            {o.icon ? <Icon name={o.icon} size={16} color={on ? colors.white : colors.ink2} /> : null}
            <Text
              style={[styles.segText, styles.segLabel, { color: on ? colors.white : fill ? colors.mute : colors.ink2 }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={SEG_CAP}
            >
              {o.label}
              {countStyle === 'inline' && o.count != null ? <Text style={styles.inlineCount}>{` ${o.count}`}</Text> : null}
            </Text>
            {countStyle === 'badge' && o.count ? <CountBadge count={o.count} style={styles.segCount} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function Underline({ active, fit = false }: { active: boolean; fit?: boolean }) {
  const s = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    s.value = active
      ? withTiming(1, { duration: motion.durations.tabIndicator, easing: Easing.bezier(...motion.ease) })
      : 0;
  }, [active, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scaleX: s.value }], opacity: s.value > 0 ? 1 : 0 }));
  return <Animated.View style={[styles.underline, fit ? styles.underlineFit : null, anim]} />;
}

export type TabsProps<T extends string> = {
  tabs: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  /** Apply the 20 px gutter (default true). */
  inset?: boolean;
  /** Custom count chip text per tab ("3/5"); otherwise `count` shows in the `.n` badge. */
  badges?: Partial<Record<T, string>>;
  /**
   * Each tab as wide as its label, and the row scrolls sideways when the tabs don't fit (four tabs, large text,
   * a narrow phone – Lagrede). Default: equal widths (`.xtabs` grid 1fr).
   */
  scrollable?: boolean;
  /** Label size: 15 (default) or 14.5 (Lagrede's four tabs). */
  small?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * `.xtabs` (final 2027) – underline tabs, 46 high, Figtree 600 15, mute → ink when selected, 2.5 pt ink underline
 * (inset 14 % each side), a line2 count badge (`.n`). Never wraps.
 */
export function Tabs<T extends string>({ tabs, value, onChange, inset = true, badges, scrollable = false, small = false, style }: TabsProps<T>) {
  const items = tabs.map((t) => {
    const on = t.value === value;
    const chip = badges?.[t.value] ?? (t.count != null ? String(t.count) : null);
    return (
      <Pressable
        key={t.value}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={chip != null ? `${t.label}, ${chip}` : t.label}
        onPress={() => {
          if (t.value !== value) haptics.select();
          onChange(t.value);
        }}
        style={[styles.tab, scrollable ? styles.tabFit : styles.tabEqual]}
      >
        <View style={styles.tabRow}>
          <Text numberOfLines={1} style={[text.tab, small && styles.tabSmall, { color: on ? colors.ink : colors.mute }]}>
            {t.label}
          </Text>
          {chip != null ? (
            <View style={styles.tc}>
              <Text style={text.tabCount}>{chip}</Text>
            </View>
          ) : null}
        </View>
        <Underline active={on} fit={scrollable} />
      </Pressable>
    );
  });
  if (scrollable) {
    return (
      <View style={[styles.tabsLine, inset && styles.tabsMargin, style]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={styles.tabsScroll}>
          {items}
        </ScrollView>
      </View>
    );
  }
  return (
    <View style={[styles.tabs, styles.tabsLine, inset && styles.tabsMargin, style]} accessibilityRole="tablist">
      {items}
    </View>
  );
}

const styles = StyleSheet.create({
  inlineCount: { opacity: 0.6 },
  tabRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  // `.xtabs button .n`
  tc: { minWidth: 20, minHeight: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
  seg: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: radius.full,
    padding: 4,
    minHeight: sizes.segmentMin,
  },
  segFill: { backgroundColor: colors.line2, borderRadius: radius.button, gap: 4 },
  segItem: {
    flex: 1,
    // with the label's flexShrink: the label shrinks inside its own segment instead of running into the next
    // one («Mine tingForespørsler», large text, 2026-11-19)
    minWidth: 0,
    paddingHorizontal: 6,
    minHeight: sizes.segment,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  segItemFill: { minHeight: sizes.segmentFill, borderRadius: 9 },
  segOn: { backgroundColor: colors.ink },
  segText: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17 },
  segLabel: { flexShrink: 1 },
  segCount: { position: 'relative' },
  tabs: { flexDirection: 'row' },
  tabsLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  tabsMargin: { marginHorizontal: screenPadding },
  tabsScroll: { gap: 22 },
  tab: { minHeight: sizes.tab, justifyContent: 'center' },
  tabEqual: { flex: 1, minWidth: 0 },
  tabFit: { flexShrink: 0 },
  tabSmall: { fontSize: 14.5 },
  // `.xtabs button.on::after` – left/right 14 %, 2.5 high
  underline: {
    position: 'absolute',
    left: '14%',
    right: '14%',
    bottom: -1,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: colors.ink,
  },
  underlineFit: { left: 0, right: 0 },
});

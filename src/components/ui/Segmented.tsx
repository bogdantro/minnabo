import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors, fonts, motion, radius, screenPadding, shadow, sizes, text } from '@/theme/theme';
import { CountBadge } from './Badges';
import { Icon, type IconName } from './Icon';
import { haptics } from '@/lib/haptics';

export type SegmentOption<T extends string> = { value: T; label: string; count?: number; icon?: IconName };

export type SegmentedProps<T extends string> = {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel?: string;
  /** badge = red count bubble (default); inline = "Alle 6" with a faded number (Mottatte tilbud). */
  countStyle?: 'badge' | 'inline';
  style?: StyleProp<ViewStyle>;
};

/** `.seg` (design 2027) – fill track, 4 px padding; selected item white with a soft shadow. */
export function Segmented<T extends string>({ options, value, onChange, accessibilityLabel, countStyle = 'badge', style }: SegmentedProps<T>) {
  return (
    <View style={[styles.seg, style]} accessibilityRole="tablist" accessibilityLabel={accessibilityLabel}>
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
            style={[styles.segItem, on && styles.segOn, on && shadow.segment]}
          >
            {o.icon ? <Icon name={o.icon} size={16} color={on ? colors.ink : colors.mute} /> : null}
            <Text style={[text.segment, styles.segLabel, { color: on ? colors.ink : colors.mute }, on && styles.segLabelOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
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

function Underline({ active }: { active: boolean }) {
  const s = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    s.value = active
      ? withTiming(1, { duration: motion.durations.tabIndicator, easing: Easing.bezier(...motion.ease) })
      : 0;
  }, [active, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scaleX: s.value }], opacity: s.value > 0 ? 1 : 0 }));
  return <Animated.View style={[styles.underline, anim]} />;
}

export type TabsProps<T extends string> = {
  tabs: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  /** Apply the 20 px gutter (default true). */
  inset?: boolean;
  /** `.tc` count chip per tab ("3/5"); ink when active. */
  badges?: Partial<Record<T, string>>;
  style?: StyleProp<ViewStyle>;
};

/** `.tabs` (design 2027) – underline tabs, gap 26; the 2 px active bar grows in over 300 ms. */
export function Tabs<T extends string>({ tabs, value, onChange, inset = true, badges, style }: TabsProps<T>) {
  return (
    <View style={[styles.tabs, inset && styles.tabsInset, style]} accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.value === value;
        return (
          <Pressable
            key={t.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (t.value !== value) haptics.select();
              onChange(t.value);
            }}
            style={styles.tab}
          >
            <View style={styles.tabRow}>
              <Text style={[text.tab, { color: on ? colors.ink : colors.mute }, on && styles.tabOn]}>
                {t.label}
                {t.count != null ? ` ${t.count}` : ''}
              </Text>
              {badges?.[t.value] != null ? (
                <View style={[styles.tc, on && styles.tcOn]}>
                  <Text style={[styles.tcText, on && styles.tcTextOn]}>{badges[t.value]}</Text>
                </View>
              ) : null}
            </View>
            <Underline active={on} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  inlineCount: { opacity: 0.6 },
  tabRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tc: { minWidth: 22, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  tcOn: { backgroundColor: colors.ink },
  tcText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.ink2 },
  tcTextOn: { color: colors.white },
  seg: {
    flexDirection: 'row',
    backgroundColor: colors.fill,
    borderRadius: radius.pill,
    padding: 4,
    gap: 2,
  },
  segItem: {
    flex: 1,
    // with the label's flexShrink: the label shrinks inside its own segment instead of running into the next
    // one («Mine tingForespørsler», large text, 2026-11-19)
    minWidth: 0,
    paddingHorizontal: 4,
    height: sizes.segment,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  segOn: { backgroundColor: colors.white },
  segLabel: { flexShrink: 1 },
  segLabelOn: { fontFamily: fonts.bodySemi },
  tabOn: { fontFamily: fonts.bodySemi },
  segCount: { position: 'relative' },
  tabs: {
    flexDirection: 'row',
    gap: 26,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  tabsInset: { paddingHorizontal: screenPadding },
  tab: { height: sizes.tab, justifyContent: 'center' },
  underline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -1,
    height: 2,
    borderRadius: 2,
    backgroundColor: colors.ink,
  },
});

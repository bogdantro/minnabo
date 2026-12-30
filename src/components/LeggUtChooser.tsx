import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import nb from '@/i18n/nb';
import { haptics } from '@/lib/haptics';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { colors, radius, shadow, sizes, text } from '@/theme/theme';
import { Button, FadeUp, Icon, IconButton, NoteBox, PaymentNote, PressableScale, Sheet, type IconName } from './ui';
import { HEADING_2 } from '@/lib/a11yLevel';

export type PostKind = 'need' | 'offer';

const t = nb.lu27.valg;

/** `.lv-track` drifts one copy of its chips per 26 s (the «Jeg kan hjelpe» row backwards, 30 s). */
const MARQUEE_MS = 26000;
const MARQUEE_REVERSE_MS = 30000;

/**
 * «Hva vil du legge ut?» (LeggUtValg 2027) – the raised + tab: an oppdrag, or what you can help with (0076).
 * A youth account sees the oppdrag card locked: under-18s may only offer help (CLAUDE.md rule 5).
 * «Slik fungerer det» swaps the sheet's content and comes back with «Skjønner».
 */
export function LeggUtChooser({ visible, onClose, onPick, youth }: { visible: boolean; onClose: () => void; onPick: (k: PostKind) => void; youth?: boolean }) {
  const me = useCurrentUser();
  const isYouth = youth ?? me.isYouth;
  const [view, setView] = useState<'pick' | 'how'>('pick');
  const close = () => {
    setView('pick');
    onClose();
  };
  const pick = (k: PostKind) => {
    haptics.select();
    setView('pick');
    onPick(k);
  };

  return (
    <Sheet visible={visible} onClose={close} title={view === 'pick' ? t.title : undefined} testID="legg-ut-chooser">
      {view === 'pick' ? (
        <>
          <View style={styles.cards}>
            {!isYouth ? (
              <FadeUp delay={100}>
                <ChoiceCard kind="need" title={t.needTitle} sub={t.needSub} icon="clip" chips={t.needChips} onPress={() => pick('need')} />
              </FadeUp>
            ) : null}
            <FadeUp delay={150}>
              <ChoiceCard kind="offer" title={t.offerTitle} sub={t.offerSub} icon="hand" chips={t.offerChips} onPress={() => pick('offer')} />
            </FadeUp>
            {isYouth ? (
              <FadeUp delay={200}>
                <View style={[styles.card, styles.off]} accessible accessibilityLabel={`${t.needTitle}. ${t.lockedSub}`} accessibilityState={{ disabled: true }}>
                  <View style={[styles.ic, styles.icOff]}>
                    <Icon name="lock" size={26} color={colors.mute} />
                  </View>
                  <Text style={[text.choiceTitle, styles.title, styles.titleOff]}>{t.needTitle}</Text>
                  <Text style={[text.choiceSub, styles.sub, styles.subMute]}>{t.lockedSub}</Text>
                </View>
              </FadeUp>
            ) : null}
          </View>
          <View style={styles.moreRow}>
            {/* `.more` – quiet mute link with a leading info icon */}
            <Pressable accessibilityRole="button" onPress={() => setView('how')} style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
              <Icon name="info" size={16} color={colors.mute} />
              <Text style={text.more}>{t.how}</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <View>
          <View style={styles.howHead}>
            <IconButton icon="back" variant="fill" iconSize={18} accessibilityLabel={nb.a11y.back} onPress={() => setView('pick')} />
            <Text style={[text.sheetTitle, styles.flex]} {...HEADING_2}>
              {t.how}
            </Text>
          </View>
          <View style={styles.steps}>
            {t.steps.map((s, i) => (
              <View key={s} style={styles.step}>
                <View style={styles.num}>
                  <Text style={text.howNum}>{i + 1}</Text>
                </View>
                <Text style={[text.howStep, styles.flex]}>{s}</Text>
              </View>
            ))}
          </View>
          <NoteBox icon="lock" style={styles.note}>
            {t.privacy}
          </NoteBox>
          <PaymentNote style={styles.pay} />
          <Button label={t.ok} variant="ink" onPress={() => setView('pick')} />
        </View>
      )}
    </Sheet>
  );
}

function ChoiceCard({
  kind,
  title,
  sub,
  icon,
  chips,
  onPress,
}: {
  kind: PostKind;
  title: string;
  sub: string;
  icon: IconName;
  chips: readonly (readonly [string, string])[];
  onPress: () => void;
}) {
  const need = kind === 'need';
  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      onPress={onPress}
      style={[styles.card, need ? styles.need : [styles.offer, shadow.sh1]]}
    >
      <View style={styles.top}>
        <View style={[styles.ic, need ? styles.icNeed : styles.icOffer]}>
          <Icon name={icon} size={26} color={need ? colors.ink : colors.blueD} />
        </View>
        <View style={[styles.go, need ? styles.goNeed : styles.goOffer]}>
          <Icon name="arrow" size={20} color={need ? colors.lime : colors.blueD} />
        </View>
      </View>
      <Text style={[text.choiceTitle, styles.title, { color: need ? colors.white : colors.ink }]}>{title}</Text>
      <Text style={[text.choiceSub, styles.sub, need ? styles.subOnInk : styles.subMute]}>{sub}</Text>
      <Marquee chips={chips} need={need} />
    </PressableScale>
  );
}

/** `.lv-marq` – the chips twice in a row, moved left by one copy and started over, so it never ends. */
function Marquee({ chips, need }: { chips: readonly (readonly [string, string])[]; need: boolean }) {
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (reduced || !width) return;
    const half = width / 2;
    // «Jeg kan hjelpe» runs the other way (`.lv-track.rev`), so the two cards don't drift as one
    x.set(need ? 0 : -half);
    x.set(withRepeat(withTiming(need ? -half : 0, { duration: need ? MARQUEE_MS : MARQUEE_REVERSE_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(x);
  }, [width, reduced, need, x]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const loop = [...chips, ...chips];
  return (
    <View style={styles.marq} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[styles.track, anim]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {loop.map(([icon, label], i) => (
          <View key={`${label}-${i}`} style={[styles.chip, need ? styles.chipNeed : styles.chipOffer]}>
            <Icon name={icon as IconName} size={14} color={need ? colors.lime : colors.blueD} />
            <Text style={[text.chipSm, { color: need ? colors.white : colors.blueD }]}>{label}</Text>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  cards: { gap: 12, marginTop: 2 },
  // `.lv-card` – 20/20/18 padding, radius 26, clipped so the drifting chips stop at the edge
  card: { overflow: 'hidden', paddingTop: 20, paddingHorizontal: 20, paddingBottom: 18, borderRadius: radius.choice },
  need: { backgroundColor: colors.ink },
  offer: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  off: { backgroundColor: colors.fill },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  ic: { width: 52, height: 52, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center' },
  icNeed: { backgroundColor: colors.lime },
  icOffer: { backgroundColor: colors.blueT },
  icOff: { backgroundColor: colors.white },
  go: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  goNeed: { backgroundColor: colors.onInk10 },
  goOffer: { backgroundColor: colors.blueT },
  title: { marginTop: 16 },
  titleOff: { fontSize: 20, lineHeight: 23, color: colors.ink2 },
  sub: { marginTop: 6 },
  subOnInk: { color: colors.onInk75 },
  subMute: { color: colors.mute },
  marq: { flexDirection: 'row', marginTop: 18, marginHorizontal: -20, overflow: 'hidden' },
  track: { flexDirection: 'row', flexShrink: 0, gap: 8, paddingHorizontal: 20 },
  chip: {
    minHeight: sizes.choiceChip,
    paddingHorizontal: 13,
    borderRadius: sizes.choiceChip / 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipNeed: { backgroundColor: colors.onInk08 },
  chipOffer: { backgroundColor: colors.blueT },
  moreRow: { alignItems: 'center', marginTop: 6, marginBottom: -8 },
  more: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: 4 },
  pressed: { opacity: 0.6 },
  howHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  steps: { gap: 2 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  num: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  note: { marginTop: 16 },
  pay: { marginTop: 16, marginHorizontal: 2, marginBottom: 20 },
});

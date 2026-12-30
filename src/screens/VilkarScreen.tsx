import { useRef, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useRouter } from 'expo-router';
import { TERMS, TERMS_SECTIONS, TERMS_SUMMARY, termsAsText, type TermsBlock } from '@/content/terms';
import nb from '@/i18n/nb';
import { useConsentRecords } from '@/api/queries';
import { longDate } from '@/lib/datetime';
import { safePush } from '@/lib/nav';
import { colors, radius, screenPadding, sizes, text } from '@/theme/theme';
import { Icon, IconButton, Screen, Sheet, SubHeader } from '@/components/ui';

// RN has no typed `aria-level`; react-native-web writes it on the DOM node. Sections sit right under the screen
// title, so they are level 2 and their sub-headings level 3 (change log › a11y section headings).
const LEVEL_2 = { 'aria-level': 2 } as object;
const LEVEL_3 = { 'aria-level': 3 } as object;

/**
 * Vilkår for bruk (design/final-2027/source/Ny-Vilkar.html): contents + share in the header, a reading-progress
 * line under it, «Kort fortalt», then the twelve numbered sections – the same text as minnaboapp.no/vilkar/.
 */
export function VilkarScreen() {
  const t = nb.xTrygg.vk;
  const router = useRouter();
  const { data: consents } = useConsentRecords();
  const scroll = useRef<ScrollView>(null);
  const offsets = useRef<number[]>([]);
  const [pct, setPct] = useState(0);
  const [toc, setToc] = useState(false);

  const acceptedAt = consents?.length ? consents[consents.length - 1].createdAt : undefined;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/innstillinger'));

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const max = contentSize.height - layoutMeasurement.height;
    const p = max > 0 ? Math.round(Math.min(100, Math.max(0, (contentOffset.y / max) * 100))) : 0;
    if (Math.abs(p - pct) > 1 || p === 100 || p === 0) setPct(p);
  };

  const jump = (i: number) => {
    setToc(false);
    scroll.current?.scrollTo({ y: Math.max(0, (offsets.current[i] ?? 0) - 8), animated: true });
  };

  return (
    <Screen
      header={
        <View>
          <SubHeader
            title={t.title}
            onBack={back}
            right={
              <View style={styles.acts}>
                <IconButton icon="list" variant="flat" accessibilityLabel={t.toc} onPress={() => setToc(true)} />
                <IconButton
                  icon="share"
                  variant="flat"
                  accessibilityLabel={t.share}
                  onPress={() => Share.share({ title: t.title, message: termsAsText() }).catch(() => undefined)}
                />
              </View>
            }
          />
          <View style={styles.pg} accessibilityRole="progressbar" accessibilityLabel={t.progress} accessibilityValue={{ min: 0, max: 100, now: pct }}>
            <View style={[styles.pgFill, { width: `${pct}%` }]} />
          </View>
        </View>
      }
    >
      <ScrollView ref={scroll} onScroll={onScroll} scrollEventThrottle={32} showsVerticalScrollIndicator={false}>
        <Text style={[text.meta, styles.meta]}>
          {t.meta(TERMS.version, longDate(TERMS.updated), TERMS.readMinutes)}
          {'\n'}
          {t.owner(TERMS.owner.name, TERMS.owner.orgNr)}
        </Text>
        {__DEV__ ? <Jur /> : null}

        <View style={styles.sum}>
          <Text style={text.vkSumTitle}>{t.summary}</Text>
          {TERMS_SUMMARY.map((s) => (
            <View key={s} style={styles.sumRow}>
              <Icon name="check" size={16} color={colors.ink} />
              <Text style={[text.vkSum, styles.flex]}>{s}</Text>
            </View>
          ))}
        </View>

        {TERMS_SECTIONS.map((s, i) => (
          <View
            key={s.title}
            style={styles.sec}
            onLayout={(e) => {
              offsets.current[i] = e.nativeEvent.layout.y;
            }}
          >
            <View style={styles.h2}>
              <View style={styles.nm}>
                <Text style={text.vkNum}>{i + 1}</Text>
              </View>
              <Text style={[text.vkH2, styles.flex]} accessibilityRole="header" {...LEVEL_2}>
                {s.title}
              </Text>
            </View>
            {s.blocks.map((b, j) => (
              <Block key={j} block={b} />
            ))}
          </View>
        ))}

        {acceptedAt ? <Text style={[text.meta, styles.accepted]}>{t.accepted(longDate(acceptedAt))}</Text> : null}
        <View style={styles.bottom} />
      </ScrollView>

      <Sheet visible={toc} onClose={() => setToc(false)} title={t.toc} scroll heightRatio={0.88}>
        {TERMS_SECTIONS.map((s, i) => (
          <Pressable
            key={s.title}
            accessibilityRole="link"
            accessibilityLabel={t.sectionA11y(i + 1, s.title)}
            onPress={() => jump(i)}
            style={({ pressed }) => [styles.tocRow, pressed && styles.pressed]}
          >
            <View style={styles.nm}>
              <Text style={text.vkNumSmall}>{i + 1}</Text>
            </View>
            <Text style={[text.vkToc, styles.flex]}>{s.title}</Text>
          </Pressable>
        ))}
      </Sheet>
    </Screen>
  );
}

/** One piece of a section: paragraph, bullet, sub-heading or link. */
function Block({ block }: { block: TermsBlock }) {
  if (typeof block === 'string') return <Text style={[text.vkP, styles.p]}>{block}</Text>;
  if ('heading' in block) {
    return (
      <Text style={[text.vkH3, styles.h3]} accessibilityRole="header" {...LEVEL_3}>
        {block.heading}
      </Text>
    );
  }
  if ('link' in block) {
    const { label, route } = block.link;
    return (
      <Text style={[text.vkP, styles.p, styles.link]} accessibilityRole="link" onPress={() => safePush(route)}>
        {label}
      </Text>
    );
  }
  return (
    <>
      {block.list.map((item) => (
        <View key={item} style={[styles.p, styles.li]}>
          <View style={styles.dot} />
          <Text style={[text.vkP, styles.flex]}>{item}</Text>
        </View>
      ))}
    </>
  );
}

/** Dev builds only: marks where the lawyer's final text goes. */
function Jur() {
  return (
    <View style={styles.jur}>
      <Text style={text.meta}>{nb.xTrygg.vk.jur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  acts: { flexDirection: 'row' },
  bottom: { height: 20 },
  pressed: { backgroundColor: colors.pressTint },
  pg: { height: sizes.vkProgress, backgroundColor: colors.line2 },
  pgFill: { height: '100%', backgroundColor: colors.limeD },
  meta: { marginTop: 16, marginHorizontal: screenPadding, marginBottom: 12 },
  sum: { marginTop: 4, marginHorizontal: screenPadding, padding: 16, borderRadius: radius.vkSum, backgroundColor: colors.limeT },
  sumRow: { flexDirection: 'row', gap: 10, paddingVertical: 5, alignItems: 'flex-start' },
  sec: { paddingHorizontal: screenPadding },
  h2: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 26, marginBottom: 0 },
  nm: { width: sizes.vkNum, height: sizes.vkNum, borderRadius: radius.vkNum, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  p: { marginTop: 8 },
  h3: { marginTop: 14 },
  li: { flexDirection: 'row', gap: 9, paddingLeft: 2 },
  dot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.ink, marginTop: 10 },
  link: { color: colors.ink, textDecorationLine: 'underline' },
  accepted: { marginTop: 22, marginHorizontal: screenPadding },
  jur: { marginHorizontal: screenPadding, marginBottom: 8, padding: 8, borderRadius: radius.vkNum, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.warn },
  tocRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 50, borderBottomWidth: 1, borderBottomColor: colors.line2 },
});

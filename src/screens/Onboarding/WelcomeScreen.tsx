/**
 * Onboarding · Velkommen (design/2027/screens/Main.dc.html): a 3-page story – get help, help and earn,
 * real neighbours – that plays by itself, with «Fortsett med Vipps», «Under 18? Ungdomskonto» and the
 * legal line always visible under it. The people and prices on the stages are an illustration.
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import nb from '@/i18n/nb';
import { rememberInviter } from '@/lib/invite';
import { avatarColors, colors, fonts, radius, shadow, text } from '@/theme/theme';
import { Image } from '@/components/ui/Image';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { Stage, StoryIn, StoryPager, STORY_DELAYS as D } from '@/components/ui/Story';
import { Tile } from '@/components/ui/Rows';
import { VippsIcon } from '@/components/VippsLogo';

const logo = require('../../../assets/logo-icon.png');

/** Bars (24) + the logo row (52) + a little air: where the pages start under the status bar. */
const TOP_H = 80;
/** Room the title and text under the stage need (two lines each). */
const COPY_H = 190;
const STAGE_MAX = 400;
const STAGE_MIN = 250;

type Who = { ini: string; color: keyof typeof avatarColors };

/** A small avatar with the ink-and-lime «verifisert» badge (`.av` + `.vb`). */
function StoryAvatar({ ini, color, size }: Who & { size: number }) {
  const c = avatarColors[color];
  const vb = size >= 44 ? 18 : 16;
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.av, { width: size, height: size, borderRadius: size / 2, backgroundColor: c.bg }]}>
        <Text style={[styles.avText, { color: c.fg, fontSize: size * 0.34 }]}>{ini}</Text>
      </View>
      <View style={[styles.vb, { width: vb, height: vb, borderRadius: vb / 2, borderColor: colors.white }]}>
        <Icon name="check" size={vb * 0.6} color={colors.lime} strokeWidth={3} />
      </View>
    </View>
  );
}

// ------------------------------------------------------------------
// Page 1 · Få hjelp – one oppdrag and three tilbud
// ------------------------------------------------------------------

function PageHelp({ active, h }: { active: boolean; h: number }) {
  const t = nb.welcome.s1;
  return (
    <Stage tone="navy" height={h}>
      <StoryIn active={active} delay={D[0]} style={[styles.s1Job, shadow.storyNavy]}>
        <Tile icon="snomaking" />
        <View style={styles.flex}>
          <Text style={styles.s1JobTitle}>{t.job}</Text>
          <Text style={styles.s1JobMeta}>{t.jobMeta}</Text>
        </View>
        <Text style={styles.s1JobPrice}>{t.jobPrice}</Text>
      </StoryIn>
      <StoryIn active={active} delay={D[1]} style={styles.s1Lab}>
        <View style={styles.s1N}>
          <Text style={styles.s1NText}>{t.people.length}</Text>
        </View>
        <Text style={styles.s1LabText}>{t.offers}</Text>
      </StoryIn>
      <View style={styles.s1Offers}>
        {t.people.map((p, i) => {
          const best = i === 0;
          const dim = i === t.people.length - 1;
          return (
            <StoryIn key={p.ini} active={active} delay={D[2 + i]} style={[styles.s1Of, best ? styles.s1Best : dim ? styles.s1Dim : null]}>
              <StoryAvatar ini={p.ini} color={p.color as Who['color']} size={38} />
              <View style={styles.flex}>
                <Text style={[styles.s1Name, best && styles.inkText, dim && styles.dimText]}>{p.name}</Text>
                <View style={styles.s1Meta}>
                  <Icon name="star" size={13} color={best ? colors.ink : colors.lime} filled />
                  <Text style={[styles.s1MetaText, best && styles.muteText]}>{p.meta}</Text>
                </View>
              </View>
              <Text style={[styles.s1Price, best && styles.inkText, dim && styles.dimText]}>{p.price}</Text>
            </StoryIn>
          );
        })}
      </View>
    </Stage>
  );
}

// ------------------------------------------------------------------
// Page 2 · Hjelp og tjen – a chat that becomes an avtale
// ------------------------------------------------------------------

function PageEarn({ active, h }: { active: boolean; h: number }) {
  const t = nb.welcome.s2;
  return (
    <Stage tone="lime" height={h}>
      <View style={styles.s2Msgs}>
        <StoryIn active={active} delay={D[0]} style={styles.s2In}>
          <View style={styles.s2Av}>
            <Text style={styles.s2AvText}>{t.askIni}</Text>
          </View>
          <View style={[styles.s2B, styles.s2BIn]}>
            <Text style={styles.s2BText}>{t.ask}</Text>
          </View>
        </StoryIn>
        <StoryIn active={active} delay={D[1]} style={[styles.s2B, styles.s2Out]}>
          <Text style={[styles.s2BText, styles.whiteText]}>{t.reply}</Text>
          <View style={styles.s2Time}>
            <Text style={styles.s2TimeText}>{t.replyTime}</Text>
            <Icon name="checks" size={14} color={colors.lime} />
          </View>
        </StoryIn>
      </View>
      <StoryIn active={active} delay={D[2]} style={[styles.s2Deal, shadow.storyLime]}>
        <View style={styles.s2Dh}>
          <StoryIn active={active} pop style={styles.s2Ok}>
            <Icon name="check" size={20} color={colors.lime} />
          </StoryIn>
          <View>
            <Text style={styles.s2DealTitle}>{t.deal}</Text>
            <Text style={styles.s2DealSub}>{t.dealSub}</Text>
          </View>
        </View>
        <View style={styles.s2Dm}>
          {t.facts.map((f) => (
            <View key={f.k} style={styles.s2Fact}>
              <Text style={styles.s2FactK}>{f.k}</Text>
              <Text style={styles.s2FactV} numberOfLines={1}>
                {f.v}
              </Text>
            </View>
          ))}
        </View>
      </StoryIn>
      <StoryIn active={active} delay={D[3]} style={styles.s2Earn}>
        <View style={styles.s2U}>
          <Icon name="chart" size={16} color={colors.ink} />
        </View>
        <Text style={styles.s2EarnText}>
          {t.earned} <Text style={styles.s2EarnSum}>{t.earnedSum}</Text>
        </Text>
      </StoryIn>
    </Stage>
  );
}

// ------------------------------------------------------------------
// Page 3 · Trygt – an approximate area and a Vipps-verified neighbour
// ------------------------------------------------------------------

/** `.s3-zone::after` – a faint ring that grows and fades every 3 s. */
function ZonePulse({ active }: { active: boolean }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!active || reduced) {
      p.set(0);
      return;
    }
    p.set(withDelay(1200, withRepeat(withTiming(1, { duration: 3000, easing: Easing.out(Easing.ease) }), -1, false)));
  }, [active, reduced, p]);
  const anim = useAnimatedStyle(() => ({ opacity: reduced ? 0 : 1 - p.value, transform: [{ scale: 0.9 + 0.35 * p.value }] }));
  return <Animated.View style={[styles.s3Pulse, anim]} />;
}

function PageSafe({ active, h }: { active: boolean; h: number }) {
  const t = nb.welcome.s3;
  return (
    <Stage tone="paper" height={h}>
      {/* a drawn map: water, parks and roads – never a real place */}
      <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.water, { left: -30, top: 210, width: 220, height: 120, borderRadius: 70 }]} />
        <View style={[styles.water, { left: 70, top: -20, width: 40, height: 220, borderRadius: 22, transform: [{ rotate: '-22deg' }] }]} />
        <View style={[styles.park, { left: 250, top: 40, width: 110, height: 60 }]} />
        <View style={[styles.park, { left: 20, top: 70, width: 70, height: 40 }]} />
        <View style={[styles.road, { left: 0, right: 0, top: 96, height: 7 }]} />
        <View style={[styles.road, { left: 232, top: 0, bottom: 0, width: 7 }]} />
        <View style={[styles.road, { left: 120, top: 170, width: 320, height: 6, transform: [{ rotate: '-12deg' }] }]} />
        <View style={[styles.road, { left: 40, top: 0, height: 200, width: 5, transform: [{ rotate: '18deg' }] }]} />
      </View>
      <StoryIn active={active} delay={150} style={styles.s3Zone}>
        <ZonePulse active={active} />
      </StoryIn>
      <StoryIn active={active} delay={D[1]} style={[styles.s3Zl, shadow.sh2]}>
        <Icon name="mappin" size={15} color={colors.ink} />
        <Text style={styles.s3ZlText}>{t.area}</Text>
      </StoryIn>
      <StoryIn active={active} delay={D[0]} style={styles.s3Chip}>
        <Icon name="eye" size={15} color={colors.ink2} />
        <Text style={styles.s3ChipText}>{t.chip}</Text>
      </StoryIn>
      <StoryIn active={active} delay={D[2]} style={[styles.s3Card, shadow.storyPaper]}>
        <View style={styles.s3Ch}>
          <StoryIn active={active} pop>
            <StoryAvatar ini={t.ini} color="b" size={46} />
          </StoryIn>
          <View style={styles.flex}>
            <Text style={styles.s3Name}>{t.name}</Text>
            <View style={styles.s3Ver}>
              <Icon name="verified" size={14} />
              <Text style={styles.s3VerText}>{t.verified}</Text>
            </View>
          </View>
          <View style={styles.s3Rt}>
            <Icon name="star" size={14} color={colors.ink} filled />
            <Text style={styles.s3RtText}>{t.rating}</Text>
          </View>
        </View>
        <View style={styles.s3Lock}>
          <Icon name="lock" size={16} color={colors.ink} />
          <Text style={styles.s3LockText}>{t.lock}</Text>
        </View>
      </StoryIn>
    </Stage>
  );
}

// ------------------------------------------------------------------
// Screen
// ------------------------------------------------------------------

const PAGES = [PageHelp, PageEarn, PageSafe];

export function WelcomeScreen() {
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  useEffect(() => {
    void rememberInviter(typeof ref === 'string' ? ref : undefined);
  }, [ref]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const [footH, setFootH] = useState(200);
  const [youthOpen, setYouthOpen] = useState(false);

  const pageH = Math.max(STAGE_MIN + COPY_H, height - insets.top - TOP_H - footH);
  const stageH = Math.max(STAGE_MIN, Math.min(STAGE_MAX, pageH - COPY_H));
  const pages = PAGES.map((Page, i) =>
    function renderPage(active: boolean) {
      return (
        <View style={styles.slide}>
          <Page active={active} h={stageH} />
          <View style={styles.copy}>
            <Text style={styles.h1} accessibilityRole="header">
              {nb.welcome.pages[i].title}
            </Text>
            <Text style={styles.lead}>{nb.welcome.pages[i].body}</Text>
          </View>
        </View>
      );
    },
  );

  return (
    <View style={styles.phone}>
      <View style={{ paddingTop: insets.top }}>
        <StoryPager
          pages={pages}
          height={pageH}
          stageHeight={stageH}
          width={width}
          hold={youthOpen}
          renderTop={(pause) => (
            <View style={styles.top}>
              <View style={styles.logoRow} accessible accessibilityRole="header" accessibilityLabel="MinNabo">
                <Image source={logo} style={styles.logo} />
                <Text style={styles.logoText}>MinNabo</Text>
              </View>
              {pause}
            </View>
          )}
        />
      </View>

      <View style={[styles.foot, { paddingBottom: Math.max(26, insets.bottom + 10) }]} onLayout={(e) => setFootH(e.nativeEvent.layout.height)}>
        <Button
          label={nb.welcome.cta}
          variant="vipps"
          size="lg"
          leading={<VippsIcon size={24} onOrange />}
          onPress={() => router.push('/logg-inn')}
          testID="welcome-vipps"
        />
        <Pressable accessibilityRole="button" onPress={() => setYouthOpen(true)} style={styles.young}>
          <Text style={styles.youngText}>{nb.welcome.youth}</Text>
          <Icon name="right" size={16} color={colors.ink} />
        </Pressable>
        <Text style={styles.legal}>
          {nb.welcome.legalPre}
          <Text style={styles.legalLink} accessibilityRole="link" onPress={() => router.push('/vilkar')}>
            {nb.welcome.legalTerms}
          </Text>
          {nb.welcome.legalMid}
          <Text style={styles.legalLink} accessibilityRole="link" onPress={() => router.push('/personvern')}>
            {nb.welcome.legalPrivacy}
          </Text>
          {nb.welcome.legalPost}
        </Text>
      </View>

      <Sheet visible={youthOpen} onClose={() => setYouthOpen(false)} title={nb.welcome.youthSheet.title}>
        <View style={styles.sheetBody}>
          <Text style={[text.body, styles.muteText]}>{nb.welcome.youthSheet.body}</Text>
          <Text style={[text.body, styles.muteText]}>
            {nb.welcome.youthSheet.can} {nb.welcome.youthSheet.grows}
          </Text>
          <Button
            label={nb.welcome.cta}
            variant="vipps"
            size="lg"
            leading={<VippsIcon size={24} onOrange />}
            onPress={() => {
              setYouthOpen(false);
              router.push('/logg-inn');
            }}
            style={styles.sheetCta}
          />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  phone: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  flex: { flex: 1, minWidth: 0 },
  inkText: { color: colors.ink },
  muteText: { color: colors.mute },
  whiteText: { color: colors.white },
  dimText: { color: colors.onInk70 },
  top: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 12 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  logo: { width: 32, height: 32, borderRadius: 9, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  logoText: { fontFamily: fonts.display, fontSize: 19, letterSpacing: -0.57, color: colors.ink },
  slide: { flex: 1, paddingHorizontal: 20 },
  copy: { paddingTop: 26, paddingHorizontal: 4 },
  h1: { fontFamily: fonts.display, fontSize: 35, lineHeight: 36, letterSpacing: -1.4, color: colors.ink },
  lead: { marginTop: 12, fontFamily: fonts.body, fontSize: 16.5, lineHeight: 23.9, color: colors.mute, maxWidth: 330 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, alignItems: 'center' },
  young: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  youngText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  legal: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18.75, color: colors.mute, textAlign: 'center' },
  legalLink: { color: colors.ink, textDecorationLine: 'underline' },
  sheetBody: { gap: 12 },
  sheetCta: { marginTop: 8 },
  // avatars on the stages
  av: { alignItems: 'center', justifyContent: 'center' },
  avText: { fontFamily: fonts.bodySemi },
  vb: { position: 'absolute', right: -3, bottom: -3, backgroundColor: colors.ink, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  // page 1
  s1Job: { position: 'absolute', left: 20, right: 20, top: 24, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.l, backgroundColor: colors.white },
  s1JobTitle: { fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 20.6, letterSpacing: -0.16, color: colors.ink },
  s1JobMeta: { marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.5, color: colors.mute },
  s1JobPrice: { fontFamily: fonts.display, fontSize: 17, letterSpacing: -0.34, color: colors.ink },
  s1Lab: { position: 'absolute', left: 24, top: 132, flexDirection: 'row', alignItems: 'center', gap: 8 },
  s1N: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  s1NText: { fontFamily: fonts.bodyBold, fontSize: 12.5, color: colors.ink },
  s1LabText: { fontFamily: fonts.bodySemi, fontSize: 13, letterSpacing: 0.13, color: colors.onInk72 },
  s1Offers: { position: 'absolute', left: 20, right: 20, top: 168, gap: 8 },
  s1Of: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.option, backgroundColor: colors.onInk08, borderWidth: 1, borderColor: colors.onInk08 },
  s1Best: { backgroundColor: colors.white, borderColor: colors.white },
  s1Dim: { backgroundColor: colors.onInk05, borderColor: colors.onInk05 },
  s1Name: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.white },
  s1Meta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  s1MetaText: { fontFamily: fonts.body, fontSize: 13, color: colors.onInk66 },
  s1Price: { fontFamily: fonts.display, fontSize: 16, letterSpacing: -0.32, color: colors.white },
  // page 2
  s2Msgs: { position: 'absolute', left: 20, right: 20, top: 28, gap: 8 },
  s2In: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  s2Av: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  s2AvText: { fontFamily: fonts.bodySemi, fontSize: 11, color: colors.ink },
  s2B: { maxWidth: 236, paddingVertical: 11, paddingHorizontal: 15, borderRadius: 20 },
  s2BIn: { backgroundColor: colors.white, borderBottomLeftRadius: 6 },
  s2Out: { alignSelf: 'flex-end', backgroundColor: colors.ink, borderBottomRightRadius: 6, flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  s2BText: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20.25, color: colors.ink },
  s2Time: { flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 1 },
  s2TimeText: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.onInk60 },
  s2Deal: { position: 'absolute', left: 20, right: 20, top: 146, padding: 16, borderRadius: radius.l, backgroundColor: colors.white },
  s2Dh: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  s2Ok: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  s2DealTitle: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19.2, color: colors.ink },
  s2DealSub: { marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 16.2, color: colors.mute },
  s2Dm: { flexDirection: 'row', gap: 8, marginTop: 14 },
  // grows from its content's width like the design's flex items, so «ca. 400 kr» isn't cut off
  s2Fact: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', gap: 5, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.tile, backgroundColor: colors.bg },
  s2FactK: { fontFamily: fonts.body, fontSize: 12, color: colors.mute },
  s2FactV: { fontFamily: fonts.bodySemi, fontSize: 14.5, color: colors.ink },
  s2Earn: { position: 'absolute', left: 20, bottom: 20, flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, paddingLeft: 8, paddingRight: 16, borderRadius: 22, backgroundColor: colors.ink },
  s2U: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  s2EarnText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.white },
  s2EarnSum: { fontFamily: fonts.display, fontSize: 15, letterSpacing: -0.15 },
  // page 3
  water: { position: 'absolute', backgroundColor: colors.mapWater },
  park: { position: 'absolute', backgroundColor: colors.mapPark, borderRadius: 24 },
  road: { position: 'absolute', backgroundColor: colors.white },
  s3Zone: { position: 'absolute', left: '50%', top: 146, width: 168, height: 168, marginLeft: -84, marginTop: -84, borderRadius: 84, backgroundColor: colors.zoneLime, borderWidth: 1.5, borderColor: colors.zoneRing },
  s3Pulse: { position: 'absolute', top: -15.5, left: -15.5, right: -15.5, bottom: -15.5, borderRadius: 100, borderWidth: 1.5, borderColor: colors.zonePulse },
  s3Zl: { position: 'absolute', left: '50%', top: 130, marginLeft: -62, width: 124, height: 32, borderRadius: 16, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  s3ZlText: { fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.ink },
  s3Chip: { position: 'absolute', left: 16, top: 16, height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: colors.chipOnMap, flexDirection: 'row', alignItems: 'center', gap: 6 },
  s3ChipText: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.ink2 },
  s3Card: { position: 'absolute', left: 16, right: 16, bottom: 16, paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.l, backgroundColor: colors.white },
  s3Ch: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  s3Name: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19.2, color: colors.ink },
  s3Ver: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  s3VerText: { fontFamily: fonts.body, fontSize: 13.5, color: colors.mute },
  s3Rt: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  s3RtText: { fontFamily: fonts.display, fontSize: 15, color: colors.ink },
  s3Lock: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line2 },
  s3LockText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 17.5, color: colors.ink2 },
});


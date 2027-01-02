/**
 * «Lokale partnere» on Fellesskap (final 2027, Ny-Fellesskap `.fe-tier`, `.fe-hp`, `.fe-ht`, `.fe-sp`): three tiers –
 * Hovedpartnere (a rail of photo cards with dots), Lokale helter (a rail of warm cards with «Takk») and Lokale
 * støttespillere (a two-column grid) – each ending in a «be a partner» slot when there is room. «Ring» opens a
 * small sheet with the number and opening hours.
 */
import { forwardRef, useState, type ReactNode } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import nb from '@/i18n/nb';
import type { Partner } from '@/domain/types';
import { WEBSITE } from '@/config/links';
import { safePush } from '@/lib/nav';
import { logPartnerClick } from '@/lib/partnerStats';
import { colors, fonts, partnerTints, radius, screenPadding } from '@/theme/theme';
import { Button, Icon, SectionHeader, Sheet, type IconName } from '@/components/ui';
import { Image } from '@/components/ui/Image';
import { PartnerSheet, usePartnerThanksFor, useSendThanks } from '@/components/community/PartnerCards';
import { partnerLine, partnerMonogram } from '@/components/community/PartnerTile';
import { HEADING_2 } from '@/lib/a11yLevel';

const t = nb.xFelles;

/** `.fe-hp` 340 wide + the 12 gap: one snap step of the hovedpartner rail. */
const MAIN_CARD = 340;
const MAIN_STEP = MAIN_CARD + 12;
/** `.fe-ht` 232 wide. */
const HERO_CARD = 232;
/** Fewer than this many lokale helter → a «Bli en lokal helt» card ends the rail. */
const HERO_ROOM = 3;

/** Same business, same tint: picked from the id. */
function tintFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return partnerTints[Math.abs(h) % partnerTints.length];
}

/** `.fe-lg`: the logo, or the monogram on the partner's tint (also a lag on Lag og foreninger). */
export function PartnerMono({ partner, size, radius: r, font, style }: { partner: { id: string; name: string; logoUrl?: string | null }; size: number; radius: number; font: number; style?: StyleProp<ViewStyle> }) {
  const tint = tintFor(partner.id);
  return (
    <View
      style={[styles.mono, { width: size, height: size, borderRadius: r, backgroundColor: partner.logoUrl ? colors.surface : tint.bg }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {partner.logoUrl ? (
        <Image source={{ uri: partner.logoUrl }} style={styles.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
      ) : (
        <Text style={[styles.monoText, { fontSize: font, color: tint.fg }]}>{partnerMonogram(partner.name)}</Text>
      )}
    </View>
  );
}

/** `.fe-tb`: the tier label pill (also on Lokale partnere and a partner's page). */
export function TierBadge({ label, icon, tone }: { label: string; icon: IconName; tone: 'main' | 'hero' | 'sup' }) {
  const look = TIER[tone];
  return (
    <View style={[styles.tierBadge, { backgroundColor: look.bg }]}>
      <Icon name={icon} size={14} color={look.icon} />
      <Text style={[styles.tierText, { color: look.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}
const TIER = {
  main: { bg: colors.ink, fg: colors.white, icon: colors.lime },
  hero: { bg: colors.feHeroBg, fg: colors.feHeroInk, icon: colors.feHeroIcon },
  sup: { bg: colors.line2, fg: colors.ink2, icon: colors.ok },
} as const;

export function TierRow({ children, side, first = false }: { children: ReactNode; side: string; first?: boolean }) {
  return (
    <View style={[styles.tier, first && styles.tierFirst]}>
      {children}
      <Text style={styles.tierSide} numberOfLines={1}>
        {side}
      </Text>
    </View>
  );
}

// ------------------------------------------------------------
// Hovedpartner card
// ------------------------------------------------------------
const MainCard = forwardRef<View, { partner: Partner; onCall: (p: Partner) => void; onLayout?: () => void }>(function MainCard({ partner: p, onCall, onLayout }, ref) {
  const open = () => safePush(`/partner/${p.id}`);
  const tint = tintFor(p.id);
  return (
    <View ref={ref} collapsable={false} onLayout={onLayout} style={styles.main} testID={`felles-main-${p.id}`}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={p.name}
        onPress={open}
        style={[styles.mainPhoto, !p.coverUrl && { height: 92, backgroundColor: tint.bg }]}
      >
        {p.coverUrl ? <Image source={{ uri: p.coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
        <View style={styles.mainBadge}>
          <TierBadge label={t.mainBadge} icon="award" tone="main" />
        </View>
      </Pressable>
      <View style={styles.mainBody}>
        <Pressable accessibilityRole="link" accessibilityLabel={`${p.name}. ${t.verified(partnerLine(p))}`} onPress={open} style={styles.mainId}>
          <PartnerMono partner={p} size={56} radius={16} font={18} style={styles.mainLogo} />
          <View style={styles.mainName}>
            <Text style={styles.mainTitle} numberOfLines={2}>
              {p.name}
            </Text>
            <View style={styles.verified}>
              <Icon name="verified" size={13} color={colors.ok} />
              <Text style={styles.verifiedText} numberOfLines={1}>
                {t.verified(partnerLine(p))}
              </Text>
            </View>
          </View>
        </Pressable>
        {p.about ? (
          <Text style={styles.about} numberOfLines={2}>
            {p.about}
          </Text>
        ) : null}
        {p.offer ? (
          <View style={styles.offer}>
            <View style={styles.offerIc}>
              <Icon name="gift" size={17} color={colors.ink} />
            </View>
            <Text style={styles.offerText}>{p.offer}</Text>
          </View>
        ) : null}
        <View style={styles.mainFoot}>
          <Button label={t.seeBusiness} size="sm" variant="ink" block={false} onPress={open} style={styles.flex} />
          {p.phone ? <Button label={t.call} size="sm" variant="fill" icon="phone" block={false} onPress={() => onCall(p)} style={styles.flex} /> : null}
        </View>
      </View>
    </View>
  );
});

/** «Ledig hovedpartnerplass» (`.fe-slot`). */
function MainSlot({ none }: { none: boolean }) {
  return (
    <View style={styles.slot}>
      <View style={styles.slotIc}>
        <Icon name="award" size={22} color={colors.lime} />
      </View>
      <Text style={styles.slotTitle}>{none ? t.slotNone : t.slotFree}</Text>
      <Text style={styles.slotBody}>{t.slotBody}</Text>
      <Button label={t.slotCta} size="sm" variant="ink" block={false} onPress={() => void Linking.openURL(WEBSITE.bedrifter)} style={styles.slotBtn} />
    </View>
  );
}

// ------------------------------------------------------------
// Lokal helt card
// ------------------------------------------------------------
/** `zeroLabel`: the line before anyone has thanked (Lokale partnere says «Bli den første som takker»). */
export function HeroCard({ partner: p, onOpen, zeroLabel = t.thanksFirst }: { partner: Partner; onOpen: (p: Partner) => void; zeroLabel?: string }) {
  const { count, mine } = usePartnerThanksFor(p.id);
  const send = useSendThanks();
  const line = p.about || p.tagline;
  const meta = [partnerLine(p), p.municipality].filter((x) => x && x !== p.tagline).join(' · ');
  const [pressed, setPressed] = useState(false);
  return (
    // The whole card opens the partner's page, like a hovedpartner card. The tap area lies behind the content
    // instead of wrapping it, so «Takk» is its own button and never a button inside a button.
    <View style={[styles.hero, pressed && styles.pressed]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={p.name}
        onPress={() => onOpen(p)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={StyleSheet.absoluteFill}
        testID={`felles-hero-${p.id}`}
      />
      <View style={styles.heroTop} pointerEvents="none">
        <PartnerMono partner={p} size={48} radius={14} font={16} />
        <View style={styles.flex}>
          <Text style={styles.heroName} numberOfLines={1}>
            {p.name}
          </Text>
          {meta ? (
            <Text style={styles.heroMeta} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </View>
      </View>
      <Text style={[styles.heroLine, !line && styles.heroLineNone]} pointerEvents="none">
        {line ? `«${line}»` : t.heroNoLine}
      </Text>
      <View style={styles.heroFoot} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: mine }}
          accessibilityLabel={mine ? t.thankedA11y(p.name) : t.thankA11y(p.name)}
          onPress={() => send(p, mine)}
          hitSlop={5}
          style={({ pressed }) => [styles.thx, mine && styles.thxOn, pressed && styles.pressed]}
          testID={`felles-thank-${p.id}`}
        >
          <Icon name={mine ? 'heartf' : 'heart'} size={15} color={mine ? colors.danger : colors.ink} />
          <Text style={[styles.thxText, mine && { color: colors.feHeroInk }]} numberOfLines={1}>
            {mine ? t.thanked : t.thank}
          </Text>
        </Pressable>
        <Text style={styles.heroCount} numberOfLines={1} pointerEvents="none">
          {count ? t.thanksN(count) : zeroLabel}
        </Text>
      </View>
    </View>
  );
}

// ------------------------------------------------------------
// The section
// ------------------------------------------------------------
export function FellesPartners({
  main,
  heroes,
  supporters,
  place,
  kommune,
  cardRef,
  onSeen,
}: {
  main: Partner[];
  heroes: Partner[];
  supporters: Partner[];
  /** «1 av 2 · Lillehammer» */
  place: string;
  kommune: string;
  /** impressions for the partner portal (usePartnerImpressions) */
  cardRef: (id: string) => (v: View | null) => void;
  onSeen: () => void;
}) {
  const { width } = useWindowDimensions();
  const [pos, setPos] = useState(0);
  const [calling, setCalling] = useState<Partner | null>(null);
  const [sheetFor, setSheetFor] = useState<Partner | null>(null);
  const slot = main.length < 2;
  const pages = slot ? main.length + 1 : main.length;
  const onRail = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.max(0, Math.min(pages - 1, Math.round(e.nativeEvent.contentOffset.x / MAIN_STEP)));
    if (i !== pos) setPos(i);
    onSeen();
  };
  // two columns with an 8 pt gap inside the 20 pt gutters
  const half = (width - screenPadding * 2 - 8) / 2;

  return (
    <View accessibilityLabel={t.partnersTitle}>
      <SectionHeader title={t.partnersTitle} subtitle={t.partnersSub} actionLabel={t.seeAll} onAction={() => safePush('/partnere')} />

      <TierRow side={t.mainPos(pos + 1, main.length, place)} first>
        <TierBadge label={t.mainTier} icon="award" tone="main" />
      </TierRow>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={MAIN_STEP}
        decelerationRate="fast"
        contentContainerStyle={[styles.rail, styles.railMain]}
        onScroll={onRail}
        scrollEventThrottle={64}
      >
        {main.map((p) => (
          <MainCard key={p.id} ref={cardRef(p.id)} partner={p} onCall={setCalling} onLayout={onSeen} />
        ))}
        {slot ? <MainSlot none={!main.length} /> : null}
      </ScrollView>
      {pages > 1 ? (
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {Array.from({ length: pages }, (_, i) => (
            <View key={i} style={[styles.dot, i === pos && styles.dotOn]} />
          ))}
        </View>
      ) : null}

      <TierRow side={t.heroTierSub}>
        <TierBadge label={t.heroTier} icon="heart" tone="hero" />
      </TierRow>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
        {heroes.map((p) => (
          // a lokal helt gets its own page, like a hovedpartner (user, TestFlight 2027-01-01)
          <HeroCard key={p.id} partner={p} onOpen={(h) => safePush(`/partner/${h.id}`)} />
        ))}
        {heroes.length < HERO_ROOM ? (
          <Pressable accessibilityRole="link" accessibilityLabel={`${t.heroAdd}. ${t.heroAddSub}`} onPress={() => void Linking.openURL(WEBSITE.bedrifter)} style={[styles.hero, styles.heroAdd]}>
            <View style={styles.heroAddIc}>
              <Icon name="heart" size={20} color={colors.feHeroIcon} />
            </View>
            <Text style={styles.heroName}>{t.heroAdd}</Text>
            <Text style={styles.heroMeta}>{t.heroAddSub}</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <TierRow side={t.supTierSub}>
        <TierBadge label={t.supTier} icon="verified" tone="sup" />
      </TierRow>
      <View style={styles.grid}>
        {supporters.map((p) => (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.name} onPress={() => setSheetFor(p)} style={[styles.sup, { width: half }]}>
            <PartnerMono partner={p} size={36} radius={10} font={12.5} />
            <View style={styles.flex}>
              <Text style={styles.supName} numberOfLines={2}>
                {p.name}
              </Text>
              <Text style={styles.supMeta} numberOfLines={1}>
                {partnerLine(p)}
              </Text>
            </View>
          </Pressable>
        ))}
        <Pressable accessibilityRole="link" accessibilityLabel={`${t.supAdd} ${t.supAddSub}`} onPress={() => void Linking.openURL(WEBSITE.bedrifter)} style={[styles.sup, styles.supAdd, { width: half }]}>
          <View style={styles.supAddIc}>
            <Icon name="plus" size={16} color={colors.ink} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.supName}>{t.supAdd}</Text>
            <Text style={styles.supMeta}>{t.supAddSub}</Text>
          </View>
        </Pressable>
      </View>

      <Sheet visible={!!calling} onClose={() => setCalling(null)} kind="menu">
        {calling ? (
          <>
            <View style={styles.call}>
              <PartnerMono partner={calling} size={64} radius={18} font={20} />
              <Text style={styles.callName} {...HEADING_2}>{calling.name}</Text>
              {calling.openingHours ? <Text style={styles.callHrs}>{calling.openingHours}</Text> : null}
            </View>
            <Button
              label={t.callTo(calling.phone ?? '')}
              icon="phone"
              variant="ink"
              onPress={() => {
                logPartnerClick(calling.id, kommune || undefined);
                void Linking.openURL(`tel:${(calling.phone ?? '').replace(/\s/g, '')}`);
                setCalling(null);
              }}
              style={styles.mt16}
            />
            <Button label={t.cancel} variant="fill" onPress={() => setCalling(null)} style={styles.mt8} />
          </>
        ) : null}
      </Sheet>
      <PartnerSheet partner={sheetFor} kommune={kommune} onClose={() => setSheetFor(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
  mono: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  monoText: { fontFamily: fonts.display, letterSpacing: -0.16 },
  logo: { width: '80%', height: '80%' },
  tier: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: screenPadding, marginTop: 22, marginBottom: 12 },
  tierFirst: { marginTop: 4 },
  tierBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28, paddingLeft: 10, paddingRight: 12, borderRadius: 14 },
  tierText: { fontFamily: fonts.bodyBold, fontSize: 12.5, letterSpacing: 0.12 },
  tierSide: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.mute },
  rail: { gap: 12, paddingHorizontal: screenPadding, paddingTop: 2, paddingBottom: 6, alignItems: 'stretch' },
  // each hovedpartner card keeps its own height: one without text or offer would otherwise end in a white gap
  railMain: { alignItems: 'flex-start' },
  main: { width: MAIN_CARD, borderRadius: radius.card, backgroundColor: colors.surface, overflow: 'hidden', borderWidth: 1, borderColor: colors.ringCard },
  mainPhoto: { height: 164, backgroundColor: colors.sand },
  mainBadge: { position: 'absolute', left: 12, top: 12 },
  mainBody: { paddingHorizontal: 16, paddingBottom: 16 },
  mainId: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  mainLogo: { marginTop: -26, borderWidth: 4, borderColor: colors.surface },
  mainName: { flex: 1, minWidth: 0, paddingTop: 10 },
  mainTitle: { fontFamily: fonts.display, fontSize: 17, lineHeight: 20.4, letterSpacing: -0.17, color: colors.ink },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  verifiedText: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.ok },
  about: { marginTop: 12, fontFamily: fonts.body, fontSize: 14, lineHeight: 20.3, color: colors.ink2 },
  offer: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, paddingVertical: 11, paddingHorizontal: 12, borderRadius: radius.note, backgroundColor: colors.limeTint },
  offerIc: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  offerText: { flex: 1, minWidth: 0, fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17.5, color: colors.ink },
  mainFoot: { flexDirection: 'row', gap: 8, marginTop: 14 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.line },
  dotOn: { width: 18, backgroundColor: colors.ink },
  slot: { width: MAIN_CARD, alignItems: 'flex-start', gap: 10, padding: 22, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.sand2, backgroundColor: colors.warm },
  slotIc: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  slotTitle: { fontFamily: fonts.display, fontSize: 18, lineHeight: 21.6, letterSpacing: -0.18, color: colors.ink },
  slotBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20.3, color: colors.ink2 },
  slotBtn: { marginTop: 4 },
  hero: { width: HERO_CARD, padding: 16, borderRadius: radius.card, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroName: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  heroMeta: { marginTop: 3, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  heroLine: { flex: 1, marginTop: 12, fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20.3, color: colors.ink },
  heroLineNone: { fontFamily: fonts.body, color: colors.mute },
  heroFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.sand },
  heroCount: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.mute },
  heroAdd: { justifyContent: 'center', gap: 8, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.sand2 },
  heroAddIc: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.feHeroBg, alignItems: 'center', justifyContent: 'center' },
  thx: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.sand2 },
  thxOn: { backgroundColor: colors.feHeroBg, borderColor: colors.feHeroBg },
  thxText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: screenPadding },
  sup: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 62, padding: 10, borderRadius: radius.note, borderWidth: 1, borderColor: colors.line },
  supName: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 16.9, color: colors.ink },
  supMeta: { marginTop: 2, fontFamily: fonts.body, fontSize: 12, lineHeight: 14.4, color: colors.mute },
  supAdd: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.sand2, backgroundColor: colors.warm },
  supAddIc: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  call: { alignItems: 'center', gap: 6, paddingTop: 6, paddingBottom: 4 },
  callName: { marginTop: 6, fontFamily: fonts.display, fontSize: 21, lineHeight: 24.15, letterSpacing: -0.525, color: colors.ink, textAlign: 'center' },
  callHrs: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute, textAlign: 'center' },
});

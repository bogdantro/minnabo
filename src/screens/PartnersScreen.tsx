import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import type { Partner } from '@/domain/types';
import nb from '@/i18n/nb';
import { categoryBySlug } from '@/domain/categories';
import { formatPrice, nok } from '@/domain/price';
import { useAppSettings, useDonations, usePartners } from '@/api/queries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { safePush } from '@/lib/nav';
import { openWebsite } from '@/config/links';
import { isEnabled } from '@/config/featureFlags';
import { colors, fonts, partnerTints, radius, screenPadding } from '@/theme/theme';
import { HelperPerks, activeHelperOffers } from '@/components/community/HelperPerks';
import { HeroCard, PartnerMono, TierBadge, TierRow } from '@/components/community/FellesPartners';
import { PartnerSheet, usePartnerThanksFor, useSendThanks } from '@/components/community/PartnerCards';
import { partnerLine, splitOffer } from '@/components/community/PartnerTile';
import { usePartnerImpressions } from '@/components/community/usePartnerImpressions';
import { Image } from '@/components/ui/Image';
import { Button, Chip, EmptyState, ErrorState, Icon, RowGroupSkeleton, Screen, SectionHeader, SubHeader } from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

const t = nb.felles27.partners;
const x = nb.xProfil.partners;
const xf = nb.xFelles;
const ALL = 'alle';
/** `.fe-hp` 340 wide, but never wider than the screen minus the gutters (360 pt phones). */
const MAIN_CARD = 340;

/** Same business, same tint as on Fellesskap: picked from the id. */
function tintFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return partnerTints[Math.abs(h) % partnerTints.length];
}

/**
 * Lokale partnere (design/final-2027/source/Ny-Partnere.html): the businesses that keep MinNabo free in the
 * kommune – hovedpartnere (a rail of photo cards, max set in admin), lokale helter (a rail of warm cards) and
 * støttespillere (two columns), filtered by trade – how much has been given on this year, and how a business
 * joins (on the website). Partners pay for being seen here, never for a place in search.
 */
export function PartnersScreen() {
  const router = useRouter();
  const me = useCurrentUser();
  const { width } = useWindowDimensions();
  const { municipality, municipalities, ready } = useLocationScope();
  const kommune = me.municipality || municipality || '';
  const query = usePartners();
  const partners = useMemo(() => query.data ?? [], [query.data]);
  const settings = useAppSettings();
  const donations = useDonations().data ?? [];
  // «43 000 kr gitt videre … i 2026»: only what was transferred this year
  const [year] = useState(() => new Date().getFullYear());
  const given = donations.filter((d) => new Date(d.transferredAt).getFullYear() === year).reduce((sum, d) => sum + d.amountKr, 0);
  const [cat, setCat] = useState(ALL);
  const [open, setOpen] = useState<Partner | null>(null);

  const main = partners.filter((p) => p.featured).slice(0, settings.maxHovedpartnere);
  // Lokale helter and støttespillere are scoped to the kommune; no kommune = «Hele Innlandet» in admin.
  // Wait for the profile, so partners from other kommuner never flash by.
  const local = ready ? partners.filter((p) => !p.featured && (!municipalities.length || !p.municipality || municipalities.includes(p.municipality))) : [];
  // the trades come from the partners themselves (their category), so a chip never leads to nothing
  const slugs = [...new Set([...main, ...local].map((p) => p.categorySlug).filter((s): s is string => !!s))];
  const cats = slugs.map((s) => ({ slug: s, label: categoryBySlug(s).label }));
  const inCat = (p: Partner) => cat === ALL || p.categorySlug === cat;
  const mains = main.filter(inCat);
  const heroes = local.filter((p) => p.localHero && inCat(p));
  const sups = local.filter((p) => !p.localHero && inCat(p));
  const none = !mains.length && !heroes.length && !sups.length;
  const perks = activeHelperOffers([...main, ...local]);
  const { cardRef, check } = usePartnerImpressions(kommune, `${partners.length}|${cat}|${ready}`);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));
  const cardW = Math.min(MAIN_CARD, width - screenPadding * 2);
  // two columns with an 8 pt gap inside the 20 pt gutters
  const half = (width - screenPadding * 2 - 8) / 2;

  return (
    <Screen scroll spacer="nav" scrollProps={{ onScroll: check, scrollEventThrottle: 200 }} header={<SubHeader title={t.title} onBack={back} />}>
      <Text style={styles.intro}>{t.intro(kommune)}</Text>
      {given > 0 ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${formatPrice(nok(given))} ${x.given(year)}`}
          onPress={() => safePush('/foreninger')}
          style={({ pressed }) => [styles.stat, pressed && styles.pressed]}
        >
          <Text style={styles.statNum}>{formatPrice(nok(given))}</Text>
          <Text style={[styles.statText, styles.flex]}>{x.given(year)}</Text>
        </Pressable>
      ) : null}

      {cats.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catRow} contentContainerStyle={styles.cats} accessibilityRole="radiogroup" accessibilityLabel={t.catLabel}>
          {[{ slug: ALL, label: t.all }, ...cats].map((c) => (
            <Chip key={c.slug} role="radio" label={c.label} selected={cat === c.slug} onPress={() => setCat(c.slug)} />
          ))}
        </ScrollView>
      ) : null}

      {query.isLoading ? (
        <View style={[styles.pad, styles.mt22]}>
          <RowGroupSkeleton count={4} />
        </View>
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <>
          {mains.length ? (
            <View style={styles.mt22}>
              <TierRow side={t.mainMax(settings.maxHovedpartnere)} first>
                <TierBadge label={t.mainTitle} icon="award" tone="main" />
              </TierRow>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={cardW + 12} decelerationRate="fast" contentContainerStyle={[styles.rail, styles.railStretch]} onScroll={check} scrollEventThrottle={200}>
                {mains.map((p) => (
                  <View key={p.id} ref={cardRef(p.id)} collapsable={false} onLayout={check} style={styles.railItem}>
                    <MainCard partner={p} width={cardW} />
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {heroes.length ? (
            <View>
              <TierRow side={x.heroSide}>
                <TierBadge label={t.heroesTitle} icon="heart" tone="hero" />
              </TierRow>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.rail, styles.railStretch]} onScroll={check} scrollEventThrottle={200}>
                {heroes.map((p) => (
                  <View key={p.id} ref={cardRef(p.id)} collapsable={false} onLayout={check}>
                    <HeroCard partner={p} onOpen={(h) => safePush(`/partner/${h.id}`)} zeroLabel={t.thanksNone} />
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {sups.length ? (
            <View>
              <TierRow side={t.supCount(sups.length)}>
                <TierBadge label={t.supTitle} icon="verified" tone="sup" />
              </TierRow>
              <View style={styles.grid}>
                {sups.map((p) => (
                  <View key={p.id} ref={cardRef(p.id)} collapsable={false} onLayout={check} style={{ width: half }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={[p.name, partnerLine(p)].filter(Boolean).join(', ')}
                      onPress={() => setOpen(p)}
                      style={({ pressed }) => [styles.sup, pressed && styles.pressed]}
                      testID={p.logoUrl ? `supporter-logo-${p.id}` : undefined}
                    >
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
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {none ? (
            <EmptyState icon="building" title={cat === ALL ? t.emptyTitle : x.emptyCat} style={styles.empty}>
              {cat !== ALL ? <Button label={t.showAll} variant="fill" size="sm" block={false} align="center" onPress={() => setCat(ALL)} /> : null}
            </EmptyState>
          ) : null}
        </>
      )}

      {/* «Fordeler for hjelpere» (0101) – moved here with the partners from Fellesskap */}
      {isEnabled('helperPerks') && perks.length && !me.isYouth ? (
        <View style={styles.mt28}>
          <SectionHeader title={nb.perks.title} subtitle={nb.perks.sub} />
          <View style={styles.pad}>
            <HelperPerks partners={perks} kommune={kommune || undefined} />
          </View>
        </View>
      ) : null}

      {/* `.pn-pk` – businesses become partners on the website (packages and payment live there, never in the app); not for youth */}
      {!me.isYouth ? (
        <View style={styles.pk} testID="partner-cta">
          <Text style={styles.pkTitle} {...HEADING_2}>{t.joinTitle}</Text>
          <Text style={styles.pkBody}>{t.joinBody}</Text>
          {t.tiers.map((tier, i) => (
            <View key={tier.name} style={styles.tier}>
              <View style={styles.tierNo}>
                <Text style={styles.tierNoText}>{i + 1}</Text>
              </View>
              <View style={styles.tierText}>
                <Text style={styles.tierName}>{tier.name}</Text>
                <Text style={styles.tierSub}>{tier.sub}</Text>
              </View>
              <View style={styles.tierPrice}>
                <Text style={styles.tierPriceText}>{tier.price}</Text>
                <Text style={styles.tierPer}>{t.perMonth}</Text>
              </View>
            </View>
          ))}
          <Button label={t.join} variant="ink" accessibilityLabel={nb.fellesskap.partnerCtaA11y} onPress={() => openWebsite('bedrifter')} style={styles.mt8} />
        </View>
      ) : null}

      <PartnerSheet partner={open} kommune={kommune} onClose={() => setOpen(null)} />
    </Screen>
  );
}

/** `.fe-hp` on Lokale partnere: photo, logo, name, the offer, «Se bedriften» and the thanks count. */
function MainCard({ partner: p, width }: { partner: Partner; width: number }) {
  const { count, mine } = usePartnerThanksFor(p.id);
  const send = useSendThanks();
  const go = () => safePush(`/partner/${p.id}`);
  const offer = p.offer ? splitOffer(p.offer) : null;
  return (
    <View style={[styles.main, { width }]}>
      <Pressable accessibilityRole="link" accessibilityLabel={p.name} onPress={go} style={[styles.mainPh, !p.coverUrl && { height: 92, backgroundColor: tintFor(p.id).bg }]}>
        {p.coverUrl ? <Image source={{ uri: p.coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
        <View style={styles.mainBadge}>
          <TierBadge label={xf.mainBadge} icon="award" tone="main" />
        </View>
      </Pressable>
      <View style={styles.mainBody}>
        <Pressable accessibilityRole="link" accessibilityLabel={`${p.name}. ${xf.verified(partnerLine(p))}`} onPress={go} style={styles.mainId}>
          <PartnerMono partner={p} size={56} radius={16} font={18} style={styles.mainLogo} />
          <View style={styles.mainName}>
            <Text style={styles.mainTitle} numberOfLines={2}>
              {p.name}
            </Text>
            <View style={styles.ver}>
              <Icon name="verified" filled={false} size={13} color={colors.ok} />
              <Text style={styles.verText} numberOfLines={1}>
                {xf.verified(partnerLine(p))}
              </Text>
            </View>
          </View>
        </Pressable>
        {offer ? (
          <View style={styles.of}>
            <View style={styles.ofIc}>
              <Icon name="gift" size={17} color={colors.ink} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.ofB}>{offer.title}</Text>
              {offer.sub ? <Text style={styles.ofSmall}>{offer.sub}</Text> : null}
            </View>
          </View>
        ) : null}
        <View style={styles.ft}>
          <Button label={t.see} size="sm" variant="ink" onPress={go} style={styles.flex} />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: mine }}
            accessibilityLabel={mine ? t.thankedA11y(p.name, count) : t.thankA11y(p.name, count)}
            onPress={() => send(p, mine)}
            hitSlop={2}
            style={({ pressed }) => [styles.thx, mine && styles.thxOn, pressed && styles.pressed]}
          >
            <Icon name={mine ? 'heartf' : 'heart'} size={15} color={mine ? colors.danger : colors.ink} />
            <Text style={[styles.thxText, mine && styles.thxOnText]} numberOfLines={1}>
              {t.thanksN(count)}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

// room for «Lokal støttespiller» on one line before the price has to go under it
const TIER_TEXT_MIN = 130;

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  pad: { paddingHorizontal: screenPadding },
  mt8: { marginTop: 8 },
  mt22: { marginTop: 22 },
  mt28: { marginTop: 28 },
  // `.pn-int`
  intro: { paddingHorizontal: screenPadding, fontFamily: fonts.body, fontSize: 15, lineHeight: 21.75, color: colors.ink2 },
  // `.pn-stat`
  stat: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, marginHorizontal: screenPadding, padding: 16, borderRadius: 20, backgroundColor: colors.ink },
  statNum: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, letterSpacing: -0.52, color: colors.lime },
  statText: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.2, color: colors.onInk75 },
  // `.pn-cat`
  catRow: { marginTop: 16, flexGrow: 0 },
  cats: { gap: 8, paddingHorizontal: screenPadding },
  rail: { gap: 12, paddingHorizontal: screenPadding, paddingTop: 2, paddingBottom: 6, alignItems: 'flex-start' },
  railStretch: { alignItems: 'stretch' },
  // the impression wrapper passes the rail's height on, so every hovedpartner card is as tall as the tallest
  railItem: { flexDirection: 'row' },
  // `.fe-hp`
  main: { borderRadius: radius.card, backgroundColor: colors.surface, overflow: 'hidden', borderWidth: 1, borderColor: colors.ringCard },
  mainPh: { height: 164, backgroundColor: colors.sand },
  mainBadge: { position: 'absolute', left: 12, top: 12 },
  // flex so «Se bedriften» lines up at the bottom when one card in the rail has an offer and another not
  mainBody: { flex: 1, paddingHorizontal: 16, paddingBottom: 16 },
  mainId: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  mainLogo: { marginTop: -26, borderWidth: 4, borderColor: colors.surface },
  mainName: { flex: 1, minWidth: 0, paddingTop: 10 },
  mainTitle: { fontFamily: fonts.display, fontSize: 17, lineHeight: 20.4, letterSpacing: -0.17, color: colors.ink },
  ver: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  verText: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.ok },
  of: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, paddingVertical: 11, paddingHorizontal: 12, borderRadius: radius.note, backgroundColor: colors.limeTint },
  ofIc: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  ofB: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17.5, color: colors.ink },
  ofSmall: { marginTop: 2, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16.25, color: colors.ink2 },
  ft: { flexDirection: 'row', gap: 8, marginTop: 'auto', paddingTop: 14 },
  thx: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.sand2 },
  thxOn: { backgroundColor: colors.feHeroBg, borderColor: colors.feHeroBg },
  thxText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  thxOnText: { color: colors.feHeroInk },
  // `.fe-st`
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: screenPadding },
  sup: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 62, padding: 10, borderRadius: radius.note, borderWidth: 1, borderColor: colors.line },
  supName: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 16.9, color: colors.ink },
  supMeta: { marginTop: 2, fontFamily: fonts.body, fontSize: 12, lineHeight: 14.4, color: colors.mute },
  empty: { paddingTop: 36, paddingHorizontal: 30, paddingBottom: 10 },
  // `.pn-pk`
  pk: { marginTop: 30, marginHorizontal: screenPadding, padding: 20, borderRadius: 20, backgroundColor: colors.sand },
  pkTitle: { fontFamily: fonts.display, fontSize: 21, lineHeight: 24.15, color: colors.ink },
  pkBody: { marginTop: 6, marginBottom: 14, fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.ink2 },
  // wraps on a narrow screen or with large text: the price goes under (still on the right) instead of squeezing the
  // name until «Hovedpartner» breaks mid-word (300 pt check, stress round 4)
  tier: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginBottom: 8, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.surface },
  tierText: { flexGrow: 1, flexShrink: 1, flexBasis: TIER_TEXT_MIN, minWidth: 0 },
  tierNo: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  tierNoText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.white },
  tierName: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink },
  tierSub: { marginTop: 2, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  tierPrice: { alignItems: 'flex-end', marginLeft: 'auto' },
  tierPriceText: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 15.4, color: colors.ink },
  tierPer: { marginTop: 3, fontFamily: fonts.body, fontSize: 12, lineHeight: 12, color: colors.mute },
});

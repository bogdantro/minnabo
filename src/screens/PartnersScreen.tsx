import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { colors, fonts, radius, screenPadding, shadow, text } from '@/theme/theme';
import { HelperPerks, activeHelperOffers } from '@/components/community/HelperPerks';
import { HovedpartnerCard, PartnerRulesSheet, PartnerSheet, usePartnerThanksFor } from '@/components/community/PartnerCards';
import { PartnerTile, partnerLine } from '@/components/community/PartnerTile';
import { usePartnerImpressions } from '@/components/community/usePartnerImpressions';
import { Button, Chip, EmptyState, ErrorState, FadeUp, Icon, IconButton, ListGroup, ListRow, RowGroupSkeleton, Screen, SectionHeader, SubHeader } from '@/components/ui';

const t = nb.felles27.partners;
const ALL = 'alle';

/**
 * Lokale partnere (2027): the businesses that keep MinNabo free in the kommune – hovedpartnere (max set in admin),
 * lokale helter and støttespillere, filtered by trade – how much has been given on, and how a business joins
 * (on the website). Partners pay for being seen here, never for a place in search.
 */
export function PartnersScreen() {
  const router = useRouter();
  const me = useCurrentUser();
  const { municipality, municipalities, ready } = useLocationScope();
  const kommune = me.municipality || municipality || '';
  const query = usePartners();
  const partners = useMemo(() => query.data ?? [], [query.data]);
  const settings = useAppSettings();
  const donations = useDonations().data ?? [];
  const given = donations.reduce((sum, d) => sum + d.amountKr, 0);
  const [cat, setCat] = useState(ALL);
  const [open, setOpen] = useState<Partner | null>(null);
  const [rules, setRules] = useState(false);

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

  return (
    <Screen
      scroll
      spacer="nav"
      scrollProps={{ onScroll: check, scrollEventThrottle: 200 }}
      header={
        <SubHeader
          title={t.title}
          onBack={back}
          right={<IconButton icon="info" variant="ghost" accessibilityLabel={t.rulesA11y} onPress={() => setRules(true)} />}
        />
      }
    >
      <Text style={styles.intro}>{t.intro(kommune)}</Text>
      {given > 0 ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${formatPrice(nok(given))} ${t.given}`}
          onPress={() => safePush('/foreninger')}
          style={({ pressed }) => [styles.give, pressed && styles.pressed]}
        >
          <View style={styles.flex}>
            <Text style={styles.giveNum}>{formatPrice(nok(given))}</Text>
            <Text style={styles.giveText}>{t.given}</Text>
          </View>
          <View style={styles.giveGo}>
            <Icon name="right" size={18} color={colors.white} />
          </View>
        </Pressable>
      ) : null}

      {cats.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsRow}
          contentContainerStyle={styles.chips}
          accessibilityRole="radiogroup"
          accessibilityLabel={t.catLabel}
        >
          {[{ slug: ALL, label: t.all }, ...cats].map((c) => (
            <Chip key={c.slug} role="radio" label={c.label} selected={cat === c.slug} onPress={() => setCat(c.slug)} />
          ))}
        </ScrollView>
      ) : null}

      {query.isLoading ? (
        <View style={styles.pad}>
          <RowGroupSkeleton count={4} />
        </View>
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <>
          {mains.length ? (
            <FadeUp style={styles.sec}>
              <SectionHeader title={t.mainTitle} subtitle={t.mainMax(settings.maxHovedpartnere)} />
              <View style={styles.col}>
                {mains.map((p) => (
                  <HovedpartnerCard key={p.id} ref={cardRef(p.id)} partner={p} thanks="pill" onLayout={check} />
                ))}
              </View>
            </FadeUp>
          ) : null}

          {heroes.length ? (
            <FadeUp delay={60} style={styles.sec}>
              <SectionHeader title={t.heroesTitle} subtitle={t.heroesSub} />
              <View style={styles.grid}>
                {heroes.map((p) => (
                  <View key={p.id} ref={cardRef(p.id)} collapsable={false} onLayout={check} style={styles.heroCell}>
                    <HeroCard partner={p} onPress={() => setOpen(p)} />
                  </View>
                ))}
              </View>
            </FadeUp>
          ) : null}

          {sups.length ? (
            <FadeUp delay={90} style={styles.sec}>
              <SectionHeader title={t.supTitle} subtitle={t.supCount(sups.length)} />
              <View style={styles.pad}>
                <ListGroup>
                  {sups.map((p) => (
                    <View key={p.id} ref={cardRef(p.id)} collapsable={false} onLayout={check}>
                      <ListRow
                        leading={<PartnerTile partner={p} size={40} style={styles.noShrink} />}
                        title={p.name}
                        subtitle={partnerLine(p) || undefined}
                        accessibilityLabel={`${p.name}, ${partnerLine(p)}`}
                        onPress={() => setOpen(p)}
                        testID={p.logoUrl ? `supporter-logo-${p.id}` : undefined}
                      />
                    </View>
                  ))}
                </ListGroup>
              </View>
            </FadeUp>
          ) : null}

          {none ? (
            <EmptyState
              icon="building"
              title={t.emptyTitle}
              body={cat === ALL ? undefined : t.emptySub(categoryBySlug(cat).label.toLocaleLowerCase('nb-NO'))}
              style={styles.empty}
            >
              {cat !== ALL ? <Button label={t.showAll} variant="white" size="sm" block={false} align="center" onPress={() => setCat(ALL)} /> : null}
            </EmptyState>
          ) : null}
        </>
      )}

      {/* «Fordeler for hjelpere» (0101) – moved here with the partners from Fellesskap */}
      {isEnabled('helperPerks') && perks.length && !me.isYouth ? (
        <View style={styles.sec}>
          <SectionHeader title={nb.perks.title} subtitle={nb.perks.sub} />
          <View style={styles.pad}>
            <HelperPerks partners={perks} kommune={kommune || undefined} />
          </View>
        </View>
      ) : null}

      {/* businesses become partners on the website (packages and payment live there, never in the app); not for youth */}
      {!me.isYouth ? (
        <View style={[styles.join, shadow.card]} testID="partner-cta">
          <Text style={styles.joinTitle} accessibilityRole="header">
            {t.joinTitle}
          </Text>
          <Text style={styles.joinBody}>{t.joinBody}</Text>
          <View style={styles.tiers}>
            {t.tiers.map((tier, i) => (
              <View key={tier.name} style={[styles.tier, i > 0 && styles.tierLine]}>
                <View style={[styles.tierNo, i === 0 && styles.tierNoFirst]}>
                  <Text style={[styles.tierNoText, i === 0 && styles.tierNoTextFirst]}>{i + 1}</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.tierName}>{tier.name}</Text>
                  <Text style={styles.tierSub}>{tier.sub}</Text>
                </View>
                <View style={styles.tierPrice}>
                  <Text style={styles.tierPriceText}>{tier.price}</Text>
                  <Text style={styles.tierPer}>{t.perMonth}</Text>
                </View>
              </View>
            ))}
          </View>
          <Text style={styles.exVat}>{t.exVat}</Text>
          <Button
            label={t.join}
            iconRight="arrowur"
            variant="ink"
            accessibilityLabel={nb.fellesskap.partnerCtaA11y}
            onPress={() => openWebsite('bedrifter')}
            style={styles.joinBtn}
          />
        </View>
      ) : null}
      <View style={styles.rule}>
        <Icon name="shield" size={16} color={colors.mute} />
        <Text style={[styles.ruleText, styles.flex]}>{t.rule}</Text>
      </View>

      <PartnerSheet partner={open} kommune={kommune} onClose={() => setOpen(null)} />
      <PartnerRulesSheet visible={rules} onClose={() => setRules(false)} />
    </Screen>
  );
}

/** `.pt-he`: a lokal helt in the two-column grid – logo, name, three lines and the thanks count. */
function HeroCard({ partner: p, onPress }: { partner: Partner; onPress: () => void }) {
  const { count, mine } = usePartnerThanksFor(p.id);
  const line = p.about || p.tagline;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.heroA11y(p.name, line)}
      onPress={onPress}
      style={({ pressed }) => [styles.hero, shadow.card, pressed && styles.pressed]}
    >
      <PartnerTile partner={p} size={44} />
      <Text style={styles.heroName}>{p.name}</Text>
      <Text style={styles.heroLine} numberOfLines={3}>
        {line}
      </Text>
      <View style={styles.heroFoot}>
        <Icon name={mine ? 'heartf' : 'heart'} size={15} color={mine ? colors.red : colors.mute} />
        <Text style={styles.heroThx}>{t.thanksN(count)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  noShrink: { flexShrink: 0 },
  pressed: { opacity: 0.85 },
  pad: { paddingHorizontal: screenPadding },
  intro: { paddingHorizontal: screenPadding, marginTop: 2, fontFamily: fonts.body, fontSize: 15.5, lineHeight: 22.5, color: colors.mute },
  give: { marginTop: 16, marginHorizontal: screenPadding, padding: 18, borderRadius: radius.partner, backgroundColor: colors.ink, flexDirection: 'row', alignItems: 'center', gap: 14 },
  giveNum: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, letterSpacing: -0.9, color: colors.lime },
  giveText: { marginTop: 6, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.onInk75 },
  giveGo: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.onInk10, alignItems: 'center', justifyContent: 'center' },
  chipsRow: { marginTop: 20, flexGrow: 0 },
  chips: { gap: 8, paddingHorizontal: screenPadding },
  sec: { marginTop: 28 },
  col: { paddingHorizontal: screenPadding, gap: 12 },
  grid: { paddingHorizontal: screenPadding, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  heroCell: { width: '48.5%', flexGrow: 1 },
  hero: { flex: 1, minHeight: 184, padding: 14, gap: 10, borderRadius: radius.card, backgroundColor: colors.card },
  heroName: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  heroLine: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17.5, color: colors.mute },
  heroFoot: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroThx: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.mute },
  empty: { paddingTop: 40, paddingHorizontal: 32, paddingBottom: 10 },
  join: { marginTop: 30, marginHorizontal: screenPadding, padding: 20, borderRadius: radius.partner, backgroundColor: colors.card },
  joinTitle: { fontFamily: fonts.display, fontSize: 22, lineHeight: 25.3, letterSpacing: -0.66, color: colors.ink },
  joinBody: { marginTop: 6, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: colors.mute },
  tiers: { marginTop: 16 },
  tier: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  tierLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
  tierNo: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  tierNoFirst: { backgroundColor: colors.ink },
  tierNoText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink },
  tierNoTextFirst: { color: colors.lime },
  tierName: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  tierSub: { marginTop: 3, fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  tierPrice: { alignItems: 'flex-end' },
  tierPriceText: { fontFamily: fonts.display, fontSize: 15, lineHeight: 16, color: colors.ink },
  tierPer: { marginTop: 3, fontFamily: fonts.body, fontSize: 11.5, lineHeight: 12, color: colors.mute },
  exVat: { ...text.cap, color: colors.mute, marginTop: 4 },
  joinBtn: { marginTop: 16 },
  rule: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 16, marginHorizontal: 24 },
  ruleText: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18.85, color: colors.mute },
});

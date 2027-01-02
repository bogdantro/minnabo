import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import * as ExpoLinking from 'expo-linking';
import type { Partner } from '@/domain/types';
import nb from '@/i18n/nb';
import { usePartners } from '@/api/queries';
import { useLocationScope } from '@/lib/locationScope';
import { logPartnerClick } from '@/lib/partnerStats';
import { toast } from '@/lib/toast';
import { AskPartnerSheet, FollowPartnerButton, PartnerEventRows, PartnerQa, PartnerThanksCard, useAnswered, usePartnerEvents } from '@/components/community/PartnerExtras';
import { PartnerMono, TierBadge } from '@/components/community/FellesPartners';
import { hoursRows, partnerLine, splitOffer } from '@/components/community/PartnerTile';
import { CollapsedTop, FoldPara } from '@/components/listing/Detail27';
import { XdSection } from '@/components/profile/Profile27';
import { Image } from '@/components/ui/Image';
import { colors, fonts, screenPadding, text } from '@/theme/theme';
import { Button, ErrorState, Icon, IconButton, OptionRow, RowSkeleton, Sheet, SubHeader, type IconName } from '@/components/ui';

const t = nb.xProfil.part;
/** `.pt-ban` height; the white head slides 22 pt up over it. */
const BANNER_H = 220;
const HEAD_OVERLAP = 22;
/** The white top bar takes over once the banner has scrolled this far. */
const COLLAPSE_AT = 170;

/**
 * A hovedpartner's own page (`/partner/<id>`, design/final-2027/source/Ny-Partner.html): banner, who they are,
 * «Kontakt» and «Følg», the one thing they offer the neighbours, prices, arrangementer, «Spør fagfolk», «Takk»
 * and opening hours. Only hovedpartnere get this page – the others open a short sheet from the lists.
 */
export function PartnerScreen({ partnerId }: { partnerId: string }) {
  const router = useRouter();
  const { data, isLoading, isError, refetch } = usePartners();
  // Hovedpartnere and lokale helter have a page (the lokal helt card links here in Ny-Fellesskap); a lokal
  // støttespiller only has the sheet – also not through a direct link here.
  const partner = (data ?? []).find((p) => p.id === partnerId && (p.featured || p.localHero));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));

  if (!partner) {
    return (
      <View style={styles.wrap}>
        <SubHeader title={nb.partner.title} onBack={back} />
        {isLoading ? (
          <View style={styles.skel}>
            <RowSkeleton />
            <RowSkeleton />
          </View>
        ) : (
          <ErrorState title={isError ? undefined : nb.partner.notFound} onRetry={() => void refetch()} />
        )}
      </View>
    );
  }
  return <Body partner={partner} onBack={back} />;
}

function Body({ partner: p, onBack }: { partner: Partner; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { municipality } = useLocationScope();
  const answered = useAnswered(p.id);
  const events = usePartnerEvents(p.id);
  const [sheet, setSheet] = useState<'contact' | 'ask' | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const close = () => setSheet(null);

  const share = async () => {
    try {
      await Clipboard.setStringAsync(ExpoLinking.createURL(`/partner/${p.id}`));
      toast.success(t.copied, { icon: 'copy' });
    } catch {
      toast.error(nb.toast.genericError);
    }
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const v = e.nativeEvent.contentOffset.y > COLLAPSE_AT;
    if (v !== scrolled) setScrolled(v);
  };
  // "Besøk nettsiden" counts as a click in the partner's statistics, then opens the link
  const visit = () => {
    close();
    logPartnerClick(p.id, municipality);
    void Linking.openURL(p.url!);
  };
  const web = p.url?.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const offer = p.offer ? splitOffer(p.offer) : null;
  const hours = p.openingHours ? hoursRows(p.openingHours) : [];
  const contact: { icon: IconName; title: string; sub: string; onPress: () => void }[] = [
    ...(p.phone
      ? [{ icon: 'phone' as IconName, title: t.call, sub: p.phone, onPress: () => { close(); void Linking.openURL(`tel:${p.phone!.replace(/\s/g, '')}`); } }]
      : []),
    ...(p.email ? [{ icon: 'mail' as IconName, title: t.mail, sub: p.email, onPress: () => { close(); void Linking.openURL(`mailto:${p.email}`); } }] : []),
    // the link to their website is part of what a hovedpartner pays for, so a lokal helt's page has none
    ...(p.url && p.featured ? [{ icon: 'globe' as IconName, title: t.web, sub: web!, onPress: visit }] : []),
  ];
  const line = partnerLine(p);

  return (
    <View style={styles.wrap}>
      <StatusBar style={scrolled ? 'dark' : 'light'} />
      {scrolled ? <CollapsedTop title={p.name} nav={{ onBack, shareLabel: t.shareA11y, onShare: () => void share(), onMore: () => {} }} /> : null}
      <ScrollView onScroll={onScroll} scrollEventThrottle={32} contentContainerStyle={{ paddingBottom: 32 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {/* `.pt-ban` */}
        <View style={[styles.ban, !p.coverUrl && styles.banNone]}>
          {p.coverUrl ? <Image source={{ uri: p.coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
          <View style={[styles.nav, { top: insets.top + 8 }]} pointerEvents="box-none">
            <IconButton icon="left" variant="flat" style={styles.navBtn} accessibilityLabel={nb.a11y.back} onPress={onBack} />
            <IconButton icon="share" variant="flat" style={styles.navBtn} accessibilityLabel={t.shareA11y} onPress={() => void share()} />
          </View>
        </View>

        {/* `.pt-hd` */}
        <View style={styles.hd}>
          <PartnerMono partner={p} size={86} radius={25} font={24} style={styles.logo} />
          <View style={styles.tb}>
            {p.featured ? <TierBadge label={t.mainIn(p.municipality)} icon="award" tone="main" /> : <TierBadge label={nb.fellesskap.heroBadge} icon="heart" tone="hero" />}
          </View>
          <Text style={styles.h1} accessibilityRole="header">
            {p.name}
          </Text>
          <View style={styles.ver}>
            <Icon name="verified" filled={false} size={14} color={colors.ok} />
            <Text style={styles.verText}>{t.verified(line)}</Text>
          </View>
          <View style={styles.acts}>
            <Button label={t.contact} variant="ink" icon="phone" onPress={() => setSheet('contact')} style={styles.flex} />
            <FollowPartnerButton partner={p} style={styles.flex} />
          </View>

          {offer ? (
            <XdSection title={t.toNeighbours}>
              <View style={styles.of}>
                <View style={styles.ofIc}>
                  <Icon name="gift" size={22} color={colors.ink} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.ofB}>{offer.title}</Text>
                  {offer.sub ? <Text style={styles.ofSmall}>{offer.sub}</Text> : null}
                </View>
              </View>
            </XdSection>
          ) : null}

          {p.about ? (
            <XdSection title={t.about}>
              <FoldPara chevron={false}>{p.about}</FoldPara>
            </XdSection>
          ) : null}

          {p.gallery?.length ? (
            <XdSection title={t.gallery}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.railOut} contentContainerStyle={styles.rail}>
                {p.gallery.map((uri) => (
                  <Image key={uri} source={{ uri }} style={styles.photo} resizeMode="cover" accessibilityIgnoresInvertColors />
                ))}
              </ScrollView>
            </XdSection>
          ) : null}

          {p.prices?.length ? (
            <XdSection title={t.prices}>
              {p.prices.map((row, i) => (
                <PriceRow key={`${row.name}-${i}`} label={row.name} value={row.price} last={i === p.prices!.length - 1} />
              ))}
              {/* rule 4: the payment note next to every price */}
              <Text style={styles.note}>{t.priceNote}</Text>
            </XdSection>
          ) : null}

          {events.length ? (
            <XdSection title={t.events}>
              <PartnerEventRows events={events} />
            </XdSection>
          ) : null}

          <XdSection title={t.ask} side={<Text style={styles.xsm}>{t.askCount(answered.length)}</Text>}>
            {answered[0] ? <PartnerQa q={answered[0]} /> : null}
            <Button label={t.askOpen} variant="fill" size="sm" icon="comment" block={false} onPress={() => setSheet('ask')} style={styles.start} />
          </XdSection>

          <XdSection>
            <PartnerThanksCard partner={p} />
          </XdSection>

          {hours.length || p.address ? (
            <XdSection title={t.hoursTitle} last>
              {hours.map((h, i) => (
                <PriceRow key={`${h.label}-${i}`} label={h.label} value={h.value} last={i === hours.length - 1 && !p.address} />
              ))}
              {p.address ? <PriceRow label={t.address} value={p.address} last /> : null}
            </XdSection>
          ) : null}
        </View>
      </ScrollView>

      <Sheet visible={sheet === 'contact'} onClose={close} title={t.contactTitle}>
        {p.openingHours ? <Text style={styles.hoursLine}>{hours.map((h) => [h.label, h.value].filter(Boolean).join(' ')).join(' · ')}</Text> : null}
        {contact.map((c, i) => (
          <OptionRow key={c.title} icon={c.icon} title={c.title} sub={c.sub} onPress={c.onPress} last={i === contact.length - 1} />
        ))}
      </Sheet>
      <AskPartnerSheet partner={p} visible={sheet === 'ask'} onClose={close} />
    </View>
  );
}

/**
 * `.xd-price` – name left in ink (never shrinks), bold value right; a long value (an address) wraps
 * right-aligned instead of pushing the name (change log round 12). Not KeyValueRow: that one greys the
 * label and moves long values under it, which the partner page doesn't do.
 */
function PriceRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.price, last && styles.priceLast]}>
      <Text style={styles.priceName}>{label}</Text>
      <Text style={styles.priceValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  price: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  priceLast: { borderBottomWidth: 0 },
  priceName: { flexShrink: 0, marginRight: 16, fontFamily: fonts.body, fontSize: 15, lineHeight: 19.5, color: colors.ink },
  priceValue: { flexShrink: 1, minWidth: 0, maxWidth: '68%', textAlign: 'right', fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 19.5, color: colors.ink },
  wrap: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1, minWidth: 0 },
  skel: { paddingHorizontal: screenPadding, paddingTop: 16, gap: 18 },
  // `.pt-ban`
  ban: { height: BANNER_H, backgroundColor: colors.sand },
  banNone: { backgroundColor: colors.limeTint },
  nav: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  navBtn: { backgroundColor: colors.odNavBtn },
  // `.pt-hd`
  hd: { marginTop: -HEAD_OVERLAP, paddingHorizontal: screenPadding, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.surface },
  // 76 pt tile with a 5 pt white ring, 34 pt up over the banner (`.pt-hd .lg`)
  logo: { marginTop: -39, marginBottom: 5, borderWidth: 5, borderColor: colors.surface },
  tb: { alignSelf: 'flex-start', marginBottom: 10 },
  h1: { fontFamily: fonts.display, fontSize: 26, lineHeight: 29.9, letterSpacing: -0.52, color: colors.ink },
  ver: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  verText: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 17.55, color: colors.ok },
  // marginBottom: room before the first section, so it doesn't read as part of the buttons (TestFlight, 2027-01-01)
  acts: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 24 },
  // `.pt-of`
  of: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20, backgroundColor: colors.limeTint },
  ofIc: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  ofB: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 20, color: colors.ink },
  ofSmall: { marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.ink2 },
  railOut: { marginHorizontal: -screenPadding },
  rail: { gap: 10, paddingHorizontal: screenPadding },
  photo: { width: 240, height: 160, borderRadius: 16, backgroundColor: colors.warm },
  note: { marginTop: 10, fontFamily: fonts.body, fontSize: 13, lineHeight: 18.2, color: colors.mute },
  xsm: { ...text.tSmall, fontFamily: fonts.body, fontSize: 13.5, color: colors.mute },
  start: { alignSelf: 'flex-start' },
  hoursLine: { marginBottom: 6, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute },
});

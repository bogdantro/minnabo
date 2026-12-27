import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as ExpoLinking from 'expo-linking';
import type { Partner } from '@/domain/types';
import nb from '@/i18n/nb';
import { usePartners } from '@/api/queries';
import { useLocationScope } from '@/lib/locationScope';
import { logPartnerClick } from '@/lib/partnerStats';
import { toast } from '@/lib/toast';
import { AskPartnerSheet, FollowPartnerButton, PartnerEvents, PartnerThanksRow, useAnsweredCount } from '@/components/community/PartnerExtras';
import { FoldText, SecTitle, StatusStrip } from '@/components/listing/DetailParts';
import { Image } from '@/components/ui/Image';
import { colors, radius, safeTopExtra, screenPadding, text } from '@/theme/theme';
import {
  Button,
  Card,
  ErrorState,
  Icon,
  IconButton,
  KeyValueRow,
  ListGroup,
  ListRow,
  PaymentNote,
  RowSkeleton,
  Sheet,
  Tile,
  type IconName,
} from '@/components/ui';

const t = nb.partner;
const p27 = nb.oppf.part;

/** "Fåberg Hage og Fritid" -> "FH", "Fjellbygg AS" -> "F" – the logo tile when the partner has no logo. */
/** Company forms that say nothing about who the partner is. */
const LEGAL_FORMS = new Set(['AS', 'ASA', 'SA', 'DA', 'ANS', 'BA']);
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^\p{Lu}/u.test(w) && !LEGAL_FORMS.has(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('') || name.slice(0, 2).toUpperCase();

/**
 * A hovedpartner's own page (`/partner/<id>`, design/2027/screens/Partner.dc.html): who they are,
 * the one thing they offer the neighbours, prices, arrangementer, contact, «Spør fagfolk» and «Takk».
 * Only hovedpartnere get this page – lokale helter open a short sheet on Fellesskap.
 */
export function PartnerScreen({ partnerId }: { partnerId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data, isLoading, isError, refetch } = usePartners();
  // Only hovedpartnere have a page (with the link to their website). A lokal helt has the sheet on
  // Fellesskap; a lokal støttespiller has no link at all – also not through a direct link here.
  const partner = (data ?? []).find((p) => p.id === partnerId && p.featured);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));
  const share = async () => {
    try {
      await Clipboard.setStringAsync(ExpoLinking.createURL(`/partner/${partnerId}`));
      toast.success(p27.copied, { icon: 'copy' });
    } catch {
      toast.error(nb.toast.genericError);
    }
  };

  return (
    <View style={styles.wrap}>
      <ScrollView contentContainerStyle={{ paddingBottom: 48 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {/* `.navbar` */}
        <View style={[styles.nav, { paddingTop: insets.top + safeTopExtra }]}>
          <IconButton icon="back" variant="ghost" accessibilityLabel={nb.a11y.back} onPress={back} />
          <Text style={[text.navTitle, styles.navTitle]} numberOfLines={1}>
            {t.title}
          </Text>
          {partner ? <IconButton icon="share" variant="ghost" accessibilityLabel={p27.share} onPress={share} /> : <View style={styles.side} />}
        </View>
        {partner ? (
          <Body partner={partner} />
        ) : isLoading ? (
          <View style={styles.skel}>
            <RowSkeleton />
            <RowSkeleton />
          </View>
        ) : (
          <ErrorState title={isError ? undefined : t.notFound} onRetry={() => void refetch()} />
        )}
      </ScrollView>
      <StatusStrip />
    </View>
  );
}

function Body({ partner: p }: { partner: Partner }) {
  const { municipality } = useLocationScope();
  const answered = useAnsweredCount(p.id);
  const [sheet, setSheet] = useState<'contact' | 'ask' | null>(null);
  // "Besøk nettsiden" counts as a click in the partner's statistics, then opens the link
  const visit = () => {
    logPartnerClick(p.id, municipality);
    void Linking.openURL(p.url!);
  };
  const web = p.url?.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const contact: { icon: IconName; label: string; value: string; onPress?: () => void }[] = [
    ...(p.phone ? [{ icon: 'phone' as IconName, label: t.phone, value: p.phone, onPress: () => void Linking.openURL(`tel:${p.phone!.replace(/\s/g, '')}`) }] : []),
    ...(p.email ? [{ icon: 'mail' as IconName, label: t.email, value: p.email, onPress: () => void Linking.openURL(`mailto:${p.email}`) }] : []),
    ...(p.url ? [{ icon: 'globe' as IconName, label: t.website, value: web!, onPress: visit }] : []),
    ...(p.address ? [{ icon: 'pin' as IconName, label: p27.addressSub, value: p.address }] : []),
    ...(p.openingHours ? [{ icon: 'clock' as IconName, label: t.hours, value: p.openingHours }] : []),
    { icon: 'map' as IconName, label: t.area, value: p.municipality ?? 'Innlandet' },
  ];

  return (
    <View>
      {/* head */}
      <View style={[styles.px, styles.pt10]}>
        <View style={styles.logo} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {p.logoUrl ? (
            <Image source={{ uri: p.logoUrl }} style={styles.logoImg} resizeMode="contain" accessibilityIgnoresInvertColors />
          ) : (
            <Text style={styles.logoText}>{initials(p.name)}</Text>
          )}
        </View>
        <Text style={[text.h1, styles.mt18]} accessibilityRole="header">
          {p.name}
        </Text>
        <View style={styles.meta}>
          <Icon name="award" size={16} color={colors.mute} />
          <Text style={styles.metaText}>{p27.meta(p.municipality)}</Text>
        </View>
        {p.tagline ? <Text style={[text.body, styles.ink2, styles.mt8]}>{p.tagline}</Text> : null}
        <View style={styles.btns}>
          {p.url ? <Button label={t.visit} icon="arrowur" variant="ink" onPress={visit} style={styles.flex} /> : null}
          <FollowPartnerButton partner={p} />
        </View>
      </View>

      {/* the one highlight */}
      {p.offer ? (
        <View style={[styles.px, styles.mt24]}>
          <Card tone="dark" style={styles.offer}>
            <Tile icon="gift" size={40} tone="lime" />
            <View style={styles.flex}>
              <Text style={[text.cap, styles.lime]}>{p27.forNeighbours}</Text>
              <Text style={[text.title, styles.white, styles.mt4]}>{p.offer}</Text>
            </View>
          </Card>
        </View>
      ) : null}

      {p.about ? (
        <View style={styles.sec}>
          <SecTitle title={t.about} />
          <View style={styles.px}>
            <FoldText>{p.about}</FoldText>
          </View>
        </View>
      ) : null}

      {p.prices?.length ? (
        <View style={styles.sec24}>
          <SecTitle title={t.prices} />
          <View style={styles.px}>
            <Card pad>
              {p.prices.map((row, i) => (
                <KeyValueRow key={`${row.name}-${i}`} label={row.name} value={row.price} last={i === p.prices!.length - 1} />
              ))}
            </Card>
            {/* rule 4: a payment note next to every price */}
            <PaymentNote style={styles.mt12} />
          </View>
        </View>
      ) : null}

      {p.gallery?.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail} style={styles.mt24}>
          {p.gallery.map((uri) => (
            <Image key={uri} source={{ uri }} style={styles.photo} resizeMode="cover" accessibilityIgnoresInvertColors />
          ))}
        </ScrollView>
      ) : null}

      <PartnerEvents partner={p} />

      <View style={[styles.px, styles.sec]}>
        <ListGroup>
          <ListRow
            icon="phone"
            title={p27.contactRow}
            subtitle={p.openingHours ?? p.phone ?? web}
            onPress={() => setSheet('contact')}
            chevron
          />
          <ListRow icon="comment" title={p27.ask} subtitle={p27.askSub(answered)} onPress={() => setSheet('ask')} chevron />
          <PartnerThanksRow partner={p} />
        </ListGroup>
      </View>

      <Sheet visible={sheet === 'contact'} onClose={() => setSheet(null)} title={p27.contactTitle}>
        <ListGroup style={styles.bordered}>
          {contact.map((c) =>
            c.onPress ? (
              <ListRow
                key={c.label}
                icon={c.icon}
                title={c.value}
                subtitle={c.label}
                onPress={() => {
                  setSheet(null);
                  c.onPress!();
                }}
                chevron
              />
            ) : (
              <ListRow key={c.label} icon={c.icon} title={c.value} subtitle={c.label} />
            ),
          )}
        </ListGroup>
      </Sheet>
      <AskPartnerSheet partner={p} visible={sheet === 'ask'} onClose={() => setSheet(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  px: { paddingHorizontal: screenPadding },
  pt10: { paddingTop: 10 },
  flex: { flex: 1, minWidth: 0 },
  ink2: { color: colors.ink2 },
  lime: { color: colors.lime },
  white: { color: colors.white },
  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mt18: { marginTop: 18 },
  mt24: { marginTop: 24 },
  sec: { marginTop: 32 },
  sec24: { marginTop: 24 },
  nav: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 6 },
  navTitle: { flex: 1, textAlign: 'center' },
  side: { width: 44 },
  skel: { paddingHorizontal: screenPadding, paddingTop: 16, gap: 18 },
  logo: { width: 64, height: 64, borderRadius: radius.photo, backgroundColor: colors.limeTint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImg: { width: '78%', height: '78%' },
  logoText: { ...text.h3, color: colors.limeDeep },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  metaText: { ...text.tSmall, color: colors.mute },
  btns: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  offer: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 18 },
  rail: { gap: 10, paddingHorizontal: screenPadding },
  photo: { width: 240, height: 160, borderRadius: radius.tile64, backgroundColor: colors.fill },
  bordered: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line2 },
});

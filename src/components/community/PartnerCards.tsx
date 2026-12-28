/**
 * Partner pieces of the 2027 Fellesskap group, shared by Fellesskap (the rail) and Lokale partnere:
 * the hovedpartner card (`.pt-hc`), the thanks button (`.pt-thx`), the business sheet and «Slik fungerer partnere».
 * Thanks are one-way and counted once per person (the backend keeps the count).
 */
import { forwardRef } from 'react';
import { Linking, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Partner } from '@/domain/types';
import nb from '@/i18n/nb';
import { usePartnerThanks, useThankPartner } from '@/api/queries';
import { logPartnerClick } from '@/lib/partnerStats';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { colors, fonts, radius, shadow, text } from '@/theme/theme';
import { Button, Icon, ListGroup, ListRow, Sheet, Tile, type IconName } from '@/components/ui';
import { PartnerTile, partnerLine } from '@/components/community/PartnerTile';

const t = nb.felles27.partners;

/** Thanks for one partner: the count and whether I have thanked (once only). */
export function usePartnerThanksFor(partnerId: string) {
  const data = usePartnerThanks().data?.[partnerId];
  return { count: data?.count ?? 0, mine: !!data?.mine };
}

/** Sends a thanks; a second press does nothing (thanks are counted once per person). */
export function useSendThanks() {
  const thank = useThankPartner();
  return (p: Partner, mine: boolean) => {
    if (mine || thank.isPending) return;
    haptics.success();
    thank.mutate(p.id, {
      onSuccess: () => toast.success(nb.fellesskap.thanked(p.name), { icon: 'heart' }),
      onError: () => toast.error(nb.fellesskap.thanksFailed),
    });
  };
}

/** `.pt-thx`: a round grey pill «♡ 47 takk», red heart once I have thanked. */
function ThanksPill({ partner }: { partner: Partner }) {
  const { count, mine } = usePartnerThanksFor(partner.id);
  const send = useSendThanks();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: mine }}
      accessibilityLabel={mine ? t.thankedA11y(partner.name, count) : t.thankA11y(partner.name, count)}
      onPress={() => send(partner, mine)}
      hitSlop={2}
      style={({ pressed }) => [styles.thx, mine && styles.thxOn, pressed && styles.pressed]}
    >
      <Icon name={mine ? 'heartf' : 'heart'} size={18} color={mine ? colors.red : colors.ink} />
      <Text style={styles.thxText}>{t.thanksN(count)}</Text>
    </Pressable>
  );
}

/**
 * `.pt-hc`: logo tile, name, «✓ Hovedpartner · bransje», the dark offer box and the foot. The whole card opens
 * the partner's page; on Lokale partnere the foot has the thanks pill (a sibling of the card's link, not inside it).
 */
export const HovedpartnerCard = forwardRef<View, { partner: Partner; thanks?: 'pill' | 'count'; width?: number; onLayout?: () => void; style?: StyleProp<ViewStyle> }>(
  function HovedpartnerCard({ partner: p, thanks = 'count', width, onLayout, style }, ref) {
    const { count } = usePartnerThanksFor(p.id);
    const line = partnerLine(p);
    return (
      <View ref={ref} collapsable={false} onLayout={onLayout} style={[styles.card, shadow.card, width ? { width } : null, style]}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t.mainA11y(p.name, p.offer)}
          onPress={() => safePush(`/partner/${p.id}`)}
          style={({ pressed }) => [StyleSheet.absoluteFill, styles.cardLink, pressed && styles.pressed]}
        />
        <View style={styles.head} pointerEvents="none">
          <PartnerTile partner={p} />
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>
              {p.name}
            </Text>
            <View style={styles.metaRow}>
              <Icon name="verified" size={14} color={colors.limeDeep} />
              <Text style={styles.kind}>{t.mainKind}</Text>
              {line ? <Text style={styles.meta} numberOfLines={1}>{`· ${line}`}</Text> : null}
            </View>
          </View>
        </View>
        {p.offer ? (
          <View style={styles.offer} pointerEvents="none">
            <View style={styles.gift}>
              <Icon name="gift" size={17} color={colors.ink} />
            </View>
            <Text style={[styles.offerText, styles.flex]}>{p.offer}</Text>
          </View>
        ) : null}
        <View style={styles.foot} pointerEvents="box-none">
          {thanks === 'pill' ? (
            <ThanksPill partner={p} />
          ) : (
            <View style={styles.footLeft} pointerEvents="none">
              <Icon name="heart" size={16} color={colors.mute} />
              <Text style={styles.footText}>{nb.fellesskap.thanksCount(count)}</Text>
            </View>
          )}
          <View style={styles.see} pointerEvents="none">
            <Text style={styles.seeText}>{t.see}</Text>
            <Icon name="right" size={16} color={colors.ink} />
          </View>
        </View>
      </View>
    );
  },
);

/** The kind of partner, as on the business sheet («Hovedpartner», «Lokal helt», «Lokal støttespiller»). */
const kindOf = (p: Partner) => (p.featured ? t.mainKind : p.localHero ? t.heroKind : t.supKind);

/** The business sheet: logo, name, kind, a line, Nettside and Område, then Takk and Nettside. */
export function PartnerSheet({ partner, kommune, onClose }: { partner: Partner | null; kommune: string; onClose: () => void }) {
  const p = partner;
  const { count, mine } = usePartnerThanksFor(p?.id ?? '');
  const send = useSendThanks();
  const open = (url: string) => {
    if (!p) return;
    logPartnerClick(p.id, kommune || undefined);
    void Linking.openURL(url);
  };
  const place = p?.municipality ?? t.innlandet;
  return (
    <Sheet visible={!!p} onClose={onClose} hideClose>
      {p ? (
        <>
          <View style={styles.sheetHead}>
            <PartnerTile partner={p} size={72} />
            <Text style={[text.h2, styles.sheetName]} accessibilityRole="header">
              {p.name}
            </Text>
            <View style={[styles.metaRow, styles.sheetKind]}>
              <Icon name="verified" size={14} color={p.featured || p.localHero ? colors.limeDeep : colors.mute} />
              <Text style={[styles.kind, !(p.featured || p.localHero) && styles.kindMute]}>{kindOf(p)}</Text>
            </View>
            <Text style={styles.sheetLine}>{p.about || p.tagline || t.fallbackLine(partnerLine(p), place)}</Text>
          </View>
          <ListGroup style={styles.sheetGroup}>
            {p.url ? <ListRow icon="globe" title={p.url.replace(/^https?:\/\//, '').replace(/\/$/, '')} subtitle={t.website} chevron={false} /> : null}
            <ListRow icon="mappin" title={place} subtitle={t.area} chevron={false} />
          </ListGroup>
          <View style={styles.two}>
            <Button
              label={mine ? t.thanked : t.thank}
              icon={mine ? 'heartf' : 'heart'}
              variant="white"
              onPress={() => send(p, mine)}
              style={styles.flex}
            />
            {p.url ? (
              <Button label={t.website} iconRight="arrowur" variant="ink" accessibilityLabel={t.visitA11y} onPress={() => open(p.url!)} style={styles.flex} />
            ) : null}
          </View>
          <Text style={styles.sheetCount}>{count ? nb.fellesskap.thanksCount(count) : t.thanksNone}</Text>
        </>
      ) : null}
    </Sheet>
  );
}

/** «Slik fungerer partnere»: three rules, then «Skjønner». */
export function PartnerRulesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={t.rulesTitle} titleSize="h2">
      <View style={styles.rules}>
        {t.rules.map((r) => (
          <View key={r.title} style={styles.rule}>
            <Tile icon={r.icon as IconName} size={40} />
            <View style={styles.flex}>
              <Text style={styles.ruleTitle}>{r.title}</Text>
              <Text style={styles.ruleBody}>{r.body}</Text>
            </View>
          </View>
        ))}
      </View>
      <Button label={t.gotIt} variant="ink" onPress={onClose} style={styles.gotIt} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  card: { backgroundColor: colors.card, borderRadius: radius.partner, padding: 16, gap: 14 },
  cardLink: { borderRadius: radius.partner },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 20.4, letterSpacing: -0.17, color: colors.ink },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  kind: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 13, color: colors.limeDeep },
  kindMute: { color: colors.mute },
  meta: { flexShrink: 1, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 16, color: colors.mute },
  offer: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.m, backgroundColor: colors.ink },
  gift: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  offerText: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 18, color: colors.white },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  footLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.mute },
  see: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  seeText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  thx: { height: 44, paddingLeft: 12, paddingRight: 14, borderRadius: 22, backgroundColor: colors.fill, flexDirection: 'row', alignItems: 'center', gap: 7 },
  thxOn: { backgroundColor: colors.dangerT },
  thxText: { fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.ink },
  sheetHead: { alignItems: 'center', paddingTop: 6 },
  sheetName: { marginTop: 14, textAlign: 'center' },
  sheetKind: { marginTop: 8 },
  sheetLine: { ...text.body, color: colors.ink2, textAlign: 'center', marginTop: 8 },
  sheetGroup: { marginTop: 18 },
  two: { flexDirection: 'row', gap: 10, marginTop: 18 },
  sheetCount: { ...text.cap, color: colors.mute, textAlign: 'center', marginTop: 12 },
  rules: { gap: 16 },
  rule: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  ruleTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19.5, color: colors.ink },
  ruleBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.mute, marginTop: 3 },
  gotIt: { marginTop: 22 },
});

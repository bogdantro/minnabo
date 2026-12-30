/**
 * Partner pieces shared by Fellesskap and Lokale partnere: the thanks hooks and the business sheet
 * (lokale helter and støttespillere open it). Thanks are one-way and counted once per person (the backend keeps the count).
 */
import { Linking, StyleSheet, Text, View } from 'react-native';
import type { Partner } from '@/domain/types';
import nb from '@/i18n/nb';
import { usePartnerThanks, useThankPartner } from '@/api/queries';
import { logPartnerClick } from '@/lib/partnerStats';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { colors, fonts, text } from '@/theme/theme';
import { Button, Icon, ListGroup, ListRow, Sheet } from '@/components/ui';
import { PartnerTile, partnerLine } from '@/components/community/PartnerTile';
import { HEADING_2 } from '@/lib/a11yLevel';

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
            <Text style={[text.h2, styles.sheetName]} {...HEADING_2}>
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

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  kind: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 13, color: colors.limeDeep },
  kindMute: { color: colors.mute },
  sheetHead: { alignItems: 'center', paddingTop: 6 },
  sheetName: { marginTop: 14, textAlign: 'center' },
  sheetKind: { marginTop: 8 },
  sheetLine: { ...text.body, color: colors.ink2, textAlign: 'center', marginTop: 8 },
  sheetGroup: { marginTop: 18 },
  two: { flexDirection: 'row', gap: 10, marginTop: 18 },
  sheetCount: { ...text.cap, color: colors.mute, textAlign: 'center', marginTop: 12 },
});

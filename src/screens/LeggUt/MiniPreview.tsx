import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import { colors, radius, shadow, text, type CategoryId } from '@/theme/theme';
import { Icon, PhotoSlot, ScaleIn, StatusTag } from '@/components/ui';

const t = nb.lu27.wiz;

export type MiniPreviewProps = {
  cat: CategoryId | null;
  /** the cover photo, when there is one */
  photo?: string;
  title: string;
  when: string;
  area: string;
  /** null until a price is known */
  price: string | null;
  urgent: boolean;
  /** the category's name, read out first */
  catName?: string;
  /** in place of the category photo – the helper's avatar on «Tilbyr hjelp» */
  lead?: ReactNode;
  /** the tag on the price line – «Tilbyr hjelp»; an oppdrag shows «Haster» when urgent */
  tag?: ReactNode;
};

/**
 * `.lu-pv` – «Slik ser naboene det»: the card naboene will see, filling in as the form does. Every part
 * that isn't chosen yet is a grey bar; a part that changes pops in (ScaleIn replays on a new value).
 */
export function MiniPreview({ cat, photo, title, when, area, price, urgent, catName, lead, tag }: MiniPreviewProps) {
  const parts = [catName ?? '', title, when, area, price ?? ''].filter(Boolean);
  return (
    <View style={styles.wrap}>
      <View style={styles.cap}>
        <Icon name="eye" size={14} color={colors.mute} />
        <Text style={text.pvCap}>{t.pvCap}</Text>
      </View>
      <View style={[styles.card, shadow.sh2]} accessible accessibilityRole="summary" accessibilityLabel={t.pvAria(parts)} testID="live-preview">
        {lead ? (
          lead
        ) : cat ? (
          <ScaleIn playKey={`${cat}${photo ?? ''}`}>
            <PhotoSlot uri={photo} icon={cat} width={48} height={48} rounded={radius.pvThumb} />
          </ScaleIn>
        ) : (
          <View style={styles.thph} />
        )}
        <View style={styles.lb}>
          <View style={[styles.ln, styles.ln1]}>
            {title ? (
              <Pop k={title}>
                <Text style={text.pvTitle} numberOfLines={1}>
                  {title}
                </Text>
              </Pop>
            ) : (
              <View style={[styles.bar, styles.barTitle]} />
            )}
          </View>
          <View style={[styles.ln, styles.ln2]}>
            {when ? (
              <Pop k={when} style={styles.whenTx}>
                <Text style={text.pvMeta} numberOfLines={1}>
                  {when}
                </Text>
              </Pop>
            ) : (
              <View style={[styles.bar, styles.barWhen]} />
            )}
            <Text style={text.pvMeta}>·</Text>
            {area ? (
              <Pop k={area} style={styles.areaTx}>
                <Text style={text.pvMeta} numberOfLines={1}>
                  {area}
                </Text>
              </Pop>
            ) : (
              <View style={[styles.bar, styles.barArea]} />
            )}
          </View>
          <View style={[styles.ln, styles.ln3]}>
            {price ? (
              <Pop k={price}>
                <Text style={text.pvPrice} numberOfLines={1}>
                  {price}
                </Text>
              </Pop>
            ) : (
              <View style={[styles.bar, styles.barPrice]} />
            )}
            {tag ? <View style={styles.tag}>{tag}</View> : urgent ? <StatusTag label={t.urgentTag} tone="urgent" style={styles.tag} /> : null}
          </View>
        </View>
      </View>
    </View>
  );
}

/** `.lu-popA/B` – a value that changes scales in again. */
function Pop({ k, children, style }: { k: string; children: React.ReactNode; style?: object }) {
  return (
    <ScaleIn playKey={k} style={[styles.pop, style]}>
      {children}
    </ScaleIn>
  );
}

const styles = StyleSheet.create({
  // `.lu-pvwrap` – sits right under the header, page grey behind it
  wrap: { paddingTop: 8, paddingBottom: 14 },
  cap: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 2, marginBottom: 8 },
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 14, borderRadius: radius.pvCard, backgroundColor: colors.white },
  thph: { width: 48, height: 48, borderRadius: radius.pvThumb, backgroundColor: colors.fill },
  lb: { flex: 1, minWidth: 0, gap: 4 },
  ln: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  ln1: { height: 21 },
  ln2: { height: 18 },
  ln3: { height: 19 },
  pop: { maxWidth: '100%', flexShrink: 1 },
  whenTx: { flexShrink: 0, maxWidth: '62%' },
  areaTx: { flexShrink: 1, minWidth: 0 },
  bar: { borderRadius: 6, backgroundColor: colors.fill2 },
  barTitle: { width: 150, height: 12 },
  barWhen: { width: 64, height: 9 },
  barArea: { width: 78, height: 9 },
  barPrice: { width: 56, height: 10 },
  tag: { marginLeft: 'auto' },
});

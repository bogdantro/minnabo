import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Partner } from '@/domain/types';
import { categoryBySlug } from '@/domain/categories';
import { avatarColorFor } from '@/components/ui/Avatar';
import { Image } from '@/components/ui/Image';
import { avatarColors, colors, fonts } from '@/theme/theme';

/** «Fåberg Hage og Fritid» -> «FH», «Fjellbygg AS» -> «F» (the company form is left out). */
export const partnerMonogram = (name: string) => {
  const words = name.replace(/\b(AS|ASA|SA|DA|BA|ANS)\b/g, '').trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
};

/** The trade under the name («Hage», «Bygg og rehab»): the category if set, else the tagline. */
export const partnerLine = (p: Partner): string => (p.categorySlug ? categoryBySlug(p.categorySlug).label : p.tagline);

/** `.pt-logo` (2027): a soft square with the logo, or the monogram on one of the avatar tones. */
export function PartnerTile({ partner, size = 52, style }: { partner: Partner; size?: 40 | 44 | 52 | 72; style?: StyleProp<ViewStyle> }) {
  const tone = avatarColors[avatarColorFor(partner.id)];
  // radius and type follow the design's four sizes (16/14/12/22 px corners)
  const r = size === 72 ? 22 : size === 52 ? 16 : size === 44 ? 14 : 12;
  const font = size === 72 ? 25 : size === 52 ? 18 : size === 44 ? 15.5 : 14;
  return (
    <View
      style={[styles.tile, { width: size, height: size, borderRadius: r, backgroundColor: partner.logoUrl ? colors.card : tone.bg }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {partner.logoUrl ? (
        <Image source={{ uri: partner.logoUrl }} style={styles.img} resizeMode="contain" accessibilityIgnoresInvertColors />
      ) : (
        <Text style={[styles.mono, { fontSize: font, color: tone.fg }]}>{partnerMonogram(partner.name)}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  img: { width: '80%', height: '80%' },
  mono: { fontFamily: fonts.display, letterSpacing: -0.4 },
});

import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon } from './Icon';
import { Image } from './Image';
import { avatarColors, colors, shadow, sizes, text } from '@/theme/theme';

export type AvatarColorKey = keyof typeof avatarColors;

export type AvatarProps = {
  initials: string;
  uri?: string | null;
  size?: number;
  /** 2 px white ring, for avatars that overlap in a stack (`.stack-av`). */
  ring?: boolean;
  online?: boolean;
  /** `.vb` – ink badge with a lime tick in the corner (Vipps-verified). */
  verified?: boolean;
  /** Fallback colour. Use `seed` (user id) to pick one, or `me` for the current user. */
  colorKey?: AvatarColorKey;
  seed?: string;
  me?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

const KEYS: AvatarColorKey[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

/** Stable a–g colour for a user id / name. */
export function avatarColorFor(seed: string): AvatarColorKey {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return KEYS[Math.abs(h) % KEYS.length];
}

/** Font size per mn27.css `.av.sNN`: 24→9.5, 28→10.5, 32→12, 40→14, 44→15, 48→16, 56→18, 64→21, 80→26, 96→31. */
function fontFor(size: number): number {
  const table: Record<number, number> = { 24: 9.5, 28: 10.5, 32: 12, 40: 14, 44: 15, 48: 16, 56: 18, 64: 21, 80: 26, 96: 31 };
  return table[size] ?? Math.round(size * 0.33);
}

/** `.xav` (final 2027) – photo, or ink2 initials (Bricolage 700) on sand; 44 by default; online dot, verified badge. */
export function Avatar({
  initials,
  uri,
  size = 44,
  ring = false,
  online = false,
  verified = false,
  colorKey,
  seed,
  me = false,
  accessibilityLabel,
  testID,
  style,
}: AvatarProps) {
  const key: AvatarColorKey = me ? 'me' : colorKey ?? avatarColorFor(seed ?? initials);
  const c = avatarColors[key];
  return (
    <View
      testID={testID}
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.base,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: c.bg },
        ring ? (size >= 80 ? shadow.avatarRingLg : shadow.avatarRing) : null,
        style,
      ]}
    >
      {uri ? (
        <Image source={{ uri }} style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]} />
      ) : (
        <Text style={[text.avatar, { fontSize: fontFor(size), color: c.fg }]} maxFontSizeMultiplier={1}>
          {initials.slice(0, 2).toUpperCase()}
        </Text>
      )}
      {online ? <View style={styles.online} testID={testID ? `${testID}-online` : undefined} /> : null}
      {verified ? (
        <View style={styles.vb} testID={testID ? `${testID}-verified` : undefined}>
          <Icon name="check" size={10} color={colors.lime} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  vb: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: sizes.verifiedBadge,
    height: sizes.verifiedBadge,
    borderRadius: sizes.verifiedBadge / 2,
    backgroundColor: colors.ink,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  online: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.online27,
    borderWidth: 2,
    borderColor: colors.white,
  },
});

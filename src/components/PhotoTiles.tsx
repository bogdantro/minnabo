import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { pickAndUpload, type UploadBucket } from '@/lib/uploads';
import { colors, radius, sizes, text } from '@/theme/theme';
import { Icon } from '@/components/ui';
import { Image } from '@/components/ui/Image';

export type UploadedPhoto = { path: string; url: string };

/**
 * A row of photos with a dashed «Legg til» tile at the end, for forms (a review's photos, 2026-11-09).
 * Uploads to the person's own folder, which the server checks (0099). Each photo has an × to take it out.
 */
export function PhotoTiles({
  photos,
  max,
  userId,
  onChange,
  bucket = 'listing-images',
  testID,
}: {
  photos: UploadedPhoto[];
  max: number;
  userId: string;
  onChange: (photos: UploadedPhoto[]) => void;
  bucket?: UploadBucket;
  testID?: string;
}) {
  const [busy, setBusy] = useState(false);
  const add = async () => {
    if (busy || !userId || photos.length >= max) return;
    setBusy(true);
    try {
      // photos or a video; a private bucket (reports) takes photos only
      const res = await pickAndUpload({ bucket, folder: userId, source: 'library', video: bucket === 'listing-images' });
      if (res) onChange([...photos, { path: res.path, url: res.publicUrl }].slice(0, max));
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.row} testID={testID}>
      {photos.map((p, i) => (
        <View key={p.path} style={styles.tile}>
          <Image source={{ uri: p.url }} style={styles.img} resizeMode="cover" accessibilityIgnoresInvertColors />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={nb.photoTiles.remove(i + 1)}
            onPress={() => onChange(photos.filter((x) => x.path !== p.path))}
            style={styles.x}
          >
            <View style={styles.xDot}>
              <Icon name="x" size={12} color={colors.white} />
            </View>
          </Pressable>
        </View>
      ))}
      {photos.length < max ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={busy ? nb.photoTiles.busy : nb.photoTiles.add}
          accessibilityState={{ busy }}
          onPress={() => void add()}
          style={({ pressed }) => [styles.add, pressed && styles.pressed]}
        >
          <Icon name={busy ? 'hourglass' : 'camera'} size={22} color={colors.ink2} />
          <Text style={text.vuAdd}>{busy ? nb.photoTiles.busy : nb.xEtter.vu.addPhoto}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** `.vu-ph` (final 2027 Ny-Vurdering) – 84 px photos, radius 14; the 26 px ✕ sits in a 44 px touch area over the corner. */
const SIZE = 84;
const X_SIZE = 26;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingTop: 6 },
  tile: { width: SIZE, height: SIZE },
  img: { width: SIZE, height: SIZE, borderRadius: radius.vuPhoto, overflow: 'hidden', backgroundColor: colors.fill },
  x: { position: 'absolute', top: -15, right: -15, width: sizes.minTouch, height: sizes.minTouch, alignItems: 'center', justifyContent: 'center' },
  xDot: {
    width: X_SIZE,
    height: X_SIZE,
    borderRadius: X_SIZE / 2,
    backgroundColor: colors.ink,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // `.vu-ph .add` – dashed «Legg til» tile
  add: {
    width: SIZE,
    height: SIZE,
    borderRadius: radius.vuPhoto,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.ringInput,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  pressed: { opacity: 0.7 },
});

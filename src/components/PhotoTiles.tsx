import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import nb from '@/i18n/nb';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { pickAndUpload, type UploadBucket } from '@/lib/uploads';
import { colors, radius, sizes } from '@/theme/theme';
import { Button, Icon } from '@/components/ui';
import { Image } from '@/components/ui/Image';

export type UploadedPhoto = { path: string; url: string };

/**
 * A row of small photos with «Legg til» at the end, for forms (a review's photos, 2026-11-09).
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
      const res = await pickAndUpload({ bucket, folder: userId, source: 'library' });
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
        <Button
          label={busy ? nb.photoTiles.busy : photos.length ? nb.photoTiles.more : nb.photoTiles.add}
          icon={busy ? 'hourglass' : 'camera'}
          variant="white"
          size="sm"
          block={false}
          onPress={() => void add()}
        />
      ) : null}
    </View>
  );
}

/** `.vu-ph` (Vurdering.dc.html) – 64 px photo; the × sits in a 44 px touch area over the corner. */
const SIZE = 64;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  tile: { width: SIZE, height: SIZE },
  img: { width: SIZE, height: SIZE, borderRadius: radius.m, overflow: 'hidden', backgroundColor: colors.fill },
  x: { position: 'absolute', top: -10, right: -10, width: sizes.minTouch, height: sizes.minTouch, alignItems: 'center', justifyContent: 'center' },
  xDot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
});

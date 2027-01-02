import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import nb from '@/i18n/nb';
import type { PickedMedia } from '@/lib/uploads';
import { colors, radius } from '@/theme/theme';
import { Button, Icon, Sheet } from '@/components/ui';
import { PhotoCropEditor, type CropImage } from '@/components/PhotoCropEditor';

/** The big preview at the top of the sheet. */
const PREVIEW_H = 260;
const THUMB = 64;

/**
 * The photos you picked, before they are sent: look at them, remove one, or crop. «Beskjær bilde(r)» is always
 * shown (the user asked for it to be visible, so people see that cropping is possible); it goes through every
 * photo in turn and skips videos.
 */
export function PhotoSendSheet({
  items,
  busy,
  onChange,
  onClose,
  onSend,
}: {
  items: PickedMedia[] | null;
  busy: boolean;
  onChange: (items: PickedMedia[]) => void;
  onClose: () => void;
  onSend: (items: PickedMedia[]) => void;
}) {
  const C = nb.innboks.chat;
  const list = items ?? [];
  const [shown, setShown] = useState(0);
  const [cropping, setCropping] = useState<CropImage[] | null>(null);
  const at = Math.min(shown, Math.max(list.length - 1, 0));
  const current = list[at];
  const photos = list.filter((m) => !m.video);

  const remove = (i: number) => {
    const next = list.filter((_, k) => k !== i);
    if (!next.length) onClose();
    else onChange(next);
    if (shown >= next.length) setShown(Math.max(next.length - 1, 0));
  };
  // the cropped copies take the photos' places; videos stay where they were
  const cropped = (out: CropImage[]) => {
    let k = 0;
    onChange(list.map((m) => (m.video ? m : { ...m, ...out[k++], mimeType: 'image/jpeg', fileSize: null })));
    setCropping(null);
  };

  return (
    <>
      <Sheet visible={!!items?.length && !cropping} onClose={onClose} title={C.photoSendTitle(list.length)} testID="photo-send-sheet">
        {current ? (
          <View style={styles.preview}>
            {current.video ? (
              <View style={[styles.previewImg, styles.videoBox]}>
                <Icon name="play" size={34} color={colors.white} />
              </View>
            ) : (
              <Image source={{ uri: current.uri }} style={styles.previewImg} resizeMode="contain" accessibilityIgnoresInvertColors />
            )}
          </View>
        ) : null}
        {list.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
            {list.map((m, i) => (
              <View key={`${m.uri}-${i}`} style={styles.thumbWrap}>
                <Pressable accessibilityRole="button" accessibilityLabel={C.photoShow(i + 1)} accessibilityState={{ selected: i === at }} onPress={() => setShown(i)} style={[styles.thumb, i === at && styles.thumbOn]}>
                  {m.video ? (
                    <View style={[styles.thumbImg, styles.videoBox]}>
                      <Icon name="play" size={18} color={colors.white} />
                    </View>
                  ) : (
                    <Image source={{ uri: m.uri }} style={styles.thumbImg} accessibilityIgnoresInvertColors />
                  )}
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={C.photoRemove(i + 1)} onPress={() => remove(i)} hitSlop={8} style={styles.x} testID={`photo-remove-${i}`}>
                  <Icon name="x" size={12} color={colors.white} />
                </Pressable>
              </View>
            ))}
          </ScrollView>
        ) : null}
        <View style={styles.btns}>
          <Button
            label={C.photoCrop(photos.length || 1)}
            icon="crop"
            variant="outline"
            block={false}
            disabled={!photos.length || busy}
            onPress={() => setCropping(photos.map((m) => ({ uri: m.uri, width: m.width, height: m.height })))}
            style={styles.cropBtn}
            testID="photo-crop"
          />
          <Button label={C.photoSend(list.length)} icon="send" block={false} loading={busy} onPress={() => onSend(list)} style={styles.btn} testID="photo-send" />
        </View>
      </Sheet>
      <PhotoCropEditor images={cropping} onCancel={() => setCropping(null)} onDone={cropped} />
    </>
  );
}

const styles = StyleSheet.create({
  preview: { borderRadius: radius.m, overflow: 'hidden', backgroundColor: colors.line2 },
  previewImg: { width: '100%', height: PREVIEW_H },
  videoBox: { backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  thumbs: { gap: 10, paddingTop: 12, paddingRight: 8 },
  thumbWrap: { paddingTop: 6, paddingRight: 6 },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.s, overflow: 'hidden', borderWidth: 2, borderColor: colors.white },
  thumbOn: { borderColor: colors.ink },
  thumbImg: { width: '100%', height: '100%' },
  x: { position: 'absolute', top: 0, right: 0, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  btns: { flexDirection: 'row', gap: 10, marginTop: 16 },
  // «Beskjær bilder» is the longer label: give it the wider share so it is never cut off
  cropBtn: { flex: 3 },
  btn: { flex: 2 },
});

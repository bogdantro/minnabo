/**
 * The photo row and the «Bilder» sheet both Legg ut wizards share (`.lu-phr`/`.lt-phr`, `.lu-ph`/`.lt-ph`):
 * a dashed add slot, the photos with «Forside» on the first, grey ghost slots, and in the sheet
 * Ta bilde / Velg bilder, remove, move left/right and make one the cover.
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import { colors, radius, sizes, text } from '@/theme/theme';
import { Button, Icon, IconButton, Note, PhotoSlot, Sheet, Skeleton } from '@/components/ui';

const t = nb.lu27.wiz;
export const MAX_PHOTOS = 6;
/** Grey slots after the photos, so the row always looks like room for more. */
const GHOSTS = 3;

/** `.lu-phr` – the row on the step; tapping a photo opens the sheet with it selected. */
export function PhotoStrip({ photos, uploading, onOpen }: { photos: string[]; uploading: number; onOpen: (index: number | null) => void }) {
  const n = photos.length;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.phr} contentContainerStyle={styles.phrIn}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.s2.addPhotos} onPress={() => onOpen(null)} style={({ pressed }) => [styles.slot, styles.slotAdd, pressed && styles.pressed]}>
        <Icon name="plus" size={24} color={colors.ink} />
      </Pressable>
      {photos.map((uri, i) => (
        <Pressable key={uri} accessibilityRole="button" accessibilityLabel={t.s2.photoAria(i)} onPress={() => onOpen(i)} style={styles.slot}>
          <PhotoSlot uri={uri} icon="image" width={78} height={78} rounded={radius.luSlot} />
          {i === 0 ? <Text style={[text.luCov, styles.cov]}>{t.s2.cover}</Text> : null}
        </Pressable>
      ))}
      {uploading ? <Skeleton width={78} height={78} radius={radius.luSlot} /> : null}
      {Array.from({ length: Math.max(0, GHOSTS - n - (uploading ? 1 : 0)) }, (_, i) => (
        <View key={i} style={[styles.slot, styles.slotGhost]} importantForAccessibility="no" />
      ))}
    </ScrollView>
  );
}

/** `.lu-ph` in a sheet – the photos as a grid to sort, remove and add to. */
export function PhotosSheet({
  visible,
  onClose,
  photos,
  onChange,
  selected,
  onSelect,
  uploading,
  onTake,
  onChoose,
  onBlur,
  coverLabel,
  hint,
  hintIcon = 'eye',
}: {
  visible: boolean;
  onClose: () => void;
  photos: string[];
  onChange: (photos: string[]) => void;
  selected: number | null;
  onSelect: (index: number | null) => void;
  uploading: number;
  onTake: () => void;
  onChoose: () => void;
  /** «Skjul deler» – left out where blurring isn't available */
  onBlur?: ((uri: string) => void) | null;
  /** the button that moves the chosen photo first */
  coverLabel: string;
  hint: string;
  hintIcon?: 'eye' | 'image';
}) {
  const n = photos.length;
  const sel = selected;
  const move = (from: number, to: number) => {
    const p = [...photos];
    const [x] = p.splice(from, 1);
    p.splice(to, 0, x);
    onChange(p);
    onSelect(to);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t.s2.photos} headerAction={<Text style={text.tSmall}>{t.s2.photoMeta(n)}</Text>} hideClose scroll>
      <View style={styles.row8}>
        <Button label={t.s2.takePhoto} icon="camera" variant="fill" size="sm" block={false} onPress={onTake} disabled={n >= MAX_PHOTOS || !!uploading} style={styles.flex1} />
        <Button label={t.s2.choosePhotos} icon="image" variant="fill" size="sm" block={false} onPress={onChoose} disabled={n >= MAX_PHOTOS || !!uploading} style={styles.flex1} />
      </View>
      {n || uploading ? (
        <View style={styles.ph}>
          {photos.map((uri, i) => (
            <View key={uri} style={styles.pc}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.s2.photoAria(i)}
                accessibilityState={{ selected: sel === i }}
                onPress={() => onSelect(sel === i ? null : i)}
                style={[styles.pt, sel === i && styles.ptSel]}
              >
                <PhotoSlot uri={uri} icon="image" width="100%" height={104} rounded={radius.luPhoto} />
              </Pressable>
              {i === 0 ? <Text style={[text.luCov, styles.cov2]}>{t.s2.cover}</Text> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.s2.removeAria(i)}
                onPress={() => {
                  onChange(photos.filter((x) => x !== uri));
                  onSelect(null);
                }}
                style={styles.px}
              >
                <View style={styles.pxIn}>
                  <Icon name="x" size={12} color={colors.white} />
                </View>
              </Pressable>
            </View>
          ))}
          {uploading ? (
            <View style={styles.pc}>
              <Skeleton width="100%" height={104} radius={radius.luPhoto} />
            </View>
          ) : null}
        </View>
      ) : null}
      {sel !== null && sel < n ? (
        <View style={[styles.row8, styles.mt12]}>
          <IconButton icon="left" variant="fill" accessibilityLabel={t.s2.moveLeft} disabled={sel === 0} onPress={() => move(sel, sel - 1)} />
          <IconButton icon="right" variant="fill" accessibilityLabel={t.s2.moveRight} disabled={sel === n - 1} onPress={() => move(sel, sel + 1)} />
          <Button label={coverLabel} variant="white" size="sm" block={false} disabled={sel === 0} onPress={() => move(sel, 0)} style={styles.flex1} />
          {onBlur ? <Button label={t.s2.blur} variant="white" size="sm" block={false} onPress={() => onBlur(photos[sel])} style={styles.flex1} /> : null}
        </View>
      ) : null}
      <Note icon={hintIcon} style={styles.photoHint}>
        {hint}
      </Note>
      <Button label={t.done} variant="ink" onPress={onClose} />
    </Sheet>
  );
}

/** Keeps which photo is selected in the sheet; opening from the row selects the tapped one. */
export function usePhotoSheet(setSheet: (name: string | null) => void) {
  const [sel, setSel] = useState<number | null>(null);
  const open = (i: number | null) => {
    setSel(i);
    setSheet('photos');
  };
  return { sel, setSel, open };
}

const styles = StyleSheet.create({
  flex1: { flex: 1, minWidth: 0 },
  row8: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  mt12: { marginTop: 12 },
  pressed: { transform: [{ scale: 0.96 }] },
  phr: { marginHorizontal: -20, marginTop: 12, flexGrow: 0 },
  phrIn: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 2, paddingBottom: 4 },
  slot: { width: 78, height: 78, borderRadius: radius.luSlot, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill2 },
  slotAdd: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.dashed },
  slotGhost: { backgroundColor: colors.fill },
  cov: { position: 'absolute', left: 6, bottom: 6, backgroundColor: colors.white, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 7, overflow: 'hidden' },
  ph: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  pc: { width: '31.5%', height: 104 },
  pt: { flex: 1, borderRadius: radius.luPhoto, overflow: 'hidden' },
  ptSel: { borderWidth: 2, borderColor: colors.ink },
  cov2: { position: 'absolute', left: 8, bottom: 8, backgroundColor: colors.white, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 9, overflow: 'hidden' },
  px: { position: 'absolute', right: 2, top: 2, width: sizes.minTouch, height: sizes.minTouch, alignItems: 'center', justifyContent: 'center' },
  pxIn: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.photoClose, alignItems: 'center', justifyContent: 'center' },
  photoHint: { marginTop: 16, marginBottom: 18 },
});

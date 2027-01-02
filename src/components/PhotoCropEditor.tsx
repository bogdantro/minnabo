import { useEffect, useMemo, useState } from 'react';
import { Image as RNImage, Modal, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImageManipulator from 'expo-image-manipulator';
import nb from '@/i18n/nb';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { colors, text } from '@/theme/theme';
import { Button, IconButton, Spinner } from '@/components/ui';

/** The frame can't be made smaller than this (points on screen), so it never disappears under a finger. */
const MIN_FRAME = 60;
/** Touch area around each corner: the visible corner is smaller (44 pt touch targets). */
const HANDLE = 44;
const CORNER = 22;

export type CropImage = { uri: string; width?: number; height?: number };
type Rect = { x: number; y: number; w: number; h: number };
type Corner = 'tl' | 'tr' | 'bl' | 'br' | 'move';

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** Which part of the frame a touch at x, y grabs: a corner (within reach of it), the frame itself, or nothing. */
export function grabAt(r: Rect, x: number, y: number): Corner | null {
  const near = (cx: number, cy: number) => Math.abs(x - cx) <= HANDLE / 2 && Math.abs(y - cy) <= HANDLE / 2;
  if (near(r.x, r.y)) return 'tl';
  if (near(r.x + r.w, r.y)) return 'tr';
  if (near(r.x, r.y + r.h)) return 'bl';
  if (near(r.x + r.w, r.y + r.h)) return 'br';
  if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return 'move';
  return null;
}

/** The frame after dragging one corner (or the whole frame) by dx, dy inside a photo of size bw × bh. */
export function dragRect(start: Rect, corner: Corner, dx: number, dy: number, bw: number, bh: number): Rect {
  if (corner === 'move') return { ...start, x: clamp(start.x + dx, 0, bw - start.w), y: clamp(start.y + dy, 0, bh - start.h) };
  let { x, y } = start;
  let right = start.x + start.w;
  let bottom = start.y + start.h;
  if (corner === 'tl' || corner === 'bl') x = clamp(start.x + dx, 0, right - MIN_FRAME);
  if (corner === 'tr' || corner === 'br') right = clamp(right + dx, x + MIN_FRAME, bw);
  if (corner === 'tl' || corner === 'tr') y = clamp(start.y + dy, 0, bottom - MIN_FRAME);
  if (corner === 'bl' || corner === 'br') bottom = clamp(bottom + dy, y + MIN_FRAME, bh);
  return { x, y, w: right - x, h: bottom - y };
}

/**
 * «Beskjær bilde(r)» in the chat: each photo in turn with a frame to drag, then the cropped copies go back to the
 * list before anything is sent. A photo whose frame was left as it was is kept untouched (no second compression).
 */
export function PhotoCropEditor({ images, onCancel, onDone }: { images: CropImage[] | null; onCancel: () => void; onDone: (cropped: CropImage[]) => void }) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState<CropImage[]>([]);
  // the photo's pixel size and the frame belong to one photo: kept with its uri, so a new photo starts fresh
  const [sized, setSized] = useState<{ uri: string; w: number; h: number } | null>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [framed, setFramed] = useState<{ uri: string; r: Rect } | null>(null);
  const [drag, setDrag] = useState<{ corner: Corner; start: Rect; x0: number; y0: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const current = images?.[index] ?? null;
  const n = images?.length ?? 0;

  // a new set of photos starts from the first one
  const [openedFor, setOpenedFor] = useState<CropImage[] | null>(null);
  if (images !== openedFor) {
    setOpenedFor(images);
    setIndex(0);
    setDone([]);
  }

  useEffect(() => {
    if (!current) return;
    let live = true;
    RNImage.getSize(
      current.uri,
      (w, h) => live && setSized({ uri: current.uri, w, h }),
      () => live && setSized({ uri: current.uri, w: current.width ?? 4, h: current.height ?? 3 }),
    );
    return () => {
      live = false;
    };
  }, [current]);

  const size = sized && current && sized.uri === current.uri ? sized : null;
  const rect = framed && current && framed.uri === current.uri ? framed.r : null;
  const setRect = (r: Rect | null) => setFramed(r && current ? { uri: current.uri, r } : null);

  // the photo as big as it fits above the buttons
  const fit = useMemo(() => {
    if (!size || !area.w || !area.h) return null;
    const ratio = size.w / size.h;
    const w = Math.min(area.w, area.h * ratio);
    return { width: w, height: w / ratio };
  }, [size, area]);
  const frame = rect ?? (fit ? { x: 0, y: 0, w: fit.width, h: fit.height } : null);

  // one pan over the photo: where it starts decides whether a corner or the whole frame moves
  const begin = (x: number, y: number) => {
    const corner = frame ? grabAt(frame, x, y) : null;
    setDrag(corner && frame ? { corner, start: frame, x0: x, y0: y } : null);
  };
  const move = (x: number, y: number) => {
    if (!drag || !fit) return;
    setRect(dragRect(drag.start, drag.corner, x - drag.x0, y - drag.y0, fit.width, fit.height));
  };
  const pan = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => runOnJS(begin)(e.x, e.y))
    .onUpdate((e) => runOnJS(move)(e.x, e.y))
    .onFinalize(() => runOnJS(setDrag)(null));

  const next = async () => {
    if (!current || !frame || !fit || !size) return;
    setSaving(true);
    try {
      const untouched = frame.x < 1 && frame.y < 1 && frame.w > fit.width - 1 && frame.h > fit.height - 1;
      let out: CropImage = current;
      if (!untouched) {
        const scale = size.w / fit.width;
        const crop = {
          originX: Math.round(frame.x * scale),
          originY: Math.round(frame.y * scale),
          width: Math.min(Math.round(frame.w * scale), size.w),
          height: Math.min(Math.round(frame.h * scale), size.h),
        };
        const r = await ImageManipulator.manipulateAsync(current.uri, [{ crop }], { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG });
        out = { uri: r.uri, width: crop.width, height: crop.height };
      }
      const all = [...done, out];
      if (all.length >= n) {
        haptics.success();
        onDone(all);
      } else {
        setDone(all);
        setIndex(index + 1);
      }
    } catch {
      toast.error(nb.innboks.chat.cropFailed);
    } finally {
      setSaving(false);
    }
  };

  const C = nb.innboks.chat;
  const last = index >= n - 1;
  return (
    <Modal visible={!!images?.length} animationType="slide" onRequestClose={onCancel} presentationStyle="fullScreen" statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.wrap, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 16) }]} testID="crop-editor">
        <View style={styles.top}>
          <IconButton icon="x" accessibilityLabel={C.cropCancel} onPress={onCancel} />
          <View style={styles.titles}>
            <Text style={styles.title} accessibilityRole="header">
              {C.cropTitle}
            </Text>
            {n > 1 ? <Text style={styles.step}>{C.cropStep(index + 1, n)}</Text> : null}
          </View>
          <View style={styles.side} />
        </View>
        <View style={styles.stage} onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {fit && frame && current ? (
            <GestureDetector gesture={pan}>
              <View style={fit} collapsable={false} testID="crop-photo">
                <RNImage source={{ uri: current.uri }} style={fit} accessibilityIgnoresInvertColors />
                {/* the part that is cut away is dimmed: above, below, left and right of the frame */}
                <View pointerEvents="none" style={[styles.dim, { left: 0, top: 0, width: fit.width, height: frame.y }]} />
                <View pointerEvents="none" style={[styles.dim, { left: 0, top: frame.y + frame.h, width: fit.width, height: fit.height - frame.y - frame.h }]} />
                <View pointerEvents="none" style={[styles.dim, { left: 0, top: frame.y, width: frame.x, height: frame.h }]} />
                <View pointerEvents="none" style={[styles.dim, { left: frame.x + frame.w, top: frame.y, width: fit.width - frame.x - frame.w, height: frame.h }]} />
                <View pointerEvents="none" style={[styles.frame, { left: frame.x, top: frame.y, width: frame.w, height: frame.h }]} testID="crop-frame" />
                {(['tl', 'tr', 'bl', 'br'] as const).map((k) => (
                  <View
                    key={k}
                    pointerEvents="none"
                    testID={`crop-${k}`}
                    style={[styles.handle, { left: (k[1] === 'l' ? frame.x : frame.x + frame.w) - HANDLE / 2, top: (k[0] === 't' ? frame.y : frame.y + frame.h) - HANDLE / 2 }]}
                  >
                    <View style={styles.corner} />
                  </View>
                ))}
              </View>
            </GestureDetector>
          ) : (
            <Spinner color={colors.lime} />
          )}
        </View>
        <Text style={styles.hint}>{C.cropHint}</Text>
        <View style={styles.btns}>
          <Button label={C.cropReset} variant="white" size="lg" block={false} disabled={!rect} onPress={() => setRect(null)} style={styles.btn} />
          <Button label={last ? C.cropDone : C.cropNext} icon={last ? 'check' : undefined} iconRight={last ? undefined : 'arrow'} size="lg" block={false} loading={saving} onPress={() => void next()} style={styles.btn} testID="crop-next" />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.ink, paddingHorizontal: 16, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titles: { alignItems: 'center', gap: 2 },
  side: { width: 44 },
  title: { ...text.h3, color: colors.white },
  step: { ...text.meta, color: colors.onInk70 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dim: { position: 'absolute', backgroundColor: colors.scrim },
  frame: { position: 'absolute', borderWidth: 2, borderColor: colors.white },
  handle: { position: 'absolute', width: HANDLE, height: HANDLE, alignItems: 'center', justifyContent: 'center' },
  corner: { width: CORNER, height: CORNER, borderRadius: CORNER / 2, backgroundColor: colors.white, borderWidth: 2, borderColor: colors.ink },
  hint: { ...text.meta, color: colors.onInk78, textAlign: 'center' },
  btns: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1 },
});

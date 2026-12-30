import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { MAP_CREDIT, MAP_PROVIDER } from '@/config/mapStyle';
import type { Listing, NoticeboardPost } from '@/domain/types';
import { categoryArtId } from '@/domain/categories';
import { fitMap, MAX_ZOOM, mergeNearby, MIN_ZOOM, placeClusters, project, TILE, tileUrl, type MapCluster } from '@/domain/mapClusters';
import { kommuneCentre } from '@/data/kommuner';
import { NOTICE_STYLE, noticeType } from '@/components/community/noticeKinds';
import { homePrice } from '@/components/oppdrag/HomeParts';
import { locationErrorText, myCoords } from '@/lib/geo';
import { haptics } from '@/lib/haptics';
import { safePush } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { midLine } from '@/lib/midLine';
import { useOnceTip } from '@/lib/onceTips';
import { CoachTip } from '@/components/ui/CoachTip';
import { colors, fonts, radius, shadow, sizes, text } from '@/theme/theme';
import { Button, Chip, Icon, IconButton, PaymentNote, PhotoSlot, Skeleton, type IconName } from '@/components/ui';
import { Image } from '@/components/ui/Image';

const t = nb.xUtforsk.kart;

/** On the «Gis bort og funnet» map (0101): things given away and lost or found, still open. */
export const MAP_NOTICE_KINDS = ['GIVEAWAY', 'LOST_FOUND'] as const;

export type MapMode = 'need' | 'offer' | 'all' | 'notice';
export type MapItem = Listing | NoticeboardPost;

/** `.km-ar .z` – every area is the same 76 px disc; the count pill says how many. */
const DISC = 76;
/** The disc sits 62 % up from the middle of the count + name stack (`translate(-50%,-62%)`), i.e. 9 px higher. */
const DISC_LIFT = Math.round(DISC * 0.12);
/** count pill 32 + gap 4 + name 18: the stack the disc is drawn around */
const STACK_H = 54;
/** Areas closer than this (px) at the current zoom become one, so discs never sit on top of each other. */
const MERGE_PX = 84;
/** `.km-card` */
const CARD_W = 270;
const CARD_GAP = 14;
/** The rail never draws more cards than this; the list (Liste) has them all. */
const MAX_CARDS = 40;
/** Fetch the next tiles after a move this far, not on every frame. */
const REFILL_PX = 96;
/** The top (back, search, chips, privacy pill) and the bottom panel cover the map. */
const TOP_H = 176;
const PANEL_H = 250;
/** «Vis omtrent hvor jeg er» zooms in at least this far (a town), never closer than MAX_ZOOM. */
const MY_POS_ZOOM = 10;
/** With nothing to show, the map opens on the person's own kommune at this zoom. */
const EMPTY_ZOOM = 9;
/** Roughly the middle of Norway, for a phone with no kommune yet. */
const NORWAY: [number, number] = [61.5, 10];
const ME_HALO = 40;

const isNotice = (x: MapItem): x is NoticeboardPost => 'kind' in x;
const whereOf = (x: MapItem) => (isNotice(x) ? { municipality: x.municipality, place: x.place } : x.location);

type Cluster = MapCluster<MapItem>;

/**
 * Kart (design/final-2027/source/Ny-Kart.html) on a real map of Norway. Areas only, never pins (rule 6): a
 * place's disc is spread out around the kommune's centre, and you can't zoom closer than a town. One area is
 * always chosen; the panel at the bottom lists what is in it. MapScreen gives the posts for the chosen mode.
 */
export function ListingsMap({
  items,
  mode,
  modes,
  onMode,
  title,
  subtitle,
  onBack,
  onList,
  onOpenArea,
  loading = false,
  error = false,
  onRetry,
  homeKommune,
}: {
  items: MapItem[];
  mode: MapMode;
  /** the chips to offer; one or none hides the row */
  modes: MapMode[];
  onMode: (m: MapMode) => void;
  title: string;
  subtitle: string;
  onBack: () => void;
  onList: () => void;
  /** the search field: «Vis på kartet» (the reach) */
  onOpenArea: () => void;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  /** where the map opens when there is nothing on it */
  homeKommune?: string;
}) {
  const insets = useSafeAreaInsets();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const clusters = useMemo(() => placeClusters(items, whereOf), [items]);
  // the first time: what the discs are (once per phone)
  const mapTip = useOnceTip('mapCircles');
  const topH = insets.top + TOP_H;
  const panelBottom = sizes.navHeight + insets.bottom;

  return (
    <View
      testID="listings-map"
      style={styles.root}
      onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
    >
      {/* the board has no visible title: a hidden one for screen readers (change log › one screen title) */}
      <Text accessibilityRole="header" style={styles.hiddenTitle}>
        {t.title}
      </Text>
      {box.width > 0 ? (
        <MapBody
          // a new mode, or the posts arriving, frames the map again
          key={`${mode}-${loading ? 'l' : 'r'}-${items.length}-${box.width}x${box.height}`}
          clusters={clusters}
          items={items}
          mode={mode}
          width={box.width}
          height={box.height}
          topH={topH}
          panelBottom={panelBottom}
          loading={loading}
          error={error}
          onRetry={onRetry}
          onList={onList}
          homeKommune={homeKommune}
        />
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
        <View style={styles.r1} pointerEvents="box-none">
          <Pressable accessibilityRole="button" accessibilityLabel={t.back} onPress={onBack} style={({ pressed }) => [styles.back, shadow.kmFloat, pressed && styles.pressed]} hitSlop={2}>
            <Icon name="left" size={20} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.pillA11y(title, subtitle)}
            onPress={onOpenArea}
            style={({ pressed }) => [styles.q, shadow.kmFloat, pressed && styles.pressed]}
            testID="map-area"
          >
            <Icon name="search" size={18} color={colors.ink} />
            <View style={styles.qText}>
              <Text style={styles.qTitle} numberOfLines={1}>
                {title}
              </Text>
              <Text style={styles.qSub} numberOfLines={1}>
                {subtitle}
              </Text>
            </View>
          </Pressable>
        </View>
        {modes.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chRow} contentContainerStyle={styles.ch}>
            {modes.map((m) => (
              <Chip key={m} label={nb.kart.modes[m]} selected={mode === m} onPress={() => mode !== m && onMode(m)} style={shadow.kmFloat} />
            ))}
          </ScrollView>
        ) : null}
        <View style={styles.priv} pointerEvents="none">
          <Icon name="lock" size={13} color={colors.ink2} />
          <Text style={styles.privText} numberOfLines={1}>
            {t.approx}
          </Text>
        </View>
      </View>

      {mapTip.show && clusters.length ? (
        <View style={[styles.tipWrap, { top: topH + 8 }]} pointerEvents="box-none">
          <CoachTip icon="pin" title={nb.tips.mapTitle} body={nb.tips.mapBody} okLabel={nb.tips.ok} onDone={mapTip.done} pointer="none" testID="tip-map" />
        </View>
      ) : null}
    </View>
  );
}

function MapBody({
  clusters,
  items,
  mode,
  width,
  height,
  topH,
  panelBottom,
  loading,
  error,
  onRetry,
  onList,
  homeKommune,
}: {
  clusters: Cluster[];
  items: MapItem[];
  mode: MapMode;
  width: number;
  height: number;
  topH: number;
  panelBottom: number;
  loading: boolean;
  error: boolean;
  onRetry?: () => void;
  onList: () => void;
  homeKommune?: string;
}) {
  // the middle of what can be seen between the top and the panel
  const bottomH = panelBottom + PANEL_H;
  const cx = width / 2;
  const cy = (topH + height - bottomH) / 2;
  const [fit] = useState(() => {
    if (clusters.length) return fitMap(clusters, width - DISC, Math.max(120, height - topH - bottomH - DISC / 2));
    const c = (homeKommune && kommuneCentre(homeKommune)) || NORWAY;
    return { zoom: EMPTY_ZOOM, ...project(c[0], c[1], EMPTY_ZOOM) };
  });
  const [zoom, setZoom] = useState(fit.zoom);
  const [centre, setCentre] = useState({ x: fit.x, y: fit.y });
  // Tiles sit at fixed spots from this origin; only the layer moves. Then panning never re-lays them out.
  const [origin, setOrigin] = useState({ x: Math.floor(fit.x), y: Math.floor(fit.y) });
  const mx = useSharedValue(fit.x);
  const my = useSharedValue(fit.y);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const scale = useSharedValue(1);
  const lastX = useSharedValue(fit.x);
  const lastY = useSharedValue(fit.y);

  const circles = useMemo(() => mergeNearby(clusters, zoom, MERGE_PX), [clusters, zoom]);
  // One area is always chosen (the board): what I tapped, else the one with the first post in the list.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const firstId = useMemo(() => {
    const first = items[0];
    return (first && circles.find((c) => c.listings.some((x) => x.id === first.id))?.id) ?? circles[0]?.id ?? null;
  }, [items, circles]);
  const selected = circles.find((c) => c.id === selectedId) ?? circles.find((c) => c.id === firstId) ?? null;
  // the person's own position (only on this phone), as lat/lon
  const [me, setMe] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);

  const inArea = (selected?.listings ?? []).slice(0, MAX_CARDS);
  const placed = clusters.reduce((n, c) => n + c.listings.length, 0);

  const pick = (c: Cluster) => {
    haptics.select();
    setSelectedId(c.id);
  };

  const moveTo = (nextZoom: number, x: number, y: number) => {
    scale.set(1);
    mx.set(x);
    my.set(y);
    lastX.set(x);
    lastY.set(y);
    setZoom(nextZoom);
    setCentre({ x, y });
    setOrigin({ x: Math.floor(x), y: Math.floor(y) });
  };
  const zoomBy = (delta: number) => {
    // rule 6: no closer than a whole town, and the map says why
    if (delta > 0 && zoom >= MAX_ZOOM) {
      toast.info(nb.kart.maxZoom, { icon: 'info' });
      return;
    }
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom + delta));
    if (next === zoom) return;
    const f = 2 ** (next - zoom);
    moveTo(next, mx.get() * f, my.get() * f);
  };
  const toggleMe = async () => {
    if (me) {
      setMe(null);
      return;
    }
    if (locating) return;
    setLocating(true);
    const res = await myCoords();
    setLocating(false);
    if ('error' in res) {
      toast.info(locationErrorText(res.error), { icon: 'nav' });
      return;
    }
    setMe({ lat: res.latitude, lon: res.longitude });
    toast.info(nb.kart.meOn, { icon: 'info' });
    const z = Math.max(zoom, MY_POS_ZOOM);
    const p = project(res.latitude, res.longitude, z);
    haptics.light();
    moveTo(z, p.x, p.y);
  };
  const settle = (x: number, y: number) => setCentre({ x, y });

  const pan = Gesture.Pan()
    .minDistance(4)
    .onStart(() => {
      startX.set(mx.get());
      startY.set(my.get());
    })
    .onUpdate((e) => {
      const x = startX.get() - e.translationX;
      const y = startY.get() - e.translationY;
      mx.set(x);
      my.set(y);
      if (Math.abs(x - lastX.get()) > REFILL_PX || Math.abs(y - lastY.get()) > REFILL_PX) {
        lastX.set(x);
        lastY.set(y);
        runOnJS(settle)(x, y);
      }
    })
    .onEnd(() => runOnJS(settle)(mx.get(), my.get()));
  const pinch = Gesture.Pinch()
    .onUpdate((e) => scale.set(Math.min(4, Math.max(0.25, e.scale))))
    .onEnd(() => runOnJS(zoomBy)(Math.round(Math.log2(scale.get()))));
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => runOnJS(zoomBy)(1));
  const gesture = Gesture.Simultaneous(pan, pinch, doubleTap);

  const layer = useAnimatedStyle(() => ({
    transform: [{ translateX: cx }, { translateY: cy }, { scale: scale.get() }, { translateX: origin.x - mx.get() }, { translateY: origin.y - my.get() }],
  }));

  const tiles = useMemo(() => {
    const out: { x: number; y: number }[] = [];
    const max = 2 ** zoom;
    const x0 = Math.floor((centre.x - cx) / TILE) - 1;
    const x1 = Math.floor((centre.x + width - cx) / TILE) + 1;
    const y0 = Math.max(0, Math.floor((centre.y - cy) / TILE) - 1);
    const y1 = Math.min(max - 1, Math.floor((centre.y + height - cy) / TILE) + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= 0 && x < max) out.push({ x, y });
    return out;
  }, [zoom, centre, width, height, cx, cy]);

  // «Fåberg» / «1 i dette området · 11 andre steder»
  let head = selected?.place ?? '';
  let sub = selected ? t.here(inArea.length, Math.max(0, placed - selected.listings.length)) : t.noneHere;
  let message: string | null = null;
  if (!loading && !error && !items.length) {
    head = '';
    sub = t.noneHere;
    message = t.empty[mode];
  } else if (!loading && !error && !clusters.length) {
    message = nb.kart.noPlace;
  }

  return (
    <>
      <GestureDetector gesture={gesture}>
        <View style={styles.canvas} collapsable={false}>
          <Animated.View style={[styles.layer, layer]} pointerEvents="none">
            {tiles.map((tile) => (
              <Image key={`${zoom}/${tile.x}/${tile.y}`} source={{ uri: tileUrl(zoom, tile.x, tile.y) }} style={[styles.tile, { left: tile.x * TILE - origin.x, top: tile.y * TILE - origin.y }]} />
            ))}
          </Animated.View>
          {me ? <MyDot lat={me.lat} lon={me.lon} zoom={zoom} mx={mx} my={my} scale={scale} cx={cx} cy={cy} /> : null}
          {circles.map((c) => (
            <Area key={c.id} cluster={c} zoom={zoom} on={c.id === selected?.id} mx={mx} my={my} scale={scale} cx={cx} cy={cy} onPress={() => pick(c)} />
          ))}
        </View>
      </GestureDetector>

      <View style={[styles.controls, { top: topH + 8 }]}>
        <IconButton icon="plus" variant="card" iconSize={20} accessibilityLabel={nb.kart.zoomIn} onPress={() => zoomBy(1)} style={[shadow.kmFloat, zoom >= MAX_ZOOM && styles.dim]} />
        <IconButton icon="minus" variant="card" iconSize={20} accessibilityLabel={nb.kart.zoomOut} disabled={zoom <= MIN_ZOOM} onPress={() => zoomBy(-1)} style={[shadow.kmFloat, zoom <= MIN_ZOOM && styles.dim]} />
        <IconButton icon="nav" variant={me ? 'dark' : 'card'} iconSize={19} accessibilityLabel={nb.kart.me} onPress={() => void toggleMe()} style={shadow.kmFloat} testID="map-my-position" />
      </View>

      <Text style={[styles.credit, { bottom: bottomH + 4 }]}>{MAP_CREDIT[MAP_PROVIDER]}</Text>

      {/* `.km-sh` – the panel above the tab bar */}
      <View style={[styles.panel, shadow.kmPanel, { bottom: panelBottom }]} testID="map-panel">
        <View style={styles.grabber} />
        <View style={styles.hd}>
          <View style={styles.hdText}>
            {loading ? <Skeleton width={120} height={18} /> : head ? <Text style={styles.hdT} numberOfLines={1}>{head}</Text> : null}
            {loading ? null : <Text style={styles.hdS} numberOfLines={1}>{sub}</Text>}
          </View>
          <Button label={t.list} icon="list" variant="fill" size="sm" block={false} onPress={onList} />
        </View>
        {loading ? (
          <View style={styles.rail}>
            {[0, 1].map((i) => (
              <View key={i} style={[styles.card, shadow.card]}>
                <Skeleton width={64} height={64} radius={radius.tile} />
                <View style={styles.cardBody}>
                  <Skeleton width="80%" height={14} />
                  <Skeleton width="50%" height={12} />
                </View>
              </View>
            ))}
          </View>
        ) : error ? (
          <View style={styles.message} accessibilityRole="alert">
            <Text style={styles.messageText}>{nb.kart.error}</Text>
            {onRetry ? <Button label={nb.kart.retry} icon="refresh" variant="ink" size="sm" block={false} onPress={onRetry} /> : null}
          </View>
        ) : message ? (
          <View style={styles.message}>
            <Text style={styles.messageText}>{message}</Text>
          </View>
        ) : (
          <ScrollView
            // a new area starts from its first card
            key={selected?.id ?? 'none'}
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={CARD_W + CARD_GAP}
            contentContainerStyle={styles.rail}
          >
            {inArea.map((x) => (
              <MapCard key={x.id} item={x} />
            ))}
          </ScrollView>
        )}
        {mode === 'notice' ? null : <PaymentNote short style={styles.pay} />}
      </View>
    </>
  );
}

/** `.km-card` – a 64 px photo (or the category tile), the title and «area · price» / «Gis bort · area». */
function MapCard({ item }: { item: MapItem }) {
  let icon: IconName;
  let photo: string | undefined;
  let line: string;
  let href: string;
  const where = isNotice(item) ? item.place || item.municipality : item.location.place || item.location.municipality;
  if (isNotice(item)) {
    const kind = noticeType(item);
    icon = NOTICE_STYLE[kind].icon;
    photo = item.imageUrls?.[0] ?? item.imageUrl ?? undefined;
    const label = kind === 'GIVEAWAY' ? t.giveaway : /^mistet/i.test(item.title) ? t.lost : t.found;
    line = `${label} · ${where}`;
    href = `/oppslagstavle?oppslag=${item.id}`;
  } else {
    icon = categoryArtId(item.category.slug) as IconName;
    photo = item.images[0]?.url;
    const by = item.type === 'SERVICE_OFFER' ? item.owner.displayName : where;
    line = [by, midLine(homePrice(item))].filter(Boolean).join(' · ');
    href = `/oppdrag/${item.id}`;
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[item.title, line].join(', ')}
      onPress={() => safePush(href)}
      style={({ pressed }) => [styles.card, shadow.card, pressed && styles.pressed]}
    >
      <PhotoSlot uri={photo} icon={icon} width={64} height={64} rounded={radius.tile} />
      <View style={styles.cardBody}>
        <Text style={styles.cardT} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.cardS} numberOfLines={1}>
          {line}
        </Text>
      </View>
    </Pressable>
  );
}

/** .kt-me – the person's own spot: blue with a white ring and a soft halo. Only on this phone. */
function MyDot({
  lat,
  lon,
  zoom,
  mx,
  my,
  scale,
  cx,
  cy,
}: {
  lat: number;
  lon: number;
  zoom: number;
  mx: SharedValue<number>;
  my: SharedValue<number>;
  scale: SharedValue<number>;
  cx: number;
  cy: number;
}) {
  const at = project(lat, lon, zoom);
  const follow = useAnimatedStyle(() => ({
    transform: [{ translateX: cx + (at.x - mx.get()) * scale.get() - ME_HALO / 2 }, { translateY: cy + (at.y - my.get()) * scale.get() - ME_HALO / 2 }],
  }));
  return (
    <Animated.View style={[styles.spot, styles.me, follow]} pointerEvents="none" accessibilityRole="image" accessibilityLabel={nb.kart.meDot} testID="map-me">
      <View style={styles.meHalo} />
      <View style={styles.meDot} />
    </Animated.View>
  );
}

/**
 * `.km-ar` – a 76 px faint disc with the count in a white pill and the place's name under it. The chosen one:
 * lime disc with a lime-d ring and an ink pill.
 */
function Area({
  cluster: c,
  zoom,
  on,
  mx,
  my,
  scale,
  cx,
  cy,
  onPress,
}: {
  cluster: Cluster;
  zoom: number;
  on: boolean;
  mx: SharedValue<number>;
  my: SharedValue<number>;
  scale: SharedValue<number>;
  cx: number;
  cy: number;
  onPress: () => void;
}) {
  const n = c.listings.length;
  const at = project(c.lat, c.lon, zoom);
  const follow = useAnimatedStyle(() => ({
    transform: [{ translateX: cx + (at.x - mx.get()) * scale.get() - DISC / 2 }, { translateY: cy + (at.y - my.get()) * scale.get() - DISC / 2 - DISC_LIFT }],
  }));
  return (
    <Animated.View style={[styles.spot, styles.areaBox, follow]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={t.areaA11y(c.place, n)}
        onPress={onPress}
        style={styles.areaPress}
        testID={`map-area-${c.place}`}
      >
        <View style={[styles.disc, on && styles.discOn]} />
        <View style={styles.stack}>
          <View style={[styles.count, shadow.kmCount, on && styles.countOn]}>
            <Text style={[styles.countText, on && styles.countTextOn]} maxFontSizeMultiplier={1.2}>
              {n}
            </Text>
          </View>
          <View style={styles.name}>
            <Text style={styles.nameText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {c.place}
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: colors.kmBase, overflow: 'hidden' },
  hiddenTitle: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
  canvas: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  layer: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  tile: { position: 'absolute', width: TILE + 0.5, height: TILE + 0.5 },
  spot: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.88 },

  // `.km-ar`
  areaBox: { width: DISC, height: DISC + DISC_LIFT * 2 },
  areaPress: { width: DISC, height: DISC + DISC_LIFT * 2, alignItems: 'center' },
  disc: { position: 'absolute', top: 0, width: DISC, height: DISC, borderRadius: DISC / 2, backgroundColor: colors.kmDisc, borderWidth: 1.5, borderColor: colors.kmDiscRing },
  discOn: { backgroundColor: colors.kmDiscOn, borderWidth: 2, borderColor: colors.limeDeep },
  // the stack's middle sits DISC_LIFT under the disc's middle
  stack: { position: 'absolute', top: DISC / 2 + DISC_LIFT - STACK_H / 2, alignItems: 'center', gap: 4 },
  count: { minWidth: 40, height: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  countOn: { backgroundColor: colors.ink },
  countText: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 17, color: colors.ink },
  countTextOn: { color: colors.white },
  name: { paddingVertical: 3, paddingHorizontal: 6, borderRadius: 6, backgroundColor: colors.kmName },
  nameText: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 14, color: colors.ink },

  // `.km-top`
  top: { position: 'absolute', left: 0, right: 0, top: 0, zIndex: 20, paddingHorizontal: 16, gap: 10 },
  r1: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  back: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  q: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 16, gap: 10, borderRadius: 24, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center' },
  qText: { flex: 1, minWidth: 0 },
  qTitle: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16.8, color: colors.ink },
  qSub: { fontFamily: fonts.body, fontSize: 12, lineHeight: 14.4, color: colors.mute },
  chRow: { flexGrow: 0, marginHorizontal: -16 },
  ch: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 4 },
  // `.km-priv`
  priv: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.photoGlass, marginTop: 4, maxWidth: '100%' },
  privText: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 14.4, color: colors.ink2 },
  tipWrap: { position: 'absolute', left: 12, right: 64, zIndex: 40 },

  controls: { position: 'absolute', right: 16, gap: 8, zIndex: 15 },
  dim: { opacity: 0.45 },
  credit: { ...text.small, position: 'absolute', right: 10, fontSize: 10, lineHeight: 12, zIndex: 15 },

  // `.km-sh`
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.hero,
    borderTopRightRadius: radius.hero,
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingTop: 8,
    paddingBottom: 14,
  },
  grabber: { width: sizes.grabberW, height: sizes.grabberH, borderRadius: 3, backgroundColor: colors.line, alignSelf: 'center', marginBottom: 10 },
  hd: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingBottom: 10 },
  hdText: { flex: 1, minWidth: 0 },
  hdT: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 20.4, color: colors.ink },
  hdS: { marginTop: 2, fontFamily: fonts.body, fontSize: 13, lineHeight: 15.6, color: colors.mute },
  rail: { flexDirection: 'row', gap: CARD_GAP, paddingHorizontal: 20, paddingBottom: 4 },
  card: { width: CARD_W, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.m, backgroundColor: colors.white },
  cardBody: { flex: 1, minWidth: 0, gap: 3 },
  cardT: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18.2, color: colors.ink },
  cardS: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16.25, color: colors.mute },
  message: { marginHorizontal: 20, gap: 12, alignItems: 'flex-start', minHeight: 64, justifyContent: 'center' },
  messageText: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.ink2 },
  pay: { paddingTop: 10, paddingHorizontal: 20 },

  me: { width: ME_HALO, height: ME_HALO },
  meHalo: { position: 'absolute', width: ME_HALO, height: ME_HALO, borderRadius: ME_HALO / 2, backgroundColor: colors.meHalo },
  meDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.cyan2, borderWidth: 3, borderColor: colors.white },
});

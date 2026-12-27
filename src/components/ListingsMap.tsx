import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeInUp, FadeOut, runOnJS, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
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
import { useOnceTip } from '@/lib/onceTips';
import { CoachTip } from '@/components/ui/CoachTip';
import { colors, radius, shadow, text } from '@/theme/theme';
import { Chip, ChipRow, Icon, IconButton, PaymentNote, PhotoSlot, Skeleton, type IconName } from '@/components/ui';
import { Image } from '@/components/ui/Image';

/** On the «Gis bort og funnet» map (0101): things given away and lost or found, still open. */
export const MAP_NOTICE_KINDS = ['GIVEAWAY', 'LOST_FOUND'] as const;

export type MapMode = 'need' | 'offer' | 'all' | 'notice';
export type MapItem = Listing | NoticeboardPost;

/** .kt-area: 74 px for one post, growing with the count, never past 96. */
const AREA_MIN = 74;
const AREA_MAX = 96;
/** Areas closer than this (px) at the current zoom become one, so circles never sit on top of each other. */
const MERGE_PX = 84;
const CARD_W = 290;
const CARD_GAP = 10;
/** The rail never draws more cards than this; the list (Liste) has them all. */
const MAX_CARDS = 40;
/** Fetch the next tiles after a move this far, not on every frame. */
const REFILL_PX = 96;
/** How far (px) the map must move before «Søk i dette området» is offered. */
const MOVED_PX = 60;
/** The top bar (search, mode chips, «Bare omtrentlige områder») and the bottom (pills, cards, note) cover the map. */
const TOP_H = 160;
const BOTTOM_H = 236;
/** «Vis omtrent hvor jeg er» zooms in at least this far (a town), never closer than MAX_ZOOM. */
const MY_POS_ZOOM = 10;
/** With nothing to show, the map opens on the person's own kommune at this zoom. */
const EMPTY_ZOOM = 9;
/** Roughly the middle of Norway, for a phone with no kommune yet. */
const NORWAY: [number, number] = [61.5, 10];
const ME_HALO = 40;

const areaSize = (n: number) => Math.min(AREA_MAX, Math.round(AREA_MIN + Math.sqrt(n - 1) * 10));
const isNotice = (x: MapItem): x is NoticeboardPost => 'kind' in x;
const whereOf = (x: MapItem) => (isNotice(x) ? { municipality: x.municipality, place: x.place } : x.location);

type Cluster = MapCluster<MapItem>;

/**
 * Kart 2027 (design/2027/screens/Kart.dc.html) on a real map of Norway. Still areas only, never pins (rule 6):
 * a place's circle is spread out around the kommune's centre, and you can't zoom closer than a town.
 * MapScreen gives the posts for the chosen mode; this draws the areas, the controls and the card rail.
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
  onEditSearch,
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
  onEditSearch: () => void;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  /** where the map opens when there is nothing on it */
  homeKommune?: string;
}) {
  const insets = useSafeAreaInsets();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const clusters = useMemo(() => placeClusters(items, whereOf), [items]);
  // the first time: what the circles are (once per phone)
  const mapTip = useOnceTip('mapCircles');
  const topH = insets.top + TOP_H;
  const bottomH = insets.bottom + BOTTOM_H;

  return (
    <View
      testID="listings-map"
      style={styles.root}
      onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      accessibilityLabel={nb.kart.mapA11y(clusters.length)}
    >
      {box.width > 0 ? (
        <MapBody
          // a new mode, or the posts arriving, frames the map again
          key={`${mode}-${loading ? 'l' : 'r'}-${box.width}x${box.height}`}
          clusters={clusters}
          items={items}
          mode={mode}
          width={box.width}
          height={box.height}
          topH={topH}
          bottomH={bottomH}
          bottomInset={insets.bottom}
          loading={loading}
          error={error}
          onRetry={onRetry}
          onList={onList}
          homeKommune={homeKommune}
          tipShown={mapTip.show && clusters.length > 0}
        />
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={styles.topRow} pointerEvents="box-none">
          <IconButton icon="back" variant="card" accessibilityLabel={nb.kart.back} onPress={onBack} style={shadow.sh2} />
          <Pressable accessibilityRole="button" accessibilityLabel={nb.kart.pillA11y(title, subtitle)} onPress={onEditSearch} style={[styles.search, shadow.sh2]}>
            <Icon name="search" size={20} color={colors.ink} />
            <View style={styles.searchText}>
              <Text style={styles.searchTitle} numberOfLines={1}>
                {title}
              </Text>
              <Text style={styles.searchSub} numberOfLines={1}>
                {subtitle}
              </Text>
            </View>
          </Pressable>
        </View>
        {modes.length > 1 ? (
          <View accessibilityLabel={nb.kart.modesA11y} style={styles.modes}>
            <ChipRow style={styles.modesRow}>
              {modes.map((m) => (
                <Chip key={m} label={nb.kart.modes[m]} selected={mode === m} onPress={() => mode !== m && onMode(m)} style={mode !== m && shadow.sh1} />
              ))}
            </ChipRow>
          </View>
        ) : null}
        <View style={styles.approxRow} pointerEvents="none">
          <View style={styles.approx}>
            <Icon name="shield" size={14} color={colors.ink2} />
            <Text style={text.pillTag}>{nb.kart.approx}</Text>
          </View>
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
  bottomH,
  bottomInset,
  loading,
  error,
  onRetry,
  onList,
  homeKommune,
  tipShown,
}: {
  clusters: Cluster[];
  items: MapItem[];
  mode: MapMode;
  width: number;
  height: number;
  topH: number;
  bottomH: number;
  bottomInset: number;
  loading: boolean;
  error: boolean;
  onRetry?: () => void;
  onList: () => void;
  homeKommune?: string;
  tipShown: boolean;
}) {
  // the middle of what can be seen between the top bar and the bottom
  const cx = width / 2;
  const cy = (topH + height - bottomH) / 2;
  const [fit] = useState(() => {
    if (clusters.length) return fitMap(clusters, width, Math.max(120, height - topH - bottomH));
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
  // which circle each post is in, so the card in view can light up its area
  const circleOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of circles) for (const x of c.listings) m.set(x.id, c.id);
    return m;
  }, [circles]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = circles.find((c) => c.id === selectedId) ?? null;
  // «Søk i dette området»: the places that were in view when it was tapped
  const [area, setArea] = useState<Set<string> | null>(null);
  const [active, setActive] = useState(0);
  // the view «Søk i dette området» last searched (at first: the whole picture); the button shows once the map has moved away from it
  const searched = useRef({ zoom: fit.zoom, x: fit.x, y: fit.y });
  const [moved, setMoved] = useState(false);
  // the person's own position (only on this phone), as lat/lon
  const [me, setMe] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    const s = searched.current;
    const f = 2 ** (zoom - s.zoom);
    setMoved(zoom !== s.zoom || Math.hypot(centre.x - s.x * f, centre.y - s.y * f) > MOVED_PX);
  }, [zoom, centre]);

  /** Where a place lands on screen, given the map's middle (world px). */
  const onScreen = (c: Cluster, x: number, y: number) => {
    const at = project(c.lat, c.lon, zoom);
    const sx = cx + (at.x - x);
    const sy = cy + (at.y - y);
    return sx >= 0 && sx <= width && sy >= topH && sy <= height - bottomH;
  };
  // «4 til lenger unna»: posts whose area is outside the view right now
  const farther = clusters.filter((c) => !onScreen(c, centre.x, centre.y)).reduce((n, c) => n + c.listings.length, 0);

  // top to bottom, like the circles on screen, so swiping the rail walks down the map
  const ordered = useMemo(() => {
    const y = (c: Cluster) => project(c.lat, c.lon, zoom).y;
    return [...circles].sort((a, b) => y(a) - y(b)).flatMap((c) => c.listings);
  }, [circles, zoom]);
  const inArea = useMemo(() => (area ? clusters.filter((c) => area.has(c.id)).flatMap((c) => c.listings) : null), [area, clusters]);
  const cards = (selected?.listings ?? inArea ?? ordered).slice(0, MAX_CARDS);
  const act = Math.min(active, Math.max(cards.length - 1, 0));
  const lit = !selected && cards[act] ? circleOf.get(cards[act].id) : undefined;

  const pick = (c: Cluster) => {
    haptics.select();
    setSelectedId(c.id === selectedId ? null : c.id);
    setArea(null);
    setActive(0);
  };
  const showAll = () => {
    setSelectedId(null);
    setArea(null);
    setActive(0);
  };
  /** The places whose middle is on screen, between the top bar and the bottom. */
  const searchArea = () => {
    const x = mx.get();
    const y = my.get();
    const ids = new Set(clusters.filter((c) => onScreen(c, x, y)).map((c) => c.id));
    searched.current = { zoom, x, y };
    setMoved(false);
    setSelectedId(null);
    setActive(0);
    haptics.light();
    setArea(ids);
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
    setSelectedId(null);
    moveTo(next, mx.get() * f, my.get() * f);
  };
  const showFarther = () => {
    haptics.light();
    setSelectedId(null);
    moveTo(fit.zoom, fit.x, fit.y);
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

  const onRail = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / (CARD_W + CARD_GAP));
    if (i !== active) setActive(i);
  };

  const n = selected ? selected.listings.length : 0;
  let second: { label: string; a11y?: string; onPress: () => void; x?: boolean } | null = null;
  if (selected) second = { label: nb.kart.sel(n, selected.place), a11y: nb.kart.selA11y(n, selected.place), onPress: showAll, x: true };
  else if (inArea) second = { label: nb.kart.inArea(inArea.length), a11y: nb.kart.inAreaA11y(inArea.length), onPress: showAll, x: true };
  else if (farther > 0) second = { label: nb.kart.farther(farther), onPress: showFarther };

  let notice: string | null = null;
  if (!loading && !error) {
    if (!items.length) notice = nb.kart.empty[mode];
    else if (!clusters.length) notice = nb.kart.noPlace;
    else if (inArea && !inArea.length) notice = nb.kart.noneInArea;
  }

  return (
    <>
      <GestureDetector gesture={gesture}>
        <View style={styles.canvas} collapsable={false}>
          <Animated.View style={[styles.layer, layer]} pointerEvents="none">
            {tiles.map((t) => (
              <Image key={`${zoom}/${t.x}/${t.y}`} source={{ uri: tileUrl(zoom, t.x, t.y) }} style={[styles.tile, { left: t.x * TILE - origin.x, top: t.y * TILE - origin.y }]} />
            ))}
          </Animated.View>
          {me ? <MyDot lat={me.lat} lon={me.lon} zoom={zoom} mx={mx} my={my} scale={scale} cx={cx} cy={cy} /> : null}
          {circles.map((c) => (
            <Area key={c.id} cluster={c} mode={mode} zoom={zoom} state={c.id === selectedId ? 'on' : c.id === lit ? 'hl' : 'off'} mx={mx} my={my} scale={scale} cx={cx} cy={cy} onPress={() => pick(c)} />
          ))}
        </View>
      </GestureDetector>

      <View style={[styles.controls, { top: topH + 8 }]}>
        <IconButton icon="plus" variant="card" iconSize={20} accessibilityLabel={nb.kart.zoomIn} onPress={() => zoomBy(1)} style={zoom >= MAX_ZOOM && styles.dim} />
        <IconButton icon="minus" variant="card" iconSize={20} accessibilityLabel={nb.kart.zoomOut} disabled={zoom <= MIN_ZOOM} onPress={() => zoomBy(-1)} style={zoom <= MIN_ZOOM && styles.dim} />
        <IconButton
          icon="nav"
          variant={me ? 'dark' : 'card'}
          iconSize={19}
          accessibilityLabel={nb.kart.me}
          onPress={() => void toggleMe()}
          testID="map-my-position"
        />
      </View>

      {moved && !tipShown && !selected ? (
        <View style={[styles.areaWrap, { top: topH + 8 }]} pointerEvents="box-none">
          <Animated.View entering={FadeInUp.springify().damping(16)} exiting={FadeOut.duration(140)}>
            <MapPill tone="white" icon="search" label={nb.kart.searchArea} onPress={searchArea} testID="map-search-area" />
          </Animated.View>
        </View>
      ) : null}

      <View style={[styles.bottom, { paddingBottom: bottomInset + 14 }]} pointerEvents="box-none">
        <View style={styles.pills} pointerEvents="box-none">
          <MapPill tone="ink" icon="list" label={nb.kart.list} onPress={onList} />
          {second ? <MapPill tone="white" label={second.label} accessibilityLabel={second.a11y} trailing={second.x ? 'x' : undefined} onPress={second.onPress} /> : null}
        </View>
        {loading ? (
          <View style={styles.cards}>
            {[0, 1].map((i) => (
              <View key={i} style={[styles.card, shadow.sh2]}>
                <Skeleton width={48} height={48} radius={radius.tile} />
                <View style={styles.cardBody}>
                  <Skeleton width="80%" height={15} />
                  <Skeleton width="50%" height={12} />
                </View>
              </View>
            ))}
          </View>
        ) : error ? (
          <View style={[styles.message, shadow.sh2]} accessibilityRole="alert">
            <Text style={[text.rowSub, styles.messageText]}>{nb.kart.error}</Text>
            {onRetry ? <MapPill tone="ink" icon="refresh" label={nb.kart.retry} onPress={onRetry} /> : null}
          </View>
        ) : notice ? (
          <View style={[styles.message, shadow.sh2]}>
            <Text style={[text.rowSub, styles.messageText]}>{notice}</Text>
          </View>
        ) : (
          <ScrollView
            // a new set of cards starts from the first one
            key={selectedId ?? (area ? 'area' : 'all')}
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={CARD_W + CARD_GAP}
            onScroll={onRail}
            scrollEventThrottle={64}
            contentContainerStyle={styles.cards}
          >
            {cards.map((x, i) => (
              <MapCard key={x.id} item={x} active={i === act} />
            ))}
          </ScrollView>
        )}
        <PaymentNote style={styles.pay} />
        <Text style={styles.credit}>{MAP_CREDIT[MAP_PROVIDER]}</Text>
      </View>
    </>
  );
}

/** .kt-pill – 44 px: ink («Liste») or white («4 til lenger unna», «3 i Kanten ×»). */
function MapPill({
  tone,
  icon,
  label,
  accessibilityLabel,
  trailing,
  onPress,
  testID,
}: {
  tone: 'ink' | 'white';
  icon?: IconName;
  label: string;
  accessibilityLabel?: string;
  trailing?: IconName;
  onPress: () => void;
  testID?: string;
}) {
  const fg = tone === 'ink' ? colors.white : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.pill, tone === 'ink' ? styles.pillInk : styles.pillWhite, shadow.sh2, pressed && styles.pressed]}
    >
      {icon ? <Icon name={icon} size={17} color={fg} /> : null}
      <Text style={[text.mapPill, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
      {trailing ? <Icon name={trailing} size={17} color={fg} /> : null}
    </Pressable>
  );
}

/** .kt-card – a photo or the category tile, the title and «area · price». The one in view gets an ink ring. */
function MapCard({ item, active }: { item: MapItem; active: boolean }) {
  let icon: IconName;
  let photo: string | undefined;
  let line: string;
  let href: string;
  let price = '';
  if (isNotice(item)) {
    const t = noticeType(item);
    icon = NOTICE_STYLE[t].icon;
    photo = item.imageUrls?.[0] ?? item.imageUrl ?? undefined;
    line = [item.place || item.municipality, t === 'GIVEAWAY' ? nb.kart.giveaway : ''].filter(Boolean).join(' · ');
    href = `/oppslagstavle?oppslag=${item.id}`;
  } else {
    icon = categoryArtId(item.category.slug) as IconName;
    photo = item.images[0]?.url;
    price = homePrice(item);
    line = [item.location.place || item.location.municipality, price].filter(Boolean).join(' · ');
    href = `/oppdrag/${item.id}`;
  }
  const where = isNotice(item) ? item.place || item.municipality : item.location.place || item.location.municipality;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={nb.kart.cardA11y([item.title, where, price])}
      onPress={() => safePush(href)}
      style={({ pressed }) => [styles.card, active && styles.cardActive, shadow.sh2, pressed && styles.pressed]}
    >
      <PhotoSlot uri={photo} icon={icon} width={48} height={48} rounded={radius.tile} small />
      <View style={styles.cardBody}>
        <Text style={text.mapCardTitle} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={text.rowSub} numberOfLines={1}>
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

/** .kt-area – a faint disc with the count in a white pill and the place's name. Selected: ink ring and pill. */
function Area({
  cluster: c,
  mode,
  zoom,
  state,
  mx,
  my,
  scale,
  cx,
  cy,
  onPress,
}: {
  cluster: Cluster;
  mode: MapMode;
  zoom: number;
  state: 'off' | 'hl' | 'on';
  mx: SharedValue<number>;
  my: SharedValue<number>;
  scale: SharedValue<number>;
  cx: number;
  cy: number;
  onPress: () => void;
}) {
  const n = c.listings.length;
  const size = areaSize(n);
  const at = project(c.lat, c.lon, zoom);
  const follow = useAnimatedStyle(() => ({
    transform: [{ translateX: cx + (at.x - mx.get()) * scale.get() - size / 2 }, { translateY: cy + (at.y - my.get()) * scale.get() - size / 2 }],
  }));
  // «nabo/naboer» for offers, «oppslag» for notices, «oppdrag» otherwise – by the first post, like the design
  const first = c.listings[0];
  const kind = isNotice(first) ? 'notice' : first.type === 'SERVICE_OFFER' ? 'offer' : mode === 'notice' ? 'notice' : 'need';
  const unit = nb.kart.units[kind][n === 1 ? 0 : 1];
  const on = state === 'on';
  return (
    <Animated.View style={[styles.spot, { width: size, height: size }, follow]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={nb.kart.area(c.place, n, unit)}
        onPress={onPress}
        style={[styles.area, { width: size, height: size, borderRadius: size / 2 }, state === 'hl' && styles.areaHl, on && styles.areaOn]}
      >
        <View style={[styles.count, on && styles.countOn, shadow.sh2]}>
          <Text style={[text.mapCount, on && styles.countTextOn]}>{n}</Text>
        </View>
        <Text style={text.mapName} numberOfLines={1}>
          {c.place}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: colors.track, overflow: 'hidden' },
  canvas: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  layer: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  tile: { position: 'absolute', width: TILE + 0.5, height: TILE + 0.5 },
  spot: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  area: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.mapArea,
    borderWidth: 1,
    borderColor: colors.mapAreaRing,
  },
  areaHl: { backgroundColor: colors.mapAreaHl, borderWidth: 1.5, borderColor: colors.mapAreaHlRing },
  areaOn: { backgroundColor: colors.mapAreaOn, borderWidth: 1.5, borderColor: colors.ink },
  count: { minWidth: 30, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  countOn: { backgroundColor: colors.ink },
  countTextOn: { color: colors.white },

  top: { position: 'absolute', left: 0, right: 0, top: 0, zIndex: 20 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  search: { flex: 1, minWidth: 0, height: 52, paddingHorizontal: 16, gap: 12, borderRadius: 26, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center' },
  searchText: { flex: 1, minWidth: 0, gap: 3 },
  searchTitle: { ...text.mapCardTitle, lineHeight: 17 },
  searchSub: { ...text.meta, fontSize: 12.5, lineHeight: 15 },
  modes: { marginTop: 12 },
  modesRow: { paddingTop: 2, paddingBottom: 4, paddingHorizontal: 16 },
  approxRow: { flexDirection: 'row', paddingTop: 8, paddingHorizontal: 16 },
  approx: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: colors.white },
  tipWrap: { position: 'absolute', left: 12, right: 64, zIndex: 40 },

  controls: { position: 'absolute', right: 16, gap: 8, zIndex: 15 },
  dim: { opacity: 0.45 },
  areaWrap: { position: 'absolute', left: 72, right: 72, alignItems: 'center', zIndex: 30 },

  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 20 },
  pills: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  pill: { height: 44, paddingHorizontal: 16, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  pillInk: { backgroundColor: colors.ink },
  pillWhite: { backgroundColor: colors.white },
  cards: { flexDirection: 'row', gap: CARD_GAP, paddingHorizontal: 20, paddingTop: 2, paddingBottom: 6 },
  card: {
    width: CARD_W,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.white,
    // a ring the same width on every card, so the active one doesn't jump
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  cardActive: { borderColor: colors.ink },
  cardBody: { flex: 1, minWidth: 0, gap: 3 },
  message: { marginHorizontal: 20, marginBottom: 6, padding: 14, gap: 12, borderRadius: radius.card, backgroundColor: colors.white, alignItems: 'flex-start' },
  messageText: { color: colors.ink2 },
  pay: { paddingTop: 8, paddingHorizontal: 20 },
  credit: { ...text.small, alignSelf: 'flex-end', marginRight: 12, marginTop: 4, fontSize: 10, lineHeight: 12 },
  pressed: { opacity: 0.88 },

  me: { width: ME_HALO, height: ME_HALO },
  meHalo: { position: 'absolute', width: ME_HALO, height: ME_HALO, borderRadius: ME_HALO / 2, backgroundColor: colors.meHalo },
  meDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.cyan2, borderWidth: 3, borderColor: colors.white },
});

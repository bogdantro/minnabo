/**
 * Design 2027 list pieces (mn27.css): `.th` tile, photo slot, `.li` listing row, `.save` heart,
 * `.qt` quick tile and the two-column `.quick` grid. Screens move to these as they are rebuilt;
 * the older `ListingCard` stays until the last screen that uses it is done.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { colors, fonts, motion, radius, shadow, text } from '@/theme/theme';
import { haptics } from '@/lib/haptics';
import nb from '@/i18n/nb';
import { Icon, type IconName } from './Icon';
import { Image } from './Image';
import { CountBadge } from './Badges';
import { IconButton } from './IconButton';

// ------------------------------------------------------------------
// `.th` – neutral tile with one icon (category, shortcut, row icon)
// ------------------------------------------------------------------

export type TileSize = 40 | 48 | 56 | 64 | 72;
export type TileTone = 'fill' | 'white' | 'ink' | 'lime' | 'need' | 'offer';

/** Corner radius and icon size per tile size (`.th`, `.s40`, `.s56`, `.s64`, Hjem's 72 thumb). */
const TILE: Record<TileSize, { r: number; icon: number }> = {
  40: { r: radius.tileRow, icon: 20 },
  48: { r: radius.tile, icon: 22 },
  56: { r: radius.tile56, icon: 24 },
  64: { r: radius.tile64, icon: 26 },
  72: { r: radius.thumb, icon: 26 },
};

const TILE_TONE: Record<TileTone, { bg: string; fg: string; line?: boolean }> = {
  fill: { bg: colors.fill, fg: colors.ink },
  white: { bg: colors.white, fg: colors.ink, line: true },
  ink: { bg: colors.ink, fg: colors.lime },
  lime: { bg: colors.lime, fg: colors.ink },
  need: { bg: colors.limeT, fg: colors.limeD },
  offer: { bg: colors.blueT, fg: colors.blueD },
};

export type TileProps = {
  icon: IconName;
  size?: TileSize;
  tone?: TileTone;
  round?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** `.th` – decorative, so it is hidden from screen readers; the row around it carries the label. */
export function Tile({ icon, size = 48, tone = 'fill', round = false, style }: TileProps) {
  const t = TILE_TONE[tone];
  const s = TILE[size];
  return (
    <View
      style={[
        styles.tile,
        { width: size, height: size, borderRadius: round ? size / 2 : s.r, backgroundColor: t.bg },
        t.line && styles.tileLine,
        style,
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name={icon} size={s.icon} color={t.fg} />
    </View>
  );
}

// ------------------------------------------------------------------
// Photo slot – a real photo, or the category tile when there is none
// ------------------------------------------------------------------

export type PhotoSlotProps = {
  uri?: string | null;
  /** Shown when there is no photo. */
  icon: IconName;
  width: number | `${number}%`;
  height: number;
  rounded?: number;
  /** Number of photos, shown as a small camera badge on the photo (`.hj-cnt`). */
  count?: number;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** `[data-picture-slot]` – a photo, or a neutral tile with the category icon (never a drawn scene). */
export function PhotoSlot({ uri, icon, width, height, rounded = radius.thumb, count, small = false, style }: PhotoSlotProps) {
  return (
    <View
      style={[styles.slot, { width, height, borderRadius: rounded }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <Icon name={icon} size={small ? 26 : 34} color={colors.ink} />
      )}
      {uri && count ? (
        <View style={[styles.cnt, small && styles.cntSm]}>
          <Icon name="camera" size={small ? 11 : 13} color={colors.white} />
          <Text style={[styles.cntText, small && styles.cntTextSm]}>{count}</Text>
        </View>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------
// `.save` – bare 44 px heart
// ------------------------------------------------------------------

export type HeartButtonProps = {
  saved: boolean;
  onPress: () => void;
  /** Defaults to «Lagre» / «Fjern fra lagrede». */
  label?: string;
  style?: StyleProp<ViewStyle>;
};

/** `.save` – soft outline heart, red and filled when saved; pops once when it becomes saved. */
export function HeartButton({ saved, onPress, label, style }: HeartButtonProps) {
  const scale = useSharedValue(1);
  const prev = useRef(saved);
  useEffect(() => {
    if (saved && !prev.current) scale.value = withSequence(withTiming(1.3, { duration: 140 }), withSpring(1, motion.spring));
    prev.current = saved;
  }, [saved, scale]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? (saved ? nb.a11y.unsave : nb.a11y.save)}
      accessibilityState={{ selected: saved }}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      style={[styles.save, style]}
    >
      <Animated.View style={anim}>
        <Icon name="heart" size={20} color={saved ? colors.danger : colors.ink} filled={saved} />
      </Animated.View>
    </Pressable>
  );
}

// ------------------------------------------------------------------
// `.li` – the main list item of the app
// ------------------------------------------------------------------

export type ListingRowProps = {
  title: string;
  /** Area · time, e.g. «Stampesletta · i morgen 17:00». Never an exact address. */
  meta?: string;
  price?: string;
  /** Tile icon when there is no photo (the category). */
  icon: IconName;
  photoUri?: string | null;
  photoCount?: number;
  /** 72 px thumb (Hjem «Nye i nærheten») instead of the 48 px tile. */
  large?: boolean;
  /** A `.tag` line or pill under the meta. */
  tag?: ReactNode;
  /** Something right of the text instead of the heart (a pill, a time). */
  right?: ReactNode;
  saved?: boolean;
  onToggleSave?: () => void;
  /** The heart's label when the default («Lagre» / «Fjern fra lagrede») isn't specific enough (Lagrede). */
  saveLabel?: string;
  /** Large rows: quiet facts after the price («Haster», a red heart when saved) – Se alle 2027. */
  priceExtra?: ReactNode;
  /** A «…» button at the price line instead of the heart (Se alle 2027); `moreLabel` names it. */
  onMore?: () => void;
  moreLabel?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Read by screen readers for the whole row; defaults to the title. */
  accessibilityLabel?: string;
  /** In a `ListGroup`: the hairline above every row but the first. */
  divider?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** `.li` – thumb or tile, title, meta, price; the heart sits right (Komponenter) or beside the price (large). */
export function ListingRow({
  title,
  meta,
  price,
  icon,
  photoUri,
  photoCount,
  large = false,
  tag,
  right,
  saved,
  onToggleSave,
  saveLabel,
  priceExtra,
  onMore,
  moreLabel,
  onPress,
  onLongPress,
  accessibilityLabel,
  divider = false,
  style,
  testID,
}: ListingRowProps) {
  // The heart is a sibling of the row's button, never inside it: on the web both are <button>s,
  // and a button inside a button is invalid HTML (the browser may even pull them apart).
  // small rows put «…» level with the title (MineOppforinger/Lagrede `.mo-more`), large ones at the price line
  const heart =
    onMore ? (
      <IconButton icon="more" iconSize={20} iconColor={colors.mute} variant="ghost" accessibilityLabel={moreLabel ?? title} onPress={onMore} style={large ? styles.moreLarge : styles.heartSmall} />
    ) : onToggleSave && !right ? (
      <HeartButton saved={!!saved} onPress={onToggleSave} label={saveLabel} style={large ? styles.heartLarge : styles.heartSmall} />
    ) : null;
  return (
    <View style={[styles.liWrap, divider && styles.divider, style]} testID={testID}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({ pressed }) => [styles.li, large && styles.liLarge, !large && heart && styles.liRoomRight, pressed && styles.pressed]}
      >
        {large || photoUri ? (
          <PhotoSlot uri={photoUri} icon={icon} width={large ? 72 : 48} height={large ? 72 : 48} rounded={large ? radius.thumb : radius.tile} count={photoCount} small />
        ) : (
          <Tile icon={icon} />
        )}
        <View style={styles.lb}>
          <Text style={styles.lt} numberOfLines={2}>
            {title}
          </Text>
          {meta ? (
            <Text style={styles.lm} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
          {tag}
          {large ? (
            <View style={styles.lp}>
              <View style={styles.lpLeft}>
                {price ? <Text style={styles.lpText}>{price}</Text> : null}
                {priceExtra}
              </View>
              {right ?? (heart ? <View style={styles.heartSpace} /> : null)}
            </View>
          ) : price ? (
            <Text style={styles.price}>{price}</Text>
          ) : null}
        </View>
        {large ? null : right}
      </Pressable>
      {heart}
    </View>
  );
}

// ------------------------------------------------------------------
// `.xjob` – the final 2027 job row (Hjem, Se alle, Tilstander)
// ------------------------------------------------------------------

/** `.xjob .ph` – 104 px photo tile. */
const JOB_PHOTO = 104;

export type JobRowProps = {
  title: string;
  /** Area · time («Nordre Ål · i morgen»). Never an exact address. */
  meta?: string;
  /** «ca. 400 kr» */
  price?: string;
  /** Category icon on the warm tile when there is no photo. */
  icon: IconName;
  photoUri?: string | null;
  /** Pills under the price (`.xjob .tg`). */
  tags?: ReactNode;
  saved?: boolean;
  onToggleSave?: () => void;
  saveLabel?: string;
  onPress?: () => void;
  /** Hold for more choices (Alle oppdrag: save, share, hide, report). */
  onLongPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
};

/**
 * `.xjob` (final 2027) – 104 px photo (radius 16, warm with the category icon when there is none), title
 * 15.5/600 on up to two lines, mute meta, bold price, optional pills; the heart is a sibling of the row's button.
 */
export function JobRow({ title, meta, price, icon, photoUri, tags, saved, onToggleSave, saveLabel, onPress, onLongPress, accessibilityLabel, testID }: JobRowProps) {
  return (
    <View style={styles.jobWrap} testID={testID}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? [title, meta, price].filter(Boolean).join(', ')}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({ pressed }) => [styles.job, onToggleSave && styles.jobRoom, pressed && styles.pressed]}
      >
        <View style={styles.jobPh}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} />
          ) : (
            <Icon name={icon} size={30} color={colors.photoIcon} />
          )}
        </View>
        <View style={styles.jobTx}>
          <Text style={text.listTitle} numberOfLines={2}>
            {title}
          </Text>
          {meta ? (
            <Text style={[text.listMeta, styles.jobMeta]} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
          {price ? <Text style={styles.jobPrice}>{price}</Text> : null}
          {tags ? <View style={styles.jobTags}>{tags}</View> : null}
        </View>
      </Pressable>
      {onToggleSave ? <HeartButton saved={!!saved} onPress={onToggleSave} label={saveLabel} style={styles.jobHeart} /> : null}
    </View>
  );
}

// ------------------------------------------------------------------
// `.qt` / `.quick` – shortcut tiles, two per row
// ------------------------------------------------------------------

export type QuickTileProps = {
  icon: IconName;
  label: string;
  sub?: string;
  /** Red count in the corner (`.qt .badge`). */
  count?: number;
  onPress: () => void;
  testID?: string;
};

/** `.qt` – white tile with a 40 px `.th`, label and a short status line. */
export function QuickTile({ icon, label, sub, count, onPress, testID }: QuickTileProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      onPress={onPress}
      style={({ pressed }) => [styles.qt, shadow.ringCard, pressed && styles.pressed]}
    >
      <Tile icon={icon} size={40} />
      <View style={styles.qtText}>
        <Text style={styles.qtLabel} numberOfLines={1}>
          {label}
        </Text>
        {sub ? (
          <Text style={styles.qtSub} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      {count ? <CountBadge count={count} style={styles.qtBadge} /> : null}
    </Pressable>
  );
}

/** `.quick` – two columns of `QuickTile`, gap 10 (no CSS grid in RN: rows of two). */
export function QuickGrid({ children, style }: { children: ReactNode[]; style?: StyleProp<ViewStyle> }) {
  const items = children.filter(Boolean);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return (
    <View style={[styles.quick, style]}>
      {rows.map((row, i) => (
        <View key={i} style={styles.quickRow}>
          {row.map((c, j) => (
            <View key={j} style={styles.quickCell}>
              {c}
            </View>
          ))}
          {row.length === 1 ? <View style={styles.quickCell} /> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  jobWrap: { position: 'relative' },
  job: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 14, paddingHorizontal: 20 },
  jobRoom: { paddingRight: 52 },
  jobPh: {
    width: JOB_PHOTO,
    height: JOB_PHOTO,
    borderRadius: radius.thumb,
    backgroundColor: colors.warm,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  jobTx: { flex: 1, minWidth: 0, paddingTop: 2 },
  jobMeta: { marginTop: 4 },
  jobPrice: { fontFamily: fonts.bodyBold, fontSize: 14.5, lineHeight: 17.4, color: colors.ink, marginTop: 6 },
  jobTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  jobHeart: { position: 'absolute', top: 10, right: 8 },
  tile: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  tileLine: { borderWidth: 1, borderColor: colors.line },
  slot: { backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 },
  cnt: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    minHeight: 24,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: colors.photoCount,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  cntSm: { right: 5, bottom: 5, minHeight: 20, paddingHorizontal: 6, borderRadius: 10, gap: 3 },
  cntText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.white },
  cntTextSm: { fontSize: 11 },
  save: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  // `.li .save{margin:-10px -10px -10px 0}` – a full 44 px target without making the row taller
  // the heart's 44 px box sits over the row's padding, level with the price line (large) or the title (small)
  heartLarge: { position: 'absolute', right: 6, bottom: 4 },
  heartSmall: { position: 'absolute', right: 6, top: 6 },
  heartSpace: { width: 34, height: 24 },
  moreLarge: { position: 'absolute', right: 6, bottom: 4 },
  lpLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1, minWidth: 0 },
  liWrap: { backgroundColor: colors.white },
  li: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 16 },
  liRoomRight: { paddingRight: 64 },
  liLarge: { alignItems: 'center', paddingVertical: 14 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line2 },
  pressed: { backgroundColor: colors.pressTint },
  lb: { flex: 1, minWidth: 0, gap: 4 },
  lt: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20.8, letterSpacing: -0.16, color: colors.ink },
  lm: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18.9, color: colors.mute },
  price: { ...text.tSmall, fontFamily: fonts.bodySemi, marginTop: 2 },
  lp: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 3, minHeight: 24 },
  lpText: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 18.9, color: colors.ink },
  qt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.quick,
    backgroundColor: colors.white,
  },
  qtText: { flex: 1, minWidth: 0 },
  qtLabel: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink },
  qtSub: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15.6, color: colors.mute, marginTop: 3 },
  qtBadge: { position: 'absolute', top: 10, right: 10 },
  quick: { gap: 10 },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickCell: { flex: 1, minWidth: 0 },
});

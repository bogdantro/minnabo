import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Listing, PublicProfile } from '@/domain/types';
import { categoryArtId } from '@/domain/categories';
import { heroTransition, useHeroFlight } from '@/lib/heroTransition';
import { ImageViewer } from '@/components/ImageViewer';
import { listingPlace } from '@/components/OppdragCard';
import nb from '@/i18n/nb';
import { colors, radius, safeTopExtra, screenPadding, shadow, text } from '@/theme/theme';
import { useListingViewCount } from '@/api/queries';
import { AreaMap } from '@/components/AreaMap';
import { Avatar, Button, Card, Icon, IconButton, ListGroup, ListRow, Pill, PhotoSlot, Sheet, StatusTag, Tile, type IconName, type StatusTagTone } from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

/**
 * Shared pieces of the two 2027 detail pages, Oppdragsdetaljer and TjenesteDetaljer
 * (design/2027/screens/Oppdragsdetaljer.dc.html, TjenesteDetaljer.dc.html): the bar that scrolls with the page,
 * the photo grid, the typographic title, the fact tiles, «Les mer», the checklist and the small sheets.
 */

const t = nb.oppf.detail;

// `.od-gal`: one big photo (two rows) and two small ones, 115 px rows with a 6 px gap
const GAL_ROW = 115;
const GAL_GAP = 6;
const GAL_H = GAL_ROW * 2 + GAL_GAP;
const GAL_RADIUS = radius.photo;
// `.map` on the detail pages
const AREA_H = 150;

// ------------------------------------------------------------------
// The bar: back left; share, heart and «…» right. It scrolls with the page.
// ------------------------------------------------------------------

export function DetailNav({
  onBack,
  shareLabel,
  onShare,
  save,
  onMore,
}: {
  onBack: () => void;
  shareLabel: string;
  onShare: () => void;
  /** Left out on your own post: you can't save what you posted. */
  save?: { saved: boolean; label: string; onPress: () => void };
  onMore: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.nav, { paddingTop: insets.top + safeTopExtra }]}>
      <IconButton icon="back" variant="ghost" accessibilityLabel={nb.a11y.back} onPress={onBack} />
      <View style={styles.flex} />
      <IconButton icon="share" variant="ghost" accessibilityLabel={shareLabel} onPress={onShare} />
      {save ? (
        <IconButton
          icon="heart"
          variant="ghost"
          iconFilled={save.saved}
          iconColor={save.saved ? colors.red : colors.ink}
          accessibilityLabel={save.label}
          onPress={save.onPress}
          testID="detail-save"
        />
      ) : null}
      <IconButton icon="more" variant="ghost" accessibilityLabel={t.more} onPress={onMore} />
    </View>
  );
}

/** Solid behind the status bar: the page scrolled under the clock and icons on Android (2026-11-18). */
export function StatusStrip() {
  const insets = useSafeAreaInsets();
  return <View style={[styles.strip, { height: insets.top }]} testID="status-bar-strip" pointerEvents="none" />;
}

// ------------------------------------------------------------------
// Photos: a grid of up to three, «1/3» on the big one, tap for full size
// ------------------------------------------------------------------

export function DetailGallery({ listing, label }: { listing: Listing; label: string }) {
  const [viewer, setViewer] = useState<number | null>(null);
  const imgs = listing.images;
  const n = imgs.length;
  const cat = categoryArtId(listing.category.slug);
  // the photo flying in from the tapped card (HeroOverlay): tell it where to land, hide ours till then
  const frame = useRef<View>(null);
  const flight = useHeroFlight();
  const incoming = !!flight && flight.id === listing.id;
  const reportLanding = () => {
    if (!n || !heroTransition.pendingFor(listing.id)) return;
    frame.current?.measureInWindow?.((x, y, width, height) => {
      if (width > 0) heroTransition.land(listing.id, { x, y, width, height, radius: GAL_RADIUS });
    });
  };
  // the card's measurement can finish after our first layout: land as soon as the flight exists
  const waiting = incoming && !flight?.to;
  useEffect(() => {
    if (waiting) reportLanding();
    // reportLanding only reads refs and the store
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  if (!n) return null;
  const side = imgs.slice(1, 3);
  const open = (k: number) => setViewer(k);
  return (
    <View style={styles.gal} accessibilityLabel={label} accessibilityRole="none">
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={nb.detail.openImage(1, n)}
        onPress={() => open(0)}
        style={styles.galMain}
      >
        <View ref={frame} collapsable={false} onLayout={reportLanding} style={incoming ? styles.hidden : undefined}>
          <PhotoSlot uri={imgs[0].url} icon={cat} width="100%" height={GAL_H} rounded={GAL_RADIUS} />
        </View>
        {n > 1 ? (
          <View style={styles.cnt} pointerEvents="none">
            <Icon name="camera" size={14} color={colors.white} />
            <Text style={styles.cntText}>{`1/${n}`}</Text>
          </View>
        ) : null}
      </Pressable>
      {side.length ? (
        <View style={styles.galSide}>
          {side.map((img, k) => (
            <Pressable
              key={img.id}
              accessibilityRole="imagebutton"
              accessibilityLabel={nb.detail.openImage(k + 2, n)}
              onPress={() => open(k + 1)}
              style={styles.flex}
            >
              <PhotoSlot uri={img.url} icon={cat} width="100%" height={side.length === 1 ? GAL_H : GAL_ROW} rounded={radius.tile} />
            </Pressable>
          ))}
        </View>
      ) : null}
      <ImageViewer
        images={viewer === null ? [] : imgs.map((img) => img.url)}
        index={viewer ?? 0}
        caption={listing.title}
        subtitle={listingPlace(listing)}
        onClose={() => setViewer(null)}
      />
    </View>
  );
}

// ------------------------------------------------------------------
// Title: big Bricolage heading, a quiet dot tag and «Flytting · for 3 timer siden»
// ------------------------------------------------------------------

export function DetailTitle({ title, tag, meta, photos, children }: { title: string; tag: { label: string; tone: StatusTagTone }; meta: string; photos: boolean; children?: ReactNode }) {
  return (
    <View style={[styles.px, photos ? styles.headPhotos : styles.headPlain]}>
      <Text style={text.h1} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.meta}>
        <StatusTag label={tag.label} tone={tag.tone} />
        <Text style={styles.metaText}>{meta}</Text>
        {children}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------
// `.facts` – two white tiles per row: icon + label, value, optional quiet line
// ------------------------------------------------------------------

export type Fact = { icon: IconName; label: string; value: string; sub?: string };

export function Facts({ items, style }: { items: Fact[]; style?: StyleProp<ViewStyle> }) {
  if (!items.length) return null;
  return (
    <View style={[styles.facts, style]}>
      {items.map((f) => (
        <View key={f.label} style={[styles.fact, shadow.card]} accessible accessibilityLabel={`${f.label}: ${f.value}${f.sub ? `, ${f.sub}` : ''}`}>
          <View style={styles.factLabel}>
            <Icon name={f.icon} size={17} color={colors.mute} />
            <Text style={styles.factLabelText}>{f.label}</Text>
          </View>
          <Text style={styles.factValue}>{f.value}</Text>
          {f.sub ? <Text style={styles.factSub}>{f.sub}</Text> : null}
        </View>
      ))}
    </View>
  );
}

// ------------------------------------------------------------------
// Section heading (`.sec h2`) and long text that folds to a few lines
// ------------------------------------------------------------------

export function SecTitle({ title, action, onAction, style }: { title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.sec, style]}>
      <Text style={text.sectionTitle} {...HEADING_2}>
        {title}
      </Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.secLink}>
          <Text style={text.more}>{action}</Text>
          <Icon name="right" size={16} color={colors.mute} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** `.od-desc.cut` + «Les mer»: the link only shows when the text is longer than `lines`. */
export function FoldText({ children, lines = 3, testID }: { children: string; lines?: number; testID?: string }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  return (
    <View>
      <Text
        style={styles.desc}
        numberOfLines={open ? undefined : lines}
        // measured once at full length (the first layout is uncut on web); a long text gets the link
        onTextLayout={(e) => {
          if (e.nativeEvent.lines.length > lines) setLong(true);
        }}
        testID={testID}
      >
        {children}
      </Text>
      {long || children.length > lines * 60 ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={styles.tlink}>
          <Text style={text.link}>{open ? t.readLess : t.readMore}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------
// `.od-ck` – checklist in a white group, three shown, «Se alle N punkter» for the rest
// ------------------------------------------------------------------

export function CheckList({ items, allLabel, style }: { items: string[]; allLabel: (n: number) => string; style?: StyleProp<ViewStyle> }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  const shown = open ? items : items.slice(0, 3);
  return (
    <ListGroup style={[shadow.card, style]}>
      {shown.map((it, i) => (
        <View key={`${it}-${i}`} style={styles.ck}>
          <View style={styles.ci}>
            <Icon name="check" size={12} color={colors.ink} />
          </View>
          <Text style={styles.ckText}>{it}</Text>
        </View>
      ))}
      {items.length > 3 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={({ pressed }) => [styles.ck, styles.ckAll, pressed && styles.pressed]}
        >
          <Text style={styles.ckAllText}>{open ? t.fewer : allLabel(items.length)}</Text>
          <Icon name={open ? 'up' : 'down'} size={18} color={colors.mute} />
        </Pressable>
      ) : null}
    </ListGroup>
  );
}

// ------------------------------------------------------------------
// Owner card (`.card` with the eye tile): «14 har sett det» + «Rediger»
// ------------------------------------------------------------------

export function OwnerCard({ listingId, sub, editLabel, onEdit }: { listingId: string; sub: string; editLabel: string; onEdit?: () => void }) {
  const views = useListingViewCount(listingId, true).data ?? 0;
  return (
    <Card pad style={styles.ownerCard}>
      <Tile icon="eye" size={40} />
      <View style={styles.flex}>
        <Text style={text.title}>{nb.oppf.task.ownerSeen(views)}</Text>
        <Text style={styles.metaText}>{sub}</Text>
      </View>
      {onEdit ? <Button label={editLabel} variant="white" size="sm" onPress={onEdit} block={false} /> : null}
    </Card>
  );
}

// ------------------------------------------------------------------
// Poster / helper row: the row opens the profile; the message button sits beside it, never inside
// ------------------------------------------------------------------

export function PersonRow({
  person,
  lines,
  onOpen,
  msg,
}: {
  person: PublicProfile;
  /** Quiet lines under the name, e.g. «★ 4,9 · 27 vurderinger». */
  lines: string[];
  onOpen: () => void;
  msg?: { label: string; onPress: () => void };
}) {
  return (
    <ListGroup style={shadow.card}>
      <View style={styles.person}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t.seeProfileOf(person.displayName)}
          onPress={onOpen}
          style={({ pressed }) => [styles.personMain, pressed && styles.dim]}
        >
          <Avatar initials={person.initials} uri={person.avatarUrl} seed={person.id} size={48} verified />
          <View style={styles.flex}>
            <Text style={text.rowTitle} numberOfLines={1}>
              {person.displayName}
            </Text>
            {lines.map((l) => (
              <Text key={l} style={styles.metaText} numberOfLines={1}>
                {l}
              </Text>
            ))}
            {person.youthAge != null ? <Pill label={nb.youth.marker(person.youthAge)} tone="dark" icon="shield" size="sm" style={styles.youth} /> : null}
          </View>
          {msg ? null : <Icon name="right" size={20} color={colors.mute} />}
        </Pressable>
        {msg ? <IconButton icon="msg" variant="fill" accessibilityLabel={msg.label} onPress={msg.onPress} /> : null}
      </View>
    </ListGroup>
  );
}

/** «★ 4,9 · 27 vurderinger», or «Ny på MinNabo» before the first one. */
export function ratingLine(p: PublicProfile): string {
  if (!p.rating?.count) return t.newMember;
  return `★ ${t.rating(p.rating.average.toLocaleString('nb-NO', { maximumFractionDigits: 1, minimumFractionDigits: 1 }), p.rating.count)}`;
}

// ------------------------------------------------------------------
// Område: the approximate area on a small map, the place as a white pill, never a pin
// ------------------------------------------------------------------

export function AreaBlock({ municipality, place }: { municipality: string; place: string }) {
  return (
    <View style={styles.px}>
      <View style={styles.map} accessible accessibilityRole="image" accessibilityLabel={t.areaLabel(place)}>
        <AreaMap municipality={municipality} height={AREA_H}>
          <View style={[styles.areaPill, shadow.card]}>
            <Text style={styles.areaPillText}>{place}</Text>
          </View>
        </AreaMap>
      </View>
      <View style={styles.cap}>
        <Icon name="lock" size={14} color={colors.mute} />
        <Text style={styles.metaText}>{t.areaCaption}</Text>
      </View>
    </View>
  );
}

// ------------------------------------------------------------------
// Sheets: «Trygt for begge» and the «…» menu
// ------------------------------------------------------------------

export function SafetySheet({ visible, onClose, tips, onMore }: { visible: boolean; onClose: () => void; tips: { icon: IconName; text: string }[]; onMore: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={t.safeTitle} testID="safety-sheet">
      {tips.map((tip, i) => (
        <View key={tip.text} style={[styles.tip, i > 0 && styles.tipLine]}>
          <Tile icon={tip.icon} size={40} />
          <Text style={styles.tipText}>{tip.text}</Text>
        </View>
      ))}
      <Button label={t.safeMore} variant="fill" onPress={onMore} style={styles.mt12} />
    </Sheet>
  );
}

export type MenuRow = { icon: IconName; title: string; subtitle?: string; onPress: () => void; danger?: boolean; chevron?: boolean };

/** `.sheet` with a bordered group of rows and a ghost «Avbryt» under it. */
export function MenuSheet({ visible, onClose, rows, testID }: { visible: boolean; onClose: () => void; rows: MenuRow[]; testID?: string }) {
  return (
    <Sheet visible={visible} onClose={onClose} hideClose testID={testID}>
      <ListGroup style={styles.menuGroup}>
        {rows.map((r) => (
          <ListRow
            key={r.title}
            icon={r.icon}
            title={r.title}
            subtitle={r.subtitle}
            danger={r.danger}
            chevron={r.chevron ?? false}
            onPress={() => {
              onClose();
              r.onPress();
            }}
          />
        ))}
      </ListGroup>
      <Button label={t.cancel} variant="ghost" onPress={onClose} style={styles.mt8} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  pressed: { backgroundColor: colors.fill },
  hidden: { opacity: 0 },
  nav: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 6 },
  strip: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },

  gal: { flexDirection: 'row', gap: GAL_GAP, paddingHorizontal: screenPadding, marginTop: 4 },
  galMain: { flex: 2, minWidth: 0 },
  galSide: { flex: 1, minWidth: 0, gap: GAL_GAP },
  cnt: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    minHeight: 26,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.photoCount,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cntText: { ...text.pill, color: colors.white },

  headPhotos: { paddingTop: 22 },
  headPlain: { paddingTop: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  metaText: { ...text.tSmall, color: colors.mute },

  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: screenPadding },
  // two per row: (100% - 10 px gap) / 2
  fact: { flexBasis: '47%', flexGrow: 1, backgroundColor: colors.card, borderRadius: radius.fact, paddingVertical: 14, paddingHorizontal: 16, gap: 6 },
  factLabel: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  factLabelText: { ...text.hint, color: colors.mute },
  factValue: { fontFamily: text.title.fontFamily, fontSize: 15, lineHeight: 19, color: colors.ink },
  factSub: { ...text.hint, color: colors.mute },

  sec: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingHorizontal: screenPadding, marginBottom: 12 },
  secLink: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44, marginVertical: -14 },
  desc: { ...text.body, color: colors.ink2 },
  tlink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 2 },

  ck: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 13, paddingHorizontal: 16 },
  ci: { width: 22, height: 22, borderRadius: radius.pill, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  ckText: { ...text.bodySemi, fontFamily: text.body.fontFamily, lineHeight: 21, flex: 1 },
  ckAll: { alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  ckAllText: { ...text.bodySemi },

  tip: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  tipLine: { borderTopWidth: 1, borderTopColor: colors.line2 },
  tipText: { ...text.bodySemi, fontFamily: text.body.fontFamily, lineHeight: 22, flex: 1 },
  menuGroup: { borderWidth: 1, borderColor: colors.line },
  dim: { opacity: 0.7 },
  ownerCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 14 },
  personMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingLeft: 16, paddingRight: 4, minHeight: 76 },
  youth: { alignSelf: 'flex-start', marginTop: 4 },
  map: { borderRadius: radius.photo, overflow: 'hidden' },
  areaPill: { position: 'absolute', alignSelf: 'center', top: AREA_H / 2 - 15, minHeight: 30, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.white, justifyContent: 'center' },
  areaPillText: { ...text.pill, color: colors.ink },
  cap: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
});

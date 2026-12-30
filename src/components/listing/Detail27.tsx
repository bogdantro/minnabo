import { useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicProfile } from '@/domain/types';
import { Image } from '@/components/ui/Image';
import { HEADING_2 } from '@/lib/a11yLevel';
import { useSubmitReport } from '@/api/queries';
import nb from '@/i18n/nb';
import { toast } from '@/lib/toast';
import { colors, hitSlopFor, radius, screenPadding, shadow, sizes, text } from '@/theme/theme';
import { Avatar, Button, ErrorText, Icon, IconButton, Input, OptionRow, Pill, Sheet, type IconName, type PillTone } from '@/components/ui';

/**
 * Building blocks of the final 2027 listing detail pages (design/final-2027/source/Ny-Oppdrag.html `.od-*` and
 * Ny-TjenesteDetaljer.html `.xd-*`): the full-width photo carousel with its round buttons, the white body that
 * overlaps it, the bar that appears when the photo has scrolled away, fact rows, sections, the drawn area map,
 * «Trygt for begge», the fixed bottom bar and the small sheets both pages share.
 */

const x = nb.xo;
const LINK_HIT = hitSlopFor(sizes.minTouch, 24);
// `.od-gal` 300 (oppdrag) / `.xd-gal` 290 (Tilbyr hjelp); without photos the warm block is 200
export const HERO_H = 300;
export const HERO_H_OFFER = 290;
const HERO_NONE_H = 200;
// the white body slides 22 pt up over the photo
const BODY_OVERLAP = 22;
// `.od-map` and `.od-bigmap`
const MAP_H = 170;
const BIG_MAP_H = 340;
const ZONE = 120;
const BIG_ZONE = 200;
const PIN = 44;
// `.od-bar`: 96 high in the design incl. 18 pt home indicator padding
export const BAR_H = 96;

// ------------------------------------------------------------------
// Photo carousel (`.od-gal`): swipe between photos, tap to open them big, «1 / 3» in the corner.
// The round buttons sit on top. Without photos: a warm block with «Ingen bilder».
// ------------------------------------------------------------------

export type HeroNav = {
  onBack: () => void;
  shareLabel: string;
  onShare: () => void;
  /** Left out on your own listing: nobody saves what they posted. */
  save?: { saved: boolean; label: string; onPress: () => void };
  onMore: () => void;
};

export function DetailHero({
  images,
  icon,
  height = HERO_H,
  nav,
  onOpen,
}: {
  images: string[];
  /** the category glyph, shown when there are no photos */
  icon: IconName;
  height?: number;
  nav: HeroNav;
  onOpen: (index: number) => void;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [slide, setSlide] = useState(0);
  const n = images.length;
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
    if (i !== slide) setSlide(i);
  };
  const none = n === 0;
  const btn = none ? 'default' : 'flat';
  return (
    <View style={[styles.hero, { height: none ? HERO_NONE_H + insets.top / 2 : height }, none && styles.heroNone]}>
      {none ? (
        <View style={[styles.ph0, { paddingTop: insets.top }]} accessible accessibilityLabel={x.noPhotos}>
          <Icon name={icon} size={44} color={colors.odNoPhotoIcon} />
          <Text style={text.odNoPhoto}>{x.noPhotos}</Text>
        </View>
      ) : (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={32}
          style={StyleSheet.absoluteFill}
        >
          {images.map((uri, i) => (
            <Pressable
              key={`${i}-${uri}`}
              accessibilityRole="imagebutton"
              accessibilityLabel={x.openPhoto(i + 1, n)}
              onPress={() => onOpen(i)}
              style={{ width, height }}
            >
              <Image source={{ uri }} style={{ width, height }} resizeMode="cover" accessibilityIgnoresInvertColors />
            </Pressable>
          ))}
        </ScrollView>
      )}
      <View style={[styles.nav, { top: insets.top + 6 }]} pointerEvents="box-none">
        <IconButton icon="back" variant={btn} style={!none && styles.navBtn} accessibilityLabel={x.back} onPress={nav.onBack} />
        <View style={styles.navG}>
          <IconButton icon="share" variant={btn} style={!none && styles.navBtn} accessibilityLabel={nav.shareLabel} onPress={nav.onShare} />
          {nav.save ? (
            <IconButton
              icon="heart"
              variant={btn}
              style={!none && styles.navBtn}
              iconFilled={nav.save.saved}
              iconColor={nav.save.saved ? colors.danger : colors.ink}
              accessibilityLabel={nav.save.label}
              onPress={nav.save.onPress}
              testID="detail-save"
            />
          ) : null}
          <IconButton icon="more" variant={btn} style={!none && styles.navBtn} accessibilityLabel={x.menu} onPress={nav.onMore} />
        </View>
      </View>
      {n > 1 ? (
        <View style={styles.cnt} pointerEvents="none">
          <Text style={text.odCount} maxFontSizeMultiplier={1.2}>
            {x.photoCount(slide + 1, n)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** `.od-top` – the white bar that takes over once the photo has scrolled away. */
export function CollapsedTop({ title, nav }: { title: string; nav: HeroNav }) {
  const insets = useSafeAreaInsets();
  return (
    <Animated.View entering={FadeIn.duration(180)} style={[styles.top, { paddingTop: insets.top + 4 }]} testID="detail-top">
      <IconButton icon="back" variant="flat" accessibilityLabel={x.back} onPress={nav.onBack} />
      <Text style={[text.odTopTitle, styles.flex]} numberOfLines={1}>
        {title}
      </Text>
      <IconButton icon="share" variant="flat" accessibilityLabel={nav.shareLabel} onPress={nav.onShare} />
      {nav.save ? (
        <IconButton
          icon="heart"
          variant="flat"
          iconFilled={nav.save.saved}
          iconColor={nav.save.saved ? colors.danger : colors.ink}
          accessibilityLabel={nav.save.label}
          onPress={nav.save.onPress}
        />
      ) : null}
    </Animated.View>
  );
}

/** How far down the page the photo is gone (the design: 240 with photos, 140 without). */
export const collapseAt = (hasPhotos: boolean) => (hasPhotos ? 240 : 140);

// ------------------------------------------------------------------
// Body, title and the line under it
// ------------------------------------------------------------------

export function DetailBody({ children }: { children: ReactNode }) {
  return <View style={styles.body}>{children}</View>;
}

/** The screen's one header: the listing title. */
export function DetailTitle({ title }: { title: string }) {
  return (
    <Text style={text.odTitle} accessibilityRole="header">
      {title}
    </Text>
  );
}

export function DetailSub({ pills, line }: { pills: { label: string; icon: IconName; tone: PillTone }[]; line: string }) {
  return (
    <View style={styles.sub}>
      {pills.map((p) => (
        <Pill key={p.label} label={p.label} icon={p.icon} tone={p.tone} />
      ))}
      <Text style={text.odSub}>{line}</Text>
    </View>
  );
}

// ------------------------------------------------------------------
// `.od-state` – one banner for the viewer's situation
// ------------------------------------------------------------------

export type BannerTone = 'mine' | 'sent' | 'taken' | 'youth' | 'pause' | 'free';
const BANNER: Record<BannerTone, { bg: string; fg: string; ring?: string }> = {
  mine: { bg: colors.warm, fg: colors.ink, ring: colors.sand },
  sent: { bg: colors.okTint, fg: colors.odSentText },
  taken: { bg: colors.line2, fg: colors.ink2 },
  youth: { bg: colors.blueT, fg: colors.blueD },
  pause: { bg: colors.warnTint, fg: colors.odPauseText },
  free: { bg: colors.limeTint, fg: colors.odFreeText },
};

export function StateBanner({ tone, icon, title, body, children, testID }: { tone: BannerTone; icon: IconName; title: string; body: string; children?: ReactNode; testID?: string }) {
  const c = BANNER[tone];
  return (
    <View style={[styles.state, { backgroundColor: c.bg }, c.ring ? { borderWidth: 1, borderColor: c.ring } : null]} testID={testID}>
      <View style={styles.stateIcon}>
        <Icon name={icon} size={20} color={c.fg} />
      </View>
      <View style={styles.flex}>
        <Text style={[text.odStateB, { color: c.fg }]}>{title}</Text>
        <Text style={[text.odStateBody, { color: c.fg }]}>{body}</Text>
        {children}
      </View>
    </View>
  );
}

/** `.od-state .acts` – the small buttons inside a banner. */
export function BannerActions({ children }: { children: ReactNode }) {
  return <View style={styles.acts}>{children}</View>;
}

// ------------------------------------------------------------------
// `.od-host` – the poster / helper, the whole row opens the profile
// ------------------------------------------------------------------

export function HostRow({ person, rating, jobs, onPress, line = true }: { person: PublicProfile; rating?: string; jobs?: number; onPress: () => void; line?: boolean }) {
  const r = person.rating;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={x.seeProfileOf(person.displayName)}
      onPress={onPress}
      style={({ pressed }) => [styles.host, line && styles.lineB, pressed && styles.dim]}
      testID="detail-host"
    >
      <Avatar initials={person.initials} uri={person.avatarUrl} seed={person.id} size={56} />
      <View style={styles.flex}>
        <Text style={text.odHostName} numberOfLines={1}>
          {person.displayName}
        </Text>
        <View style={styles.hostLine}>
          <Icon name="verified" size={14} color={colors.ok} />
          <Text style={text.odHostSmall}>{x.vipps}</Text>
        </View>
        {rating !== undefined ? (
          r?.count ? (
            <View style={styles.hostLine}>
              <Icon name="star" size={14} color={colors.ink} filled />
              <Text style={[text.odHostSmall, styles.ink2]}>{x.hostRating(rating, r.count, jobs ?? 0)}</Text>
            </View>
          ) : (
            <Pill label={x.hostNew} tone="sand" style={styles.hostPill} />
          )
        ) : null}
        {person.youthAge != null ? <Pill label={nb.youth.marker(person.youthAge)} tone="ink" icon="shield" style={styles.hostPill} /> : null}
      </View>
      <Icon name="right" size={18} color={colors.mute} />
    </Pressable>
  );
}

/** «4,9» from a profile's rating, or undefined before the first review. */
export const ratingValue = (p: PublicProfile) =>
  p.rating?.count ? p.rating.average.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '';

// ------------------------------------------------------------------
// `.od-facts` – icon, bold line, quiet line
// ------------------------------------------------------------------

export type FactRow = { icon: IconName; title: string; sub?: string };

export function FactRows({ items, line = true, style }: { items: FactRow[]; line?: boolean; style?: StyleProp<ViewStyle> }) {
  if (!items.length) return null;
  return (
    <View style={[styles.facts, line && styles.lineB, style]}>
      {items.map((f) => (
        <View key={f.title} style={styles.fact} accessible accessibilityLabel={f.sub ? `${f.title}, ${f.sub}` : f.title}>
          <Icon name={f.icon} size={24} color={colors.ink} />
          <View style={styles.flex}>
            <Text style={text.odFactB}>{f.title}</Text>
            {f.sub ? <Text style={[text.odFactSmall, styles.mt3]}>{f.sub}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

// ------------------------------------------------------------------
// `.od-sec` – a section with a Bricolage level-2 heading (the title is the screen's level-1 header)
// ------------------------------------------------------------------

export function DetailSection({
  title,
  action,
  children,
  line = true,
  style,
  testID,
}: {
  title?: string;
  action?: { label: string; onPress: () => void; testID?: string };
  children: ReactNode;
  line?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View style={[styles.sec, line && styles.lineB, style]} testID={testID}>
      {title ? (
        <View style={styles.secHead}>
          <Text style={[text.sectionTitle, styles.flex]} {...HEADING_2}>
            {title}
          </Text>
          {action ? <PlainLink label={action.label} onPress={action.onPress} small testID={action.testID} /> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** `.lnk` – underlined 600 link, optional chevron. Never nested in another pressable. */
export function PlainLink({
  label,
  onPress,
  chevron = false,
  small = false,
  color,
  icon,
  style,
  testID,
}: {
  label: string;
  onPress: () => void;
  chevron?: boolean;
  small?: boolean;
  color?: string;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <Pressable accessibilityRole="link" hitSlop={LINK_HIT} onPress={onPress} style={({ pressed }) => [styles.link, pressed && styles.dim, style]} testID={testID}>
      {icon ? <Icon name={icon} size={16} color={color ?? colors.ink} /> : null}
      <Text style={[text.odLink, small && styles.linkSmall, color ? { color } : null]} numberOfLines={1}>
        {label}
      </Text>
      {chevron ? <Icon name="right" size={16} color={color ?? colors.ink} /> : null}
    </Pressable>
  );
}

/** A paragraph that folds after three lines, with «Les mer ›». */
/** `chevron`: «Les mer ›» on Oppdrag; Tjenestedetaljer's link has no arrow. */
export function FoldPara({ children, testID, chevron = true }: { children: string; testID?: string; chevron?: boolean }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const LINES = 3;
  return (
    <View>
      <Text
        style={text.odPara}
        numberOfLines={open ? undefined : LINES}
        onTextLayout={(e) => {
          if (e.nativeEvent.lines.length > LINES) setLong(true);
        }}
        testID={testID}
      >
        {children}
      </Text>
      {long || children.length > LINES * 55 ? (
        <PlainLink label={open ? x.readLess : x.readMore} onPress={() => setOpen(!open)} chevron={chevron} style={styles.mt10} />
      ) : null}
    </View>
  );
}

/** `.od-todo` – green ticks; three shown, «Vis alle N» for the rest. */
export function TickList({ items, allLabel, lessLabel }: { items: string[]; allLabel: (n: number) => string; lessLabel: string }) {
  const [open, setOpen] = useState(false);
  const shown = open ? items : items.slice(0, 3);
  return (
    <View>
      <View style={styles.todo}>
        {shown.map((t, i) => (
          <View key={`${t}-${i}`} style={styles.todoRow}>
            <Icon name="check" size={20} color={colors.ok} />
            <Text style={[text.odTodo, styles.flex]}>{t}</Text>
          </View>
        ))}
      </View>
      {items.length > 3 ? <PlainLink label={open ? lessLabel : allLabel(items.length)} onPress={() => setOpen(!open)} style={styles.mt10} /> : null}
    </View>
  );
}

// ------------------------------------------------------------------
// The drawn approximate area: never an address or a precise pin (product rule 6)
// ------------------------------------------------------------------

function Roads({ big }: { big?: boolean }) {
  return big ? (
    <>
      <View style={[styles.rd, { left: 0, right: 0, top: 120, height: 12 }]} />
      <View style={[styles.rd, { left: 0, right: 0, top: 250, height: 8 }]} />
      <View style={[styles.rd, { top: 0, bottom: 0, left: 96, width: 10 }]} />
      <View style={[styles.rd, { top: 0, bottom: 0, left: 270, width: 8, transform: [{ rotate: '12deg' }] }]} />
    </>
  ) : (
    <>
      <View style={[styles.rd, { left: 0, right: 0, top: 70, height: 10 }]} />
      <View style={[styles.rd, { top: 0, bottom: 0, left: 120, width: 9 }]} />
      <View style={[styles.rd, { top: 0, bottom: 0, left: 260, width: 7, transform: [{ rotate: '14deg' }] }]} />
    </>
  );
}

export function AreaCard({ place, placeShort, sub, onOpen }: { place: string; placeShort: string; sub: string; onOpen: () => void }) {
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={x.task.mapA11y(placeShort)} onPress={onOpen} style={({ pressed }) => [styles.map, pressed && styles.dim]} testID="area-map">
        <Roads />
        <View style={[styles.zone, styles.zoneSmall]} />
        <View style={styles.pin}>
          <Icon name="home" size={20} color={colors.lime} />
        </View>
        <View style={[styles.mapPill, shadow.card]}>
          <Icon name="map" size={14} color={colors.ink} />
          <Text style={text.pill}>{x.task.mapBig}</Text>
        </View>
      </Pressable>
      <Text style={[text.odPara, styles.mt12]}>
        <Text style={styles.placeB}>{place}</Text>
        {`\n${sub}`}
      </Text>
    </View>
  );
}

export function MapSheet({ visible, onClose, place, placeShort }: { visible: boolean; onClose: () => void; place: string; placeShort: string }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={place} testID="map-sheet">
      <View style={styles.bigMap} accessible accessibilityRole="image" accessibilityLabel={x.task.mapA11y(placeShort)}>
        <Roads big />
        <View style={[styles.zone, styles.zoneBig]} />
        <View style={[styles.mapPill, styles.mapPillMid, shadow.card]}>
          <Icon name="mappin" size={14} color={colors.ink} />
          <Text style={text.pill}>{placeShort}</Text>
        </View>
      </View>
      <InfoRow icon="lock" title={x.task.hiddenTitle} sub={x.task.hiddenBody} last />
    </Sheet>
  );
}

/** A static `.xopt` row (no action) inside an information sheet. */
export function InfoRow({ icon, title, sub, last = false }: { icon: IconName; title: string; sub?: string; last?: boolean }) {
  return (
    <View style={[styles.info, !last && styles.infoLine]} accessible accessibilityLabel={sub ? `${title}, ${sub}` : title}>
      <View style={styles.infoIc}>
        <Icon name={icon} size={20} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={text.optTitle}>{title}</Text>
        {sub ? <Text style={[text.optSub, styles.mt3]}>{sub}</Text> : null}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------
// «Trygt for begge»: the card on the page and its information sheet (with ✕)
// ------------------------------------------------------------------

export function SafeCard({ onOpen, ring = false }: { onOpen: () => void; ring?: boolean }) {
  return (
    <View style={[styles.safe, ring && styles.safeRing]}>
      <Icon name="shield" size={22} color={colors.ink} />
      <View style={styles.flex}>
        <Text style={text.odSafeB}>{x.safeTitle}</Text>
        <Text style={[text.odSafeSmall, styles.mt3]}>{x.safeBody}</Text>
        <PlainLink label={x.safeLink} onPress={onOpen} small style={styles.mt6} testID="safe-link" />
      </View>
    </View>
  );
}

export function SafeSheet({ visible, onClose, tips, onMore }: { visible: boolean; onClose: () => void; tips: { icon: IconName; title: string; sub?: string }[]; onMore?: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={x.safeTitle} testID="safety-sheet">
      {tips.map((t, i) => (
        <InfoRow key={t.title} icon={t.icon} title={t.title} sub={t.sub} last={i === tips.length - 1 && !onMore} />
      ))}
      {onMore ? <Button label={x.safeMore} variant="outline" onPress={onMore} style={styles.mt12} /> : null}
    </Sheet>
  );
}

// ------------------------------------------------------------------
// The ⋯ menu: option rows and «Avbryt» (a menu sheet has no ✕)
// ------------------------------------------------------------------

export type MenuItem = { icon: IconName; title: string; sub?: string; onPress: () => void; danger?: boolean };

export function DetailMenu({ visible, onClose, items }: { visible: boolean; onClose: () => void; items: MenuItem[] }) {
  return (
    <Sheet visible={visible} onClose={onClose} kind="menu" testID="detail-menu">
      {items.map((it, i) => (
        <OptionRow
          key={it.title}
          icon={it.icon}
          title={it.title}
          sub={it.sub}
          danger={it.danger}
          last={i === items.length - 1}
          onPress={() => {
            onClose();
            it.onPress();
          }}
        />
      ))}
      <Button label={x.cancel} variant="fill" onPress={onClose} style={styles.mt10} />
    </Sheet>
  );
}

// ------------------------------------------------------------------
// «Hva er galt?» – report the listing without leaving the page
// ------------------------------------------------------------------

export function ReportSheet({
  visible,
  onClose,
  listingId,
  ownerFirst,
  reasons,
  doneBody,
  details = true,
}: {
  visible: boolean;
  onClose: () => void;
  listingId: string;
  ownerFirst: string;
  reasons: readonly string[];
  doneBody: string;
  /** «Fortell mer (valgfritt)» – the oppdrag page has it, Tilbyr hjelp doesn't */
  details?: boolean;
}) {
  const submit = useSubmitReport();
  const [reason, setReason] = useState('');
  const [more, setMore] = useState('');
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const close = () => {
    onClose();
    // start fresh the next time it opens
    setReason('');
    setMore('');
    setTried(false);
    setDone(false);
  };
  const send = () => {
    if (!reason) {
      setTried(true);
      return;
    }
    submit.mutate(
      { targetType: 'LISTING', targetId: listingId, reason, details: more.trim() || undefined },
      { onSuccess: () => setDone(true), onError: () => toast.error(nb.toast.genericError) },
    );
  };
  return (
    <Sheet visible={visible} onClose={close} title={done ? undefined : x.rep.title} hideClose={done} scroll testID="report-sheet">
      {done ? (
        <View style={styles.repOk}>
          <View style={styles.repOkC}>
            <Icon name="check" size={30} color={colors.ink} />
          </View>
          <Text style={text.sectionTitle} {...HEADING_2}>{x.rep.doneTitle}</Text>
          <Text style={[text.meta, styles.center]}>{doneBody}</Text>
          <Button label={x.rep.done} onPress={close} style={styles.selfStretch} />
        </View>
      ) : (
        <View>
          <Text style={[text.meta, styles.mb6]}>{x.rep.anon(ownerFirst)}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={x.rep.reasonLabel}>
            {reasons.map((r, i) => (
              <OptionRow key={r} title={r} selected={reason === r} last={i === reasons.length - 1} onPress={() => setReason(r)} />
            ))}
          </View>
          {details ? (
            <>
              <Text style={[text.label, styles.mt12, styles.mb6]}>{x.rep.moreLabel}</Text>
              <Input value={more} onChangeText={(v) => setMore(v.slice(0, 500))} multiline placeholder={x.rep.morePh} accessibilityLabel={x.rep.moreLabel} style={styles.repBox} />
            </>
          ) : null}
          {tried && !reason ? <ErrorText>{x.rep.pick}</ErrorText> : null}
          <Button label={x.rep.send} variant="danger" loading={submit.isPending} onPress={send} style={styles.mt16} />
        </View>
      )}
    </Sheet>
  );
}

// ------------------------------------------------------------------
// `.od-bar` – the fixed bottom bar: price + quiet line (never a link) and the main button
// ------------------------------------------------------------------

export function DetailBar({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(18, insets.bottom) }]} testID="detail-bar">
      <View style={styles.flex}>
        <Text style={text.odBarB} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[text.odBarSmall, styles.mt3]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      {children}
    </View>
  );
}

/** Wraps the bar's button: the design's minimum width (`.od-bar .xbtn` 150). */
export const barButton: ViewStyle = { minWidth: 150 };

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.75 },
  ink2: { color: colors.ink2 },
  center: { textAlign: 'center' },
  selfStretch: { alignSelf: 'stretch', marginTop: 10 },
  mt3: { marginTop: 3 },
  mt6: { marginTop: 6 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  mb6: { marginBottom: 6 },
  lineB: { borderBottomWidth: 1, borderBottomColor: colors.line },

  hero: { backgroundColor: colors.sand, overflow: 'hidden' },
  heroNone: { backgroundColor: colors.warm },
  ph0: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 10 },
  nav: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  navG: { flexDirection: 'row', gap: 10 },
  navBtn: { backgroundColor: colors.odNavBtn },
  cnt: { position: 'absolute', right: 16, bottom: 30, minHeight: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: colors.odCount, justifyContent: 'center' },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 6,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },

  body: {
    marginTop: -BODY_OVERLAP,
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.odBody,
    borderTopRightRadius: radius.odBody,
    paddingTop: 24,
    paddingHorizontal: screenPadding,
  },
  sub: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 10 },

  state: { marginTop: 16, paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.odState, flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stateIcon: { marginTop: 1 },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },

  host: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 20 },
  hostLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  hostPill: { alignSelf: 'flex-start', marginTop: 6 },

  facts: { gap: 18, paddingVertical: 22 },
  fact: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },

  sec: { paddingVertical: 22 },
  secHead: { flexDirection: 'row', alignItems: 'baseline', gap: 12, marginBottom: 12 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 4 },
  linkSmall: { fontSize: 14 },
  todo: { gap: 12 },
  todoRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },

  map: { height: MAP_H, borderRadius: radius.odMap, overflow: 'hidden', backgroundColor: colors.odMapBg },
  bigMap: { height: BIG_MAP_H, borderRadius: radius.odBigMap, overflow: 'hidden', backgroundColor: colors.odMapBg, marginTop: 4, marginBottom: 14 },
  rd: { position: 'absolute', backgroundColor: colors.white },
  zone: { position: 'absolute', left: '50%', top: '50%', borderRadius: radius.full, backgroundColor: colors.odMapZone, borderWidth: 2, borderColor: colors.odMapRing },
  zoneSmall: { width: ZONE, height: ZONE, marginLeft: -ZONE / 2, marginTop: -ZONE / 2 },
  zoneBig: { width: BIG_ZONE, height: BIG_ZONE, marginLeft: -BIG_ZONE / 2, marginTop: -BIG_ZONE / 2 },
  pin: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: PIN,
    height: PIN,
    marginLeft: -PIN / 2,
    marginTop: -PIN / 2,
    borderRadius: PIN / 2,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.medium,
  },
  mapPill: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: sizes.pill + 4,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
  },
  mapPillMid: { right: undefined, bottom: undefined, alignSelf: 'center', top: BIG_MAP_H / 2 - 14 },
  placeB: { fontFamily: text.odFactB.fontFamily, color: colors.ink },

  info: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, paddingHorizontal: 2 },
  infoLine: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  infoIc: { width: sizes.optIcon, height: sizes.optIcon, borderRadius: radius.rowIcon, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },

  safe: { flexDirection: 'row', gap: 14, alignItems: 'flex-start', padding: 16, borderRadius: radius.card, backgroundColor: colors.warm },
  safeRing: { borderWidth: 1, borderColor: colors.sand },

  repBox: { minHeight: 76, textAlignVertical: 'top' },
  repOk: { alignItems: 'center', gap: 10, paddingTop: 10 },
  repOkC: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },

  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    minHeight: BAR_H,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: screenPadding,
    paddingTop: 12,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
});

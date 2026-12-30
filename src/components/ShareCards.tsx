import { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'qrcode';
import Svg, { Rect } from 'react-native-svg';
import type { Listing, NoticeboardPost } from '@/domain/types';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { SITE } from '@/config/links';
import { captureViewAsFile, listingUrl, shareImageFile, shareListing, shareNotice } from '@/lib/share';
import { EVENT_ICON, EVENT_STYLE } from '@/components/community/noticeKinds';
import { toast } from '@/lib/toast';
import nb from '@/i18n/nb';
import { colors, radius, text } from '@/theme/theme';
import { listingPrice } from '@/components/OppdragCard';
import { BrandMark } from '@/components/BrandMark';
import { BoardArt } from '@/components/art/Scenes';
import { Avatar, Button, CategoryArt, Chip, Icon, Sheet, StatusTag } from '@/components/ui';

const MAX_POSTER_SKILLS = 4;

/** Square QR code, drawn with the app's ink on white. */
export function QrCode({ value, size }: { value: string; size: number }) {
  const matrix = useMemo(() => QRCode.create(value, { errorCorrectionLevel: 'M' }).modules, [value]);
  const n = matrix.size;
  const cell = size / n;
  return (
    <Svg width={size} height={size} accessibilityLabel={nb.share.qrA11y}>
      <Rect x={0} y={0} width={size} height={size} fill={colors.white} />
      {Array.from({ length: n * n }, (_, i) =>
        matrix.data[i] ? <Rect key={i} x={(i % n) * cell} y={Math.floor(i / n) * cell} width={cell + 0.3} height={cell + 0.3} fill={colors.ink} /> : null,
      )}
    </Svg>
  );
}

/** Where a QR code on a poster leads. The front page has the store links, so it always works. */
export const profileShareUrl = (id: string) => `${SITE}/?nabo=${id}`;

function useCapture(fallback: { title: string; message: string }) {
  const ref = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  const share = async () => {
    if (!ref.current) return;
    setBusy(true);
    try {
      const file = await captureViewAsFile(ref.current);
      await shareImageFile(file, fallback);
    } catch {
      // an old build without the picture module: the link still gets it shared
      await Share.share(fallback).catch(() => toast.error(nb.share.failed));
    } finally {
      setBusy(false);
    }
  };
  return { ref, busy, share };
}

/** The oppdrag as a picture for Facebook groups and stories. Approximate area only (rule 6). */
function ListingImageCard({ listing, innerRef }: { listing: Listing; innerRef: React.RefObject<View | null> }) {
  const price = listingPrice(listing);
  const cat = categoryArtId(listing.category.slug);
  return (
    <View ref={innerRef} collapsable={false} style={styles.lcard}>
      <View style={styles.glow} />
      <View style={styles.brand}>
        <BrandMark size={28} showWordmark={false} />
        <Text style={styles.brandText}>MinNabo</Text>
      </View>
      <CategoryArt category={cat} uri={listing.images[0]?.url} width="100%" height={190} radius={22} iconSize={56} />
      <Text style={styles.lkind}>{listing.type === 'SERVICE_OFFER' ? nb.share.cardOffer : nb.share.cardNeed}</Text>
      <Text style={styles.ltitle} numberOfLines={3}>
        {listing.title}
      </Text>
      <View style={styles.lmeta}>
        <Icon name="pin" size={16} color={colors.lime} />
        <Text style={styles.lmetaText} numberOfLines={1}>
          {listing.location.place || listing.location.municipality}
        </Text>
      </View>
      <View style={styles.lfoot}>
        <View style={styles.flex}>
          {price.label ? <Text style={styles.lpriceLabel}>{price.label}</Text> : null}
          <Text style={styles.lprice}>{price.value}</Text>
        </View>
        <Text style={styles.lcat}>{categoryLabel(cat)}</Text>
      </View>
      <Text style={styles.lsite}>{nb.share.cardFoot}</Text>
    </View>
  );
}

/**
 * «Del oppdraget» / «Del oppføringen» (2027): a quiet preview, «Del som bilde» and «Kopier lenke». The picture card
 * is drawn only once it is asked for, then captured – a hidden card could come out blank. «Del lenken» keeps the
 * phone's own share sheet for apps that want a link.
 */
export function ShareListingSheet({ listing, visible, onClose }: { listing: Listing; visible: boolean; onClose: () => void }) {
  const { ref, busy, share } = useCapture({ title: listing.title, message: `${listing.title}\n${SITE}` });
  const [asImage, setAsImage] = useState(false);
  const offer = listing.type === 'SERVICE_OFFER';
  const price = listingPrice(listing);
  const place = listing.location.place || listing.location.municipality;
  // an oppdrag's budget reads «ca. 600 kr», like on the page
  const priceText = price.label === nb.card.budget ? `ca. ${price.value}` : [price.label, price.value].filter(Boolean).join(' ').toLowerCase();
  const line = [offer ? listing.owner.displayName : null, place, priceText].filter(Boolean).join(' · ');
  const close = () => {
    setAsImage(false);
    onClose();
  };
  const shareImage = async () => {
    setAsImage(true);
    // two frames: the card has to be laid out before it can be captured
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await share();
  };
  return (
    <Sheet visible={visible} onClose={close} title={offer ? nb.oppf.detail.shareOffer : nb.oppf.detail.shareTask} scroll testID="share-sheet">
      {visible && asImage ? (
        <View style={styles.preview}>
          <ListingImageCard listing={listing} innerRef={ref} />
        </View>
      ) : (
        <View style={styles.qprev}>
          <StatusTag label={offer ? nb.oppf.detail.offer : nb.oppf.detail.need} tone={offer ? 'offer' : 'need'} />
          <Text style={text.h3} numberOfLines={2}>
            {listing.title}
          </Text>
          <Text style={text.tSmall} numberOfLines={1}>
            {line}
          </Text>
          <View style={styles.qbrand}>
            <BrandMark size={22} showWordmark={false} />
            <Text style={styles.qbrandText}>minnaboapp.no</Text>
          </View>
        </View>
      )}
      <View style={styles.btns}>
        {Platform.OS !== 'web' ? <Button label={nb.oppf.share.asImage} icon="image" variant="ink" loading={busy} onPress={shareImage} /> : null}
        <Button
          label={nb.oppf.share.copy}
          icon="copy"
          variant={Platform.OS === 'web' ? 'ink' : 'fill'}
          onPress={async () => {
            await Clipboard.setStringAsync(listingUrl(listing.id)).catch(() => undefined);
            close();
            toast.success(nb.oppf.share.copied, { icon: 'copy', bottom: 120 });
          }}
        />
        <Button
          label={nb.oppf.share.shareLink}
          icon="share"
          variant="ghost"
          onPress={() => {
            close();
            void shareListing(listing.id, listing.title);
          }}
        />
      </View>
    </Sheet>
  );
}

/** An arrangement as a picture (0108): the date tile, the title and the place – never an address. */
function EventImageCard({ post, innerRef }: { post: NoticeboardPost; innerRef: React.RefObject<View | null> }) {
  const at = post.eventAt ? new Date(post.eventAt) : null;
  const kind = post.eventType ?? 'ANNET';
  const look = EVENT_STYLE[kind];
  return (
    <View ref={innerRef} collapsable={false} style={styles.lcard}>
      <View style={styles.glow} />
      <View style={styles.brand}>
        <BrandMark size={28} showWordmark={false} />
        <Text style={styles.brandText}>MinNabo</Text>
      </View>
      <View style={styles.erow}>
        {at ? (
          <View style={styles.etile}>
            <Text style={styles.emonth}>{at.toLocaleDateString('nb-NO', { month: 'short' }).replace('.', '')}</Text>
            <Text style={styles.eday}>{at.getDate()}</Text>
          </View>
        ) : null}
        <View style={[styles.ekind, { backgroundColor: look.bg }]}>
          <Icon name={EVENT_ICON[kind]} size={22} color={look.fg} />
        </View>
      </View>
      <Text style={styles.lkind}>{`${nb.events.types[kind]}${post.repeatWeekly ? ` · ${nb.felles.event.weekly}` : ''}`}</Text>
      <Text style={styles.ltitle} numberOfLines={3}>
        {post.title}
      </Text>
      <View style={styles.lmeta}>
        <Icon name="pin" size={16} color={colors.lime} />
        <Text style={styles.lmetaText} numberOfLines={1}>
          {[post.place || post.municipality, at ? at.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }) : null].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Text style={styles.lsite}>{nb.share.cardFoot}</Text>
    </View>
  );
}

/** «Del arrangementet»: as a picture for Facebook and stories, or as a link. */
export function ShareEventSheet({ post, visible, onClose }: { post: NoticeboardPost; visible: boolean; onClose: () => void }) {
  const { ref, busy, share } = useCapture({ title: post.title, message: `${post.title}
${SITE}` });
  return (
    <Sheet visible={visible} onClose={onClose} title={nb.felles.event.share} scroll>
      {visible ? (
        <View style={styles.preview}>
          <EventImageCard post={post} innerRef={ref} />
        </View>
      ) : null}
      <View style={styles.btns}>
        {Platform.OS !== 'web' ? <Button label={nb.share.asImage} icon="image" variant="ink" loading={busy} onPress={() => void share()} /> : null}
        <Button
          label={nb.share.asLink}
          icon="share"
          variant="white"
          onPress={() => {
            onClose();
            void shareNotice(post.id, nb.noticeboard.shareText(post.title));
          }}
        />
      </View>
    </Sheet>
  );
}

/**
 * «Jobben er gjort» as a picture (asked 2026-11-09): the base design's lime card with the white disc and a
 * floating «Jobben er gjort» chip. No names and no address – just the job, the place and the stars.
 */
function JobDoneCard({
  title,
  category,
  place,
  rating,
  photo,
  innerRef,
}: {
  title: string;
  category: string;
  place?: string;
  rating?: number;
  photo?: string;
  innerRef: React.RefObject<View | null>;
}) {
  const cat = categoryArtId(category);
  return (
    <View ref={innerRef} collapsable={false} style={styles.dcard}>
      <View style={styles.dblob} />
      <View style={styles.dblob2} />
      <View style={styles.brand}>
        <BrandMark size={28} showWordmark={false} />
        <Text style={[styles.brandText, styles.inkText]}>MinNabo</Text>
      </View>
      <View style={styles.dart}>
        <View style={styles.dring} />
        <View style={styles.ddisc}>
          <CategoryArt category={cat} uri={photo} width={132} height={132} radius={66} iconSize={52} />
        </View>
        <View style={[styles.dstamp, styles.tiltL]}>
          <View style={styles.dcheck}>
            <Icon name="check" size={14} color={colors.white} />
          </View>
          <Text style={styles.dstampText}>{nb.share.doneStamp}</Text>
        </View>
        <View style={[styles.ddot, styles.ddotCyan]} />
        <View style={[styles.ddot, styles.ddotInk]} />
      </View>
      <Text style={styles.dtitle} numberOfLines={3}>
        {title}
      </Text>
      <View style={styles.dmeta}>
        <Icon name="pin" size={15} color={colors.ink} />
        <Text style={styles.dmetaText} numberOfLines={1}>
          {place ? nb.share.doneLine(place) : nb.share.doneLineNoPlace}
        </Text>
      </View>
      {rating ? (
        <View style={styles.dstars} accessibilityLabel={nb.share.doneStarsA11y(rating)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Icon key={n} name="star" size={20} color={n <= rating ? colors.ink : colors.onLime35} filled />
          ))}
        </View>
      ) : null}
      <Text style={styles.dfoot}>{nb.share.doneFoot}</Text>
    </View>
  );
}

/** After the review: share that the job is done, as a picture (or as text on the web). */
export function JobDoneShareSheet({
  visible,
  onClose,
  title,
  category,
  place,
  rating,
  photo,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  category: string;
  place?: string;
  rating?: number;
  photo?: string;
}) {
  const message = `${nb.share.doneMessage(title)}\n${SITE}`;
  const { ref, busy, share } = useCapture({ title: nb.share.doneSheet, message });
  return (
    <Sheet visible={visible} onClose={onClose} title={nb.share.doneSheet} subtitle={nb.share.doneSub} scroll>
      {visible ? (
        <View style={styles.preview}>
          <JobDoneCard title={title} category={category} place={place} rating={rating} photo={photo} innerRef={ref} />
        </View>
      ) : null}
      <View style={styles.btns}>
        {Platform.OS !== 'web' ? (
          <Button label={nb.share.asImage} icon="image" variant="ink" loading={busy} onPress={() => void share()} testID="job-done-share" />
        ) : (
          <Button label={nb.share.doneButton} icon="share" variant="ink" onPress={() => void Share.share({ title: nb.share.doneSheet, message }).catch(() => undefined)} />
        )}
      </View>
    </Sheet>
  );
}

/** Three looks, all flat brand colours. */
type PosterLook = 'lime' | 'ink' | 'sky';
const LOOKS: Record<PosterLook, { bg: string; fg: string; sub: string; swatch: string }> = {
  lime: { bg: colors.lime, fg: colors.ink, sub: colors.ink2, swatch: colors.lime },
  ink: { bg: colors.ink, fg: colors.white, sub: colors.onInk78, swatch: colors.ink },
  sky: { bg: colors.cyanTint, fg: colors.ink, sub: colors.ink2, swatch: colors.cyan },
};

/**
 * A poster for the noticeboard in the shop. It looks right from the first second: colour, heading
 * and skills are only there to change if you want to. The QR code leads to the front page, which
 * has the store links, so it works for someone without the app.
 */
export function ProfilePosterSheet({
  visible,
  onClose,
  id,
  name,
  initials,
  avatarUrl,
  place,
  skills,
}: {
  visible: boolean;
  onClose: () => void;
  id: string;
  name: string;
  initials: string;
  avatarUrl?: string;
  place: string;
  skills: string[];
}) {
  const url = profileShareUrl(id);
  const [look, setLook] = useState<PosterLook>('lime');
  const [heading, setHeading] = useState(0);
  const [picked, setPicked] = useState(() => skills.slice(0, MAX_POSTER_SKILLS));
  const headingText = nb.share.posterHeadings[heading];
  const { ref, busy, share } = useCapture({ title: nb.share.posterTitle, message: `${headingText}\n${url}` });
  const l = LOOKS[look];
  const canPicture = Platform.OS !== 'web';

  const toggleSkill = (x: string) =>
    setPicked((cur) => (cur.includes(x) ? cur.filter((s) => s !== x) : cur.length < MAX_POSTER_SKILLS ? [...cur, x] : cur));
  const copy = async () => {
    await Clipboard.setStringAsync(url);
    toast.success(nb.share.posterCopied, { icon: 'check' });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={nb.share.posterSheet} subtitle={nb.share.posterSub} scroll>
      {visible ? (
        <View ref={ref} collapsable={false} style={[styles.poster, { backgroundColor: l.bg }]} testID="poster">
          <View style={styles.pCover}>
            <BoardArt />
          </View>
          <View style={styles.pAvatar}>
            <Avatar initials={initials} uri={avatarUrl} seed={id} size={68} ring={false} />
          </View>
          <View style={styles.pBody}>
            <Text style={[styles.pHeading, { color: l.fg }]}>{headingText}</Text>
            <Text style={[styles.pName, { color: l.fg }]} numberOfLines={1}>
              {[name, place].filter(Boolean).join(' · ')}
            </Text>
            {picked.length ? (
              <View style={styles.pSkills}>
                {picked.map((x) => (
                  <View key={x} style={styles.pSkill}>
                    <Text style={styles.pSkillText}>{x}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <View style={styles.pScan}>
              <View style={styles.pQr}>
                <QrCode value={url} size={124} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.pScanTitle, { color: l.fg }]}>{nb.share.posterScan}</Text>
                <View style={styles.pBrand}>
                  <BrandMark size={22} showWordmark={false} />
                  <Text style={[styles.brandText, { color: l.fg }]}>MinNabo</Text>
                </View>
              </View>
            </View>
            <Text style={[styles.pNote, { color: l.sub }]}>{nb.share.posterNote}</Text>
          </View>
        </View>
      ) : null}

      <Text style={[text.label, styles.pLabel]}>{nb.share.posterLook}</Text>
      <View style={styles.pLooks} accessibilityRole="radiogroup" accessibilityLabel={nb.share.posterLook}>
        {(Object.keys(LOOKS) as PosterLook[]).map((k) => {
          const on = look === k;
          return (
            <Pressable
              key={k}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={nb.share.posterLooks[k]}
              onPress={() => setLook(k)}
              style={[styles.pLook, on && styles.pLookOn]}
            >
              <View style={[styles.pSwatch, { backgroundColor: LOOKS[k].swatch }]}>{on ? <Icon name="check" size={14} color={k === 'ink' ? colors.white : colors.ink} strokeWidth={3} /> : null}</View>
              <Text style={styles.pLookText}>{nb.share.posterLooks[k]}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[text.label, styles.pLabel]}>{nb.share.posterHeadingLabel}</Text>
      <View style={styles.pChips}>
        {nb.share.posterHeadings.map((h, i) => (
          <Chip key={h} label={h} selected={heading === i} onPress={() => setHeading(i)} />
        ))}
      </View>

      {skills.length ? (
        <>
          <View style={styles.pLabelRow}>
            <Text style={text.label}>{nb.share.posterSkillsLabel}</Text>
            <Text style={text.hint}>{nb.share.posterSkillsHint}</Text>
          </View>
          <View style={styles.pChips}>
            {skills.map((x) => (
              <Chip key={x} label={x} selected={picked.includes(x)} onPress={() => toggleSkill(x)} />
            ))}
          </View>
        </>
      ) : null}

      <View style={styles.pActions}>
        {canPicture ? (
          <Button label={nb.share.posterShare} icon="share" size="lg" loading={busy} onPress={() => void share()} />
        ) : (
          <>
            <Text style={[text.meta, styles.pWeb]}>{nb.share.posterWebNote}</Text>
            <Button label={nb.share.posterShareLink} icon="share" size="lg" onPress={() => void Share.share({ title: nb.share.posterTitle, message: `${headingText}\n${url}` }).catch(() => undefined)} />
          </>
        )}
        <Button label={nb.share.posterCopy} icon="copy" variant="white" onPress={() => void copy()} />
      </View>
    </Sheet>
  );
}

export function PosterRow({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.rowIcon}>
        <Icon name="share" size={18} color={colors.limeDeep} />
      </View>
      <View style={styles.flex}>
        <Text style={text.label}>{nb.share.posterSheet}</Text>
        <Text style={text.meta}>{nb.share.posterRowSub}</Text>
      </View>
      <Icon name="right" size={18} color={colors.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  dcard: { width: 320, padding: 22, paddingBottom: 18, borderRadius: 30, backgroundColor: colors.lime, overflow: 'hidden', alignItems: 'center', gap: 10 },
  dblob: { position: 'absolute', width: 260, height: 260, borderRadius: 130, right: -110, top: -90, backgroundColor: colors.limeBlob },
  dblob2: { position: 'absolute', width: 200, height: 200, borderRadius: 100, left: -120, bottom: -70, backgroundColor: colors.limeBlob },
  inkText: { color: colors.ink },
  dart: { width: 200, height: 186, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  dring: { position: 'absolute', width: 176, height: 176, borderRadius: 88, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.ink },
  ddisc: { width: 148, height: 148, borderRadius: 74, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  dstamp: { position: 'absolute', bottom: 2, left: -18, flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 38, paddingLeft: 6, paddingRight: 14, borderRadius: radius.pill, backgroundColor: colors.white },
  tiltL: { transform: [{ rotate: '-6deg' }] },
  dcheck: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.ok, alignItems: 'center', justifyContent: 'center' },
  dstampText: { fontFamily: text.label.fontFamily, fontSize: 14, color: colors.okText },
  ddot: { position: 'absolute', borderRadius: 99 },
  ddotCyan: { width: 12, height: 12, top: 10, right: 12, backgroundColor: colors.cyan },
  ddotInk: { width: 8, height: 8, top: 40, left: 6, backgroundColor: colors.ink },
  dtitle: { fontFamily: text.display34.fontFamily, fontSize: 28, lineHeight: 30, letterSpacing: -0.8, color: colors.ink, textAlign: 'center', marginTop: 6 },
  dmeta: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.onLime20 },
  dmetaText: { fontFamily: text.label.fontFamily, fontSize: 13.5, color: colors.ink },
  dstars: { flexDirection: 'row', gap: 4 },
  dfoot: { ...text.small, color: colors.ink2, marginTop: 6 },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  preview: { marginBottom: 16 },
  // «Del oppdraget» (2027): the quiet preview card (`.od-prev`)
  qprev: { borderRadius: radius.photo, backgroundColor: colors.fill, padding: 18, gap: 8, marginBottom: 16 },
  qbrand: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  qbrandText: { ...text.bodySemi },
  btns: { gap: 10 },
  lcard: { backgroundColor: colors.ink, borderRadius: radius.listingCard, padding: 18, gap: 10, overflow: 'hidden' },
  glow: { position: 'absolute', right: -70, top: -80, width: 220, height: 220, borderRadius: 110, backgroundColor: colors.lime, opacity: 0.3 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandText: { fontFamily: text.h3.fontFamily, fontSize: 17, letterSpacing: -0.4, color: colors.white },
  lkind: { ...text.eyebrow, color: colors.lime, marginTop: 4 },
  erow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  etile: { width: 74, height: 80, borderRadius: 20, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  emonth: { fontFamily: text.bodySemi.fontFamily, fontSize: 14, textTransform: 'uppercase', color: colors.ink },
  eday: { fontFamily: text.h1.fontFamily, fontSize: 34, lineHeight: 38, color: colors.ink },
  ekind: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  ltitle: { fontFamily: text.h1.fontFamily, fontSize: 25, lineHeight: 29, letterSpacing: -0.6, color: colors.white },
  lmeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lmetaText: { flex: 1, fontFamily: text.bodySemi.fontFamily, fontSize: 14.5, color: colors.onInk78 },
  lfoot: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 4 },
  lpriceLabel: { fontFamily: text.body.fontFamily, fontSize: 12.5, color: colors.onInk62 },
  lprice: { fontFamily: text.h1.fontFamily, fontSize: 24, letterSpacing: -0.5, color: colors.white },
  lcat: { fontFamily: text.label.fontFamily, fontSize: 12.5, color: colors.onInk78 },
  lsite: { fontFamily: text.body.fontFamily, fontSize: 12.5, color: colors.onInk62 },
  poster: { borderRadius: radius.listingCard, overflow: 'hidden' },
  pCover: { height: 118 },
  pAvatar: { position: 'absolute', left: 16, top: 82, padding: 3, borderRadius: 40, backgroundColor: colors.white },
  pBody: { paddingHorizontal: 18, paddingTop: 42, paddingBottom: 16, gap: 8 },
  pHeading: { fontFamily: text.h1.fontFamily, fontSize: 32, lineHeight: 35, letterSpacing: -0.9 },
  pName: { fontFamily: text.bodySemi.fontFamily, fontSize: 15 },
  pSkills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  pSkill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.white },
  pSkillText: { fontFamily: text.label.fontFamily, fontSize: 12.5, color: colors.ink },
  pScan: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8 },
  pQr: { padding: 8, borderRadius: radius.m, backgroundColor: colors.white },
  pScanTitle: { fontFamily: text.h3.fontFamily, fontSize: 20, lineHeight: 24, letterSpacing: -0.4 },
  pBrand: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 8 },
  pNote: { ...text.small, marginTop: 4 },
  pLabel: { marginTop: 18, marginBottom: 8 },
  pLabelRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 2, justifyContent: 'space-between', alignItems: 'baseline', marginTop: 18, marginBottom: 8 },
  pLooks: { flexDirection: 'row', gap: 8 },
  pLook: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.m, borderWidth: 1.5, borderColor: colors.line },
  pLookOn: { borderColor: colors.ink },
  pSwatch: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pLookText: { fontFamily: text.label.fontFamily, fontSize: 13.5, color: colors.ink },
  pChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pActions: { gap: 10, marginTop: 20 },
  pWeb: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, padding: 12, borderRadius: radius.card, backgroundColor: colors.surface },
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.limeTint, alignItems: 'center', justifyContent: 'center' },
});

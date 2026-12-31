/**
 * Publisert (design/final-2027/source/Ny-Publisert.html, + Ny-Publisert-Tilbyr): «Oppdraget er ute!» /
 * «Tilbudet er ute!», how many naboer hear about it (0165) with three faces, the post as a card with «Ute nå»,
 * «Hva skjer nå?», «Del oppdraget» (copy, Melding, E-post, Mer) and the payment note.
 * /legg-ut/publisert?id=<listing id>; `lokal` is the post kept on the phone (Forhåndsvisning without network).
 *
 * Kept from before: «Spør naboene i gata» in the share sheet for snømåking and hage, and «Mine oppføringer».
 */
import { useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
// the shared Image: cached, and a video in the photo list shows its first frame
import { Image } from '@/components/ui/Image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { WEBSITE } from '@/config/links';
import nb from '@/i18n/nb';
import { draftStore } from '@/data/draftStore';
import { usePostReach, useProfile, useListing } from '@/api/queries';
import { leaveFlow } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, screenPadding, text, type CategoryId } from '@/theme/theme';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { isOffer } from '@/domain/offer';
import { groupThousands } from '@/domain/price';
import type { Listing } from '@/domain/types';
import { Avatar, Button, ErrorState, Icon, ListGroup, ListRow, Pill, Screen, Sheet, Skeleton, StickyFooter, type IconKey } from '@/components/ui';

const t = nb.xLeggUt.pub;
const w = nb.xLeggUt.wz;
/** Jobs where one helper can take several neighbours in one go – «Spør naboene i gata». */
const SHARED_HELPER_CATEGORIES: CategoryId[] = ['snomaking', 'hage'];

const kr = (minor: number) => groupThousands(Math.round(minor / 100));
/** A no-break space keeps «600 kr» on one line when the card line wraps. */
const NBSP = '\u00a0';
const lowerFirst = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** 'ca. 500 kr', '450 kr/t', 'fra 300 kr', 'etter avtale', 'ønsker tilbud' – lower case, it follows a «·». */
export function publishedPrice(l: Listing): string {
  const offer = isOffer(l);
  if (!l.price || l.priceMode === 'BY_AGREEMENT') return lowerFirst(offer ? w.agreeTxt : w.ptNeed[0][1]);
  const n = kr(l.price.amountMinor);
  if (l.priceMode === 'HOURLY') return `${n}${NBSP}${w.krH}`;
  if (l.priceMode === 'FROM') return `fra${NBSP}${n}${NBSP}${w.kr}`;
  return offer ? `${n}${NBSP}${w.kr}` : `ca.${NBSP}${n}${NBSP}${w.kr}`;
}

/** 'Søre Ål · innen ons 30. des · ca. 500 kr' (oppdrag) or 'Nordre Ål, Søre Ål · fra 300 kr' (tilbud). */
export function publishedMeta(l: Listing): string {
  const place = l.location.place || l.location.municipality;
  const when = isOffer(l) ? '' : lowerFirst((l.task?.scheduledText ?? '').split(' · ')[0]);
  return [place, when, publishedPrice(l)].filter(Boolean).join(' · ');
}

export function PublishedScreen({ listingId }: { listingId?: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const local = listingId === 'lokal';
  const remote = useListing(local ? '' : (listingId ?? ''));
  const listing = local ? draftStore.get() : remote.data;
  const [shareOpen, setShareOpen] = useState(false);
  const offer = !!listing && isOffer(listing);
  const reach = usePostReach(offer ? 'SERVICE_OFFER' : 'TASK_REQUEST', listing?.category.slug).data;

  const home = () => {
    draftStore.clear();
    leaveFlow('/');
  };
  // the wizard comes off the history: «Tilbake» on the post goes to the tabs
  const see = () => {
    draftStore.clear();
    leaveFlow(`/oppdrag/${listingId}`);
  };
  const mine = () => {
    draftStore.clear();
    leaveFlow('/mine');
  };

  const cat = listing ? categoryArtId(listing.category.slug) : 'annet';
  // the website has no page per post yet – share the title with a link to the front page
  const link = WEBSITE.home;
  const title = listing?.title ?? '';
  const share: { icon: IconKey; label: string; run: () => Promise<unknown> | void; done: string }[] = [
    { icon: 'copy', label: t.copy, run: () => Clipboard.setStringAsync(link), done: t.copied },
    { icon: 'msg', label: t.sms, run: () => Linking.openURL(`sms:?&body=${encodeURIComponent(`${title} ${link}`)}`), done: t.openingSms },
    { icon: 'mail', label: t.mail, run: () => Linking.openURL(`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(link)}`), done: t.openingMail },
    { icon: 'more', label: t.more, run: () => Share.share({ message: `${title} ${link}` }), done: t.openingMore },
  ];

  const top = <View style={{ height: insets.top + 8 }} />;
  const footer = (
    <StickyFooter style={styles.foot}>
      <View style={styles.footRow}>
        <Button label={t.home} variant="outline" onPress={home} style={styles.flex} />
        <Button label={t.see} variant="ink" disabled={local || !listing} onPress={see} style={styles.flex} />
      </View>
    </StickyFooter>
  );

  if (!listing) {
    return (
      <Screen header={top} footer={footer}>
        {remote.isError ? (
          <ErrorState title={t.loadFailed} onRetry={() => void remote.refetch()} />
        ) : (
          <View style={styles.loading} accessibilityLabel={nb.state.loading} accessibilityState={{ busy: true }}>
            <Skeleton width={76} height={76} radius={38} />
            <Skeleton width="70%" height={30} radius={8} />
            <Skeleton width="60%" height={18} radius={6} />
            <Skeleton width="100%" height={96} radius={20} />
          </View>
        )}
      </Screen>
    );
  }

  const meta = publishedMeta(listing);
  const steps = offer ? t.stepsOffer : t.stepsNeed;
  const showBoard = !offer && SHARED_HELPER_CATEGORIES.includes(cat);
  const photo = listing.images[0]?.url;
  const reachText = offer ? t.reachOffer : t.reachNeed(reach?.count ?? 0);

  return (
    <Screen scroll header={top} footer={footer} contentStyle={styles.content}>
      <View style={styles.hero}>
        <Animated.View entering={reduced ? undefined : ZoomIn.springify().damping(14)} style={styles.ok}>
          <Icon name="check" size={36} color={colors.ink} />
        </Animated.View>
        <Text style={[text.wzH1, styles.h1]} accessibilityRole="header">
          {offer ? t.offer : t.need}
        </Text>
        <View style={styles.reach} accessible accessibilityLabel={reachText}>
          {reach?.ids.length ? (
            <View style={styles.stack}>
              {reach.ids.map((id, i) => (
                <Face key={id} id={id} first={i === 0} />
              ))}
            </View>
          ) : null}
          <Text style={[text.pbReach, styles.flexShrink]}>{reachText}</Text>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.cardA11y(title, meta)}
        disabled={local}
        onPress={see}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      >
        <View style={styles.ph}>{photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} /> : <Icon name={cat} size={28} color={colors.mute} />}</View>
        <View style={styles.tx}>
          <Text style={text.pbCardB} numberOfLines={2}>
            {title}
          </Text>
          <Text style={text.pbCardS} numberOfLines={2}>
            {meta}
          </Text>
          <Pill label={t.live} tone="green" style={styles.live} />
        </View>
      </Pressable>

      <Text style={[text.xaGh, styles.gh]}>{t.next}</Text>
      {steps.map(([head, sub], i) => (
        <View key={head} style={styles.st}>
          <View style={styles.n}>
            <Text style={text.lvStN}>{i + 1}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={text.lvStB}>{head}</Text>
            <Text style={[text.lvStS, styles.mt2]}>{sub}</Text>
          </View>
        </View>
      ))}

      <Pressable accessibilityRole="button" onPress={() => setShareOpen(true)} style={({ pressed }) => [styles.share, pressed && styles.pressed]}>
        <View style={styles.shareIc}>
          <Icon name="share" size={20} color={colors.ink} />
        </View>
        <View style={styles.flex}>
          <Text style={text.pbShareB}>{offer ? t.shareOffer : t.shareNeed}</Text>
          <Text style={[text.pbShareS, styles.mt2]}>{t.shareSub}</Text>
        </View>
        <Icon name="right" size={18} color={colors.ink} />
      </Pressable>
      <Text style={[text.meta, styles.pay]}>{w.payNote}</Text>
      <Pressable accessibilityRole="link" onPress={mine} style={({ pressed }) => [styles.mine, pressed && styles.pressed]}>
        <Text style={text.wzLink}>{t.mine}</Text>
      </Pressable>

      <Sheet visible={shareOpen} onClose={() => setShareOpen(false)} kind="menu" title={offer ? t.shareOffer : t.shareNeed}>
        <View style={styles.shareRow}>
          {share.map((s) => (
            <Pressable
              key={s.label}
              accessibilityRole="button"
              style={({ pressed }) => [styles.shr, pressed && styles.pressed]}
              onPress={async () => {
                setShareOpen(false);
                try {
                  await s.run();
                  toast.success(s.done);
                } catch {
                  toast.error(t.shareFailed);
                }
              }}
            >
              <View style={styles.shrIcon}>
                <Icon name={s.icon} size={22} color={colors.ink} />
              </View>
              <Text style={text.pbShr}>{s.label}</Text>
            </Pressable>
          ))}
        </View>
        {showBoard ? (
          <ListGroup style={styles.board}>
            <ListRow
              icon="users"
              title={t.board}
              subtitle={t.boardSub}
              onPress={() => {
                setShareOpen(false);
                const c = categoryLabel(cat).toLowerCase();
                router.push(
                  `/oppslagstavle?ny=1&tittel=${encodeURIComponent(nb.published.sharedPostTitle(c))}&tekst=${encodeURIComponent(nb.published.sharedPostBody(c))}`,
                );
              }}
            />
          </ListGroup>
        ) : null}
      </Sheet>
    </Screen>
  );
}

/** One 28 px face in the stack, read from the public profile like every avatar stack (0027). */
function Face({ id, first }: { id: string; first: boolean }) {
  const p = useProfile(id).data;
  return <Avatar initials={p?.initials ?? '·'} uri={p?.avatarUrl} seed={id} size={28} ring style={!first && styles.overlap} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  flexShrink: { flexShrink: 1 },
  pressed: { opacity: 0.7 },
  mt2: { marginTop: 2 },
  // `.pb-b` – padding 12 20 24
  content: { paddingHorizontal: screenPadding, paddingTop: 12, paddingBottom: 150 },
  loading: { alignItems: 'center', gap: 18, paddingTop: 30, paddingHorizontal: screenPadding },
  // `.pb-hero` – centred, padding 18 0 6
  hero: { alignItems: 'center', paddingTop: 18, paddingBottom: 6 },
  ok: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  h1: { marginTop: 18, marginBottom: 6, textAlign: 'center' },
  reach: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center' },
  stack: { flexDirection: 'row' },
  overlap: { marginLeft: -8 },
  // `.pb-card` – 12 padding, radius 20, 1 px ring
  card: { flexDirection: 'row', gap: 12, marginTop: 22, padding: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.ringInput },
  ph: { width: 72, height: 72, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  tx: { flex: 1, minWidth: 0, gap: 3 },
  live: { alignSelf: 'flex-start', marginTop: 2 },
  gh: { marginTop: 28, marginBottom: 6 },
  st: { flexDirection: 'row', gap: 14, paddingVertical: 10 },
  n: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  // `.pb-share` – lime tint, radius 20
  share: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, padding: 14, borderRadius: 20, backgroundColor: colors.limeT },
  shareIc: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  // the design balances the note over two lines (text-wrap: balance)
  pay: { marginTop: 16, paddingHorizontal: 40, textAlign: 'center' },
  mine: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 8, marginTop: 4 },
  // `.pb-f` – two equal buttons, padding 12 16
  foot: { paddingHorizontal: 16 },
  footRow: { flexDirection: 'row', gap: 8 },
  // `.xshare` – four round buttons in a row
  shareRow: { flexDirection: 'row', gap: 6, marginTop: 6, marginBottom: 4 },
  shr: { flex: 1, alignItems: 'center', gap: 8, paddingVertical: 6, minHeight: 44 },
  shrIcon: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  board: { marginTop: 18, borderWidth: 1, borderColor: colors.line2 },
});

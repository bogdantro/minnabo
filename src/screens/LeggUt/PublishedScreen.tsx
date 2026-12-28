/**
 * Legg ut · Publisert (design/2027/screens/Publisert.dc.html): the check, «Oppdraget er ute!» or
 * «Tilbudet er ute!», the post as a row, «Hva skjer nå?» in three steps, sharing, and the way on.
 * `id = 'lokal'` = mock publish (nothing saved).
 */
import { useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { WEBSITE } from '@/config/links';
import nb from '@/i18n/nb';
import { draftStore } from '@/data/draftStore';
import { useListing } from '@/api/queries';
import { leaveFlow } from '@/lib/nav';
import { toast } from '@/lib/toast';
import { colors, screenPadding, text } from '@/theme/theme';
import { listingPlace, listingPrice, listingSchedule } from '@/components/OppdragCard';
import { categoryArtId, categoryLabel } from '@/domain/categories';
import { isOffer } from '@/domain/offer';
import { isUrgent } from '@/domain/urgent';
import type { CategoryId } from '@/theme/theme';
import {
  ActionBar,
  Avatar,
  Button,
  Confetti,
  DrawnCheck,
  FadeUp,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  Note,
  PaymentNote,
  Pill,
  Screen,
  SectionHeader,
  Sheet,
  Skeleton,
  StatusTag,
  Tile,
  type IconKey,
} from '@/components/ui';

const t = nb.lu27.pub;
/** Jobs where one helper can take several neighbours in one go – «Spør naboene i gata». */
const SHARED_HELPER_CATEGORIES: CategoryId[] = ['snomaking', 'hage'];

export function PublishedScreen({ listingId }: { listingId?: string }) {
  const router = useRouter();
  const local = listingId === 'lokal';
  const remote = useListing(local ? '' : (listingId ?? ''));
  const listing = local ? draftStore.get() : remote.data;
  const [shareOpen, setShareOpen] = useState(false);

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

  const offer = !!listing && isOffer(listing);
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

  const header = (
    <View style={styles.nav}>
      <IconButton icon="x" variant="ghost" accessibilityLabel={t.close} onPress={home} />
    </View>
  );
  const footer = (
    <ActionBar>
      <Button label={t.home} variant="white" onPress={home} style={styles.homeBtn} />
      <Button label={t.see} variant="ink" disabled={local || !listing} onPress={see} style={styles.seeBtn} />
    </ActionBar>
  );

  if (!listing) {
    return (
      <Screen header={header} footer={footer}>
        {remote.isError ? (
          <View style={styles.err}>
            <Text style={[text.body, styles.center]}>{t.loadFailed}</Text>
            <Button label={t.retry} variant="ink" block={false} onPress={() => void remote.refetch()} />
          </View>
        ) : (
          <View style={styles.loading} accessibilityLabel={nb.state.loading} accessibilityState={{ busy: true }}>
            <Skeleton width={96} height={96} radius={48} />
            <Skeleton width="70%" height={30} radius={8} />
            <Skeleton width="100%" height={96} radius={20} />
          </View>
        )}
      </Screen>
    );
  }

  const price = listingPrice(listing);
  const priceTxt = price.label ? `${price.label} ${price.value}` : price.value;
  const place = listingPlace(listing);
  const ownerShort = shortName(listing.owner.displayName);
  const meta = offer ? `${ownerShort} · ${place}` : [place, listingSchedule(listing)].filter(Boolean).join(' · ');
  const urgent = !offer && isUrgent(listing);
  const steps = offer ? t.stepsOffer : t.stepsNeed;
  const showBoard = !offer && SHARED_HELPER_CATEGORIES.includes(cat);

  return (
    <Screen scroll header={header} footer={footer} contentStyle={styles.content}>
      <Confetti count={18} colors={[colors.lime, colors.ink, colors.blue]} />
      <View style={styles.hero}>
        <DrawnCheck size={96} ring={styles.noRing} />
        <FadeUp delay={150}>
          <Text style={[text.h1, styles.h1]} accessibilityRole="header">
            {offer ? t.offer : t.need}
          </Text>
        </FadeUp>
      </View>

      <FadeUp delay={220} style={[styles.px, styles.card]}>
        <ListGroup>
          <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${meta}, ${priceTxt}`} disabled={local} onPress={see} style={styles.li}>
            {offer ? (
              <Avatar initials={listing.owner.initials} uri={listing.owner.avatarUrl} size={48} me verified />
            ) : (
              <Tile icon={cat} size={48} />
            )}
            <View style={styles.lb}>
              <Text style={text.rowTitle} numberOfLines={2}>
                {title}
              </Text>
              <Text style={text.rowSub} numberOfLines={1}>
                {meta}
              </Text>
              <Text style={[text.tSmall, styles.price]}>{priceTxt}</Text>
            </View>
            {urgent ? <StatusTag label={t.urgent} tone="urgent" /> : <Pill label={t.live} tone={offer ? 'offer' : 'accent'} />}
          </Pressable>
        </ListGroup>
      </FadeUp>

      <FadeUp delay={290} style={styles.next}>
        <SectionHeader title={t.next} />
        <View style={styles.px}>
          <ListGroup>
            {steps.map(([icon, head, sub], i) => (
              <View key={head} style={[styles.st, i > 0 && styles.line]}>
                <Tile icon={icon} size={40} />
                <View style={styles.lb}>
                  <Text style={text.pbStTitle}>{head}</Text>
                  <Text style={text.pbStSub}>{sub}</Text>
                </View>
              </View>
            ))}
          </ListGroup>
          <ListGroup style={styles.mt12}>
            <ListRow icon="share" title={offer ? t.shareOffer : t.shareNeed} subtitle={offer ? t.shareOfferSub : t.shareNeedSub} onPress={() => setShareOpen(true)} />
          </ListGroup>
          <Pressable accessibilityRole="link" onPress={mine} style={styles.more}>
            <Text style={text.luLabAction}>{t.mine}</Text>
            <Icon name="right" size={16} color={colors.ink} />
          </Pressable>
        </View>
      </FadeUp>
      <PaymentNote style={styles.pay} />

      <Sheet visible={shareOpen} onClose={() => setShareOpen(false)} title={offer ? t.shareOffer : t.shareNeed}>
        <View style={styles.shareRow}>
          {share.map((s) => (
            <Pressable
              key={s.label}
              accessibilityRole="button"
              style={styles.shr}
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
              <Text style={[text.pbShare, styles.center]}>{s.label}</Text>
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
        <Note icon="lock" style={styles.mt16}>
          {t.noAddress}
        </Note>
      </Sheet>
    </Screen>
  );
}

/** 'Mari Haugen' -> 'Mari H.' – how a helper is named on cards. */
function shortName(full: string): string {
  const [first, ...rest] = full.trim().split(/\s+/);
  const last = rest[rest.length - 1];
  return last ? `${first} ${last.charAt(0)}.` : (first ?? '');
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', paddingHorizontal: 12, minHeight: 52, alignItems: 'center' },
  content: { paddingBottom: 30 },
  px: { paddingHorizontal: screenPadding },
  center: { textAlign: 'center' },
  hero: { alignItems: 'center', paddingTop: 24, paddingHorizontal: screenPadding },
  h1: { marginTop: 26, textAlign: 'center' },
  li: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18 },
  lb: { flex: 1, minWidth: 0, gap: 2 },
  price: { fontFamily: text.rowTitle.fontFamily, color: colors.ink, marginTop: 2 },
  card: { marginTop: 28 },
  next: { marginTop: 18 },
  noRing: {},
  st: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16 },
  line: { borderTopWidth: 1, borderTopColor: colors.line2 },
  mt12: { marginTop: 12 },
  mt16: { marginTop: 16 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, marginTop: 4, alignSelf: 'flex-start' },
  pay: { marginTop: 10, marginHorizontal: screenPadding },
  homeBtn: { flex: 1 },
  seeBtn: { flex: 1.4 },
  loading: { alignItems: 'center', gap: 20, paddingTop: 40, paddingHorizontal: screenPadding },
  err: { alignItems: 'center', gap: 16, paddingTop: 60, paddingHorizontal: screenPadding },
  shareRow: { flexDirection: 'row', gap: 4, paddingTop: 4 },
  shr: { flex: 1, alignItems: 'center', gap: 8, paddingVertical: 4, minHeight: 44 },
  shrIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  board: { marginTop: 18, borderWidth: 1, borderColor: colors.line2 },
});

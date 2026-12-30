import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import type { AreaPhoto } from '@/domain/community';
import { useAddAreaPhoto, useAreaPhotos, useLikeAreaPhoto } from '@/api/communityQueries';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { pickAndUpload } from '@/lib/uploads';
import { serverMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';
import { haptics } from '@/lib/haptics';
import { weekdayLong } from '@/lib/datetime';
import { HEADING_2 } from '@/lib/a11yLevel';
import { HomeTabBar } from '@/components/HomeTabBar';
import { colors, fonts, radius, screenPadding, shadow, text } from '@/theme/theme';
import { Image } from '@/components/ui/Image';
import { Button, Chip, EmptyState, Field, Icon, IconButton, Input, Pill, Screen, Sheet, SubHeader } from '@/components/ui';

type Sort = 'top' | 'new';
/** The grid shows this many before «Vis {rest} til». */
const PREVIEW = 4;
/** A photo stays in the running for 7 days; the next one can be sent after that (0176). */
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** «Send inn» waits for a title of three letters. */
const TITLE_MIN = 3;
/** `.ub-g` gap between the two columns. */
const GRID_GAP = 12;

/**
 * «Ukas bilde» (Ny-UkasBilde): the leading photo, this week's photos by hearts or newest, «Vis {rest} til», and
 * «Send inn bilde» (one a week).
 */
export function AreaPhotosScreen() {
  const router = useRouter();
  const me = useCurrentUser();
  const { municipality } = useLocationScope();
  const kommune = me.municipality || municipality || '';
  const x = nb.xFelles2.photos;
  const photos = useAreaPhotos(kommune).data ?? [];
  const like = useLikeAreaPhoto(kommune);
  const add = useAddAreaPhoto(kommune);
  const [sort, setSort] = useState<Sort>('top');
  const [all, setAll] = useState(false);
  const [sheet, setSheet] = useState<'up' | 'how' | null>(null);
  const [picked, setPicked] = useState<{ path: string; url: string } | null>(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  // two equal columns, also when the week has an odd number of photos (a lone one must not stretch full width)
  const cell = (useWindowDimensions().width - screenPadding * 2 - GRID_GAP) / 2;

  // the server lists the week with the most hearts first; that one leads
  const lead = photos[0];
  const rest = photos.slice(1);
  const sorted = sort === 'top' ? rest : [...rest].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const shown = all ? sorted : sorted.slice(0, PREVIEW);
  const mineThisWeek = photos.filter((p) => p.profileId === me.id).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));

  const heart = (p: AreaPhoto) => {
    haptics.light();
    like.mutate(p.id, { onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)) });
  };
  const openUpload = () => {
    if (mineThisWeek) {
      toast.info(x.againOn(weekdayLong(new Date(Date.parse(mineThisWeek.createdAt) + WEEK_MS).toISOString()).toLowerCase()));
      return;
    }
    setPicked(null);
    setCaption('');
    setSheet('up');
  };
  const pick = async () => {
    if (!me.id || busy) return;
    setBusy(true);
    try {
      const r = await pickAndUpload({ bucket: 'listing-images', folder: me.id, source: 'library' });
      if (r) setPicked({ path: r.path, url: r.publicUrl });
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError));
    } finally {
      setBusy(false);
    }
  };
  const send = () => {
    if (!picked) return;
    add.mutate(
      { path: picked.path, caption: caption.trim() },
      {
        onSuccess: () => {
          haptics.success();
          toast.success(x.sent, { icon: 'check' });
          setSheet(null);
          setSort('new');
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.genericError)),
      },
    );
  };

  return (
    <Screen
      scroll
      white
      spacer="nav"
      header={<SubHeader title={x.title} onBack={back} right={<IconButton icon="info" variant="flat" accessibilityLabel={x.howA11y} onPress={() => setSheet('how')} testID="photos-how" />} />}
      footer={me.isYouth ? undefined : <HomeTabBar active="fellesskap" />}
      testID="area-photos"
    >
      <Text style={[text.meta, styles.lead]}>{x.lead}</Text>

      {lead ? (
        // `.ub-lead`
        <View style={styles.leadPhoto} testID="photos-lead">
          <Image source={{ uri: lead.url }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={lead.caption || x.untitled} />
          <View style={styles.shade} pointerEvents="none" />
          <View style={styles.leadTag}>
            <Pill label={x.leading} tone="lime" />
          </View>
          <View style={styles.leadText}>
            <Text style={styles.leadTitle} numberOfLines={2}>
              {lead.caption || x.untitled}
            </Text>
            <Text style={styles.leadBy}>{x.by(lead.by, kommune)}</Text>
          </View>
          <Heart photo={lead} big onPress={() => heart(lead)} />
        </View>
      ) : (
        <EmptyState icon="camera" title={x.emptyTitle} body={x.emptyBody} />
      )}

      {photos.length ? (
        <>
          <View style={styles.hd}>
            <Text style={text.sectionTitle} {...HEADING_2}>
              {x.heading(photos.length)}
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow} contentContainerStyle={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={x.sortA11y}>
            {(['top', 'new'] as Sort[]).map((s) => (
              <Chip key={s} role="radio" size="sm" label={s === 'top' ? x.sortTop : x.sortNew} selected={sort === s} onPress={() => setSort(s)} style={styles.chip} testID={`photos-sort-${s}`} />
            ))}
          </ScrollView>
          <View style={styles.grid}>
            {shown.map((p) => (
              // `.ub-it`
              <View key={p.id} style={{ width: cell }} testID={`photo-${p.id}`}>
                <View style={styles.ph}>
                  <Image source={{ uri: p.url }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={p.caption || x.untitled} />
                  <Heart photo={p} onPress={() => heart(p)} />
                </View>
                <Text style={styles.itemTitle} numberOfLines={2}>
                  {p.caption || x.untitled}
                </Text>
                <Text style={styles.itemBy} numberOfLines={1}>
                  {p.by}
                </Text>
              </View>
            ))}
          </View>
          {sorted.length > PREVIEW ? (
            <View style={styles.pad16}>
              <Button label={all ? x.fewer : x.more(sorted.length - PREVIEW)} variant="white" block onPress={() => setAll(!all)} testID="photos-more" />
            </View>
          ) : null}
        </>
      ) : null}

      <View style={styles.pad12}>
        <Button label={mineThisWeek ? x.sentThisWeek : x.send} icon="camera" block onPress={openUpload} testID="photos-send" />
      </View>

      <Sheet visible={sheet === 'up'} onClose={() => setSheet(null)} title={x.sheet}>
        <Pressable accessibilityRole="button" accessibilityLabel={x.pick} onPress={() => void pick()} style={[styles.up, picked && styles.upPicked]} testID="photos-pick">
          {picked ? (
            <Image source={{ uri: picked.url }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
          ) : (
            <>
              <Icon name="image" size={26} color={colors.ink} />
              <Text style={styles.upText}>{x.pick}</Text>
            </>
          )}
        </Pressable>
        <Field label={x.titleLabel} style={styles.mt14}>
          <Input value={caption} onChangeText={setCaption} maxLength={40} placeholder={x.titlePh} accessibilityLabel={x.titleLabel} testID="photos-title" />
        </Field>
        <Text style={[text.meta, styles.mt8]}>{x.rules}</Text>
        <Button
          label={x.submit}
          block
          disabled={!picked || caption.trim().length < TITLE_MIN}
          loading={add.isPending || busy}
          onPress={send}
          style={styles.mt16}
          testID="photos-submit"
        />
      </Sheet>

      <Sheet visible={sheet === 'how'} onClose={() => setSheet(null)} title={x.howTitle}>
        <Text style={styles.howBody}>{x.howBody(kommune)}</Text>
        <Button label={x.ok} block onPress={() => setSheet(null)} style={styles.mt16} />
      </Sheet>
    </Screen>
  );
}

/** `.ub-ht`: the heart and its count on a photo; red heart once I have given one. */
function Heart({ photo: p, big = false, onPress }: { photo: AreaPhoto; big?: boolean; onPress: () => void }) {
  const x = nb.xFelles2.photos;
  const title = p.caption || x.untitled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: p.mine }}
      accessibilityLabel={`${p.mine ? x.unheartA11y(title) : x.heartA11y(title)}, ${nb.felles.photos.likes(p.likes)}`}
      onPress={onPress}
      style={[styles.heart, big ? styles.heartBig : styles.heartSmall]}
      testID={`photo-heart-${p.id}`}
    >
      <Icon name="heart" size={big ? 20 : 17} color={p.mine ? colors.heart : colors.ink} filled={p.mine} />
      <Text style={[styles.heartN, !big && styles.heartNSmall]}>{String(p.likes)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mt8: { marginTop: 8 },
  mt14: { marginTop: 14 },
  mt16: { marginTop: 16 },
  lead: { marginHorizontal: screenPadding, marginBottom: 12 },
  // `.ub-lead`
  leadPhoto: { marginTop: 4, marginHorizontal: screenPadding, height: 300, borderRadius: radius.sheet, overflow: 'hidden', backgroundColor: colors.warm },
  shade: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.ubShade },
  leadTag: { position: 'absolute', left: 14, top: 14 },
  leadText: { position: 'absolute', left: 16, right: 70, bottom: 16 },
  leadTitle: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, color: colors.white },
  leadBy: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 16, color: colors.onInk86, marginTop: 4 },
  heart: { position: 'absolute', alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: colors.ubHeart },
  heartBig: { right: 14, bottom: 14, width: 52, height: 56, borderRadius: radius.thumb },
  heartSmall: { right: 8, bottom: 8, width: 44, height: 48, borderRadius: 14 },
  heartN: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 15, color: colors.ink },
  heartNSmall: { fontSize: 12, lineHeight: 14 },
  hd: { paddingTop: 22, paddingHorizontal: screenPadding },
  chipsRow: { flexGrow: 0 },
  chips: { gap: 8, paddingTop: 14, paddingBottom: 4, paddingHorizontal: screenPadding },
  chip: { minHeight: 34 },
  // `.ub-g`: two columns
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP, paddingTop: 12, paddingHorizontal: screenPadding },
  ph: { aspectRatio: 4 / 5, borderRadius: radius.thumb, overflow: 'hidden', backgroundColor: colors.warm },
  itemTitle: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17.5, color: colors.ink, marginTop: 8 },
  itemBy: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.mute, marginTop: 2 },
  pad16: { paddingTop: 16, paddingHorizontal: screenPadding },
  pad12: { paddingTop: 12, paddingHorizontal: screenPadding },
  // `.ub-up`
  up: { height: 220, borderRadius: 18, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden', ...shadow.ringSand },
  upPicked: { boxShadow: undefined },
  upText: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16, color: colors.ink },
  howBody: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute },
});

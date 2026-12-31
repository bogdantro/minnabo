/**
 * Rediger profil → Portefølje (design/final-2027/source/Ny-RedigerProfil.html `.rp-pf`, `.rp-ba`): two cards a row,
 * each a «Før» and «Etter» photo side by side with what was done under them, a ✕ to remove, and a warm «Legg til»
 * tile that opens «Legg til i porteføljen». Saved right away (not with the page's «Lagre»), as before; removing
 * acts at once with «Angre» in the toast.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from '@/components/ui/Image';
import nb from '@/i18n/nb';
import type { PortfolioItem } from '@/domain/types';
import { useAddPortfolioItem, usePortfolio, useRemovePortfolioItem } from '@/api/queries';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { pickAndUpload } from '@/lib/uploads';
import { colors, hitSlopFor, radius, shadow, sizes, text } from '@/theme/theme';
import { Button, Field, Icon, Input, PressableScale, ScaleIn, Sheet, Spinner } from '@/components/ui';

export const PORTFOLIO_MAX = 9;
const t = nb.xMeg.edit;
/** «Hva gjorde du?» – at least this many letters (design `pt.trim().length < 3`), at most 40. */
const TITLE_MIN = 3;
const TITLE_MAX = 40;
const PLACE_MAX = 40;
const CAPTION_MAX = 240;
/** The ✕ on a card is 28 pt; it reaches 44 with an invisible hit area. */
const REMOVE_SIZE = 28;

type Shot = { path: string; uri: string };

export function PortfolioManager({ userId, toastBottom }: { userId: string; toastBottom?: number }) {
  const { data } = usePortfolio(userId || undefined);
  const add = useAddPortfolioItem();
  const remove = useRemovePortfolioItem();
  const items = data ?? [];
  const [open, setOpen] = useState(false);

  const del = (item: PortfolioItem) => {
    haptics.light();
    remove.mutate(item.id, {
      onSuccess: () =>
        toast.success(t.pfRemoved, {
          icon: 'trash',
          bottom: toastBottom,
          // the photos are still stored, so «Angre» puts the same job back
          action: {
            label: nb.xMeg.mine.undo,
            onPress: () => add.mutate({ title: item.title, afterPath: item.afterUrl, beforePath: item.beforeUrl, place: item.place, caption: item.caption }),
          },
        }),
      onError: () => toast.error(nb.toast.genericError, { bottom: toastBottom }),
    });
  };

  // two cards a row (no CSS grid in RN): the add tile takes the next free cell
  const cells: (PortfolioItem | 'add')[] = [...items, ...(items.length < PORTFOLIO_MAX ? ['add' as const] : [])];
  const rows = Array.from({ length: Math.ceil(cells.length / 2) }, (_, r) => cells.slice(r * 2, r * 2 + 2));

  return (
    <>
      <View style={styles.grid}>
        {rows.map((row, r) => (
          <View key={r} style={styles.row}>
            {[0, 1].map((c) => {
              const cell = row[c];
              if (!cell) return <View key={c} style={styles.flex} />;
              if (cell === 'add') {
                return (
                  <PressableScale key="add" accessibilityRole="button" accessibilityLabel={t.pfSheet} onPress={() => setOpen(true)} style={[styles.flex, styles.add]}>
                    <Icon name="plus" size={22} color={colors.ink} />
                    <Text style={text.rpPfTitle}>{t.pfAdd}</Text>
                  </PressableScale>
                );
              }
              return (
                <ScaleIn key={cell.id} style={styles.flex}>
                  <View style={[styles.card, shadow.ringIb]}>
                    <View style={styles.ba}>
                      {cell.beforeUrl ? <Half uri={cell.beforeUrl} tag={t.before} /> : null}
                      <Half uri={cell.afterUrl} tag={t.after} />
                    </View>
                    <Text style={[text.rpPfTitle, styles.cardTitle]} numberOfLines={2}>
                      {cell.title}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.pfRemoveA11y(cell.title)}
                    onPress={() => del(cell)}
                    hitSlop={hitSlopFor(REMOVE_SIZE)}
                    style={styles.x}
                  >
                    <Icon name="x" size={12} color={colors.ink} />
                  </Pressable>
                </ScaleIn>
              );
            })}
          </View>
        ))}
      </View>

      <AddSheet
        visible={open}
        userId={userId}
        saving={add.isPending}
        onClose={() => setOpen(false)}
        onSave={(input) =>
          add.mutate(input, {
            onSuccess: () => {
              setOpen(false);
              haptics.success();
              toast.success(t.pfAdded, { icon: 'image', bottom: toastBottom });
            },
            onError: (e) => toast.error(serverMessage(e, nb.toast.genericError), { bottom: toastBottom }),
          })
        }
      />
    </>
  );
}

/** One half of a card: the photo with its «Før» / «Etter» tag. */
function Half({ uri, tag }: { uri: string; tag: string }) {
  return (
    <View style={styles.half}>
      <Image source={{ uri }} style={StyleSheet.absoluteFill} accessibilityLabel={tag} />
      <Text style={[text.rpTag, styles.tag]}>{tag}</Text>
    </View>
  );
}

function AddSheet({
  visible,
  userId,
  saving,
  onClose,
  onSave,
}: {
  visible: boolean;
  userId: string;
  saving: boolean;
  onClose: () => void;
  onSave: (input: { title: string; afterPath: string; beforePath?: string; place?: string; caption?: string }) => void;
}) {
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [caption, setCaption] = useState('');
  const [before, setBefore] = useState<Shot | null>(null);
  const [after, setAfter] = useState<Shot | null>(null);
  const [busy, setBusy] = useState<'before' | 'after' | null>(null);

  const pick = async (which: 'before' | 'after') => {
    if (busy || !userId) return;
    setBusy(which);
    try {
      const res = await pickAndUpload({ bucket: 'listing-images', folder: userId, source: 'library', video: true });
      if (res) (which === 'before' ? setBefore : setAfter)({ path: res.publicUrl, uri: res.localUri ?? res.publicUrl });
    } catch (e) {
      toast.error(serverMessage(e, nb.toast.genericError));
    } finally {
      setBusy(null);
    }
  };

  // the design asks for both photos and a short title before «Legg til» wakes up
  const ready = !!before && !!after && title.trim().length >= TITLE_MIN;
  const save = () => {
    if (!ready || !after) return;
    onSave({ title: title.trim(), afterPath: after.path, beforePath: before?.path, place: place.trim() || undefined, caption: caption.trim() || undefined });
    setTitle('');
    setPlace('');
    setCaption('');
    setBefore(null);
    setAfter(null);
  };

  const slot = (which: 'before' | 'after', shot: Shot | null) => (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={which === 'before' ? t.pfPickBefore : t.pfPickAfter}
      onPress={() => void pick(which)}
      style={styles.pick}
    >
      {shot ? <Image source={{ uri: shot.uri }} style={StyleSheet.absoluteFill} /> : null}
      {busy === which ? <Spinner size={18} color={colors.ink} /> : !shot ? <Icon name="camera" size={20} color={colors.ink} /> : null}
      {shot ? (
        <Text style={[text.rpTag, styles.pickTag]}>{which === 'before' ? t.before : t.after}</Text>
      ) : (
        <Text style={text.rpPfTitle}>{which === 'before' ? t.pfPickBefore : t.pfPickAfter}</Text>
      )}
    </PressableScale>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={t.pfSheet} scroll>
      <View style={styles.picks}>
        {slot('before', before)}
        {slot('after', after)}
      </View>
      <Field label={t.pfTitle} style={styles.mt16}>
        <Input value={title} onChangeText={setTitle} maxLength={TITLE_MAX} placeholder={t.pfTitlePh} accessibilityLabel={t.pfTitle} />
      </Field>
      {/* kept from before the final design: where and a few words, shown on Profil (docs/LEFT_OUT.md) */}
      <Field label={t.pfPlace} hint={t.optional} style={styles.mt16}>
        <Input value={place} onChangeText={setPlace} maxLength={PLACE_MAX} placeholder={t.pfPlacePh} accessibilityLabel={t.pfPlace} />
      </Field>
      <Field label={t.pfCaption} hint={t.optional} style={styles.mt16}>
        <Input value={caption} onChangeText={setCaption} maxLength={CAPTION_MAX} placeholder={t.pfCaptionPh} multiline accessibilityLabel={t.pfCaption} />
      </Field>
      <Button label={t.pfAdd} loading={saving} disabled={!ready || !!busy} onPress={save} style={styles.mt16} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  mt16: { marginTop: 16 },
  grid: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  // `.rp-pf .it` – radius 14, 1 px #DCDDE3 ring
  card: { borderRadius: radius.rpGroup, overflow: 'hidden', backgroundColor: colors.white },
  ba: { flexDirection: 'row', height: sizes.rpPfPhoto },
  half: { flex: 1, backgroundColor: colors.warm },
  tag: { position: 'absolute', left: 5, bottom: 5, minHeight: 18, paddingHorizontal: 6, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.galleryCap },
  cardTitle: { paddingVertical: 8, paddingHorizontal: 10 },
  x: {
    position: 'absolute',
    right: 6,
    top: 6,
    width: REMOVE_SIZE,
    height: REMOVE_SIZE,
    borderRadius: REMOVE_SIZE / 2,
    backgroundColor: colors.onInk86,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // `.rp-pf .add` – warm, 1.5 px sand ring
  add: {
    minHeight: sizes.rpPfAdd,
    borderRadius: radius.rpGroup,
    backgroundColor: colors.warm,
    borderWidth: 1.5,
    borderColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  picks: { flexDirection: 'row', gap: 10 },
  pick: {
    flex: 1,
    height: sizes.rpPick,
    borderRadius: radius.rpGroup,
    backgroundColor: colors.warm,
    borderWidth: 1.5,
    borderColor: colors.sand,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pickTag: { position: 'absolute', left: 8, bottom: 8, minHeight: 22, lineHeight: 22, paddingHorizontal: 8, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.galleryCap },
});

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useUpdateProfile } from '@/api/queries';
import nb from '@/i18n/nb';
import { serverMessage } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import { pickAndUpload } from '@/lib/uploads';
import { colors, fonts } from '@/theme/theme';
import { Icon, OptionRow, Sheet, Spinner } from '@/components/ui';
import { Image } from '@/components/ui/Image';

const t = nb.xUng.meg;
/** `.up-h .xav` – 88 pt face with a 30 pt ink camera badge in its corner, ringed 3 pt in white. */
const FACE = 88;
const CAM = 30;
const CAM_RING = 3;
const CAM_BOX = CAM + CAM_RING * 2;

/**
 * The youth account's profile picture on Meg (Ny-UngProfil). A tap opens «Profilbilde» with the same two choices
 * as for adults, «Ta bilde» and «Velg fra bilder» (change log §2), plus «Fjern bildet» when there is one. The
 * choice is saved at once: the youth app has no «Rediger profil» page with a save button.
 */
export function YouthPhoto({ userId, initials, uri }: { userId: string; initials: string; uri?: string | null }) {
  const update = useUpdateProfile();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = (avatarPath: string | null, done: string, icon: 'camera' | 'image' | 'trash') =>
    update.mutate(
      { avatarPath },
      {
        onSuccess: () => {
          haptics.success();
          toast.success(done, { icon });
        },
        onError: (e) => toast.error(serverMessage(e, nb.toast.avatarFailed)),
        onSettled: () => setBusy(false),
      },
    );

  const pick = async (source: 'camera' | 'library') => {
    setOpen(false);
    if (!userId) return;
    setBusy(true);
    try {
      const res = await pickAndUpload({ bucket: 'avatars', folder: userId, source });
      if (!res) {
        setBusy(false);
        return;
      }
      save(res.path, t.photoSaved, source === 'camera' ? 'camera' : 'image');
    } catch (e) {
      setBusy(false);
      toast.error(serverMessage(e, nb.toast.avatarFailed));
    }
  };

  const remove = () => {
    setOpen(false);
    setBusy(true);
    save(null, t.photoRemoved, 'trash');
  };

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t.changePhoto} onPress={() => setOpen(true)} disabled={busy} style={styles.face}>
        {uri ? (
          <Image source={{ uri }} style={styles.img} accessibilityIgnoresInvertColors />
        ) : (
          <Text style={styles.ini} maxFontSizeMultiplier={1.2}>
            {initials.slice(0, 2).toUpperCase()}
          </Text>
        )}
        <View style={styles.cam}>{busy ? <Spinner size={14} color={colors.white} /> : <Icon name="camera" size={14} color={colors.white} />}</View>
      </Pressable>

      {/* a picker: no ✕, it closes on a choice or a tap outside (change log › sheets) */}
      <Sheet visible={open} onClose={() => setOpen(false)} title={t.photoTitle} kind="menu" testID="youth-photo-sheet">
        <OptionRow icon="camera" title={t.takePhoto} onPress={() => void pick('camera')} />
        <OptionRow icon="image" title={t.pickPhoto} onPress={() => void pick('library')} last={!uri} />
        {uri ? <OptionRow icon="trash" title={t.removePhoto} danger onPress={remove} last /> : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  face: { width: FACE, height: FACE, borderRadius: FACE / 2, backgroundColor: colors.blueT, alignItems: 'center', justifyContent: 'center' },
  img: { width: FACE, height: FACE, borderRadius: FACE / 2 },
  ini: { fontFamily: fonts.display, fontSize: 26, color: colors.ink2 },
  cam: {
    position: 'absolute',
    right: -2 - CAM_RING,
    bottom: -2 - CAM_RING,
    width: CAM_BOX,
    height: CAM_BOX,
    borderRadius: CAM_BOX / 2,
    backgroundColor: colors.ink,
    borderWidth: CAM_RING,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

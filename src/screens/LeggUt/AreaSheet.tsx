/**
 * «Velg område» (design/final-2027/source/Ny-LeggUt.html, `sArea`): «Bruk der jeg er nå», the kommune chips and
 * every area of the kommune at once as radio rows (change log round 11: no search, no «Vis flere»). «Hele
 * <kommune>» is stored as area = kommune. Picking a row closes the sheet.
 */
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import nb from '@/i18n/nb';
import { useNabolagList } from '@/api/queries';
import { LAUNCH_KOMMUNER, WHOLE_KOMMUNE, profileAreas } from '@/data/kommuner';
import { colors, text } from '@/theme/theme';
import { Chip, Icon, Radio, Sheet, Spinner } from '@/components/ui';
import { ChipWrap } from './wzKit';

const t = nb.xLeggUt.wz;

/** The kommune's areas: the nabolag list from the server, else the built-in list; a saved odd area stays. */
export function useAreaChoices(kommune: string, area: string): string[] {
  const nabolag = useNabolagList(kommune);
  return useMemo(() => {
    const fromDb = (nabolag.data ?? []).map((n) => n.place).filter(Boolean);
    const base = fromDb.length ? fromDb : profileAreas(kommune).filter((a) => a !== WHOLE_KOMMUNE);
    const saved = area && area !== kommune ? area.split(', ').filter((a) => a && a !== kommune) : [];
    return [...new Set([...base, ...saved])];
  }, [nabolag.data, kommune, area]);
}

export function AreaSheet({ visible, onClose, kommune, area, areas, onKommune, onArea, onLocate, locating }: {
  visible: boolean;
  onClose: () => void;
  kommune: string;
  area: string;
  areas: string[];
  onKommune: (k: string) => void;
  /** the area name, or the kommune itself for «Hele <kommune>» */
  onArea: (a: string) => void;
  onLocate: () => void;
  locating: boolean;
}) {
  const kommuner = [...new Set([...(kommune ? [kommune] : []), ...LAUNCH_KOMMUNER])];
  const rows = [...areas, ...(kommune ? [kommune] : [])];
  return (
    <Sheet visible={visible} onClose={onClose} kind="menu" title={t.areaSheet} scroll>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: locating }}
        onPress={onLocate}
        style={({ pressed }) => [styles.opt, styles.line, pressed && styles.pressed]}
      >
        <View style={styles.ic}>{locating ? <Spinner size={18} /> : <Icon name="locate" size={20} color={colors.ink} />}</View>
        <View style={styles.flex}>
          <Text style={text.wzOptB}>{t.locate}</Text>
          <Text style={text.wzOptS}>{locating ? t.locating : t.locateSub}</Text>
        </View>
      </Pressable>
      {kommuner.length > 1 ? (
        <ChipWrap label={t.kommune} style={styles.kommuner}>
          {kommuner.map((k) => (
            <Chip key={k} label={k} role="radio" selected={kommune === k} onPress={() => onKommune(k)} />
          ))}
        </ChipWrap>
      ) : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={t.areaSheet}>
        {rows.map((a, i) => {
          const on = area === a;
          const label = a === kommune ? t.whole(kommune) : a;
          return (
            <Pressable
              key={a}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: on }}
              onPress={() => {
                onArea(a);
                onClose();
              }}
              style={({ pressed }) => [styles.opt, i < rows.length - 1 && styles.line, pressed && styles.pressed]}
            >
              <Text style={[text.wzOptB, styles.flex]} numberOfLines={2}>
                {label}
              </Text>
              <Radio selected={on} />
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  // `.xopt` – 15 px rows with a 1 px rule between them
  opt: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, paddingHorizontal: 2, minHeight: 44 },
  line: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  ic: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  kommuner: { marginTop: 14, marginBottom: 4 },
});

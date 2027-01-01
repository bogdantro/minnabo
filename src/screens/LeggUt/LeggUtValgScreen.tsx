/**
 * «Hva vil du legge ut?» (design/final-2027/source/Ny-LeggUtValg.html) – opened by the raised «+» in the tab bar
 * (product rule 2): «Fortsett utkastet», «Jeg trenger hjelp» (oppdrag wizard), «Jeg kan hjelpe» (offer wizard),
 * «Til Fellesskap» (Innlegg, Arrangement, Låne ut, Gi bort) and «Slik fungerer det».
 *
 * A youth account sees «Jeg trenger hjelp» locked: they can't post oppdrag (rule 5, enforced in the database).
 * Deleting the draft can be undone from the toast.
 */
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import nb from '@/i18n/nb';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { toast } from '@/lib/toast';
import { colors, radius, safeTopExtra, screenPadding, text, type CategoryId } from '@/theme/theme';
import { Button, Icon, IconButton, Screen, Sheet, type IconName } from '@/components/ui';
import { draftHasContent, wizardDraft, type SavedDraft } from './wizardModel';
import { offerDraft, offerDraftHasContent, type OfferDraft } from './offerModel';

const t = nb.xLeggUt.valg;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The newest unfinished post on the phone – an oppdrag or a «Tilbyr hjelp». */
type Draft = { kind: 'need'; d: SavedDraft } | { kind: 'offer'; d: OfferDraft };

/** «i dag», «i går», «for 3 dager siden» (calendar days, local time). */
export function savedWhen(iso: string, now = new Date()): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const n = Math.round((day(now) - day(new Date(iso))) / DAY_MS);
  return n <= 0 ? t.draftToday : n === 1 ? t.draftYesterday : t.draftDays(n);
}

export function LeggUtValgScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const youth = me.accountReady && me.isYouth;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [how, setHow] = useState(false);

  useEffect(() => {
    let alive = true;
    void Promise.all([wizardDraft.list(), offerDraft.load()]).then(([needs, offer]) => {
      if (!alive) return;
      const need = needs.find(draftHasContent);
      const o = offer && offerDraftHasContent(offer.form) ? offer : null;
      // a youth can't finish an oppdrag, so only their offer draft is offered
      const pick: Draft | null =
        need && !youth && (!o || need.updatedAt >= o.updatedAt) ? { kind: 'need', d: need } : o ? { kind: 'offer', d: o } : null;
      setDraft(pick);
    });
    return () => {
      alive = false;
    };
  }, [youth]);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  // the chooser goes off the history, so «Tilbake» in the wizard returns to where «+» was tapped
  const open = (href: string) => router.replace(href as never);

  const draftTitle = draft ? (draft.kind === 'need' ? draft.d.state.title : draft.d.form.title).trim() || t.draftUntitled : '';
  const continueDraft = () => {
    if (!draft) return;
    open(draft.kind === 'need' ? `/legg-ut?utkast=${draft.d.id}` : '/legg-ut/tilbyr?utkast=1');
  };
  const removeDraft = async () => {
    if (!draft) return;
    const gone = draft;
    setDraft(null);
    if (gone.kind === 'need') await wizardDraft.clear(gone.d.id);
    else await offerDraft.clear();
    toast.success(t.draftRemoved, {
      icon: 'trash',
      action: {
        label: t.undo,
        onPress: () => {
          void (gone.kind === 'need' ? wizardDraft.save(gone.d.state, gone.d.step, gone.d.id) : offerDraft.save(gone.d.form, gone.d.step));
          setDraft(gone);
        },
      },
    });
  };

  const header = (
    <View style={[styles.hd, { paddingTop: insets.top + safeTopExtra }]}>
      <Text style={[text.wzH1, styles.flex]} accessibilityRole="header">
        {t.title}
      </Text>
      <IconButton icon="x" variant="flat" accessibilityLabel={t.close} onPress={close} />
    </View>
  );

  return (
    <Screen header={header}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.body, { paddingBottom: 40 + insets.bottom }]}>
        {draft ? (
          <View style={styles.draft}>
            <Icon name="edit" size={20} color={colors.ink} />
            <View style={styles.flex}>
              <Text style={text.lvDraftB}>{t.draftTitle}</Text>
              <Text style={[text.lvDraftS, styles.mt2]} numberOfLines={2}>
                {t.draftSub(draftTitle, savedWhen(draft.d.updatedAt))}
              </Text>
            </View>
            <Button label={t.draftGo} size="sm" variant="ink" block={false} onPress={continueDraft} />
            <IconButton icon="x" variant="flat" accessibilityLabel={t.draftRemove} onPress={() => void removeDraft()} />
          </View>
        ) : null}

        <BigCard
          tone="need"
          icon="hand"
          title={t.needTitle}
          sub={youth ? t.lockedSub : t.needSub}
          chips={t.needChips}
          locked={youth}
          onPress={() => open('/legg-ut')}
        />
        <BigCard tone="offer" icon="sparkle" title={t.offerTitle} sub={t.offerSub} chips={t.offerChips} onPress={() => open('/legg-ut/tilbyr')} />

        <Text style={[text.xaGh, styles.gh]}>{t.felles}</Text>
        <View style={styles.grid}>
          {t.fellesTiles.map(([icon, label, kind]) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              onPress={() => open(`/fellesskap?skriv=${kind}&n=${Date.now()}`)}
              style={({ pressed }) => [styles.sm, pressed && styles.pressed]}
            >
              <Icon name={icon as IconName} size={22} color={colors.ink} />
              <Text style={[text.lvSm, styles.flex]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable accessibilityRole="button" onPress={() => setHow(true)} style={({ pressed }) => [styles.how, pressed && styles.pressed]}>
          <Text style={text.wzLink}>{t.how}</Text>
        </Pressable>
      </ScrollView>

      <Sheet visible={how} onClose={() => setHow(false)} title={t.how}>
        {t.howSteps.map(([b, s], i) => (
          <View key={b} style={styles.st}>
            <View style={styles.n}>
              <Text style={text.lvStN}>{i + 1}</Text>
            </View>
            <View style={styles.flex}>
              <Text style={text.lvStB}>{b}</Text>
              <Text style={[text.lvStS, styles.mt2]}>{s}</Text>
            </View>
          </View>
        ))}
        <Button label={t.ok} variant="ink" onPress={() => setHow(false)} style={styles.mt12} />
      </Sheet>
    </Screen>
  );
}

/** `.lv-big` – the ink «Jeg trenger hjelp» card, or the white «Jeg kan hjelpe» card, with example chips. */
function BigCard({ tone, icon, title, sub, chips, locked, onPress }: {
  tone: 'need' | 'offer';
  icon: IconName;
  title: string;
  sub: string;
  chips: readonly (readonly [string, string])[];
  locked?: boolean;
  onPress: () => void;
}) {
  const need = tone === 'need';
  const fg = need ? colors.white : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      accessibilityState={{ disabled: !!locked }}
      disabled={locked}
      onPress={onPress}
      style={({ pressed }) => [styles.big, need ? styles.bigNeed : styles.bigOffer, locked && styles.locked, pressed && styles.pressed]}
    >
      <View style={styles.tp}>
        <View style={[styles.ic, !need && styles.icOffer]}>
          <Icon name={locked ? 'lock' : icon} size={24} color={colors.ink} />
        </View>
        <View style={styles.flex}>
          <Text style={[text.lvBigB, { color: fg }]}>{title}</Text>
          <Text style={[text.lvBigS, styles.bigSub, { color: fg }]}>{sub}</Text>
        </View>
        {locked ? null : (
          <View style={styles.ar}>
            <Icon name="right" size={20} color={fg} />
          </View>
        )}
      </View>
      {/* examples only – the whole card is the button (no button inside a button) */}
      {/* three chips share the width inside the card's padding, so none reaches the edge */}
      <View style={styles.qs}>
        {chips.map(([cat, label]) => (
          <View key={label} style={[styles.q, need ? styles.qNeed : styles.qOffer]}>
            <Icon name={cat as CategoryId} size={15} color={fg} />
            <Text style={[text.lvQ, styles.qText, { color: fg }]} numberOfLines={1}>
              {label}
            </Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.75 },
  mt2: { marginTop: 2 },
  mt12: { marginTop: 12 },
  // `.lv-hd` – padding 8 8 0 20
  hd: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: screenPadding, paddingRight: 8, paddingBottom: 0, backgroundColor: colors.bg },
  // `.lv-b` – padding 8 20 40
  body: { paddingHorizontal: screenPadding, paddingTop: 8 },
  // `.lv-draft` – lime tint, radius 20
  draft: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 24, paddingVertical: 12, paddingLeft: 14, paddingRight: 6, borderRadius: 20, backgroundColor: colors.limeT },
  // `.lv-big` – padding 18, radius 24
  big: { marginTop: 14, padding: 18, borderRadius: 24 },
  bigNeed: { backgroundColor: colors.ink },
  bigOffer: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.ringIb },
  locked: { opacity: 0.55 },
  tp: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ic: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  icOffer: { backgroundColor: colors.limeT },
  bigSub: { marginTop: 3, opacity: 0.75 },
  ar: { opacity: 0.7 },
  qs: { flexDirection: 'row', gap: 6, marginTop: 14, pointerEvents: 'none' },
  q: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 34, paddingHorizontal: 6, borderRadius: radius.pill },
  qText: { flexShrink: 1 },
  qNeed: { backgroundColor: colors.onInk12 },
  qOffer: { backgroundColor: colors.line2 },
  gh: { marginTop: 26, marginBottom: 4 },
  // `.lv-sm` – 2 × 2 row tiles: icon left, label right, 52 high on warm with a sand ring
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  sm: { flexBasis: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.warm, borderWidth: 1, borderColor: colors.sand },
  how: { alignSelf: 'center', marginTop: 20, padding: 12, minHeight: 44, justifyContent: 'center' },
  st: { flexDirection: 'row', gap: 14, paddingVertical: 12 },
  n: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
});

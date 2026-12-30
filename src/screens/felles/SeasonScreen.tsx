import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';
import nb from '@/i18n/nb';
import { SEASONS, SEASON_TASKS, seasonOf, type Season } from '@/content/seasonChecklist';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLocationScope } from '@/lib/locationScope';
import { useLocalSet } from '@/lib/localSet';
import { safePush } from '@/lib/nav';
import { haptics } from '@/lib/haptics';
import { HEADING_2 } from '@/lib/a11yLevel';
import { HomeTabBar } from '@/components/HomeTabBar';
import { colors, fonts, radius, screenPadding, text } from '@/theme/theme';
import { Button, Icon, Screen, SubHeader, Tabs } from '@/components/ui';

const DONE_KEY = 'minnabo.seasonDone.v1';
/** `.ss-ring`: r 15 in a 36 viewBox, so the full circle is 2πr ≈ 94.2. */
const RING = 2 * Math.PI * 15;

/** «Sesongsjekk» (Ny-Sesongsjekk): the four seasons as tabs, the ring hero, ticks kept on the phone, «Få hjelp» opens Legg ut. */
export function SeasonScreen() {
  const router = useRouter();
  const me = useCurrentUser();
  const { municipality } = useLocationScope();
  const place = me.municipality || municipality || '';
  const x = nb.xFelles2.season;
  const now = seasonOf(new Date());
  const [season, setSeason] = useState<Season>(now);
  const [done, toggle] = useLocalSet(DONE_KEY);
  // a tick belongs to this year, so next autumn starts fresh
  const year = new Date().getFullYear();
  const tasks = SEASON_TASKS[season];
  const isDone = (id: string) => done.includes(`${year}:${id}`);
  const count = tasks.filter((t) => isDone(t.id)).length;
  const all = tasks.length > 0 && count === tasks.length;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/fellesskap'));

  return (
    <Screen
      scroll
      white
      spacer="nav"
      header={<SubHeader title={x.title} onBack={back} />}
      footer={me.isYouth ? undefined : <HomeTabBar active="fellesskap" />}
      testID="season"
    >
      <Tabs value={season} onChange={setSeason} style={styles.tabs} tabs={SEASONS.map((s) => ({ value: s, label: nb.felles.season.seasons[s] }))} />

      {/* `.ss-hero` */}
      <View style={styles.hero} testID="season-hero">
        <View style={styles.ring} accessible={false} importantForAccessibility="no-hide-descendants">
          <Svg width={64} height={64} viewBox="0 0 36 36" style={styles.ringSvg}>
            <Circle cx={18} cy={18} r={15} fill="none" stroke={colors.onInk18} strokeWidth={4} />
            {count > 0 ? (
              <Circle cx={18} cy={18} r={15} fill="none" stroke={colors.lime} strokeWidth={4} strokeLinecap="round" strokeDasharray={`${(RING * count) / tasks.length} ${RING}`} />
            ) : null}
          </Svg>
          <Text style={styles.frac}>{`${count}/${tasks.length}`}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.heroTitle} {...HEADING_2}>
            {all ? x.ready(x.the[season]) : x.heroTitle(x.The[season], place)}
          </Text>
          <Text style={styles.heroSub}>{x.progress(count, tasks.length)}</Text>
        </View>
      </View>

      <Text style={[text.groupHead, styles.gh]}>{season === now ? x.now : x.later(x.the[season])}</Text>
      {tasks.map((t) => {
        const ticked = isDone(t.id);
        return (
          // `.ss-t`: wraps so «Få hjelp» moves below instead of squeezing the task into a word-splitting column
          <View key={t.id} style={styles.task} testID={`season-task-${t.id}`}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: ticked }}
              accessibilityLabel={t.title}
              onPress={() => {
                haptics.light();
                toggle(`${year}:${t.id}`);
              }}
              hitSlop={8}
              style={[styles.cb, ticked && styles.cbOn]}
              testID={`season-check-${t.id}`}
            >
              {ticked ? <Icon name="check" size={15} color={colors.white} /> : null}
            </Pressable>
            <View style={styles.taskText}>
              <Text style={[styles.title, ticked && styles.titleDone]}>{t.title}</Text>
              <Text style={styles.why}>{t.why}</Text>
            </View>
            {!ticked ? (
              <Button
                label={x.getHelp}
                variant="fill"
                size="sm"
                block={false}
                accessibilityLabel={x.getHelpA11y(t.title)}
                onPress={() => safePush(`/legg-ut?kategori=${t.category}&tittel=${encodeURIComponent(t.title)}`)}
              />
            ) : null}
          </View>
        );
      })}

      {all ? (
        <View style={styles.done} accessibilityRole="text" testID="season-all-done">
          <Icon name="check" size={18} color={colors.ink} />
          <Text style={styles.doneText}>{x.allDone}</Text>
        </View>
      ) : null}
      <Text style={[text.meta, styles.foot]}>{x.foot}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabs: { marginBottom: 14 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 4, marginHorizontal: screenPadding, padding: 18, borderRadius: radius.hero, backgroundColor: colors.ink },
  ring: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  ringSvg: { position: 'absolute', top: 0, left: 0, transform: [{ rotate: '-90deg' }] },
  frac: { fontFamily: fonts.display, fontSize: 16, lineHeight: 18, color: colors.lime },
  heroTitle: { fontFamily: fonts.display, fontSize: 19, lineHeight: 23, color: colors.white },
  heroSub: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 16, color: colors.onInk75, marginTop: 4 },
  gh: { textTransform: 'uppercase', marginTop: 20, marginBottom: 4, marginHorizontal: screenPadding },
  task: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: screenPadding, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  cb: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: colors.ringInput, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  cbOn: { backgroundColor: colors.ok, borderColor: colors.ok },
  // 100, not more: at normal text an iPhone SE leaves ~117 px, and the button must stay on the right there (2026-11-19)
  taskText: { flex: 1, minWidth: 100 },
  title: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19, color: colors.ink },
  titleDone: { color: colors.mute, textDecorationLine: 'line-through' },
  why: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute, marginTop: 2 },
  done: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, marginHorizontal: screenPadding, padding: 14, borderRadius: radius.m, backgroundColor: colors.limeTint },
  doneText: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  foot: { marginTop: 16, marginHorizontal: screenPadding },
});

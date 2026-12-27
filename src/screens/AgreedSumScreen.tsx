import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import { useAgreedSum, useMyAgreements, useProfile } from '@/api/queries';
import { formatPrice, groupThousands, nok } from '@/domain/price';
import type { AgendaItem } from '@/domain/types';
import { agreedDate } from '@/lib/deviceCalendar';
import { dayMonth } from '@/lib/datetime';
import { leaveFlow } from '@/lib/nav';
import { colors, radius, screenPadding, text } from '@/theme/theme';
import {
  Avatar,
  Button,
  Card,
  ErrorState,
  FadeUp,
  GrowBar,
  Icon,
  IconButton,
  ListGroup,
  PaymentNote,
  Screen,
  SectionHeader,
  Sheet,
  Skeleton,
  StateView,
  SubHeader,
} from '@/components/ui';

const t = nb.etter.as;
/** Skatteetaten's limit per private household per year. */
const TAX_FREE_KR = 6000;
const SKATTEETATEN = 'https://www.skatteetaten.no';

const kr = (minor: number) => formatPrice({ amountMinor: minor, currency: 'NOK' });
const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

/**
 * «Avtalt sum i år» (design/2027/screens/AvtaltSum.dc.html): what a helper has agreed on finished jobs, per
 * oppdragsgiver. Agreed prices only: MinNabo never sees what was actually paid (rule 4), and that's what it says.
 */
export function AgreedSumScreen({ year }: { year: number }) {
  const router = useRouter();
  const { data, isLoading, isError, isFetching, refetch } = useAgreedSum(year);
  // the jobs under each person come from my own avtaler: finished, as the helper, this year
  const agenda = useMyAgreements();
  const myJobs = (agenda.data ?? []).filter((a) => a.role === 'HELPER' && a.fullyCompleted && !a.cancelled && yearOf(a) === year);
  const [open, setOpen] = useState<number | null>(null);
  const [info, setInfo] = useState(false);

  return (
    <Screen
      scroll
      header={
        <SubHeader
          title={t.title}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          right={<IconButton icon="info" variant="ghost" accessibilityLabel={t.infoA11y} onPress={() => setInfo(true)} />}
        />
      }
    >
      {isLoading ? (
        <View style={[styles.px, styles.pt10, styles.gap12]} accessibilityLabel={t.loading}>
          <Skeleton height={150} radius={radius.card} />
          <Skeleton height={230} radius={radius.card} style={styles.mt30} />
        </View>
      ) : isError ? (
        <View style={styles.state}>
          <ErrorState title={nb.etter.ma.errorTitle} body={nb.etter.ma.errorBody} onRetry={() => void refetch()} retrying={isFetching} />
        </View>
      ) : data ? (
        <>
          <FadeUp style={[styles.px, styles.pt10]}>
            <Card tone="dark" style={styles.hero}>
              <Text style={[text.cap, styles.heroLabel]}>{t.heroLabel}</Text>
              <Text style={styles.heroValue} adjustsFontSizeToFit numberOfLines={1}>
                {formatPrice(nok(data.totalMinor / 100))}
              </Text>
              <Text style={[text.tSmall, styles.heroJobs]}>{t.jobs(data.jobs, year)}</Text>
            </Card>
            <PaymentNote style={styles.mt14} />
          </FadeUp>

          <FadeUp delay={100} style={styles.mt30}>
            <SectionHeader title={t.perPerson} />
            <View style={styles.px}>
              {data.people.length ? (
                <ListGroup>
                  {data.people.map((p, i) => (
                    <Person
                      key={`${p.name}${i}`}
                      name={p.name}
                      minor={p.minor}
                      open={open === i}
                      onToggle={() => setOpen(open === i ? null : i)}
                      jobs={myJobs}
                    />
                  ))}
                </ListGroup>
              ) : (
                <StateView icon="chart" title={t.emptyTitle} body={t.emptySub} actionLabel={t.findJob} onAction={() => leaveFlow('/')} />
              )}
            </View>
          </FadeUp>
        </>
      ) : null}
      <View style={styles.bottom} />

      <Sheet visible={info} onClose={() => setInfo(false)} title={t.infoTitle}>
        <View style={styles.gap14}>
          <Text style={text.body}>{t.infoTax}</Text>
          <Text style={[text.body, styles.muted]}>{t.infoAgreed}</Text>
        </View>
        <Button label={t.infoLink} variant="text" iconRight="arrowur" block={false} style={styles.mt8} onPress={() => void Linking.openURL(SKATTEETATEN)} />
        <Button label={t.gotIt} style={styles.mt14} onPress={() => setInfo(false)} />
      </Sheet>
    </Screen>
  );
}

function yearOf(a: AgendaItem) {
  return (agreedDate(a) ?? new Date(a.agreedAt)).getFullYear();
}

/** One oppdragsgiver: total, a bar towards 6 000 kr, and the jobs when opened. */
function Person({ name, minor, open, onToggle, jobs }: { name: string; minor: number; open: boolean; onToggle: () => void; jobs: AgendaItem[] }) {
  const kroner = minor / 100;
  const over = kroner > TAX_FREE_KR;
  const share = Math.min(1, kroner / TAX_FREE_KR);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t.rowA11y(name, kr(minor), over)}
        onPress={onToggle}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.rowHead}>
          <Avatar initials={initialsOf(name)} seed={name} size={32} />
          <Text style={[text.title, styles.flex]} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.kr}>{kr(minor)}</Text>
          <Icon name={open ? 'up' : 'down'} size={18} color={colors.faint} />
        </View>
        <View style={styles.barWrap}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {/* tagWarn is the design's #D08700 for a person over 6 000 kr */}
            <GrowBar fill={share} height={3} delay={150} trackColor={colors.fill2} color={over ? colors.tagWarn : colors.ink} />
          </View>
          <Text style={[text.cap, over ? styles.overText : null]}>{over ? t.over : t.left(`${groupThousands(Math.round(TAX_FREE_KR - kroner))} kr`)}</Text>
        </View>
      </Pressable>
      {open ? (
        <View style={styles.jobs}>
          {jobs.map((j) => (
            <JobLine key={j.proposalId} item={j} name={name} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** A finished job, shown under the person it was for (the sum only knows names, so match on the name). */
function JobLine({ item, name }: { item: AgendaItem; name: string }) {
  const { data: other } = useProfile(item.counterpartId);
  if (other?.displayName !== name) return null;
  const at = agreedDate(item);
  return (
    <View style={styles.job}>
      <View style={styles.flex}>
        <Text style={styles.jobTitle}>{item.listingTitle}</Text>
        {at ? <Text style={styles.jobDate}>{dayMonth(at.toISOString())}</Text> : null}
      </View>
      <Text style={styles.jobKr}>{formatPrice(item.price)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  pt10: { paddingTop: 10 },
  gap12: { gap: 12 },
  gap14: { gap: 14 },
  muted: { color: colors.mute },
  mt8: { marginTop: 8 },
  mt14: { marginTop: 14 },
  mt30: { marginTop: 30 },
  state: { paddingTop: 48 },
  hero: { paddingTop: 24, paddingHorizontal: 22, paddingBottom: 22 },
  heroLabel: { color: colors.onInk66 },
  heroValue: { fontFamily: text.num.fontFamily, fontSize: 52, lineHeight: 54, letterSpacing: -1.04, color: colors.white, marginTop: 14 },
  heroJobs: { color: colors.lime, marginTop: 12 },
  row: { padding: 16, gap: 10 },
  pressed: { backgroundColor: colors.fill },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kr: { fontFamily: text.bodySemi.fontFamily, fontSize: 15, color: colors.ink },
  barWrap: { paddingLeft: 44, gap: 8 },
  overText: { color: colors.warn, fontFamily: text.bodySemi.fontFamily },
  jobs: { paddingLeft: 60, paddingRight: 16, paddingBottom: 10 },
  job: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line2 },
  jobTitle: { fontFamily: text.body.fontFamily, fontSize: 14, lineHeight: 19, color: colors.ink },
  jobDate: { fontFamily: text.body.fontFamily, fontSize: 12.5, color: colors.mute, marginTop: 2 },
  jobKr: { fontFamily: text.bodySemi.fontFamily, fontSize: 14, color: colors.ink },
  bottom: { height: 48 },
});

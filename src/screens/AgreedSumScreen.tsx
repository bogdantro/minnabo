import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import nb from '@/i18n/nb';
import { useAgreedSum, useMyAgreements, useProfile } from '@/api/queries';
import { formatPrice } from '@/domain/price';
import type { AgendaItem, AgreedSum } from '@/domain/types';
import { agreedDate } from '@/lib/deviceCalendar';
import { leaveFlow } from '@/lib/nav';
import { colors, radius, screenPadding, sizes, text } from '@/theme/theme';
import {
  Avatar,
  Chip,
  ErrorState,
  FadeUp,
  Icon,
  IconButton,
  PaymentNote,
  Screen,
  Sheet,
  Skeleton,
  StateView,
  SubHeader,
  TextLink,
  type IconName,
} from '@/components/ui';
import { HEADING_2 } from '@/lib/a11yLevel';

const t = nb.xEtter.as;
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
 * «Avtalt sum i år» (design/final-2027/source/Ny-AvtaltSum.html): what a helper has agreed on finished jobs, per
 * oppdragsgiver, this year or last. The sums are what the helper typed on «Bekreft jobben» (0155), else the agreed
 * price. MinNabo never sees what was actually paid (rule 4).
 */
export function AgreedSumScreen({ year: thisYear }: { year: number }) {
  const router = useRouter();
  const [year, setYear] = useState(thisYear);
  const { data, isLoading, isError, isFetching, refetch } = useAgreedSum(year);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [info, setInfo] = useState(false);
  const pick = (y: number) => {
    setYear(y);
    setOpen({});
  };

  return (
    <Screen
      scroll
      header={
        <SubHeader
          title={t.title}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/meg'))}
          right={<IconButton icon="info" variant="flat" accessibilityLabel={t.infoA11y} onPress={() => setInfo(true)} />}
        />
      }
    >
      {isLoading ? (
        <View style={[styles.px, styles.pt4, styles.gap16]} accessibilityLabel={t.loading}>
          <Skeleton height={150} radius={radius.hero} />
          <Skeleton height={36} width={150} radius={radius.full} />
          <Skeleton height={220} radius={radius.card} />
        </View>
      ) : isError ? (
        <View style={styles.state}>
          <ErrorState title={nb.xEtter.ma.errorTitle} body={nb.xEtter.ma.errorBody} onRetry={() => void refetch()} retrying={isFetching} />
        </View>
      ) : data ? (
        <FadeUp key={year}>
          <Hero data={data} year={year} />
          <View style={styles.years} accessibilityRole="radiogroup" accessibilityLabel={t.years}>
            {[thisYear, thisYear - 1].map((y) => (
              <Chip key={y} label={String(y)} role="radio" selected={year === y} onPress={() => pick(y)} />
            ))}
          </View>

          {data.people.length ? (
            <>
              <Text style={[text.groupHead, styles.gh]} {...HEADING_2}>
                {t.perPerson.toUpperCase()}
              </Text>
              <View style={styles.px}>
                {data.people.map((p, i) => (
                  <Person
                    key={`${p.name}${i}`}
                    person={p}
                    year={year}
                    last={i === data.people.length - 1}
                    open={!!open[p.name]}
                    onToggle={() => setOpen({ ...open, [p.name]: !open[p.name] })}
                  />
                ))}
              </View>
            </>
          ) : (
            <View style={styles.empty}>
              <StateView icon="chart" title={t.emptyTitle} body={t.emptySub} actionLabel={t.findJob} onAction={() => leaveFlow('/')} />
            </View>
          )}
          <PaymentNote text={t.note} divider style={styles.note} />
        </FadeUp>
      ) : null}
      <View style={styles.bottom} />

      {/* an information sheet, so it keeps its ✕ (change log: sheets) */}
      <Sheet visible={info} onClose={() => setInfo(false)} title={t.infoTitle}>
        {t.info.map((row, i) => (
          <View key={row.title} style={[styles.infoRow, i === t.info.length - 1 && styles.infoRowLast]}>
            <View style={styles.infoIcon}>
              <Icon name={row.icon as IconName} size={20} color={colors.ink} />
            </View>
            <View style={styles.flex}>
              <Text style={text.optTitle}>{row.title}</Text>
              {row.sub ? <Text style={text.optSub}>{row.sub}</Text> : null}
            </View>
          </View>
        ))}
        <TextLink label={t.infoLink} icon="arrowur" style={styles.mt10} onPress={() => void Linking.openURL(SKATTEETATEN)} />
      </Sheet>
    </Screen>
  );
}

/** `.as-hero` – the year's total on warm, with «{n} fullførte jobber · {n} oppdragsgivere». */
function Hero({ data, year }: { data: AgreedSum; year: number }) {
  return (
    <View style={styles.hero}>
      <Text style={text.asHeroLabel}>{t.heroLabel(year)}</Text>
      <Text style={[text.asHeroValue, styles.mt8]} adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {kr(data.totalMinor)}
      </Text>
      <Text style={[text.asHeroSub, styles.mt8]}>{t.heroSub(data.jobs, data.people.length)}</Text>
    </View>
  );
}

type PersonSum = AgreedSum['people'][number];

/** `.as-p` – one oppdragsgiver: total, a bar towards 6 000 kr, and the jobs when opened. */
function Person({ person: p, year, last, open, onToggle }: { person: PersonSum; year: number; last: boolean; open: boolean; onToggle: () => void }) {
  const kroner = p.minor / 100;
  const over = kroner > TAX_FREE_KR;
  const share = Math.min(1, kroner / TAX_FREE_KR);
  const line = over ? t.over : t.left(kr(Math.round(TAX_FREE_KR - kroner) * 100));
  return (
    <View style={[styles.person, last && styles.personLast]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t.rowA11y(p.name, kr(p.minor), line)}
        onPress={onToggle}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <Avatar initials={initialsOf(p.name)} seed={p.name} size={40} />
        <View style={styles.flex}>
          <Text style={text.asName} numberOfLines={1}>
            {p.name}
          </Text>
          <Text style={[text.asSmall, styles.mt2]}>{line}</Text>
        </View>
        <Text style={text.asValue}>{kr(p.minor)}</Text>
        <Icon name={open ? 'up' : 'down'} size={16} color={colors.mute} />
      </Pressable>
      <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.barFill, { width: `${Math.round(share * 100)}%` }, over && styles.barOver]} />
      </View>
      {open ? p.items ? <Items items={p.items} /> : <AgendaItems name={p.name} year={year} /> : null}
    </View>
  );
}

/** `.as-jobs` – «Måke innkjørsel, 4 ganger · 1 600 kr» (grouped by the server, 0155). */
function Items({ items }: { items: NonNullable<PersonSum['items']> }) {
  return (
    <View style={styles.jobs}>
      {items.map((j) => (
        <View key={j.title} style={styles.job}>
          <Text style={[text.asJob, styles.flex]}>{t.jobLine(j.title, j.count)}</Text>
          <Text style={text.asJob}>{kr(j.minor)}</Text>
        </View>
      ))}
    </View>
  );
}

/** An older server without `items`: my finished avtaler as the helper that year, matched on the name. */
function AgendaItems({ name, year }: { name: string; year: number }) {
  const { data } = useMyAgreements();
  const jobs = (data ?? []).filter((a) => a.role === 'HELPER' && a.fullyCompleted && !a.cancelled && yearOf(a) === year);
  return (
    <View style={styles.jobs}>
      {jobs.map((j) => (
        <AgendaLine key={j.proposalId} item={j} name={name} />
      ))}
    </View>
  );
}

function AgendaLine({ item, name }: { item: AgendaItem; name: string }) {
  const { data: other } = useProfile(item.counterpartId);
  if (other?.displayName !== name) return null;
  return (
    <View style={styles.job}>
      <Text style={[text.asJob, styles.flex]}>{item.listingTitle}</Text>
      <Text style={text.asJob}>{formatPrice(item.price)}</Text>
    </View>
  );
}

function yearOf(a: AgendaItem) {
  return (agreedDate(a) ?? new Date(a.agreedAt)).getFullYear();
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  px: { paddingHorizontal: screenPadding },
  pt4: { paddingTop: 4 },
  gap16: { gap: 16 },
  mt2: { marginTop: 2 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  state: { paddingTop: 48 },
  empty: { paddingTop: 32 },
  // `.as-hero`
  hero: {
    marginTop: 4,
    marginHorizontal: screenPadding,
    padding: 22,
    borderRadius: radius.hero,
    backgroundColor: colors.warm,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  // `.as-yr`
  years: { flexDirection: 'row', gap: 8, marginTop: 16, marginHorizontal: screenPadding },
  // `.xgh`
  gh: { marginTop: 24, marginBottom: 2, marginHorizontal: screenPadding },
  person: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  personLast: { borderBottomWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  pressed: { opacity: 0.7 },
  // `.as-bar`
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.line2, marginTop: 10, marginLeft: 52, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: colors.limeDeep },
  barOver: { backgroundColor: colors.warn },
  // `.as-jobs`
  jobs: { marginTop: 10, marginLeft: 52, gap: 6 },
  job: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  note: { marginHorizontal: screenPadding },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line2 },
  infoRowLast: { borderBottomWidth: 0 },
  infoIcon: { width: sizes.optIcon, height: sizes.optIcon, borderRadius: radius.rowIcon, backgroundColor: colors.warm, alignItems: 'center', justifyContent: 'center' },
  bottom: { height: 48 },
});

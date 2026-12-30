import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import nb from '@/i18n/nb';
import { useOutdoorWarning } from '@/lib/weather';
import { colors, radius, text, type CategoryId } from '@/theme/theme';
import { FadeUp, Icon, type IconName } from './ui';

const ICON: Record<'RAIN' | 'WIND' | 'SNOW', IconName> = { RAIN: 'rain', WIND: 'wind', SNOW: 'snomaking' };

/** «i dag», «i morgen» or the weekday («lørdag»). */
function dayWord(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(d) - start(now)) / 86_400_000);
  if (days === 0) return nb.weather.today;
  if (days === 1) return nb.weather.tomorrow;
  return nb.weather.weekdays[d.getDay()];
}

/**
 * `.jd-wx` (final 2027): «Det er meldt regn lørdag. Kilde: Meteorologisk institutt» – one blue line on Jobbdag and
 * the avtale, for outdoor jobs, from MET's real forecast. Nothing at all when the forecast says nothing worth knowing.
 */
export function WeatherNote({
  category,
  dateISO,
  municipality,
  style,
}: {
  category: CategoryId;
  dateISO?: string;
  municipality?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const warning = useOutdoorWarning(category, dateISO, municipality).data;
  if (!warning || !dateISO) return null;
  return (
    <FadeUp style={[styles.card, style]} testID="weather-note">
      <Icon name={ICON[warning.kind]} size={20} color={colors.blueD} />
      <Text style={[text.xaWx, styles.flex]}>{`${nb.weather.title[warning.kind](dayWord(dateISO))}. ${nb.xa.jd.weatherSource}`}</Text>
    </FadeUp>
  );
}

const styles = StyleSheet.create({
  // `.jd-wx`: gap 12, padding 12 14, radius 16, blue tint
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.m, backgroundColor: colors.blueT },
  flex: { flex: 1, minWidth: 0 },
});

/**
 * The words of «Trenger hjelp» in the final 2027 design (design/final-2027/source/Ny-LeggUt.html: `whenTxt`,
 * `priceTxt`, `hint`, `sumRows`, the day strip). Pure functions, so the tests can check the copy without the screen.
 */
import nb from '@/i18n/nb';
import { categoryLabel } from '@/domain/categories';
import { groupThousands } from '@/domain/price';
import type { CategoryId } from '@/theme/theme';
import { EQUIPMENT, FORMS, type EquipKey } from './wizardConfig';
import { whenLabel, type DayItem, type PriceMode, type WizardState } from './wizardModel';
import type { DayCell, PriceHint } from './wzKit';

const t = nb.xLeggUt.wz;

/** The «Når» strip: ten days from today (change log: the date chips start at today). */
export const STRIP_DAYS = 10;

/** «Praktisk på stedet» chips, in the design's order. */
export const PRAC_KEYS: readonly EquipKey[] = nb.xLeggUt.prac;
export const pracLabel = (k: EquipKey) => EQUIPMENT.find((e) => e.id === k)?.label ?? k;

/** The four «Når» options. */
export type WhenChoice = 'urgent' | 'by' | 'fixed' | 'flex';

/** Which option is chosen, or null on a new form before one is picked. */
export function whenChoice(s: WizardState): WhenChoice | null {
  if (s.urgent) return 'urgent';
  if (s.whenUnset && !s.keepWhen) return null;
  if (s.whenMode === 'innen') return 'by';
  if (s.whenMode === 'fast') return 'fixed';
  return 'flex';
}

/** «I dag», «I morg.», then the weekday – each with the day of the month. */
export function dayCells(days: DayItem[]): DayCell[] {
  return days.slice(0, STRIP_DAYS).map((d, i) => ({
    key: d.iso,
    top: i === 0 ? t.today : i === 1 ? t.tomorrow : d.wd,
    n: String(d.d),
    label: `${d.wd} ${d.d}.`,
  }));
}

/**
 * 'Innen fre 25. des · formiddag · ca. 2 t · hver uke'. Text after «·» is lower case (copy standards §4).
 * Empty until a time is chosen.
 */
export function needWhenText(s: WizardState, days: DayItem[]): string {
  const c = whenChoice(s);
  if (!c) return '';
  const base = c === 'urgent' ? t.urgentTxt : c === 'flex' && !s.days.length ? t.flexTxt : whenLabel(s, days);
  if (!base) return '';
  const tod = s.tod.length ? ` · ${s.tod.join(', ').toLowerCase()}` : '';
  const freq = s.repeat ? ` · ${(t.freqs.find(([k]) => k === s.repeat)?.[1] ?? '').toLowerCase()}` : '';
  return `${base}${tod} · ${t.durT(s.hours)}${freq}`;
}

/** 'ca. 1 200 kr', '450 kr/t' or «Ønsker tilbud»; empty while the price type or the amount is missing. */
export function needPriceText(s: WizardState): string {
  if (s.priceUnset) return '';
  const amt = Number(s.amount) || 0;
  if (s.priceMode === 'offer') return t.ptNeed[0][1];
  if (!amt) return '';
  return s.priceMode === 'hourly' ? `${groupThousands(amt)} ${t.krH}` : `ca. ${groupThousands(amt)} ${t.kr}`;
}

/** The usual price range for the amount box, from the price guidance or the category's own range. */
export type Usual = { low: number; high: number };

/**
 * Slider range and the usual price for the category: the price guidance for the area when the server has it,
 * else the category's own range from wizardConfig. Hourly is the same for every category.
 */
export function priceCfg(mode: PriceMode, cat: CategoryId | null, usual?: Usual | null): Usual & { max: number; step: number } {
  if (mode === 'hourly') return { max: 1000, step: 25, low: 250, high: 450 };
  const [low, high] = usual ? [usual.low, usual.high] : FORMS[cat ?? 'annet'].price;
  const step = high > 2000 ? 100 : 50;
  return { max: Math.ceil((high * 1.6) / step) * step, step, low, high };
}

/** `hint()` – grey before an amount, then «Litt lavt» / «Litt høyt» / «Innenfor det vanlige». */
export function priceHint(amount: number, usual: Usual, hourly: boolean, where: string, based: string): PriceHint {
  const range = `${groupThousands(usual.low)}–${groupThousands(usual.high)} ${hourly ? t.krH : t.kr}`;
  if (!amount) return { tone: 'none', title: t.usual(where || t.usualArea, range), sub: based };
  if (amount < usual.low) return { tone: 'low', title: t.low, sub: t.lowSub(range) };
  if (amount > usual.high) return { tone: 'high', title: t.high, sub: t.rangeSub(range) };
  return { tone: 'ok', title: t.ok, sub: t.rangeSub(range) };
}

/** The checked «Praktisk» chips, lower case for «Sentrum · parkering ved huset, jeg er hjemme». */
export const pracText = (s: WizardState) =>
  PRAC_KEYS.filter((k) => s.eq[k])
    .map((k) => pracLabel(k).toLowerCase())
    .join(', ');

/** Se over: label, value ('' = missing, shown red) and the step «Endre» opens. */
export function needRows(s: WizardState, days: DayItem[]): { label: string; value: string; step: number }[] {
  const [lCat, lText, lWhen, lWhere, lPrice, lPhotos] = t.rowsNeed;
  const price = needPriceText(s);
  const prac = pracText(s);
  return [
    { label: lCat, value: s.cat ? categoryLabel(s.cat) : '', step: 1 },
    { label: lText, value: s.title.trim().length >= 5 && s.desc.trim().length >= 10 ? s.title.trim() : '', step: 2 },
    { label: lWhen, value: needWhenText(s, days), step: 3 },
    { label: lWhere, value: s.area.trim() ? areaName(s) + (prac ? ` · ${prac}` : '') : '', step: 4 },
    { label: lPrice, value: price && s.eq.kjoper ? price + t.plusMat : price, step: 5 },
    { label: lPhotos, value: t.photosN(s.photos.length), step: 2 },
  ];
}

/** «Hele Lillehammer» is stored as area = kommune and reads as the kommune. */
export const areaName = (s: WizardState) => s.area.trim() || s.kommune;

/** «Sentrum · innen fre 25. des» under the title on the preview card – the first part of «Når», lower case. */
export function needCardMeta(s: WizardState, days: DayItem[]): string {
  const first = needWhenText(s, days).split(' · ')[0];
  const when = first ? first.charAt(0).toLowerCase() + first.slice(1) : t.noTime;
  return `${s.area.trim() ? areaName(s) : t.areaPh} · ${when}`;
}

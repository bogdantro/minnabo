/**
 * Pure helpers for LeggUt 2027 (design/2027/screens/LeggUt.dc.html, `whenParts`, `priceCfg`, the
 * description add-chips and the review rows). Kept out of the screen so the tests can check the words.
 */
import nb from '@/i18n/nb';
import { URGENCY_DAYS, type Urgency } from '@/domain/urgent';
import type { CategoryId } from '@/theme/theme';
import { FORMS } from './wizardConfig';
import { answerText, fmtKr, isoDay, type DayItem, type PriceMode, type WizardState } from './wizardModel';

const t = nb.lu27.wiz;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];
const WD = ['søn', 'man', 'tir', 'ons', 'tor', 'fre', 'lør'];

/** Days shown in the Når strip (the design scrolls two weeks). */
export const WHEN_DAYS = 14;

const parse = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
/** '2026-12-27' -> 'søn 27. des' */
export const dayLabel = (iso: string) => {
  const d = parse(iso);
  return `${WD[d.getDay()]} ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type WhenParts = { short: string; sum: string; full: string };

/**
 * The chosen time three ways: `short` for the live preview («i morgen», «5.–9. jan»), `sum` under the day
 * strip and in the checklist («Fleksibel · 3 dager, 5.–9. jan»), `full` on the review card.
 */
export function whenParts(s: WizardState, days: DayItem[]): WhenParts {
  if (s.urgent) {
    const u = t.s3.urgencies[s.urgency ?? 'days3'].toLowerCase();
    return { short: u, sum: `${t.urgentTag} · ${u}`, full: `${t.urgentTag} · ${u}` };
  }
  const sel = [...s.days].sort();
  if (!sel.length) return s.keepWhen ? { short: s.keepWhen, sum: s.keepWhen, full: s.keepWhen } : { short: '', sum: '', full: '' };
  const rel = (iso: string) => (iso === days[0]?.iso ? 'i dag' : iso === days[1]?.iso ? 'i morgen' : dayLabel(iso));
  const a = sel[0];
  const b = sel[sel.length - 1];
  if (s.whenMode === 'fast') return { short: rel(a), sum: `${t.s3.modes.fast} · ${dayLabel(a)}`, full: cap(dayLabel(a)) };
  if (s.whenMode === 'innen') return { short: `innen ${dayLabel(b)}`, sum: `Innen ${dayLabel(b)}`, full: `Innen ${dayLabel(b)}` };
  if (sel.length === 1) {
    return { short: rel(a), sum: cap(rel(a)) + (rel(a) !== dayLabel(a) ? ` · ${dayLabel(a)}` : ''), full: cap(dayLabel(a)) };
  }
  const da = parse(a);
  const db = parse(b);
  const range =
    da.getMonth() === db.getMonth()
      ? `${da.getDate()}.–${db.getDate()}. ${MONTHS[db.getMonth()]}`
      : `${da.getDate()}. ${MONTHS[da.getMonth()]}–${db.getDate()}. ${MONTHS[db.getMonth()]}`;
  return { short: range, sum: `${t.s3.modes.flex} · ${sel.length} dager, ${range}`, full: `${t.s3.modes.flex} · ${range}` };
}

/**
 * «I dag / I morgen / I helgen / Fleksibel». «I helgen» is the coming Saturday and Sunday (the design's
 * sample date was a Friday, where that was day 1 and 2); «Fleksibel» is the next seven days.
 */
export function quickDays(days: DayItem[]): string[][] {
  const sat = days.find((d) => parse(d.iso).getDay() === 6);
  const sun = days.find((d) => parse(d.iso).getDay() === 0 && (!sat || d.iso > sat.iso));
  const weekend = [sat?.iso, sun?.iso].filter((x): x is string => !!x);
  return [[days[0].iso], [days[1].iso], weekend, days.slice(0, 7).map((d) => d.iso)];
}

/** The deadline day for «Det haster» (today, tomorrow, in three days) within the strip. */
export const urgencyDay = (u: Urgency, days: DayItem[]) => days[Math.min(URGENCY_DAYS[u], days.length - 1)].iso;

export type PriceCfg = { min: number; max: number; step: number; def: number; low: number; high: number };

/**
 * Slider range and the usual price for the category. `usual` is the price guidance for the area when the
 * server has it, else the category's own range from wizardConfig. Hourly is the same for every category.
 */
export function priceCfg(mode: PriceMode, cat: CategoryId | null, usual?: { low: number; high: number } | null): PriceCfg {
  if (mode === 'hourly') return { min: 100, max: 1000, step: 25, def: 300, low: 200, high: 450 };
  const [low, high] = usual ? [usual.low, usual.high] : FORMS[cat ?? 'annet'].price;
  const step = high > 2000 ? 100 : 50;
  return { min: step, max: Math.ceil((high * 1.6) / step) * step, step, def: Math.round((low + high) / 2 / step) * step, low, high };
}

/** «Litt lavt» / «Litt høyt» / «Innenfor det vanlige» next to the amount, or nothing before one is chosen. */
export function pricePos(amount: number, cfg: PriceCfg): { label: string; ok: boolean } | null {
  if (!(amount > 0)) return null;
  if (amount < cfg.low) return { label: t.s5.low, ok: false };
  if (amount > cfg.high) return { label: t.s5.high, ok: false };
  return { label: t.s5.usual, ok: true };
}

/** 'ca. 1 200 kr', 'ca. 300 kr/t' or «Ønsker tilbud». */
export function priceShow(s: WizardState): string {
  const amt = Number(s.amount) || 0;
  if (s.priceMode === 'budget' && amt > 0) return `ca. ${fmtKr(amt)}`;
  if (s.priceMode === 'hourly' && amt > 0) return `ca. ${fmtKr(amt)}/t`;
  return t.s6.offerPrice;
}
export const priceKnown = (s: WizardState) => s.priceMode === 'offer' || Number(s.amount) > 0;

/** The description in one short line for the checklist: the first sentence if it is short, else cut at a word. */
export function shortDesc(desc: string): string {
  const d = desc.trim();
  if (d.length <= 34) return d;
  const first = d.match(/^.{10,33}?[.!?](?=\s+[A-ZÆØÅ]|$)/);
  if (first && first[0].length <= 34) return first[0];
  return `${d.slice(0, 32).replace(/\s+\S*$/, '')} …`;
}

/** The three «Legg til i beskrivelsen» chips: [label, the sentence it adds]. */
export function descAdds(s: WizardState): [string, string][] {
  const num = FORMS[s.cat ?? 'annet'].fields.find((f) => f.kind === 'number');
  const size =
    num && num.kind === 'number' && num.unit === 'm²'
      ? t.s2.sizeM2(typeof s.answers[num.key] === 'number' ? (s.answers[num.key] as number) : num.def)
      : t.s2.sizeHours(s.hours);
  return [
    [t.s2.addSize, size],
    [t.s2.addTools, t.s2.toolsTxt],
    [t.s2.addDirty, t.s2.dirtyTxt],
  ];
}

/** Adds the sentence, or takes it out again when it is already there. */
export function toggleSentence(desc: string, sentence: string): string {
  if (desc.includes(sentence)) return desc.replace(sentence, '').replace(/\s{2,}/g, ' ').trim();
  return `${desc.trim() ? `${desc.trim()} ` : ''}${sentence}`.slice(0, 600);
}

/** How many «Detaljer» answers there are (numbers and yes/no only count once touched). */
export function detailCount(s: WizardState, touched: Record<string, boolean>): number {
  const rows = FORMS[s.cat ?? 'annet'].fields.filter((f) => {
    if (f.kind !== 'choice' && f.kind !== 'text' && !touched[f.key]) return false;
    return answerText(f, s.answers[f.key]) != null;
  }).length;
  return rows + (s.helpers > 1 ? 1 : 0);
}

/** The first day of a fresh strip (today) as an ISO day – used to drop days that have passed from a draft. */
export const todayIso = (from: Date) => isoDay(from);

import { SHARED_STREET_CATEGORIES } from '@/domain/community';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ListingExtras } from '@/api/ApiClient';
import type { Listing, PublicProfile } from '@/domain/types';
import { nok, groupThousands } from '@/domain/price';
import { categoryArtId, categoryBySlug, slugForArtId, categoryLabel } from '@/domain/categories';
import { type CategoryId } from '@/theme/theme';
import { isUrgent, URGENCY_DAYS, urgentDeadline, type Urgency } from '@/domain/urgent';
import nb from '@/i18n/nb';
import { EQUIPMENT, FORMS, TIMES_OF_DAY, type EquipKey, type IntakeField } from './wizardConfig';

export type WhenMode = 'fast' | 'flex' | 'innen';
export type PriceMode = 'budget' | 'hourly' | 'offer';
export type Who = 'alle' | 'verif';
/** One answer to a category question: choice(s), a number or free text. */
export type Answer = string | string[] | number;

/** Everything the 9-step wizard collects. Serialisable (saved as a draft). */
export type WizardState = {
  cat: CategoryId | null;
  title: string;
  desc: string;
  /** answers to the category's questions (wizardConfig FORMS), by field key */
  answers: Record<string, Answer>;
  /** how many helpers are needed */
  helpers: number;
  /** «Det haster» – shown first in the feed until the end of the chosen day */
  urgent: boolean;
  /** how soon (undefined in drafts from before the choice existed = 'days3') */
  urgency?: Urgency;
  /** Editing an older oppdrag: its free-text time, kept until new days are picked. */
  keepWhen?: string;
  photos: string[];
  kommune: string;
  area: string;
  whenMode: WhenMode;
  /** ISO dates (yyyy-mm-dd) */
  days: string[];
  tod: string[];
  hours: number;
  /** the oppdrag repeats (undefined = one time) */
  repeat?: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
  priceMode: PriceMode;
  amount: string;
  eq: Record<EquipKey, boolean>;
  practical: string;
  who: Who;
  km: number;
  /** «Send til faste hjelpere først»: new oppdrag only, not when it hastes */
  firstToFollowed?: boolean;
  /** «Del hjelperen med naboene» (0108): snømåking and hage only */
  sharedStreet?: boolean;
  /** final 2027: a new form starts with no «Når» chosen; picking one clears this (old drafts never have it) */
  whenUnset?: boolean;
  /** final 2027: a new form starts with no price type chosen («Mangler» on Se over until one is picked) */
  priceUnset?: boolean;
};

export const emptyWizard = (kommune = ''): WizardState => ({
  cat: null,
  title: '',
  desc: '',
  // final 2027: no answers until the person picks one, so nothing they never chose ends up on the oppdrag
  answers: {},
  helpers: 1,
  urgent: false,
  photos: [],
  kommune,
  area: '',
  whenMode: 'flex',
  days: [],
  tod: [],
  hours: 2,
  // 2027 starts on «Budsjett» with the usual price filled in when step 5 opens
  priceMode: 'budget',
  amount: '',
  eq: { utstyr: false, materialer: false, parkering: false, dyr: false, hjemme: false, nokkel: false, strom: false, avfall: false, trapp: false, kjoper: false },
  practical: '',
  who: 'alle',
  km: 10,
  whenUnset: true,
  priceUnset: true,
});

/**
 * A saved form (draft, or the form stored with an oppdrag) on top of the defaults. Forms saved before the final
 * 2027 design have no «unset» flags: their time and price were already chosen.
 */
export const withDefaults = (w: Partial<WizardState>): WizardState => ({ ...emptyWizard(), whenUnset: false, priceUnset: false, ...w });

/**
 * Choosing a category resets its questions, the usual duration and how many helpers it usually takes (moving:
 * two). Answers start empty (final 2027: the questions are optional chips): a default like «2 etg.» would end
 * up on the oppdrag without the nabo ever seeing it.
 */
export function applyCategory(s: WizardState, cat: CategoryId): Partial<WizardState> {
  const f = FORMS[cat];
  return { cat, answers: {}, hours: f.hours, helpers: f.helpers };
}

/** The one detail question shown as chips on «Beskriv» («Hva skal måkes?»), stored as answers.qa. */
export const detailQuestion = (cat: CategoryId | null) => nb.xLeggUt.questions[cat ?? 'annet'];

/**
 * The «Flere detaljer» fields the chip question above already answers, per category: «Hva skal måkes?» was asked
 * twice, and flytting's «Det er heis» chip next to «Er det heis?» could say two different things (TestFlight,
 * 2027-01-01). These are left out of «Flere detaljer» and of the oppdrag.
 */
export const ASKED_BY_QUESTION: Partial<Record<CategoryId, readonly string[]>> = {
  hage: ['what'],
  rengjoring: ['type'],
  flytting: ['floors', 'lift'],
  transport: ['vehicle'],
  montering: ['what'],
  snomaking: ['what'],
  maling: ['what'],
  dyrepass: ['animal'],
  data: ['device'],
  arrangement: ['type'],
  snekring: ['material'],
  vinduspuss: ['side'],
  bilpleie: ['size'],
  handling: ['what'],
  leksehjelp: ['level'],
  husvakt: ['days'],
  ved: ['amount'],
  bortkjoring: ['what'],
  sykkel: ['type'],
  matlaging: ['people'],
  selskap: ['what'],
  barnevakt: ['kids'],
  annet: ['where'],
};

/** The category's «Flere detaljer» fields, without the ones the chip question asks already. */
export const moreFields = (cat: CategoryId | null): IntakeField[] => {
  if (!cat) return [];
  const asked = ASKED_BY_QUESTION[cat] ?? [];
  return FORMS[cat].fields.filter((f) => !asked.includes(f.key));
};

/** Rough quantities (stepped in 5s, 10s …) read "ca. 300 m²"; counts read "2 etg.". */
export const isApprox = (f: IntakeField) => f.kind === 'number' && f.step > 1;

/** "Plen, Hekk" / "ca. 300 m²" / "Ja" – how an answer reads on the oppdrag. */
export function answerText(f: IntakeField, a: Answer | undefined): string | null {
  if (a == null || a === '' || (Array.isArray(a) && a.length === 0)) return null;
  if (f.kind === 'number') return `${isApprox(f) ? 'ca. ' : ''}${a} ${f.unit}`;
  if (Array.isArray(a)) return a.join(', ');
  return String(a);
}

/** Category answers + helpers → `task.intake` label/value pairs (urgency is its own field). */
export function intakeOf(s: WizardState): { label: string; value: string }[] {
  const cat = s.cat ?? 'annet';
  const qa = typeof s.answers.qa === 'string' && s.answers.qa ? [{ label: detailQuestion(cat)[0], value: s.answers.qa }] : [];
  // a twin of the chip question counts only when the chips are empty: an older oppdrag keeps what it said
  const rows = (qa.length ? moreFields(cat) : FORMS[cat].fields)
    .map((f) => {
      const v = answerText(f, s.answers[f.key]);
      return v ? { label: f.label, value: v } : null;
    })
    .filter((x): x is { label: string; value: string } => !!x);
  rows.unshift(...qa);
  if (s.helpers > 1) rows.push({ label: 'Antall hjelpere', value: `${s.helpers} personer` });
  return rows;
}

// ---------------------------------------------------------------- dates

const WD = ['Søn', 'Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];

export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** ISO week number (Norwegian weeks start on Monday). */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7);
}

export type DayItem = { iso: string; wd: string; d: number; mo: string; nextWeek: boolean; weekTag?: string };

/** The next 12 days; next week's Monday carries a "UKE n" tag. */
export function upcomingDays(from: Date, count = 12): DayItem[] {
  const out: DayItem[] = [];
  const monday = new Date(from);
  monday.setDate(from.getDate() + ((8 - from.getDay()) % 7 || 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  for (let i = 0; i < count; i++) {
    const d = new Date(from);
    d.setDate(from.getDate() + i);
    const iso = isoDay(d);
    out.push({
      iso,
      wd: WD[d.getDay()],
      d: d.getDate(),
      mo: MONTHS[d.getMonth()],
      nextWeek: d >= monday && d <= sunday,
      weekTag: iso === isoDay(monday) ? `UKE ${isoWeek(monday)}` : undefined,
    });
  }
  return out;
}

const dayLabel = (iso: string) => {
  const d = parseDay(iso);
  return `${WD[d.getDay()]} ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
};

/** "Uke 41 · fleksibel", "Innen fre 9. okt", "Fleksibel · 3 dager, 5.–9. okt" … */
export function whenLabel(s: WizardState, days: DayItem[]): string {
  const sel = [...s.days].sort();
  if (!sel.length) return s.keepWhen ?? (s.whenMode === 'flex' && !s.whenUnset ? 'Når det passer' : '');
  const a = sel[0];
  const b = sel[sel.length - 1];
  if (s.whenMode === 'fast') return dayLabel(a);
  if (s.whenMode === 'innen') return `Innen ${dayLabel(b).charAt(0).toLowerCase()}${dayLabel(b).slice(1)}`;
  const week = days.filter((d) => d.nextWeek).map((d) => d.iso);
  if (week.length === 7 && sel.length === 7 && sel.every((x) => week.includes(x))) {
    return `Uke ${isoWeek(parseDay(a))} · fleksibel`;
  }
  if (sel.length === 1) return `Fleksibel · ${dayLabel(a).toLowerCase()}`;
  const da = parseDay(a);
  const db = parseDay(b);
  return `Fleksibel · ${sel.length} dager, ${da.getDate()}.–${db.getDate()}. ${MONTHS[db.getMonth()]}`;
}

// ---------------------------------------------------------------- haste

export const urgencyOf = (s: WizardState): Urgency => s.urgency ?? 'days3';

/**
 * Turning «Det haster» on (or picking how soon) sets «Når» to "Innen" the deadline day,
 * so the oppdrag's time and its haste deadline always agree.
 */
export function applyUrgency(u: Urgency, days: DayItem[]): Partial<WizardState> {
  const last = days[Math.min(URGENCY_DAYS[u], days.length - 1)];
  return { urgent: true, urgency: u, whenMode: 'innen', days: [last.iso], keepWhen: undefined };
}

/** ISO deadline for the backend, or null when it doesn't haste. */
export const urgentUntilOf = (s: WizardState, from: Date): string | null =>
  s.urgent ? urgentDeadline(urgencyOf(s), from).toISOString() : null;

/** "ca. 1 200 kr for 4 timer" */
export const hourlyTotal = (kr: number, h: number) => `ca. ${fmtKr(kr * h)} for ${h} ${h === 1 ? 'time' : 'timer'}`;
export const hoursLabel = (h: number) => `ca. ${h} ${h === 1 ? 'time' : 'timer'}`;
export const fmtKr = (n: number) => `${groupThousands(n)} kr`;

// ---------------------------------------------------------------- validation

export type WizardField = 'cat' | 'title' | 'desc' | 'when' | 'day' | 'area' | 'ptype' | 'amount';
export type WizardError = { field: WizardField; message: string };

/** The six steps of the final 2027 design: 1 Kategori, 2 Beskriv, 3 Når, 4 Hvor, 5 Pris, 6 Se over. */
export const WIZARD_STEPS = 6;

/** A day must be picked for «Innen en dato» and «Fast dato». */
const needsDay = (s: WizardState) => !s.urgent && !s.keepWhen && (s.whenMode === 'innen' || s.whenMode === 'fast') && s.days.length === 0;

/**
 * Every problem on a step, in screen order (design `err`): «Neste» marks them all and scrolls to the first.
 * The category's detail chips are optional, so they never block.
 */
export function stepErrors(step: number, s: WizardState): WizardError[] {
  const e = nb.xLeggUt.wz;
  const out: WizardError[] = [];
  if (step === 1 && !s.cat) out.push({ field: 'cat', message: e.errCat });
  if (step === 2) {
    if (s.title.trim().length < 5) out.push({ field: 'title', message: e.errTitle });
    if (s.desc.trim().length < 10) out.push({ field: 'desc', message: e.errDesc(s.desc.trim().length) });
  }
  if (step === 3) {
    if (!s.urgent && !s.keepWhen && s.whenUnset && !s.days.length) out.push({ field: 'when', message: e.errWhen });
    else if (needsDay(s)) out.push({ field: 'day', message: e.errDay });
  }
  if (step === 4 && !s.area.trim()) out.push({ field: 'area', message: e.errArea });
  if (step === 5) {
    if (s.priceUnset) out.push({ field: 'ptype', message: e.errPtype });
    else if (s.priceMode !== 'offer' && !(Number(s.amount) > 0)) out.push({ field: 'amount', message: e.errAmtNeed });
  }
  return out;
}

/** The first problem on a step, or null. */
export const validateStep = (step: number, s: WizardState): WizardError | null => stepErrors(step, s)[0] ?? null;

/** The first step (1–5) that isn't done, with what is missing – «Publiser» goes back there. */
export function firstInvalid(s: WizardState): { step: number; error: WizardError } | null {
  for (let n = 1; n < WIZARD_STEPS; n++) {
    const error = validateStep(n, s);
    if (error) return { step: n, error };
  }
  return null;
}

/** A draft saved by the 8-step wizard (before 2027) opens on the matching 2027 step. */
const OLD_STEP_TO_2027: Record<number, number> = { 1: 1, 2: 2, 3: 2, 4: 4, 5: 3, 6: 5, 7: 4, 8: 6, 9: 6 };
export const draftStep = (d: { step: number; v?: number }) =>
  d.v === 2 ? Math.min(Math.max(d.step, 1), WIZARD_STEPS) : (OLD_STEP_TO_2027[d.step] ?? 1);

// ---------------------------------------------------------------- summary + listing

/** "Nordre Ål, Lillehammer" – either part may be missing. */
/** 'Sentrum, Lillehammer'; «Hele Lillehammer» is stored as area = kommune, so that is just 'Lillehammer' (it said
 *  'Lillehammer, Lillehammer', 2026-11-18). */
export const placeLine = (s: WizardState) =>
  [s.area.trim(), s.kommune].filter((x, i, all) => x && all.indexOf(x) === i).join(', ');

export type SummaryRow = { k: string; v: string; step: number };

export function summary(s: WizardState, days: DayItem[]) {
  const amt = Number(s.amount) || 0;
  const n = s.photos.length;
  const details = intakeOf(s).map((r) => `${r.label.replace(/\?$/, '')}: ${r.value}`).join(' · ');
  const desc = s.desc.length > 84 ? `${s.desc.slice(0, 82).trim()} …` : s.desc;
  const tod = TIMES_OF_DAY.filter((t) => s.tod.includes(t.label)).map((t) => t.label.toLowerCase());
  const eqOn = EQUIPMENT.filter((e) => s.eq[e.id]).map((e) => e.label);
  const oppdrag: SummaryRow[] = [
    { k: 'Kategori', v: s.cat ? categoryLabel(s.cat) : '', step: 1 },
    { k: 'Tittel', v: s.title.trim(), step: 2 },
    { k: 'Beskrivelse', v: desc, step: 3 },
    { k: 'Detaljer', v: details || 'Ingen detaljer', step: 3 },
    { k: 'Bilder', v: n === 0 ? 'Ingen bilder' : `${n} ${n === 1 ? 'bilde' : 'bilder'}`, step: 3 },
  ];
  const stedTid: SummaryRow[] = [
    { k: 'Sted', v: `${placeLine(s)} (omtrentlig)`, step: 4 },
    { k: 'Når', v: (s.urgent ? 'Haster · ' : '') + whenLabel(s, days) + (tod.length ? ` · ${tod.join(', ')}` : ''), step: 5 },
    { k: 'Varighet', v: hoursLabel(s.hours), step: 5 },
  ];
  const prisPraktisk: SummaryRow[] = [
    {
      k: 'Pris',
      v:
        s.priceMode === 'budget'
          ? `Budsjett ${fmtKr(amt)}`
          : s.priceMode === 'hourly'
            ? `${fmtKr(amt)} / t · ${hourlyTotal(amt, s.hours)}`
            : `Ønsker tilbud${amt ? ` · ditt anslag ${fmtKr(amt)} (vises ikke)` : ''}`,
      step: 6,
    },
    { k: 'Praktisk', v: eqOn.length ? eqOn.join(', ') : 'Ingenting valgt', step: 7 },
  ];
  return { oppdrag, stedTid, prisPraktisk };
}

// The owner is assigned server-side from the auth session on createListing;
// this placeholder only satisfies the local `Listing` shape for the preview.
const placeholderOwner: PublicProfile = {
  id: 'me',
  displayName: 'Deg',
  initials: 'D',
  memberSince: '',
  location: { municipality: '', place: '' },
  isBusiness: false,
  verifications: [],
};

/** Wizard → `Listing` for preview + createListing / updateListing. */
export function buildListing(s: WizardState, days: DayItem[]): Listing {
  const cat = s.cat ?? 'annet';
  const tod = TIMES_OF_DAY.filter((t) => s.tod.includes(t.label)).map((t) => t.label.toLowerCase());
  // final 2027 shows the same «Praktisk på stedet» chips for every category, so every chosen one counts
  const eqOn = EQUIPMENT.filter((e) => s.eq[e.id]).map((e) => e.label);
  const amt = Number(s.amount) || 0;
  const intake = intakeOf(s);

  return {
    id: `l-user-${Date.now()}`,
    type: 'TASK_REQUEST',
    title: s.title.trim(),
    category: categoryBySlug(slugForArtId(cat)),
    priceMode: s.priceMode === 'budget' ? 'BUDGET' : s.priceMode === 'hourly' ? 'HOURLY' : 'BY_AGREEMENT',
    price: s.priceMode !== 'offer' && amt > 0 ? nok(amt) : undefined,
    // No distance on your own listing (it would read "0 km").
    location: { municipality: s.kommune, place: s.area.trim() || s.kommune },
    images: s.photos.map((url, i) => ({ id: `ui-${i}-${Date.now()}`, url })),
    owner: placeholderOwner,
    createdAt: new Date().toISOString(),
    status: 'PUBLISHED',
    // days[0] is today (upcomingDays), so the preview shows the same deadline that gets saved
    urgentUntil: urgentUntilOf(s, days.length ? new Date(`${days[0].iso}T12:00:00`) : new Date()) ?? undefined,
    task: {
      description: s.desc.trim(),
      equipment: eqOn.length ? eqOn.join(', ') : undefined,
      meetingNote: s.practical.trim() || undefined,
      durationText: hoursLabel(s.hours),
      scheduledText: [whenLabel(s, days), tod.join(', ')].filter(Boolean).join(' · ') || undefined,
      recurrence: s.repeat,
      intake,
    },
  };
}

/** «Send til faste hjelpere først» */
export const FIRST_REFUSAL_MS = 2 * 60 * 60 * 1000;

/** Settings stored next to the listing ("Hvem kan gi tilbud", km, private estimate, the form itself). */
export function extrasFor(s: WizardState, from = new Date()): ListingExtras {
  const amt = Number(s.amount) || 0;
  return {
    // Always everyone: with Vipps-only login all naboer are verified, so «Kun verifiserte»
    // (s.who, kept in old drafts) no longer means anything. Editing an old oppdrag opens it up.
    offerAudience: 'ALL',
    maxDistanceKm: s.km,
    privateEstimateMinor: s.priceMode === 'offer' && amt > 0 ? amt * 100 : null,
    estimatedMinutes: s.hours * 60,
    urgentUntil: urgentUntilOf(s, from),
    // the server caps this at two hours and ignores it on an edit (0086)
    firstToFollowedUntil: s.firstToFollowed && !s.urgent ? new Date(from.getTime() + FIRST_REFUSAL_MS).toISOString() : null,
    sharedStreet: !!s.sharedStreet && !!s.cat && SHARED_STREET_CATEGORIES.includes(s.cat),
    wizard: s,
  };
}

/** A saved form is only trusted when it has the current shape. */
export function isWizardState(v: unknown): v is WizardState {
  return !!v && typeof v === 'object' && 'answers' in v && 'title' in v && 'eq' in v;
}

/**
 * Rebuild the form from a published oppdrag that has no saved form (older
 * oppdrag): category, text, place, price, photos, settings.
 */
export function wizardFromListing(l: Listing, privateEstimateMinor: number | null): WizardState {
  const cat = categoryArtId(l.category.slug);
  const base = { ...emptyWizard(l.location.municipality), ...applyCategory(emptyWizard(), cat) };
  const budget = l.priceMode === 'BUDGET' || l.priceMode === 'FIXED' || l.priceMode === 'HOURLY';
  const amountKr = budget ? (l.price?.amountMinor ?? 0) / 100 : (privateEstimateMinor ?? 0) / 100;
  // Read the category answers back from the detail rows ("Hva skal males?: Gjerde").
  const answers = { ...base.answers };
  let helpers = base.helpers;
  for (const row of l.task?.intake ?? []) {
    if (row.label === 'Antall hjelpere') helpers = parseInt(row.value, 10) || helpers;
    if (row.label === detailQuestion(cat)[0]) answers.qa = row.value;
    const f = FORMS[cat].fields.find((x) => x.label === row.label);
    if (!f) continue;
    if (f.kind === 'number') {
      const n = parseInt(row.value.replace(/\D+/g, ' ').trim(), 10);
      if (n) answers[f.key] = Math.min(f.max, Math.max(f.min, n));
    } else if (f.kind === 'choice') {
      const picked = row.value.split(', ').filter((v) => f.options.includes(v));
      if (picked.length) answers[f.key] = f.multi ? picked : picked[0];
    } else {
      answers[f.key] = row.value;
    }
  }
  return {
    ...base,
    cat,
    answers,
    helpers,
    // old «Haster: Ja» detail rows never put an oppdrag first; only a live deadline counts
    urgent: isUrgent(l),
    repeat: l.task?.recurrence,
    title: l.title,
    desc: l.task?.description ?? '',
    keepWhen: l.task?.scheduledText,
    kommune: l.location.municipality,
    area: l.location.place,
    photos: l.images.map((im) => im.url),
    priceMode: l.priceMode === 'HOURLY' ? 'hourly' : budget ? 'budget' : 'offer',
    amount: amountKr > 0 ? String(Math.round(amountKr)) : '',
    practical: l.task?.meetingNote ?? '',
    hours: l.estimatedMinutes ? Math.max(1, Math.round(l.estimatedMinutes / 60)) : base.hours,
    who: l.offerAudience === 'VERIFIED' ? 'verif' : 'alle',
    km: l.maxDistanceKm ?? base.km,
    // a published oppdrag already has its time and price
    whenUnset: false,
    priceUnset: false,
  };
}

// ---------------------------------------------------------------- draft

/** Before 2026-11-09 there was one draft; it is moved into the list the first time the list is read. */
const OLD_DRAFT_KEY = 'minnabo.leggUt.draft.v3';
const DRAFTS_KEY = 'minnabo.leggUt.drafts.v1';
/** Kept on the phone; the oldest goes when a sixth is started. */
export const MAX_DRAFTS = 5;

/** `v: 2` = the step is a 2027 step (1–6); older drafts counted 8 steps. */
export type SavedDraft = { id: string; state: WizardState; step: number; updatedAt: string; v?: number };

/** A draft with a category or a title is worth keeping; an untouched one isn't. */
export const draftHasContent = (d: { state: WizardState }) => !!(d.state.cat || d.state.title.trim());

export const newDraftId = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function readDrafts(): Promise<SavedDraft[]> {
  try {
    const raw = await AsyncStorage.getItem(DRAFTS_KEY);
    let list = raw ? (JSON.parse(raw) as SavedDraft[]) : [];
    const old = await AsyncStorage.getItem(OLD_DRAFT_KEY);
    if (old) {
      const d = JSON.parse(old) as { state: unknown; step: number };
      if (isWizardState(d.state)) list = [{ id: newDraftId(), state: d.state, step: d.step, updatedAt: new Date().toISOString() }, ...list];
      await AsyncStorage.removeItem(OLD_DRAFT_KEY);
      await AsyncStorage.setItem(DRAFTS_KEY, JSON.stringify(list));
    }
    return list
      .filter((d) => d && typeof d.id === 'string' && isWizardState(d.state))
      .map((d) => ({ ...d, state: withDefaults(d.state) }))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  } catch {
    return [];
  }
}

/**
 * Half-written oppdrag, one per id (asked 2026-11-09: starting a new oppdrag must not throw away the one
 * you were writing). Newest first.
 */
export const wizardDraft = {
  list: readDrafts,
  /** One draft, or the newest when no id is given. */
  async load(id?: string): Promise<SavedDraft | null> {
    const all = await readDrafts();
    return (id ? all.find((d) => d.id === id) : all[0]) ?? null;
  },
  async save(state: WizardState, step: number, id = 'main') {
    const all = (await readDrafts()).filter((d) => d.id !== id);
    const next = [{ id, state, step, updatedAt: new Date().toISOString(), v: 2 }, ...all].slice(0, MAX_DRAFTS);
    await AsyncStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
  },
  /** One draft, or every draft when no id is given. */
  async clear(id?: string) {
    try {
      if (!id) {
        await AsyncStorage.multiRemove([DRAFTS_KEY, OLD_DRAFT_KEY]);
        return;
      }
      const all = (await readDrafts()).filter((d) => d.id !== id);
      await AsyncStorage.setItem(DRAFTS_KEY, JSON.stringify(all));
    } catch {
      /* nothing to clear */
    }
  },
};

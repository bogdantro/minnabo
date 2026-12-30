/**
 * App-wide copy standards from design/final-2027/DESIGN_CHANGES_LOG.md («Vipps identity», «Text after «·»», «Weekdays»).
 * Each one covers the whole app, so the checks read every i18n file and the shared line builders.
 */
import fs from 'fs';
import path from 'path';
import type { Listing } from '@/domain/types';
import nb from '@/i18n/nb';
import { midLine } from '@/lib/midLine';
import { listingSchedule } from '@/components/OppdragCard';
import { homeMeta } from '@/components/oppdrag/HomeParts';
import { daysLabel } from '@/screens/LeggUt/offerModel';
import { listings } from '../mocks/data/seed';

const I18N = path.join(__dirname, '../../src/i18n');
const sources = fs
  .readdirSync(I18N)
  .filter((f) => f.endsWith('.ts'))
  .map((f) => ({ file: f, text: fs.readFileSync(path.join(I18N, f), 'utf8') }));

const task = (over: Partial<NonNullable<Listing['task']>>): Listing => {
  const base = listings.find((l) => l.type === 'TASK_REQUEST')!;
  return { ...base, task: { ...base.task!, ...over } } as Listing;
};

describe('Vipps identity', () => {
  test('no copy anywhere says «Vipps-verifisert», «Vipps-bekreftet» or «verifisert med Vipps»', () => {
    const bad = /vipps-verifisert|vipps-bekreftet\b|verifisert (med|via) vipps/i;
    expect(sources.filter((s) => bad.test(s.text)).map((s) => s.file)).toEqual([]);
  });

  test('the person badges and labels read «Bekreftet med Vipps»', () => {
    expect(nb.badge.verified).toBe('Bekreftet med Vipps');
    expect(nb.giTilbud.vipps).toBe('Bekreftet med Vipps');
    expect(nb.main.meg.verifiedA11y).toBe('Bekreftet med Vipps');
    expect(nb.meg.profileA11y('Mari Haugen', true)).toBe('Mari Haugen, bekreftet med Vipps. Se profilen din');
  });
});

describe('text after «·» and weekdays mid-line', () => {
  test('midLine lower-cases only the first letter', () => {
    expect(midLine('Innen ons 30. des')).toBe('innen ons 30. des');
    expect(midLine('Ønsker tilbud')).toBe('ønsker tilbud');
    expect(midLine('')).toBe('');
    expect(midLine(undefined)).toBeUndefined();
  });

  test('the place line and the schedule line keep the time words in lower case after «·»', () => {
    const l = task({ scheduledText: 'Innen ons 30. des · formiddag', durationText: 'Omtrent 2 timer' });
    const place = l.location.place || l.location.municipality;
    expect(homeMeta(l)).toBe(`${place} · innen ons 30. des · formiddag`);
    expect(listingSchedule(l)).toBe('Innen ons 30. des · formiddag · omtrent 2 timer');
  });

  test('chat context lines write the agreed time and the price in lower case', () => {
    expect(nb.xChat.chat.ctx.agreed('Lør 2. jan kl. 10:00')).toBe('Avtalt · lør 2. jan kl. 10:00');
    expect(nb.meld27.chat.ctx.offerPost('Fra 300 kr')).toBe('Tilbyr hjelp · fra 300 kr');
  });

  test('a weekday is capital only at the start of a line', () => {
    expect(daysLabel([1, 3])).toBe('Man, ons');
    expect(nb.lend.period('Lør 2. jan', 'Søn 3. jan')).toBe('Lør 2. jan – søn 3. jan');
    expect(nb.lend.busyUntil('Søn 3. jan')).toBe('Utlånt til søn 3. jan');
    expect(nb.lend.summary('Lør 2. jan', 'Man 4. jan', 3)).toBe('Lør 2. jan – man 4. jan · 3 dager');
  });
});

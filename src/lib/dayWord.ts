import nb from '@/i18n/nb';
import { shortDate } from './datetime';

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The day of an avtale in the middle of a line (copy standards §4: weekdays lowercase mid-line):
 * today -> «i dag», tomorrow -> «i morgen», yesterday -> «i går», else «lør 26. des».
 */
export function dayWord(at: Date, now: Date = new Date()): string {
  const days = Math.round((startOfDay(at) - startOfDay(now)) / DAY_MS);
  if (days === 0) return nb.xEtter.day.today;
  if (days === 1) return nb.xEtter.day.tomorrow;
  if (days === -1) return nb.xEtter.day.yesterday;
  return shortDate(at.toISOString()).toLowerCase();
}

/** 9:05 -> «09:05» (24 h with a leading zero, copy standards §4). */
export function hhmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

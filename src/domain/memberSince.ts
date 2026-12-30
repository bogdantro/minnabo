import type { PublicProfile } from './types';

/**
 * «Medlem siden 2025» (change log §3): the year the account was made. The Vipps check happens while the account
 * is set up, so the year is never later than the Vipps date – an account row written later (a migrated user)
 * falls back to that date. `memberSince` is the server's own year string, used when neither date is known.
 *
 *   { memberSinceDate: '2025-03-02', onboardedAt: '2025-03-02' } -> '2025'
 *   { memberSinceDate: '2026-01-10', onboardedAt: '2025-11-30' } -> '2025'
 */
export function memberSinceYear(p: Pick<PublicProfile, 'memberSince' | 'memberSinceDate' | 'onboardedAt'>): string {
  const times = [p.memberSinceDate, p.onboardedAt].map((d) => (d ? Date.parse(d) : NaN)).filter((t) => !Number.isNaN(t));
  return times.length ? String(new Date(Math.min(...times)).getFullYear()) : p.memberSince;
}

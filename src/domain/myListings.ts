/**
 * One place for how my own listings are counted, so Meg's «Mine oppføringer» tile and the tabs on Mine
 * oppføringer always say the same (change log §3: counts come from one selector).
 *
 *   myListingTab('PAUSED') -> 'aktive'   (a paused post is still mine to switch back on)
 *   myListingTab('ARCHIVED') -> 'avsluttet'
 */
import type { Listing, ListingStatus, Proposal } from './types';

export type MyListingTab = 'aktive' | 'utkast' | 'avsluttet';

// an oppdrag with an avtale is taken but still the owner's business: it stays under Aktive with «Avtale med …»
export const ONGOING_STATUSES: ListingStatus[] = ['OFFER_ACCEPTED', 'AGREED', 'IN_PROGRESS', 'COMPLETION_SENT'];
export const DONE_STATUSES: ListingStatus[] = ['COMPLETED', 'REVIEWED'];
export const ENDED_STATUSES: ListingStatus[] = ['ARCHIVED', 'CANCELLED', 'EXPIRED'];

export function myListingTab(s: ListingStatus): MyListingTab {
  if (s === 'DRAFT') return 'utkast';
  if (DONE_STATUSES.includes(s) || ENDED_STATUSES.includes(s)) return 'avsluttet';
  return 'aktive';
}

/** «7 aktive» on Meg = the rows under «Aktive» on Mine oppføringer (removed posts are gone from both). */
export const activeListingCount = (listings: Pick<Listing, 'status'>[]) =>
  listings.filter((l) => l.status !== 'REMOVED' && myListingTab(l.status) === 'aktive').length;

/** A tilbud still waiting for my answer. */
export const isPendingOffer = (p: Pick<Proposal, 'status'>) => p.status === 'SENT' || p.status === 'REVISION_PENDING';

/** «3 nye tilbud»: waiting and not opened yet – the red pill on Meg and the status on the row. */
export const isNewOffer = (p: Pick<Proposal, 'status' | 'seenAt'>) => isPendingOffer(p) && !p.seenAt;

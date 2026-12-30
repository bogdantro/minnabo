/**
 * The three reaches as Alle oppdrag and Kart write them (Ny-SeAlle, Ny-Kart):
 *   0 -> «Bare Lillehammer» · «Din kommune»
 *   1 -> «Lillehammer + nabokommuner» · «Øyer, Gausdal og Ringsaker»
 *   2 -> «Hele Innlandet» · «Alle kommuner i fylket»
 * Only kommune names – never anything closer (rule 6).
 */
import nb from '@/i18n/nb';
import { andList } from '@/i18n/nbXUtforsk';
import { expandKommuner, kommuneGroup } from '@/data/kommuner';
import type { Reach } from '@/lib/locationScope';

const r = nb.xUtforsk.reach;

export function reachLabel(kommune: string | undefined, reach: Reach): { title: string; sub: string } {
  if (reach === 2) return { title: r.all, sub: r.allSub };
  if (!kommune) return { title: reach === 0 ? r.mineNone : r.nearNone, sub: reach === 0 ? r.mineSub : r.nearSub([]) };
  // a kommune in a group (Lillehammer, Øyer og Gausdal) already covers the whole group on «Bare …»
  const group = kommuneGroup(kommune);
  if (reach === 0) return { title: r.mine(kommune), sub: group.length > 1 ? andList(group) : r.mineSub };
  const others = expandKommuner(kommune, 1).filter((k) => k !== kommune);
  return { title: r.near(kommune), sub: r.nearSub(others) };
}

/** An exact kommune list from a saved search made before 2027: the first one, and the list. */
export function exactLabel(kommuner: string[]): { title: string; sub: string } {
  return { title: kommuner.length === 1 ? r.mine(kommuner[0]) : r.near(kommuner[0]), sub: andList(kommuner.slice(kommuner.length === 1 ? 0 : 1)) };
}

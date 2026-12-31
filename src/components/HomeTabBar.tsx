import { router } from 'expo-router';
import { sizes } from '@/theme/theme';
import { useToastOffset } from '@/lib/toast';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { BottomNav, NavFrame, type NavTarget } from './BottomNav';
import { YouthNav, type YouthTab } from './YouthNav';

/** The toast's usual gap above the tab bar (as on the tab routes, see ToastHost). */
const ABOVE_TAB_BAR = 38;

const ROUTES: Record<NavTarget, '/' | '/fellesskap' | '/innboks' | '/meg'> = {
  oppdrag: '/',
  fellesskap: '/fellesskap',
  innboks: '/innboks',
  meg: '/meg',
};

/** A youth's tabs live in the youth app (/ung); the adult tab routes would only redirect there. */
const YOUTH_ROUTES: Record<YouthTab, '/ung' | '/fellesskap-ung' | '/ung?vis=innboks' | '/ung?vis=profil'> = {
  oppdrag: '/ung',
  fellesskap: '/fellesskap-ung',
  innboks: '/ung?vis=innboks',
  profil: '/ung?vis=profil',
};

/**
 * The tab bar on screens opened from Hjem (Alle oppdrag, Kart, Varsler, Forslag til deg): the boards draw it with
 * Hjem active (`<!--@TAB:hjem-->`). These are stack screens, so a tab goes back down to the tabs instead of
 * stacking a second copy; toasts on these screens sit above the bar like on the tabs. The Fellesskap sub-pages
 * (Oppslagstavla, Utlån, Nabolag …) use it with `active="fellesskap"` (`<!--@TAB:felles-->`). A youth account gets
 * the youth bar instead (no «Legg ut», the youth tabs).
 */
export function HomeTabBar({ active = 'oppdrag' }: { active?: NavTarget }) {
  useToastOffset(sizes.navHeight + ABOVE_TAB_BAR);
  const me = useCurrentUser();
  // Until we know whether this is a youth account, an empty bar of the same height: drawing the adult bar first
  // showed a youth «Legg ut» and the adult tabs for a moment, and the page would jump if the bar came in late.
  if (!me.accountReady) return <NavFrame notch={false}>{null}</NavFrame>;
  if (me.isYouth) {
    const youthActive: YouthTab | null = active === 'fellesskap' ? 'fellesskap' : active === 'oppdrag' ? 'oppdrag' : null;
    return <YouthNav active={youthActive} onNavigate={(tab) => router.dismissTo(YOUTH_ROUTES[tab])} />;
  }
  return <BottomNav active={active} tips={false} onLeggUt={() => router.push('/legg-ut/velg')} onNavigate={(t) => router.dismissTo(ROUTES[t])} />;
}

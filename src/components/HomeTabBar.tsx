import { router } from 'expo-router';
import { sizes } from '@/theme/theme';
import { useToastOffset } from '@/lib/toast';
import { BottomNav, type NavTarget } from './BottomNav';

/** The toast's usual gap above the tab bar (as on the tab routes, see ToastHost). */
const ABOVE_TAB_BAR = 38;

const ROUTES: Record<NavTarget, '/' | '/fellesskap' | '/innboks' | '/meg'> = {
  oppdrag: '/',
  fellesskap: '/fellesskap',
  innboks: '/innboks',
  meg: '/meg',
};

/**
 * The tab bar on screens opened from Hjem (Alle oppdrag, Kart, Varsler, Forslag til deg): the boards draw it with
 * Hjem active (`<!--@TAB:hjem-->`). These are stack screens, so a tab goes back down to the tabs instead of
 * stacking a second copy; toasts on these screens sit above the bar like on the tabs. The Fellesskap sub-pages
 * (Oppslagstavla, Utlån, Nabolag …) use it with `active="fellesskap"` (`<!--@TAB:felles-->`).
 */
export function HomeTabBar({ active = 'oppdrag' }: { active?: NavTarget }) {
  useToastOffset(sizes.navHeight + ABOVE_TAB_BAR);
  return <BottomNav active="oppdrag" tips={false} onLeggUt={() => router.push('/legg-ut/velg')} onNavigate={(t) => router.dismissTo(ROUTES[t])} />;
  return <BottomNav active={active} tips={false} onLeggUt={() => router.push('/legg-ut')} onNavigate={(t) => router.dismissTo(ROUTES[t])} />;
}

import nb from '@/i18n/nb';
import { useProfile, useUnreadConversationCount } from '@/api/queries';
import { useVippsIdentity } from '@/auth/identity';
import { useSession } from '@/auth/session';
import { NavFrame, NavItem } from './BottomNav';

export type YouthTab = 'oppdrag' | 'fellesskap' | 'innboks' | 'profil';

/**
 * The youth tab bar (final 2027 Ny-UngHjem): Oppdrag · Fellesskap · Meldinger · Meg, plain, no raised «+» – a youth
 * posts «Tilby hjelp» from «Ditt». Used by the youth app itself and by the shared pages a youth can open (Varsler,
 * Oppslagstavla …), so a youth never sees the adult bar with «Legg ut».
 */
export function YouthNav({ active, onNavigate }: { active: YouthTab | null; onNavigate: (tab: YouthTab) => void }) {
  const id = useVippsIdentity();
  const { userId } = useSession();
  const { data: profile } = useProfile(userId ?? '');
  const unreadChats = useUnreadConversationCount();
  const t = nb.youth.tabs;
  return (
    <NavFrame notch={false}>
      <NavItem label={t.oppdrag} icon="search" active={active === 'oppdrag'} onPress={() => onNavigate('oppdrag')} />
      <NavItem label={t.fellesskap} icon="users" active={active === 'fellesskap'} onPress={() => onNavigate('fellesskap')} />
      <NavItem label={nb.xUng.inbox.title} icon="msg" active={active === 'innboks'} badge={unreadChats} onPress={() => onNavigate('innboks')} />
      <NavItem
        label={t.profil}
        avatar={{ initials: id?.initials ?? '·', uri: profile?.avatarUrl }}
        active={active === 'profil'}
        onPress={() => onNavigate('profil')}
      />
    </NavFrame>
  );
}

import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useActiveCategories } from '@/hooks/useCategories';
import { LocationSheet } from '@/components/LocationSheet';
import { YouthLockSheet } from '@/components/youth/YouthParts';
import { NavFrame, NavItem } from '@/components/BottomNav';
import nb from '@/i18n/nb';
import { categoryArtId } from '@/domain/categories';
import type { CategoryId } from '@/theme/theme';
import { safePush } from '@/lib/nav';
import { useConversations, useListings, useProfile, useUnreadConversationCount } from '@/api/queries';
import { expandKommuner } from '@/data/kommuner';
import { useLocationScope, type Reach } from '@/lib/locationScope';
import { useVippsIdentity } from '@/auth/identity';
import { useSession } from '@/auth/session';
import { toast } from '@/lib/toast';
import { OptionRow, Screen, Sheet } from '@/components/ui';
import { YouthHome } from './YouthHome';
import { YouthInbox } from './YouthInbox';
import { YouthMeg } from './YouthMeg';
import { YouthOffers, useYouthOffers, useYouthSent, type OffersTab } from './YouthOffers';

type YouthView = 'oppdrag' | 'tilbud' | 'innboks' | 'profil';
const t = nb.xUng.home;
const REACHES: Reach[] = [0, 1, 2];

/** 'Lillehammer, Gausdal, Øyer og Ringsaker' */
const joinNames = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} og ${names[names.length - 1]}`);

/**
 * Youth app shell (final 2027: Ny-UngHjem, Ny-UngMineTilbud, Ny-UngProfil): one route with the plain youth tab
 * bar – Oppdrag · Fellesskap · Meldinger · Meg, no raised «+» (a youth posts «Tilby hjelp» from «Ditt»). Mine
 * tilbud is a view inside Meg so the bar stays. What a youth account may do is enforced on the backend (0038,
 * 0094); this screen only shows it.
 */
export function YouthAppScreen() {
  const params = useLocalSearchParams<{ vis?: string }>();
  const categories = useActiveCategories();
  // empty for the moment it takes to load who is signed in
  const id = useVippsIdentity() ?? { name: '', firstName: '', initials: '·', birthYear: 0, age: 0, phoneMasked: '', youth: true };
  const { municipality, municipalities, ready, reach, setKommune, setReach, town } = useLocationScope();
  const { userId } = useSession();
  const { data: profile } = useProfile(userId ?? '');

  const [view, setView] = useState<YouthView>(params.vis === 'tilbud' ? 'tilbud' : 'oppdrag');
  const [offersTab, setOffersTab] = useState<OffersTab>('sent');
  // Mine tilbud is reached from Hjem and from Meg – ‹ goes back to where it came from
  const [offersFrom, setOffersFrom] = useState<YouthView>('profil');
  const [cat, setCat] = useState<CategoryId | null>(null);
  const [areaOpen, setAreaOpen] = useState(false);
  const [locOpen, setLocOpen] = useState(false);
  const [lock, setLock] = useState(false);

  // Youth accounts skip Oppsett: ask for the kommune the first time the app opens without one – only once
  // the profile has loaded, so a saved kommune never flashes the sheet.
  const [askedKommune, setAskedKommune] = useState(false);
  if (profile && !profile.location.municipality && !askedKommune) {
    setAskedKommune(true);
    setLocOpen(true);
  }

  // Without a kommune there is no filter – that would list every oppdrag in the country.
  const jobs = useListings({ type: 'TASK_REQUEST', municipalities }, 'NEWEST', municipalities.length > 0);
  const tasks = useMemo(() => (jobs.data ?? []).filter((l) => !cat || categoryArtId(l.category.slug) === cat), [jobs.data, cat]);
  const sent = useYouthSent(!!userId);
  const mine = useYouthOffers();
  const convs = useConversations();
  const unreadChats = useUnreadConversationCount();

  // every count below comes from the same rows as Mine tilbud
  const waiting = sent.rows.filter((r) => r.group === 'pend').length;
  const sentIds = useMemo(() => new Set(sent.rows.filter((r) => r.group !== 'end').map((r) => r.listingId)), [sent.rows]);
  const chats = sent.rows.filter((r) => r.status !== 'wd');
  // A youth only sees oppdrag, so every chat on a «Tilbyr hjelp» is one a nabo started on the youth's own post (0084)
  const offerChats = (convs.data ?? []).filter((c) => c.listing.type === 'SERVICE_OFFER' && !chats.some((r) => r.conversationId === c.id));

  // the design shows the bare name («Lillehammer», «Moelv»), not «Lillehammer kommune»
  const kommune = town ?? municipality ?? '';
  const areaLabel = !municipality ? t.pickKommune : reach === 0 ? kommune : t.reachShort[reach];
  const pickReach = (r: Reach) => {
    setAreaOpen(false);
    setReach(r);
    toast.success(t.showing(r === 0 ? kommune : t.reachShort[r].toLowerCase()), { icon: 'check' });
  };
  const applyLocation = (k: string, r: Reach, place?: string) => {
    setLocOpen(false);
    setKommune(k, place);
    setReach(r);
    toast.success(nb.oppdrag.showing(nb.oppdrag.reach[r].name, k), { icon: 'pin' });
  };
  const openOffers = (tab: OffersTab, from: YouthView) => {
    setOffersTab(tab);
    setOffersFrom(from);
    setView('tilbud');
  };

  return (
    <View style={styles.flex}>
      {view === 'tilbud' ? (
        <View style={styles.flex}>
          <YouthOffers sent={sent} tab={offersTab} onTab={setOffersTab} onBack={() => setView(offersFrom)} onFind={() => setView('oppdrag')} />
        </View>
      ) : (
        <Screen scroll spacer="nav">
          {view === 'oppdrag' ? (
            <YouthHome
              firstName={id.firstName}
              areaLabel={areaLabel}
              onArea={() => (municipality ? setAreaOpen(true) : setLocOpen(true))}
              categories={categories}
              category={cat}
              onCategory={setCat}
              jobs={tasks}
              loading={jobs.isLoading || !ready}
              error={jobs.isError}
              retrying={jobs.isFetching}
              onRetry={() => void jobs.refetch()}
              sentIds={sentIds}
              waiting={waiting}
              onMyOffers={() => openOffers('sent', 'oppdrag')}
              onLocked={() => setLock(true)}
            />
          ) : null}
          {view === 'innboks' ? (
            <YouthInbox
              chats={chats}
              offerChats={offerChats}
              loading={convs.isLoading && sent.loading}
              error={convs.isError && sent.error}
              retrying={convs.isFetching}
              onRetry={() => {
                void convs.refetch();
                sent.refetch();
              }}
              onFind={() => setView('oppdrag')}
            />
          ) : null}
          {view === 'profil' ? (
            <YouthMeg
              userId={userId ?? ''}
              name={id.name}
              initials={id.initials}
              age={id.age}
              place={kommune}
              profile={profile}
              offersSent={sent.rows.length}
              waiting={waiting}
              activeOffers={mine.active}
              onMyOffers={() => openOffers('sent', 'profil')}
              onIOffer={() => openOffers('off', 'profil')}
              onLocked={() => setLock(true)}
            />
          ) : null}
        </Screen>
      )}

      <NavFrame notch={false}>
        <NavItem label={nb.youth.tabs.oppdrag} icon="search" active={view === 'oppdrag'} onPress={() => setView('oppdrag')} />
        {/* youth can see Fellesskap (rule 5); its own route, since the adult tabs redirect a youth to /ung */}
        <NavItem label={nb.youth.tabs.fellesskap} icon="users" active={false} onPress={() => safePush('/fellesskap-ung')} />
        <NavItem label={nb.xUng.inbox.title} icon="msg" active={view === 'innboks'} badge={unreadChats} onPress={() => setView('innboks')} />
        <NavItem
          label={nb.youth.tabs.profil}
          avatar={{ initials: id.initials, uri: profile?.avatarUrl }}
          active={view === 'profil' || view === 'tilbud'}
          onPress={() => setView('profil')}
        />
      </NavFrame>

      <Sheet visible={areaOpen} onClose={() => setAreaOpen(false)} title={t.areaTitle} testID="youth-area-sheet">
        {REACHES.map((r) => (
          <OptionRow
            key={r}
            title={r === 0 ? t.reachOwn : r === 1 ? joinNames(expandKommuner(municipality, 1)) : t.reachAll}
            sub={r === 0 ? kommune : t.reachShort[r]}
            selected={reach === r}
            onPress={() => pickReach(r)}
            testID={`youth-reach-${r}`}
          />
        ))}
        <OptionRow
          icon="pin"
          title={t.changeKommune}
          sub={t.changeKommuneSub}
          last
          onPress={() => {
            setAreaOpen(false);
            setLocOpen(true);
          }}
        />
      </Sheet>
      <YouthLockSheet visible={lock} onClose={() => setLock(false)} />
      <LocationSheet visible={locOpen} onClose={() => setLocOpen(false)} kommune={municipality} reach={reach} onApply={applyLocation} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});

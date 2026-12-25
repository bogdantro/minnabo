import { useLocalSearchParams, useRouter } from 'expo-router';
import { useListing } from '@/api/queries';
import nb from '@/i18n/nb';
import { FallbackScreen } from '@/components/FallbackScreen';
import type { ScreenStatus } from '@/components/ui/ScreenState';
import { TaskDetailScreen } from '@/screens/TaskDetailScreen';
import { OfferDetailScreen } from '@/screens/OfferDetailScreen';

export default function ListingDetailRoute() {
  const { id, tips } = useLocalSearchParams<{ id: string; tips?: string }>();
  const router = useRouter();
  const { data: listing, isLoading, isError, isPaused, refetch } = useListing(id ?? '');

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // Closed (by the owner, or by MinNabo on the website): a calm "avsluttet", never an error.
  if (listing && listing.status === 'REMOVED') {
    return <FallbackScreen status="empty" emptyText={nb.moderation.closed} title={nb.state.listingTitle} />;
  }

  if (listing && listing.type === 'TASK_REQUEST') {
    return <TaskDetailScreen listing={listing} onBack={goBack} showTips={tips === '1'} />;
  }
  // «Tilbyr hjelp» (0076)
  if (listing && listing.type === 'SERVICE_OFFER') {
    return <OfferDetailScreen listing={listing} onBack={goBack} />;
  }

  // offline with nothing saved the query waits (paused) – that is not "not found"
  let status: ScreenStatus = 'loading';
  if (isError) status = 'error';
  else if (isPaused) status = 'offline';
  else if (!isLoading) status = 'empty';

  return (
    <FallbackScreen
      status={status}
      onRetry={() => refetch()}
      emptyText={nb.state.listingNotFound}
      title={nb.state.listingTitle}
    />
  );
}

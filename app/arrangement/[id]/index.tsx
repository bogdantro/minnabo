import { useLocalSearchParams } from 'expo-router';
import { EventScreen } from '@/screens/EventScreen';

/** Arrangement (Ny-Arrangement): one event – when, where, who comes, who brings what, and «Kommer du?». */
export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EventScreen noticeId={id ?? ''} />;
}

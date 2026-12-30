import { useLocalSearchParams } from 'expo-router';
import { EventChatScreen } from '@/screens/EventChatScreen';

/** Gruppechat for an arrangement (0101). The event page itself is /arrangement/<id> (Ny-Arrangement). */
export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EventChatScreen noticeId={id ?? ''} />;
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Dimensions, type View } from 'react-native';
import { ImpressionWatcher, impressionLogged, logPartnerImpression, setPartnerStatsKommune, visibleRatio } from '@/lib/partnerStats';

/** Wait this long after the list or the kommune changes before measuring (a rail may still be sliding). */
const SETTLE_MS = 700;

/**
 * Statistics for partners: a card at least half visible for a second counts once per session.
 * `cardRef(id)` goes on each card's View (with `collapsable={false}`), `check` on scroll and on layout.
 */
export function usePartnerImpressions(kommune: string, deps: unknown) {
  const cards = useRef(new Map<string, View>());
  const [watcher] = useState(() => new ImpressionWatcher((id) => logPartnerImpression(id)));
  useEffect(() => {
    setPartnerStatsKommune(kommune || undefined);
  }, [kommune]);
  const check = useCallback(() => {
    const win = Dimensions.get('window');
    cards.current.forEach((node, id) => {
      if (impressionLogged(id) || typeof node.measureInWindow !== 'function') return;
      node.measureInWindow((x, y, width, height) => watcher.update(id, visibleRatio({ x, y, width, height }, win)));
    });
  }, [watcher]);
  const cardRef = useCallback(
    (id: string) => (node: View | null) => {
      if (node) cards.current.set(id, node);
      else {
        cards.current.delete(id);
        watcher.update(id, 0);
      }
    },
    [watcher],
  );
  useEffect(() => () => watcher.dispose(), [watcher]);
  useEffect(() => {
    const t = setTimeout(check, SETTLE_MS);
    return () => clearTimeout(t);
  }, [check, deps]);
  return { cardRef, check };
}

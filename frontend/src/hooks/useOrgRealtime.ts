import { useEffect, useRef, useState } from 'react';
import { subscribeToOrgEvents, type SseConnectionState } from '@/services/realtimeApi';
import type { TcpEventMessage } from '@/types';

export function useOrgRealtime(
  organizationId: string | undefined,
  accessToken: string | undefined,
  onEventCallback: (event: TcpEventMessage) => void
) {
  const [sseState, setSseState] = useState<SseConnectionState>('DISCONNECTED');
  const [liveEvents, setLiveEvents] = useState<TcpEventMessage[]>([]);
  const callbackRef = useRef(onEventCallback);
  callbackRef.current = onEventCallback;

  useEffect(() => {
    if (!organizationId || !accessToken) {
      setSseState('DISCONNECTED');
      return;
    }

    const unsubscribe = subscribeToOrgEvents(
      organizationId,
      accessToken,
      (event) => {
        if (event.type !== 'SSE_CONNECTED') {
          setLiveEvents((prev) => [event, ...prev].slice(0, 30));
        }
        callbackRef.current(event);
      },
      setSseState
    );

    return unsubscribe;
  }, [organizationId, accessToken]);

  return { sseState, liveEvents };
}

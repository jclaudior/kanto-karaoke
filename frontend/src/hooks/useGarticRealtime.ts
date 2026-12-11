import { useEffect, useRef } from 'react';
import { Client } from '@stomp/stompjs';
import type { GarticRealtimeEvent } from '../types/api';

interface UseGarticRealtimeOptions {
  groupId: number | null;
  onEvent: (event: GarticRealtimeEvent) => void;
  onReconnected?: () => void;
}

/**
 * Canal WebSocket dedicado ao KANTO Gartic (/topic/groups/{groupId}/gartic).
 * Totalmente isolado da fila musical e do player.
 */
export function useGarticRealtime({ groupId, onEvent, onReconnected }: UseGarticRealtimeOptions) {
  const onEventRef = useRef(onEvent);
  const onReconnectedRef = useRef(onReconnected);
  const hasConnectedOnceRef = useRef(false);

  onEventRef.current = onEvent;
  onReconnectedRef.current = onReconnected;

  useEffect(() => {
    if (!groupId) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const brokerURL = `${protocol}//${window.location.host}/ws`;

    const client = new Client({
      brokerURL,
      reconnectDelay: 3000,
      heartbeatIncoming: 15000,
      heartbeatOutgoing: 15000,
      onConnect: () => {
        if (hasConnectedOnceRef.current) {
          onReconnectedRef.current?.();
        }
        hasConnectedOnceRef.current = true;

        client.subscribe(`/topic/groups/${groupId}/gartic`, (message) => {
          try {
            const parsed = JSON.parse(message.body) as GarticRealtimeEvent;
            onEventRef.current(parsed);
          } catch {
            // Ignore malformed messages
          }
        });
      },
    });

    client.activate();

    return () => {
      hasConnectedOnceRef.current = false;
      client.deactivate();
    };
  }, [groupId]);
}

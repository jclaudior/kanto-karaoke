import { useEffect, useRef } from 'react';
import { Client } from '@stomp/stompjs';
import type { ImpostorRealtimeEvent } from '../types/impostor';

interface UseImpostorRealtimeOptions {
  groupId: number | null;
  onEvent: (event: ImpostorRealtimeEvent) => void;
  onReconnected?: () => void;
}

/**
 * Canal WebSocket dedicado ao jogo Impostor (/topic/groups/{groupId}/impostor).
 * Totalmente isolado da fila musical, do player, do Gartic e do Password.
 */
export function useImpostorRealtime({ groupId, onEvent, onReconnected }: UseImpostorRealtimeOptions) {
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

        client.subscribe(`/topic/groups/${groupId}/impostor`, (message) => {
          try {
            const parsed = JSON.parse(message.body) as ImpostorRealtimeEvent;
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

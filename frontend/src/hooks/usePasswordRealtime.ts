import { useEffect, useRef } from 'react';
import { Client } from '@stomp/stompjs';
import type { PasswordRealtimeEvent } from '../types/api';

interface UsePasswordRealtimeOptions {
  groupId: number | null;
  onEvent: (event: PasswordRealtimeEvent) => void;
  onReconnected?: () => void;
}

/**
 * Canal WebSocket dedicado ao jogo Password (/topic/groups/{groupId}/password).
 * Completamente isolado da fila musical, do player e do Gartic.
 */
export function usePasswordRealtime({ groupId, onEvent, onReconnected }: UsePasswordRealtimeOptions) {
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

        client.subscribe(`/topic/groups/${groupId}/password`, (message) => {
          try {
            const parsed = JSON.parse(message.body) as PasswordRealtimeEvent;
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

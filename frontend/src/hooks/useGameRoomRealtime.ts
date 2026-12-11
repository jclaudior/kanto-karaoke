import { useEffect, useRef } from 'react';
import { Client } from '@stomp/stompjs';
import type { GameRoomRealtimeEvent } from '../types/api';

interface UseGameRoomRealtimeOptions {
  groupId: number | null;
  onEvent: (event: GameRoomRealtimeEvent) => void;
  onReconnected?: () => void;
}

/**
 * Conexão WebSocket independente para a Sala de Games (/topic/groups/{groupId}/games).
 * Completamente isolada do canal da fila musical e do player.
 */
export function useGameRoomRealtime({ groupId, onEvent, onReconnected }: UseGameRoomRealtimeOptions) {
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
      reconnectDelay: 4000,
      heartbeatIncoming: 15000,
      heartbeatOutgoing: 15000,
      onConnect: () => {
        if (hasConnectedOnceRef.current) {
          onReconnectedRef.current?.();
        }
        hasConnectedOnceRef.current = true;

        client.subscribe(`/topic/groups/${groupId}/games`, (message) => {
          try {
            const parsed = JSON.parse(message.body) as GameRoomRealtimeEvent;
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

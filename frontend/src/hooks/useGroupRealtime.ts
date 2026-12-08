import { useEffect, useRef, useState } from 'react';
import { Client } from '@stomp/stompjs';
import type { RealtimeEvent } from '../types/api';

export type ConnectionState = 'connected' | 'reconnecting' | 'disconnected';

interface UseGroupRealtimeOptions {
  groupId: number | null;
  onEvent: (event: RealtimeEvent) => void;
  onReconnected?: () => void;
}

export function useGroupRealtime({ groupId, onEvent, onReconnected }: UseGroupRealtimeOptions) {
  const [status, setStatus] = useState<ConnectionState>('disconnected');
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
        setStatus('connected');
        if (hasConnectedOnceRef.current) {
          onReconnectedRef.current?.();
        }
        hasConnectedOnceRef.current = true;

        client.subscribe(`/topic/groups/${groupId}`, (message) => {
          try {
            const parsed = JSON.parse(message.body) as RealtimeEvent;
            onEventRef.current(parsed);
          } catch {
            // Ignore malformed messages
          }
        });
      },
      onWebSocketClose: () => {
        setStatus('reconnecting');
      },
      onStompError: () => {
        setStatus('reconnecting');
      },
    });

    setStatus('reconnecting');
    client.activate();

    return () => {
      hasConnectedOnceRef.current = false;
      client.deactivate();
      setStatus('disconnected');
    };
  }, [groupId]);

  return status;
}

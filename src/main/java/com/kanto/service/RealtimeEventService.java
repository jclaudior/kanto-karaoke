package com.kanto.service;

import com.kanto.dto.RealtimeEvent;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class RealtimeEventService {

    private final SimpMessagingTemplate messagingTemplate;

    public RealtimeEventService(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    public void publishAfterCommit(Long groupId, RealtimeEvent event) {
        publishDestinationAfterCommit("/topic/groups/" + groupId, event);
    }

    /**
     * Canal WebSocket dedicado e independente para eventos da Sala de Games,
     * isolado dos eventos da fila musical e do player.
     */
    public void publishGameEventAfterCommit(Long groupId, Object event) {
        publishDestinationAfterCommit("/topic/groups/" + groupId + "/games", event);
    }

    /**
     * Canal WebSocket dedicado e independente para o jogo nativo KANTO Gartic
     * (/topic/groups/{groupId}/gartic), totalmente isolado da fila musical e do player.
     */
    public void publishGarticEvent(Long groupId, Object event) {
        messagingTemplate.convertAndSend("/topic/groups/" + groupId + "/gartic", event);
    }

    /**
     * Canal WebSocket dedicado e independente para o jogo Password
     * (/topic/groups/{groupId}/password), totalmente isolado da fila musical e do Gartic.
     */
    public void publishPasswordEventAfterCommit(Long groupId, Object event) {
        publishDestinationAfterCommit("/topic/groups/" + groupId + "/password", event);
    }

    /**
     * Canal WebSocket dedicado e independente para o jogo Impostor
     * (/topic/groups/{groupId}/impostor) — transmite apenas dados públicos.
     */
    public void publishImpostorEventAfterCommit(Long groupId, Object event) {
        publishDestinationAfterCommit("/topic/groups/" + groupId + "/impostor", event);
    }

    private void publishDestinationAfterCommit(String destination, Object payload) {
        Runnable send = () -> messagingTemplate.convertAndSend(destination, payload);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send.run();
                }
            });
        } else {
            send.run();
        }
    }
}

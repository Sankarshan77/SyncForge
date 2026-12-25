package com.syncforge.sync;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.UUID;

@Component
public class SyncEventPublisher {

    public record SyncEventMessage(
            String type,
            UUID workspaceId,
            UUID entityId,
            long serverSequence,
            Instant timestamp
    ) {}

    private final SimpMessagingTemplate messagingTemplate;

    public SyncEventPublisher(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    public void publish(UUID workspaceId, String type, UUID entityId, long serverSequence) {
        SyncEventMessage msg = new SyncEventMessage(type, workspaceId, entityId, serverSequence, Instant.now());
        messagingTemplate.convertAndSend("/topic/workspaces/" + workspaceId, msg);
    }
}

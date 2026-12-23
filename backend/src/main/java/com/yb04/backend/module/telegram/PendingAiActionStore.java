package com.yb04.backend.module.telegram;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * In-memory atomic store for Human-in-the-loop Telegram AI proposals.
 * Expires after 10 minutes and prevents double-confirmation race conditions.
 */
@Component
public class PendingAiActionStore {
    private static final long TTL_SECONDS = 600L;
    private static final int MAX_ENTRIES = 1000;

    private final ConcurrentHashMap<String, PendingAiAction> store = new ConcurrentHashMap<>();

    public PendingAiAction save(String ownerUserId, String chatId, String actionType, String summaryText, Map<String, Object> payload) {
        pruneExpired();
        String id = UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        PendingAiAction action = new PendingAiAction(
                id,
                ownerUserId,
                chatId,
                actionType,
                summaryText,
                payload,
                Instant.now().plusSeconds(TTL_SECONDS)
        );
        store.put(id, action);
        return action;
    }

    public PendingAiAction peek(String actionId) {
        if (actionId == null || actionId.isBlank()) return null;
        PendingAiAction action = store.get(actionId.trim());
        if (action == null) return null;
        if (Instant.now().isAfter(action.expiresAt())) {
            store.remove(actionId.trim());
            return null;
        }
        return action;
    }

    public PendingAiAction take(String actionId) {
        if (actionId == null || actionId.isBlank()) return null;
        PendingAiAction action = store.remove(actionId.trim());
        if (action == null) return null;
        if (Instant.now().isAfter(action.expiresAt())) {
            return null;
        }
        return action;
    }

    private void pruneExpired() {
        Instant now = Instant.now();
        store.entrySet().removeIf(entry -> now.isAfter(entry.getValue().expiresAt()));
        if (store.size() >= MAX_ENTRIES) {
            store.keySet().stream().limit(store.size() - MAX_ENTRIES + 1).forEach(store::remove);
        }
    }

    public record PendingAiAction(
            String id,
            String ownerUserId,
            String chatId,
            String actionType,
            String summaryText,
            Map<String, Object> payload,
            Instant expiresAt
    ) {}
}

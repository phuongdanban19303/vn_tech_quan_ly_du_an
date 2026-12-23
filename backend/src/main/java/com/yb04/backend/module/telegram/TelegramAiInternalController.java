package com.yb04.backend.module.telegram;

import com.yb04.backend.common.ApiResponse;
import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthContextHolder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;
import java.util.function.Supplier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Internal-only REST bridge called by the `ai-bot` Node.js sidecar.
 * Secured strictly with timing-safe `X-Internal-Secret` + active `X-Actor-User-Id`.
 */
@RestController
@RequestMapping("/api/internal/telegram-ai")
public class TelegramAiInternalController {
    private final TelegramAiBridgeService bridgeService;
    private final String internalSecret;

    public TelegramAiInternalController(
            TelegramAiBridgeService bridgeService,
            @Value("${app.telegram.ai.internal-secret:}") String internalSecret
    ) {
        this.bridgeService = bridgeService;
        this.internalSecret = internalSecret != null ? internalSecret.trim() : "";
    }

    @GetMapping("/search-entities")
    public ApiResponse<Map<String, Object>> searchEntities(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secret,
            @RequestHeader(value = "X-Actor-User-Id", required = false) String actorUserId,
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "stage", required = false) String stage
    ) {
        return withInternalAuth(secret, actorUserId, () -> bridgeService.searchEntities(query, stage));
    }

    @GetMapping("/entity-summary")
    public ApiResponse<Map<String, Object>> entitySummary(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secret,
            @RequestHeader(value = "X-Actor-User-Id", required = false) String actorUserId,
            @RequestParam("entityKey") String entityKey
    ) {
        return withInternalAuth(secret, actorUserId, () -> bridgeService.getEntitySummary(entityKey));
    }

    @GetMapping("/tasks")
    public ApiResponse<Map<String, Object>> listTasks(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secret,
            @RequestHeader(value = "X-Actor-User-Id", required = false) String actorUserId,
            @RequestParam(value = "scope", required = false) String scope,
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "stepCode", required = false) String stepCode,
            @RequestParam(value = "entityKey", required = false) String entityKey
    ) {
        return withInternalAuth(secret, actorUserId, () -> bridgeService.listProjectTasks(scope, status, stepCode, entityKey));
    }

    @GetMapping("/daily-tasks")
    public ApiResponse<Map<String, Object>> listDailyTasks(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secret,
            @RequestHeader(value = "X-Actor-User-Id", required = false) String actorUserId,
            @RequestParam(value = "scope", required = false) String scope,
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "priority", required = false) String priority
    ) {
        return withInternalAuth(secret, actorUserId, () -> bridgeService.listDailyTasks(scope, status, priority));
    }

    @GetMapping("/documents")
    public ApiResponse<Map<String, Object>> listDocuments(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secret,
            @RequestHeader(value = "X-Actor-User-Id", required = false) String actorUserId,
            @RequestParam(value = "entityKey", required = false) String entityKey,
            @RequestParam(value = "uploadStatus", required = false) String uploadStatus
    ) {
        return withInternalAuth(secret, actorUserId, () -> bridgeService.listDocuments(entityKey, uploadStatus));
    }

    @GetMapping("/users")
    public ApiResponse<Map<String, Object>> findUsers(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secret,
            @RequestHeader(value = "X-Actor-User-Id", required = false) String actorUserId,
            @RequestParam(value = "q", required = false) String query
    ) {
        return withInternalAuth(secret, actorUserId, () -> bridgeService.findUsers(query));
    }

    private ApiResponse<Map<String, Object>> withInternalAuth(
            String providedSecret,
            String actorUserId,
            Supplier<Map<String, Object>> action
    ) {
        if (internalSecret.isEmpty() || providedSecret == null) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Truy cập nội bộ không hợp lệ.");
        }
        boolean matched = MessageDigest.isEqual(
                internalSecret.getBytes(StandardCharsets.UTF_8),
                providedSecret.getBytes(StandardCharsets.UTF_8)
        );
        if (!matched) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Sai khóa nội bộ X-Internal-Secret.");
        }
        UserEntity actor = bridgeService.resolveActiveActor(actorUserId);
        AuthContextHolder.setCurrentUser(actor);
        try {
            return ApiResponse.ok(action.get());
        } finally {
            AuthContextHolder.clear();
        }
    }
}

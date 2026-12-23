package com.yb04.backend.module.telegram;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yb04.backend.entity.UserEntity;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class TelegramAiClient {
    private static final Logger LOGGER = LoggerFactory.getLogger(TelegramAiClient.class);

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final boolean enabled;
    private final String serviceUrl;
    private final String internalSecret;

    public TelegramAiClient(
            ObjectMapper objectMapper,
            @Value("${app.telegram.ai.enabled:false}") boolean enabled,
            @Value("${app.telegram.ai.service-url:http://ai-bot:3100}") String serviceUrl,
            @Value("${app.telegram.ai.internal-secret:}") String internalSecret
    ) {
        this.objectMapper = objectMapper;
        this.enabled = enabled;
        this.serviceUrl = serviceUrl != null ? serviceUrl.trim().replaceAll("/+$", "") : "";
        this.internalSecret = internalSecret != null ? internalSecret.trim() : "";
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    public boolean isReady() {
        return enabled && !serviceUrl.isBlank() && !internalSecret.isBlank();
    }

    public Map<String, Object> askAgent(String chatId, String chatType, UserEntity user, String message) {
        if (!isReady() || user == null) {
            return fallback("Trợ lý AI hiện chưa được bật. Bạn dùng tạm /menu nhé.");
        }
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("requestId", UUID.randomUUID().toString());
            body.put("chatId", chatId);
            body.put("chatType", chatType);
            body.put("user", Map.of(
                    "id", user.getId(),
                    "fullName", user.getFullName() != null ? user.getFullName() : user.getId(),
                    "systemRole", user.getSystemRole() != null ? user.getSystemRole() : "STAFF"
            ));
            body.put("message", message);

            String payload = objectMapper.writeValueAsString(body);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(serviceUrl + "/v1/agent/turn"))
                    .timeout(Duration.ofSeconds(25))
                    .header("Content-Type", "application/json")
                    .header("X-Internal-Secret", internalSecret)
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                LOGGER.warn("AI sidecar HTTP {}: {}", response.statusCode(), response.body());
                return fallback("Trợ lý AI đang bận hoặc tạm ngừng. Bạn dùng tạm các nút /menu nhé.");
            }
            return objectMapper.readValue(response.body(), new TypeReference<>() {});
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return fallback("Yêu cầu AI bị gián đoạn. Vui lòng thử lại hoặc dùng /menu.");
        } catch (IOException ex) {
            LOGGER.warn("AI sidecar call failed: {}", ex.getMessage());
            return fallback("Không kết nối được tới Trợ lý AI. Bạn dùng tạm các nút /menu nhé.");
        }
    }

    public Map<String, Object> getUsageSnapshot() {
        if (!isReady()) {
            return Map.of("enabled", false);
        }
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(serviceUrl + "/v1/usage"))
                    .timeout(Duration.ofSeconds(5))
                    .header("X-Internal-Secret", internalSecret)
                    .GET()
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                return objectMapper.readValue(response.body(), new TypeReference<>() {});
            }
        } catch (Exception ex) {
            LOGGER.debug("Failed to fetch AI usage snapshot: {}", ex.getMessage());
        }
        return Map.of("enabled", true, "error", "Không đọc được thống kê token hiện tại.");
    }

    private Map<String, Object> fallback(String text) {
        return Map.of("decision", "error", "replyText", text);
    }
}

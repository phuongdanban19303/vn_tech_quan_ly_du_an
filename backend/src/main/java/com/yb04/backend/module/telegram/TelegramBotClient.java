package com.yb04.backend.module.telegram;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class TelegramBotClient {
    private static final Logger LOGGER = LoggerFactory.getLogger(TelegramBotClient.class);
    private static final String TELEGRAM_API_BASE = "https://api.telegram.org/bot";

    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    public TelegramBotClient(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> getUpdates(String botToken, long offset, int timeoutSeconds) {
        if (botToken == null || botToken.isBlank()) {
            return List.of();
        }
        String url = TELEGRAM_API_BASE + botToken.trim()
                + "/getUpdates?offset=" + offset
                + "&timeout=" + Math.max(1, timeoutSeconds);
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(Math.max(10, timeoutSeconds + 10)))
                .GET()
                .build();
        try {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                LOGGER.warn("Telegram getUpdates HTTP {}: {}", response.statusCode(), response.body());
                return List.of();
            }
            Map<String, Object> parsed = objectMapper.readValue(response.body(), new TypeReference<>() {});
            if (!Boolean.TRUE.equals(parsed.get("ok"))) {
                LOGGER.warn("Telegram getUpdates returned ok=false: {}", parsed.get("description"));
                return List.of();
            }
            Object result = parsed.get("result");
            if (result instanceof List<?> list) {
                return (List<Map<String, Object>>) list;
            }
            return List.of();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            LOGGER.warn("Telegram getUpdates interrupted: {}", ex.getMessage());
            return List.of();
        } catch (IOException ex) {
            LOGGER.warn("Telegram getUpdates failed: {}", ex.getMessage());
            return List.of();
        }
    }

    public boolean sendMessage(String botToken, String chatId, String text) {
        if (botToken == null || botToken.isBlank() || chatId == null || chatId.isBlank() || text == null || text.isBlank()) {
            return false;
        }
        String url = TELEGRAM_API_BASE + botToken.trim() + "/sendMessage";
        try {
            String payload = objectMapper.writeValueAsString(Map.of(
                    "chat_id", chatId.trim(),
                    "text", text,
                    "disable_web_page_preview", true
            ));
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(15))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                LOGGER.warn("Telegram sendMessage HTTP {} to chat {}: {}", response.statusCode(), chatId, response.body());
                return false;
            }
            Map<String, Object> parsed = objectMapper.readValue(response.body(), new TypeReference<>() {});
            if (!Boolean.TRUE.equals(parsed.get("ok"))) {
                LOGGER.warn("Telegram sendMessage returned ok=false for chat {}: {}", chatId, parsed.get("description"));
                return false;
            }
            return true;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            LOGGER.warn("Telegram sendMessage interrupted: {}", ex.getMessage());
            return false;
        } catch (IOException ex) {
            LOGGER.warn("Telegram sendMessage failed for chat {}: {}", chatId, ex.getMessage());
            return false;
        }
    }
}

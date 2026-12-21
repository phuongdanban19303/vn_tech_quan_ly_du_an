package com.yb04.backend.module.telegram;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
@Profile("!test")
public class TelegramPollingRunner {
    private static final Logger LOGGER = LoggerFactory.getLogger(TelegramPollingRunner.class);

    private final TelegramBotClient telegramBotClient;
    private final TelegramBotService telegramBotService;
    private final String botToken;
    private final int pollTimeoutSeconds;
    private final AtomicBoolean running = new AtomicBoolean(false);

    public TelegramPollingRunner(
            TelegramBotClient telegramBotClient,
            TelegramBotService telegramBotService,
            @Value("${app.telegram.bot-token:}") String botToken,
            @Value("${app.telegram.poll-timeout-seconds:25}") int pollTimeoutSeconds
    ) {
        this.telegramBotClient = telegramBotClient;
        this.telegramBotService = telegramBotService;
        this.botToken = botToken != null ? botToken.trim() : "";
        this.pollTimeoutSeconds = Math.max(5, pollTimeoutSeconds);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void startPolling() {
        if (!telegramBotService.isBotReady()) {
            LOGGER.info("Telegram Bot polling disabled (TELEGRAM_ENABLED=false or missing TELEGRAM_BOT_TOKEN).");
            return;
        }
        if (!running.compareAndSet(false, true)) {
            return;
        }
        telegramBotClient.registerCommands(botToken, List.of(
                Map.of("command", "viectoi", "description", "Xem cong viec duoc giao cua toi"),
                Map.of("command", "homnay", "description", "Xem cong viec can lam hom nay"),
                Map.of("command", "tondong", "description", "Xem danh sach viec ton dong"),
                Map.of("command", "quahan", "description", "Xem cong viec bi qua han"),
                Map.of("command", "help", "description", "Huong dan cac lenh cua Bot"),
                Map.of("command", "start", "description", "Ket noi tai khoan voi Bot")
        ));
        Thread worker = new Thread(this::pollLoop, "yb04-telegram-poller");
        worker.setDaemon(true);
        worker.start();
        LOGGER.info("Telegram Bot Long Polling started.");
    }

    private void pollLoop() {
        long offset = 0L;
        while (running.get() && !Thread.currentThread().isInterrupted()) {
            try {
                List<Map<String, Object>> updates = telegramBotClient.getUpdates(botToken, offset, pollTimeoutSeconds);
                for (Map<String, Object> update : updates) {
                    Object updateIdObj = update.get("update_id");
                    if (updateIdObj instanceof Number num) {
                        offset = Math.max(offset, num.longValue() + 1L);
                    }
                    try {
                        telegramBotService.handleIncomingUpdate(update);
                    } catch (Exception ex) {
                        LOGGER.warn("Error handling Telegram update {}: {}", updateIdObj, ex.getMessage());
                    }
                }
            } catch (Exception ex) {
                LOGGER.warn("Telegram polling loop warning: {}", ex.getMessage());
                try {
                    Thread.sleep(5000L);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
        }
    }
}

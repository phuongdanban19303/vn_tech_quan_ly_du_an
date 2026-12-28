package com.yb04.backend.module.telegram;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.BidPackageEntity;
import com.yb04.backend.entity.DailyTaskEntity;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.ProjectTaskEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.users.UsersService;
import com.yb04.backend.repository.BidPackageRepository;
import com.yb04.backend.repository.DailyTaskRepository;
import com.yb04.backend.repository.ProjectRepository;
import com.yb04.backend.repository.ProjectTaskRepository;
import com.yb04.backend.repository.UserRepository;
import jakarta.annotation.PreDestroy;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TelegramBotService {
    private static final Logger LOGGER = LoggerFactory.getLogger(TelegramBotService.class);
    public static final int MAX_MESSAGE_LENGTH = 4096;
    private static final int TOP_LIMIT = 10;

    private final TelegramBotClient telegramBotClient;
    private final UserRepository userRepository;
    private final DailyTaskRepository dailyTaskRepository;
    private final ProjectTaskRepository projectTaskRepository;
    private final ProjectRepository projectRepository;
    private final BidPackageRepository bidPackageRepository;
    private final org.springframework.beans.factory.ObjectProvider<TelegramAiClient> aiClientProvider;
    private final org.springframework.beans.factory.ObjectProvider<PendingAiActionStore> pendingActionStoreProvider;
    private final org.springframework.beans.factory.ObjectProvider<TelegramAiBridgeService> aiBridgeServiceProvider;

    private static final DateTimeFormatter VN_DATE_TIME_FMT = DateTimeFormatter.ofPattern("HH:mm:ss dd/MM/yyyy");

    private final boolean enabled;
    private final String botToken;
    private final String botUsername;
    private final String groupChatId;
    private final String serverAlertChatId;
    private final String serverAlertUsername;
    private final String dailyDigestCron;
    private final String publicUrl;

    public TelegramBotService(
            TelegramBotClient telegramBotClient,
            UserRepository userRepository,
            DailyTaskRepository dailyTaskRepository,
            ProjectTaskRepository projectTaskRepository,
            ProjectRepository projectRepository,
            BidPackageRepository bidPackageRepository,
            org.springframework.beans.factory.ObjectProvider<TelegramAiClient> aiClientProvider,
            org.springframework.beans.factory.ObjectProvider<PendingAiActionStore> pendingActionStoreProvider,
            org.springframework.beans.factory.ObjectProvider<TelegramAiBridgeService> aiBridgeServiceProvider,
            @Value("${app.telegram.enabled:false}") boolean enabled,
            @Value("${app.telegram.bot-token:}") String botToken,
            @Value("${app.telegram.bot-username:}") String botUsername,
            @Value("${app.telegram.group-chat-id:}") String groupChatId,
            @Value("${app.telegram.server-alert-chat-id:}") String serverAlertChatId,
            @Value("${app.telegram.server-alert-username:phuongpd1999}") String serverAlertUsername,
            @Value("${app.telegram.daily-digest-cron:0 0 8 * * MON-SAT}") String dailyDigestCron,
            @Value("${app.public-url:https://vntech.ap.vn}") String publicUrl
    ) {
        this.telegramBotClient = telegramBotClient;
        this.userRepository = userRepository;
        this.dailyTaskRepository = dailyTaskRepository;
        this.projectTaskRepository = projectTaskRepository;
        this.projectRepository = projectRepository;
        this.bidPackageRepository = bidPackageRepository;
        this.aiClientProvider = aiClientProvider;
        this.pendingActionStoreProvider = pendingActionStoreProvider;
        this.aiBridgeServiceProvider = aiBridgeServiceProvider;
        this.enabled = enabled;
        this.botToken = botToken != null ? botToken.trim() : "";
        this.botUsername = normalizeUsernameSafe(botUsername);
        this.groupChatId = groupChatId != null ? groupChatId.trim() : "";
        this.serverAlertChatId = serverAlertChatId != null ? serverAlertChatId.trim() : "";
        this.serverAlertUsername = normalizeUsernameSafe(serverAlertUsername);
        this.dailyDigestCron = dailyDigestCron != null ? dailyDigestCron.trim() : "0 0 8 * * MON-SAT";
        this.publicUrl = hasText(publicUrl) ? publicUrl.trim() : "https://vntech.ap.vn";
    }

    private String resolveServerAlertChatId() {
        if (hasText(serverAlertChatId)) {
            return serverAlertChatId;
        }
        if (!hasText(serverAlertUsername)) {
            return "";
        }
        return userRepository.findAll().stream()
                .filter(u -> !Boolean.FALSE.equals(u.getActive()))
                .filter(u -> serverAlertUsername.equalsIgnoreCase(normalizeUsernameSafe(u.getTelegramUsername())))
                .map(UserEntity::getTelegramChatId)
                .filter(TelegramBotService::hasText)
                .map(String::trim)
                .findFirst()
                .orElse("");
    }

    @EventListener(ApplicationReadyEvent.class)
    public void notifyServerStarted() {
        if (!isBotReady()) {
            return;
        }
        String targetChatId = resolveServerAlertChatId();
        if (!hasText(targetChatId)) {
            LOGGER.info("Skipping server-started Telegram alert: no chat_id resolved for server alert recipient (@{}).", serverAlertUsername);
            return;
        }
        try {
            String nowVn = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).format(VN_DATE_TIME_FMT);
            String msg = "🟢 MÁY CHỦ ĐÃ HOẠT ĐỘNG\n"
                    + "Hệ thống VN Tech đã sẵn sàng — bạn có thể truy cập phần mềm ngay.\n"
                    + "• Địa chỉ: " + publicUrl + "\n"
                    + "• Thời gian bật: " + nowVn + " (giờ VN)";
            telegramBotClient.sendMessage(botToken, targetChatId, truncateMessage(msg), buildQuickActionKeyboard());
        } catch (Exception ex) {
            LOGGER.warn("Failed to send Telegram server-started notification: {}", ex.getMessage());
        }
    }

    @PreDestroy
    public void notifyServerStopped() {
        if (!isBotReady()) {
            return;
        }
        String targetChatId = resolveServerAlertChatId();
        if (!hasText(targetChatId)) {
            return;
        }
        try {
            String nowVn = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).format(VN_DATE_TIME_FMT);
            String msg = "🔴 MÁY CHỦ ĐÃ DỪNG HOẠT ĐỘNG\n"
                    + "Hệ thống VN Tech đang tạm dừng — bạn tạm thời không thể truy cập phần mềm.\n"
                    + "• Thời gian dừng: " + nowVn + " (giờ VN)";
            telegramBotClient.sendMessage(botToken, targetChatId, truncateMessage(msg));
        } catch (Exception ex) {
            LOGGER.warn("Failed to send Telegram server-stopped notification: {}", ex.getMessage());
        }
    }

    public boolean isBotReady() {
        return enabled && !botToken.isBlank();
    }

    public Map<String, Object> getStatus() {
        List<UserEntity> activeUsers = userRepository.findAll().stream()
                .filter(u -> !Boolean.FALSE.equals(u.getActive()))
                .toList();
        long linkedUsersCount = activeUsers.stream()
                .filter(u -> hasText(u.getTelegramChatId()) || hasText(u.getTelegramUsername()))
                .count();
        long chatLinkedCount = activeUsers.stream()
                .filter(u -> hasText(u.getTelegramChatId()))
                .count();

        Map<String, Object> status = new LinkedHashMap<>();
        status.put("enabled", enabled);
        status.put("tokenConfigured", !botToken.isBlank());
        status.put("groupConfigured", !groupChatId.isBlank());
        status.put("groupChatId", groupChatId);
        status.put("dailyDigestCron", dailyDigestCron);
        status.put("linkedUsersCount", linkedUsersCount);
        status.put("chatLinkedCount", chatLinkedCount);
        status.put("totalActiveUsers", activeUsers.size());
        status.put("ready", isBotReady());
        return status;
    }

    public Map<String, Object> sendTestMessage(String rawMessage) {
        if (!enabled) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Telegram Bot đang tắt (TELEGRAM_ENABLED=false).");
        }
        if (botToken.isBlank()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Chưa cấu hình TELEGRAM_BOT_TOKEN trên Backend.");
        }
        if (groupChatId.isBlank()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Chưa cấu hình TELEGRAM_GROUP_CHAT_ID trên Backend.");
        }
        String text = hasText(rawMessage)
                ? rawMessage.trim()
                : "✅ Kết nối thành công Bot Telegram Hệ thống Quản lý Công việc VN Tech!";
        boolean ok = telegramBotClient.sendMessage(botToken, groupChatId, truncateMessage(text), buildQuickActionKeyboard());
        if (!ok) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    "Không gửi được tin nhắn tới Group Telegram (" + groupChatId + "). Hãy kiểm tra lại BOT_TOKEN và quyền của Bot trong Group."
            );
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("sent", true);
        result.put("groupChatId", groupChatId);
        result.put("message", text);
        return result;
    }

    @Transactional
    public void handleIncomingUpdate(Map<String, Object> update) {
        if (update == null) {
            return;
        }
        Map<String, Object> callbackQuery = asMap(update.get("callback_query"));
        if (callbackQuery != null) {
            handleCallbackQuery(callbackQuery);
            return;
        }
        Map<String, Object> message = asMap(update.get("message"));
        if (message == null) {
            return;
        }
        Map<String, Object> chat = asMap(message.get("chat"));
        Map<String, Object> from = asMap(message.get("from"));
        String rawText = asString(message.get("text"));
        if (chat == null || !hasText(rawText)) {
            return;
        }
        String chatId = stringifyId(chat.get("id"));
        if (!hasText(chatId)) {
            return;
        }
        String chatType = asString(chat.get("type"));
        boolean isPrivateChat = "private".equalsIgnoreCase(chatType) || !chatId.startsWith("-");
        String senderUsername = normalizeUsernameSafe(from != null ? asString(from.get("username")) : "");

        Optional<UserEntity> matchedUserOpt = findAuthorizedUser(chatId, senderUsername);
        boolean isConfiguredGroup = hasText(groupChatId) && groupChatId.equals(chatId);

        if (!isConfiguredGroup && matchedUserOpt.isEmpty()) {
            if (isPrivateChat && isBotReady()) {
                safeSend(chatId,
                        "⛔ Tài khoản Telegram của bạn chưa được liên kết hoặc đã bị khóa trên hệ thống VN Tech.\n"
                                + "Hãy nhờ Leader nhập @username Telegram của bạn trong mục Quản lý Nhân sự.");
            }
            return;
        }

        if (isPrivateChat && matchedUserOpt.isPresent()) {
            UserEntity matched = matchedUserOpt.get();
            if (!chatId.equals(matched.getTelegramChatId())) {
                matched.setTelegramChatId(chatId);
                userRepository.save(matched);
            }
        }

        String command = resolveMenuOrSlashCommand(rawText);
        if (hasText(command)) {
            String reply = executeCommand(command, matchedUserOpt.orElse(null), senderUsername, isPrivateChat);
            safeSendWithMenu(chatId, reply, isPrivateChat && ("/start".equals(command) || "/menu".equals(command)));
            return;
        }

        // Route natural-language messages through Vercel AI SDK + Agent Harness
        if (!shouldInvokeAiForMessage(message, rawText, isPrivateChat)) {
            return;
        }
        if (matchedUserOpt.isEmpty()) {
            safeSend(chatId, "⛔ Vui lòng liên kết tài khoản Telegram của bạn trong mục Nhân sự để dùng Trợ lý AI.");
            return;
        }
        handleNaturalLanguageAiMessage(chatId, chatType, matchedUserOpt.get(), rawText);
    }

    private boolean shouldInvokeAiForMessage(Map<String, Object> message, String rawText, boolean isPrivateChat) {
        if (!hasText(rawText) || rawText.trim().startsWith("/")) {
            return false;
        }
        if (isPrivateChat) {
            return true;
        }
        if (hasText(botUsername) && rawText.toLowerCase(Locale.ROOT).contains("@" + botUsername)) {
            return true;
        }
        Map<String, Object> replyTo = asMap(message.get("reply_to_message"));
        Map<String, Object> replyFrom = replyTo != null ? asMap(replyTo.get("from")) : null;
        return replyFrom != null && Boolean.TRUE.equals(replyFrom.get("is_bot"));
    }

    @SuppressWarnings("unchecked")
    private void handleNaturalLanguageAiMessage(String chatId, String chatType, UserEntity actor, String rawText) {
        TelegramAiClient aiClient = aiClientProvider != null ? aiClientProvider.getIfAvailable() : null;
        if (aiClient == null || !aiClient.isReady()) {
            return;
        }
        String cleanedText = hasText(botUsername)
                ? rawText.replaceAll("(?i)@" + java.util.regex.Pattern.quote(botUsername), "").trim()
                : rawText.trim();
        telegramBotClient.sendChatAction(botToken, chatId, "typing");

        Map<String, Object> outcome = aiClient.askAgent(chatId, hasText(chatType) ? chatType : "private", actor, cleanedText);
        String replyText = asString(outcome.get("replyText"));
        Map<String, Object> proposal = asMap(outcome.get("pendingAction"));

        if (proposal != null && pendingActionStoreProvider != null && pendingActionStoreProvider.getIfAvailable() != null) {
            PendingAiActionStore store = pendingActionStoreProvider.getIfAvailable();
            String actionType = asString(proposal.get("actionType"));
            String summaryText = asString(proposal.get("summaryText"));
            Map<String, Object> actionPayload = asMap(proposal.get("payload"));
            PendingAiActionStore.PendingAiAction saved = store.save(
                    actor.getId(), chatId, actionType, summaryText, actionPayload != null ? actionPayload : Map.of()
            );
            String prompt = (hasText(replyText) ? replyText + "\n\n" : "")
                    + "⚠️ XÁC NHẬN THAO TÁC (hết hạn sau 10 phút):\n"
                    + summaryText;
            Map<String, Object> confirmKeyboard = Map.of(
                    "inline_keyboard", List.of(List.of(
                            Map.of("text", "✅ Xác nhận thực hiện", "callback_data", "ai_ok:" + saved.id()),
                            Map.of("text", "❌ Hủy bỏ", "callback_data", "ai_no:" + saved.id())
                    ))
            );
            telegramBotClient.sendMessage(botToken, chatId, truncateMessage(prompt), confirmKeyboard);
            return;
        }

        if (hasText(replyText)) {
            safeSend(chatId, replyText);
        }
    }

    private void handleCallbackQuery(Map<String, Object> callbackQuery) {
        String callbackId = asString(callbackQuery.get("id"));
        if (hasText(callbackId)) {
            telegramBotClient.answerCallbackQuery(botToken, callbackId);
        }
        Map<String, Object> message = asMap(callbackQuery.get("message"));
        Map<String, Object> chat = message != null ? asMap(message.get("chat")) : null;
        Map<String, Object> from = asMap(callbackQuery.get("from"));
        String data = asString(callbackQuery.get("data"));
        if (chat == null || !hasText(data)) {
            return;
        }
        String chatId = stringifyId(chat.get("id"));
        if (!hasText(chatId)) {
            return;
        }
        String chatType = asString(chat.get("type"));
        boolean isPrivateChat = "private".equalsIgnoreCase(chatType) || !chatId.startsWith("-");
        String senderUsername = normalizeUsernameSafe(from != null ? asString(from.get("username")) : "");
        Optional<UserEntity> matchedUserOpt = findAuthorizedUser(chatId, senderUsername);
        boolean isConfiguredGroup = hasText(groupChatId) && groupChatId.equals(chatId);
        if (!isConfiguredGroup && matchedUserOpt.isEmpty()) {
            return;
        }

        if (data.startsWith("ai_ok:") || data.startsWith("ai_no:")) {
            handleAiConfirmationCallback(chatId, matchedUserOpt.orElse(null), data);
            return;
        }
        if (!data.startsWith("cmd:")) {
            return;
        }

        String command = data.substring("cmd:".length()).trim().toLowerCase(Locale.ROOT);
        String reply = executeCommand(command, matchedUserOpt.orElse(null), senderUsername, isPrivateChat);
        safeSendWithMenu(chatId, reply, false);
    }

    private void handleAiConfirmationCallback(String chatId, UserEntity actor, String data) {
        PendingAiActionStore store = pendingActionStoreProvider != null ? pendingActionStoreProvider.getIfAvailable() : null;
        TelegramAiBridgeService bridge = aiBridgeServiceProvider != null ? aiBridgeServiceProvider.getIfAvailable() : null;
        if (store == null || bridge == null) {
            safeSend(chatId, "Chức năng xác nhận AI hiện chưa sẵn sàng.");
            return;
        }
        if (actor == null) {
            safeSend(chatId, "⛔ Tài khoản Telegram chưa được liên kết để xác nhận thao tác.");
            return;
        }

        boolean approve = data.startsWith("ai_ok:");
        String actionId = data.substring(approve ? "ai_ok:".length() : "ai_no:".length()).trim();
        PendingAiActionStore.PendingAiAction peeked = store.peek(actionId);
        if (peeked == null) {
            safeSend(chatId, "ℹ️ Yêu cầu này đã được xử lý hoặc đã hết hạn.");
            return;
        }
        boolean isOwner = actor.getId().equals(peeked.ownerUserId());
        boolean isLeader = "LEADER".equalsIgnoreCase(actor.getSystemRole());
        if (!isOwner && !isLeader) {
            safeSend(chatId, "⛔ Bạn không có quyền xác nhận thao tác của người khác.");
            return;
        }
        PendingAiActionStore.PendingAiAction taken = store.take(actionId);
        if (taken == null) {
            safeSend(chatId, "ℹ️ Yêu cầu này đã được xử lý trước đó.");
            return;
        }
        if (!approve) {
            safeSend(chatId, "🚫 Đã hủy thao tác:\n" + taken.summaryText());
            return;
        }
        try {
            String resultMsg = bridge.executeConfirmedAction(actor, taken.actionType(), taken.payload());
            safeSend(chatId, resultMsg);
        } catch (Exception ex) {
            safeSend(chatId, "❌ Không thể thực hiện thao tác: " + ex.getMessage());
        }
    }

    private String executeCommand(String command, UserEntity matchedUser, String senderUsername, boolean isPrivateChat) {
        return switch (command) {
            case "/start", "/menu" -> buildWelcomeReply(matchedUser, isPrivateChat);
            case "/help" -> buildHelpReply();
            case "/tondong" -> buildBacklogReply();
            case "/viectoi" -> buildMyTasksReply(matchedUser, senderUsername);
            case "/quahan" -> buildOverdueReply();
            case "/homnay" -> buildTodayReply();
            case "/ai_usage" -> buildAiUsageReply(matchedUser);
            default -> "❓ Lệnh chưa hỗ trợ. Chọn chức năng từ menu bên dưới để thao tác nhanh.";
        };
    }

    private String buildAiUsageReply(UserEntity matchedUser) {
        if (matchedUser == null || !"LEADER".equalsIgnoreCase(matchedUser.getSystemRole())) {
            return "⛔ Lệnh /ai_usage chỉ dành cho Admin.";
        }
        TelegramAiClient aiClient = aiClientProvider != null ? aiClientProvider.getIfAvailable() : null;
        if (aiClient == null || !aiClient.isReady()) {
            return "🤖 Trợ lý AI hiện đang tắt (TELEGRAM_AI_ENABLED=false).";
        }
        Map<String, Object> snap = aiClient.getUsageSnapshot();
        return "🤖 THỐNG KÊ TOKEN AI HÔM NAY (" + snap.getOrDefault("day", "-") + ")\n"
                + "• Số lượt hỏi: " + snap.getOrDefault("globalTurns", 0) + "\n"
                + "• Token đã dùng: " + snap.getOrDefault("globalTokens", 0)
                + " / " + snap.getOrDefault("maxTokensPerDayGlobal", 500000) + "\n"
                + "• Nhân sự đã dùng: " + snap.getOrDefault("activeUsers", 0);
    }

    private void safeSendWithMenu(String chatId, String text, boolean isPrivateChat) {
        if (!isBotReady() || !hasText(chatId) || !hasText(text)) {
            return;
        }
        telegramBotClient.sendMessage(botToken, chatId, truncateMessage(text), buildInlineMenuKeyboard());
        if (isPrivateChat) {
            Map<String, Object> replyKeyboard = Map.of(
                    "keyboard", List.of(
                            List.of(Map.of("text", "📋 Việc của tôi"), Map.of("text", "📅 Hôm nay")),
                            List.of(Map.of("text", "⏳ Tồn đọng"), Map.of("text", "⚠️ Quá hạn")),
                            List.of(Map.of("text", "❓ Hướng dẫn"))
                    ),
                    "resize_keyboard", true
            );
            telegramBotClient.sendMessage(botToken, chatId, "👇 Hoặc chọn nhanh ở bàn phím bên dưới:", replyKeyboard);
        }
    }

    private static Map<String, Object> buildQuickActionKeyboard() {
        return Map.of(
                "inline_keyboard", List.of(
                        List.of(
                                Map.of("text", "📋 Việc của tôi", "callback_data", "cmd:/viectoi"),
                                Map.of("text", "📅 Hôm nay", "callback_data", "cmd:/homnay")
                        ),
                        List.of(
                                Map.of("text", "⏳ Tồn đọng", "callback_data", "cmd:/tondong"),
                                Map.of("text", "⚠️ Quá hạn", "callback_data", "cmd:/quahan")
                        )
                )
        );
    }

    private static Map<String, Object> buildInlineMenuKeyboard() {
        return Map.of(
                "inline_keyboard", List.of(
                        List.of(
                                Map.of("text", "📋 Việc của tôi", "callback_data", "cmd:/viectoi"),
                                Map.of("text", "📅 Hôm nay", "callback_data", "cmd:/homnay")
                        ),
                        List.of(
                                Map.of("text", "⏳ Tồn đọng", "callback_data", "cmd:/tondong"),
                                Map.of("text", "⚠️ Quá hạn", "callback_data", "cmd:/quahan")
                        ),
                        List.of(
                                Map.of("text", "❓ Hướng dẫn", "callback_data", "cmd:/help")
                        )
                )
        );
    }

    private static String resolveMenuOrSlashCommand(String rawText) {
        if (!hasText(rawText)) {
            return "";
        }
        String trimmed = rawText.trim();
        return switch (trimmed) {
            case "📋 Việc của tôi" -> "/viectoi";
            case "📅 Hôm nay" -> "/homnay";
            case "⏳ Tồn đọng" -> "/tondong";
            case "⚠️ Quá hạn" -> "/quahan";
            case "❓ Hướng dẫn" -> "/help";
            case "menu", "Menu", "MENU" -> "/menu";
            default -> parseCommand(trimmed);
        };
    }

    public void notifyDailyTaskCreatedOrAssigned(DailyTaskEntity task, UserEntity actor, String actionLabel) {
        if (!isBotReady() || task == null) {
            return;
        }
        try {
            Map<String, UserEntity> userMap = loadUserMap();
            UserEntity assignee = hasText(task.getAssigneeId()) ? userMap.get(task.getAssigneeId()) : null;
            String priorityLabel = "urgent".equalsIgnoreCase(task.getPriority()) ? "🔴 Khẩn cấp" : "🟡 Trung bình";
            String statusLabel = formatDailyStatus(task.getStatus());

            StringBuilder sb = new StringBuilder();
            sb.append("📌 ").append(hasText(actionLabel) ? actionLabel : "CÔNG VIỆC HÀNG NGÀY MỚI").append("\n");
            sb.append("• Việc: ").append(task.getTitle()).append("\n");
            sb.append("• Mức độ: ").append(priorityLabel).append(" | Trạng thái: ").append(statusLabel).append("\n");
            sb.append("• Phụ trách: ").append(assignee != null ? assignee.getFullName() : "Chưa nhận (Mở)").append("\n");
            if (hasText(task.getDueDate())) {
                sb.append("• Hạn xong: ").append(ValidationUtils.formatVnDisplayDateTime(task.getDueDate())).append("\n");
            }
            if (actor != null) {
                sb.append("• Người thao tác: ").append(actor.getFullName());
            }
            String text = truncateMessage(sb.toString());
            boolean isUnassigned = assignee == null
                    && !hasText(task.getSecondaryAssigneeId())
                    && (task.getAssigneeIds() == null || task.getAssigneeIds().stream().noneMatch(TelegramBotService::hasText));
            if (isUnassigned && hasText(groupChatId)) {
                safeSend(groupChatId, text);
            }
        } catch (Exception ex) {
            LOGGER.warn("Failed to send Telegram notification for daily task {}: {}", task.getId(), ex.getMessage());
        }
    }

    public void notifyProjectTaskCreatedOrAssigned(ProjectTaskEntity task, UserEntity actor, String actionLabel) {
        if (!isBotReady() || task == null) {
            return;
        }
        try {
            Map<String, UserEntity> userMap = loadUserMap();
            UserEntity assignee = hasText(task.getAssigneeId()) ? userMap.get(task.getAssigneeId()) : null;
            String scopeLabel = resolveProjectTaskScopeName(task);

            StringBuilder sb = new StringBuilder();
            sb.append("📋 ").append(hasText(actionLabel) ? actionLabel : "ĐẦU VIỆC DỰ ÁN MỚI").append("\n");
            sb.append("• Phạm vi: ").append(scopeLabel).append(" [").append(task.getStepCode()).append("]\n");
            sb.append("• Đầu việc: ").append(task.getTitle()).append("\n");
            sb.append("• Phụ trách: ").append(assignee != null ? assignee.getFullName() : "Chưa nhận (Chờ nhận việc)").append("\n");
            if (hasText(task.getDueDate())) {
                sb.append("• Hạn xong: ").append(ValidationUtils.formatVnDisplayDateTime(task.getDueDate())).append("\n");
            }
            if (actor != null) {
                sb.append("• Người thao tác: ").append(actor.getFullName());
            }
            String text = truncateMessage(sb.toString());
            boolean isUnassigned = assignee == null
                    && !hasText(task.getSecondaryAssigneeId())
                    && (task.getAssigneeIds() == null || task.getAssigneeIds().stream().noneMatch(TelegramBotService::hasText));
            if (isUnassigned && hasText(groupChatId)) {
                safeSend(groupChatId, text);
            }
        } catch (Exception ex) {
            LOGGER.warn("Failed to send Telegram notification for project task {}: {}", task.getId(), ex.getMessage());
        }
    }

    public void sendGroupMessage(String text) {
        if (!isBotReady() || !hasText(groupChatId) || !hasText(text)) {
            return;
        }
        try {
            safeSend(groupChatId, text);
        } catch (Exception ex) {
            LOGGER.warn("Failed to send Telegram group message: {}", ex.getMessage());
        }
    }

    public void sendPrivateMessageToUser(UserEntity user, String text) {
        if (!isBotReady() || user == null || !hasText(user.getTelegramChatId()) || !hasText(text)) {
            return;
        }
        try {
            safeSend(user.getTelegramChatId(), text);
        } catch (Exception ex) {
            LOGGER.warn("Failed to send Telegram private message to user {}: {}", user.getId(), ex.getMessage());
        }
    }

    @Scheduled(cron = "${app.telegram.daily-digest-cron:0 0 8 * * MON-SAT}", zone = "Asia/Ho_Chi_Minh")
    public void sendDailyMorningDigest() {
        if (!isBotReady() || !hasText(groupChatId)) {
            return;
        }
        try {
            String message = buildMorningDigestReply();
            safeSend(groupChatId, message);
        } catch (Exception ex) {
            LOGGER.warn("Failed to send Telegram daily morning digest: {}", ex.getMessage());
        }
    }

    private void dispatchNotification(String text, UserEntity assignee) {
        if (hasText(groupChatId)) {
            safeSend(groupChatId, text);
        }
        if (assignee != null && hasText(assignee.getTelegramChatId()) && !assignee.getTelegramChatId().equals(groupChatId)) {
            safeSend(assignee.getTelegramChatId(), text);
        }
    }

    private void safeSend(String chatId, String text) {
        if (!isBotReady() || !hasText(chatId) || !hasText(text)) {
            return;
        }
        telegramBotClient.sendMessage(botToken, chatId, truncateMessage(text), buildQuickActionKeyboard());
    }

    private Optional<UserEntity> findAuthorizedUser(String chatId, String senderUsername) {
        List<UserEntity> activeUsers = userRepository.findAll().stream()
                .filter(u -> !Boolean.FALSE.equals(u.getActive()))
                .toList();
        Optional<UserEntity> byChat = activeUsers.stream()
                .filter(u -> hasText(u.getTelegramChatId()) && chatId.equals(u.getTelegramChatId()))
                .findFirst();
        if (byChat.isPresent()) {
            return byChat;
        }
        if (!hasText(senderUsername)) {
            return Optional.empty();
        }
        return activeUsers.stream()
                .filter(u -> hasText(u.getTelegramUsername()) && senderUsername.equalsIgnoreCase(u.getTelegramUsername()))
                .findFirst();
    }

    private String buildWelcomeReply(UserEntity user, boolean isPrivateChat) {
        StringBuilder sb = new StringBuilder();
        sb.append("👋 Xin chào");
        if (user != null) {
            sb.append(" ").append(user.getFullName());
        }
        sb.append("!\n");
        if (user != null && isPrivateChat) {
            sb.append("✅ Đã liên kết tài khoản Telegram với hệ thống VN Tech. Bạn sẽ nhận thông báo khi có việc mới.\n\n");
        }
        sb.append(buildHelpReply());
        return sb.toString();
    }

    private String buildHelpReply() {
        return "🤖 DANH SÁCH LỆNH HỆ THỐNG VN TECH:\n"
                + "• /tondong — Xem thống kê & Top 10 việc đang tồn đọng\n"
                + "• /viectoi — Xem các việc đang giao cho bạn\n"
                + "• /quahan — Xem các việc đã quá hạn\n"
                + "• /homnay — Xem các việc đến hạn hoặc tạo hôm nay\n"
                + "• /help — Hiển thị hướng dẫn này";
    }

    private String buildBacklogReply() {
        Map<String, UserEntity> userMap = loadUserMap();
        List<DailyTaskEntity> allDaily = dailyTaskRepository.findAllByOrderByCreatedAtDesc();
        List<DailyTaskEntity> backlogDaily = allDaily.stream()
                .filter(t -> "backlog".equalsIgnoreCase(t.getStatus()) || "in_progress".equalsIgnoreCase(t.getStatus()))
                .toList();
        long pendingDailyCount = allDaily.stream().filter(t -> "backlog".equalsIgnoreCase(t.getStatus())).count();
        long inProgressDailyCount = allDaily.stream().filter(t -> "in_progress".equalsIgnoreCase(t.getStatus())).count();

        List<ProjectTaskEntity> openProjectTasks = projectTaskRepository.findAll().stream()
                .filter(t -> !"completed".equalsIgnoreCase(t.getStatus()))
                .toList();

        StringBuilder sb = new StringBuilder();
        sb.append("📊 TỒN ĐỌNG HỆ THỐNG VN TECH\n");
        sb.append("• Việc hàng ngày: ").append(pendingDailyCount).append(" tồn đọng, ")
                .append(inProgressDailyCount).append(" đang làm\n");
        sb.append("• Đầu việc dự án chưa xong: ").append(openProjectTasks.size()).append(" việc\n\n");

        if (backlogDaily.isEmpty() && openProjectTasks.isEmpty()) {
            sb.append("🎉 Hiện tại không có công việc nào tồn đọng!");
            return sb.toString();
        }

        if (!backlogDaily.isEmpty()) {
            sb.append("🔹 Top việc hàng ngày chưa hoàn thành:\n");
            List<DailyTaskEntity> sorted = backlogDaily.stream()
                    .sorted(Comparator
                            .comparing((DailyTaskEntity t) -> !"urgent".equalsIgnoreCase(t.getPriority()))
                            .thenComparing(t -> hasText(t.getDueDate()) ? t.getDueDate() : "9999-12-31"))
                    .limit(TOP_LIMIT)
                    .toList();
            int idx = 1;
            for (DailyTaskEntity t : sorted) {
                UserEntity assignee = hasText(t.getAssigneeId()) ? userMap.get(t.getAssigneeId()) : null;
                String prio = "urgent".equalsIgnoreCase(t.getPriority()) ? "🔴" : "🟡";
                sb.append(idx++).append(". ").append(prio).append(" ").append(t.getTitle())
                        .append(" — ").append(assignee != null ? assignee.getFullName() : "Chưa nhận");
                if (hasText(t.getDueDate())) {
                    sb.append(" (Hạn: ").append(ValidationUtils.formatVnDisplayDateTime(t.getDueDate())).append(")");
                }
                sb.append("\n");
            }
        }
        return sb.toString().trim();
    }

    private String buildMyTasksReply(UserEntity matchedUser, String senderUsername) {
        if (matchedUser == null) {
            return "ℹ️ Chưa nhận diện được tài khoản của bạn (@"
                    + (hasText(senderUsername) ? senderUsername : "unknown")
                    + "). Hãy cập nhật @username Telegram trong mục Nhân sự và nhắn /start riêng cho Bot.";
        }
        List<DailyTaskEntity> myDaily = dailyTaskRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(t -> isAssignedToUser(t.getAssigneeId(), t.getSecondaryAssigneeId(), t.getAssigneeIds(), matchedUser.getId()))
                .filter(t -> "backlog".equalsIgnoreCase(t.getStatus()) || "in_progress".equalsIgnoreCase(t.getStatus()))
                .limit(TOP_LIMIT)
                .toList();
        List<ProjectTaskEntity> myProject = projectTaskRepository.findAll().stream()
                .filter(t -> isAssignedToUser(t.getAssigneeId(), t.getSecondaryAssigneeId(), t.getAssigneeIds(), matchedUser.getId()))
                .filter(t -> !"completed".equalsIgnoreCase(t.getStatus()))
                .limit(TOP_LIMIT)
                .toList();

        StringBuilder sb = new StringBuilder();
        sb.append("👤 VIỆC CỦA ").append(matchedUser.getFullName().toUpperCase(Locale.ROOT)).append("\n");
        if (myDaily.isEmpty() && myProject.isEmpty()) {
            sb.append("🎉 Bạn không còn đầu việc nào đang mở!");
            return sb.toString();
        }
        if (!myDaily.isEmpty()) {
            sb.append("\n📌 Việc hàng ngày (").append(myDaily.size()).append("):\n");
            int idx = 1;
            for (DailyTaskEntity t : myDaily) {
                String prio = "urgent".equalsIgnoreCase(t.getPriority()) ? "🔴" : "🟡";
                sb.append(idx++).append(". ").append(prio).append(" ").append(t.getTitle());
                if (hasText(t.getDueDate())) {
                    sb.append(" (Hạn: ").append(ValidationUtils.formatVnDisplayDateTime(t.getDueDate())).append(")");
                }
                sb.append("\n");
            }
        }
        if (!myProject.isEmpty()) {
            sb.append("\n📋 Đầu việc dự án (").append(myProject.size()).append("):\n");
            int idx = 1;
            for (ProjectTaskEntity t : myProject) {
                sb.append(idx++).append(". [").append(t.getStepCode()).append("] ").append(t.getTitle());
                if (hasText(t.getDueDate())) {
                    sb.append(" (Hạn: ").append(ValidationUtils.formatVnDisplayDateTime(t.getDueDate())).append(")");
                }
                sb.append("\n");
            }
        }
        return sb.toString().trim();
    }

    private static boolean isAssignedToUser(String primaryId, String secondaryId, List<String> allIds, String userId) {
        if (!hasText(userId)) {
            return false;
        }
        if (userId.equals(primaryId) || userId.equals(secondaryId)) {
            return true;
        }
        return allIds != null && allIds.contains(userId);
    }

    private static boolean isDueOnVnDate(String rawDueDate, String todayVn) {
        if (!hasText(rawDueDate) || !hasText(todayVn)) {
            return false;
        }
        String trimmed = rawDueDate.trim();
        try {
            OffsetDateTime odt = OffsetDateTime.parse(trimmed);
            return odt.atZoneSameInstant(ValidationUtils.VN_ZONE_OFFSET).toLocalDate().toString().equals(todayVn);
        } catch (Exception ignored) {
            return trimmed.startsWith(todayVn);
        }
    }

    private static boolean isOverdueAt(String rawDueDate, Instant nowInstant, String todayVn) {
        if (!hasText(rawDueDate)) {
            return false;
        }
        String trimmed = rawDueDate.trim();
        try {
            return OffsetDateTime.parse(trimmed).toInstant().isBefore(nowInstant);
        } catch (Exception ignored) {
            return hasText(todayVn) && trimmed.compareTo(todayVn) < 0;
        }
    }

    private String buildOverdueReply() {
        Instant nowInstant = Instant.now();
        String todayVn = LocalDate.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        Map<String, UserEntity> userMap = loadUserMap();

        List<DailyTaskEntity> overdueDaily = dailyTaskRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(t -> "backlog".equalsIgnoreCase(t.getStatus()) || "in_progress".equalsIgnoreCase(t.getStatus()))
                .filter(t -> isOverdueAt(t.getDueDate(), nowInstant, todayVn))
                .limit(TOP_LIMIT)
                .toList();

        List<ProjectTaskEntity> overdueProject = projectTaskRepository.findAll().stream()
                .filter(t -> !"completed".equalsIgnoreCase(t.getStatus()))
                .filter(t -> isOverdueAt(t.getDueDate(), nowInstant, todayVn))
                .limit(TOP_LIMIT)
                .toList();

        if (overdueDaily.isEmpty() && overdueProject.isEmpty()) {
            return "✅ Tuyệt vời! Không có công việc nào quá hạn tính đến " + todayVn + ".";
        }

        StringBuilder sb = new StringBuilder();
        sb.append("⚠️ CÔNG VIỆC QUÁ HẠN (Tính đến ").append(todayVn).append(")\n");
        if (!overdueDaily.isEmpty()) {
            sb.append("\n📌 Việc hàng ngày:\n");
            int idx = 1;
            for (DailyTaskEntity t : overdueDaily) {
                UserEntity assignee = hasText(t.getAssigneeId()) ? userMap.get(t.getAssigneeId()) : null;
                sb.append(idx++).append(". ").append(t.getTitle())
                        .append(" — ").append(assignee != null ? assignee.getFullName() : "Chưa nhận")
                        .append(" (Hạn: ").append(ValidationUtils.formatVnDisplayDateTime(t.getDueDate())).append(")\n");
            }
        }
        if (!overdueProject.isEmpty()) {
            sb.append("\n📋 Đầu việc dự án:\n");
            int idx = 1;
            for (ProjectTaskEntity t : overdueProject) {
                UserEntity assignee = hasText(t.getAssigneeId()) ? userMap.get(t.getAssigneeId()) : null;
                sb.append(idx++).append(". [").append(t.getStepCode()).append("] ").append(t.getTitle())
                        .append(" — ").append(assignee != null ? assignee.getFullName() : "Chưa nhận")
                        .append(" (Hạn: ").append(ValidationUtils.formatVnDisplayDateTime(t.getDueDate())).append(")\n");
            }
        }
        return sb.toString().trim();
    }

    private String buildTodayReply() {
        String todayVn = LocalDate.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        Map<String, UserEntity> userMap = loadUserMap();

        List<DailyTaskEntity> todayDaily = dailyTaskRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(t -> "backlog".equalsIgnoreCase(t.getStatus()) || "in_progress".equalsIgnoreCase(t.getStatus()))
                .filter(t -> isDueOnVnDate(t.getDueDate(), todayVn))
                .limit(TOP_LIMIT)
                .toList();

        List<ProjectTaskEntity> todayProject = projectTaskRepository.findAll().stream()
                .filter(t -> !"completed".equalsIgnoreCase(t.getStatus()))
                .filter(t -> isDueOnVnDate(t.getDueDate(), todayVn))
                .limit(TOP_LIMIT)
                .toList();

        if (todayDaily.isEmpty() && todayProject.isEmpty()) {
            return "📅 Hôm nay (" + todayVn + ") chưa có đầu việc nào đến hạn.";
        }
        StringBuilder sb = new StringBuilder();
        sb.append("📅 VIỆC HÔM NAY (").append(todayVn).append(")\n");
        if (!todayDaily.isEmpty()) {
            sb.append("\n📌 Việc hàng ngày:\n");
            int idx = 1;
            for (DailyTaskEntity t : todayDaily) {
                UserEntity assignee = hasText(t.getAssigneeId()) ? userMap.get(t.getAssigneeId()) : null;
                sb.append(idx++).append(". ").append(t.getTitle())
                        .append(" — ").append(assignee != null ? assignee.getFullName() : "Chưa nhận")
                        .append("\n");
            }
        }
        if (!todayProject.isEmpty()) {
            sb.append("\n📋 Đầu việc dự án đến hạn:\n");
            int idx = 1;
            for (ProjectTaskEntity t : todayProject) {
                UserEntity assignee = hasText(t.getAssigneeId()) ? userMap.get(t.getAssigneeId()) : null;
                sb.append(idx++).append(". [").append(t.getStepCode()).append("] ").append(t.getTitle())
                        .append(" — ").append(assignee != null ? assignee.getFullName() : "Chưa nhận")
                        .append("\n");
            }
        }
        return sb.toString().trim();
    }

    private String buildMorningDigestReply() {
        String todayVn = LocalDate.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        List<DailyTaskEntity> allDaily = dailyTaskRepository.findAllByOrderByCreatedAtDesc();
        long backlog = allDaily.stream().filter(t -> "backlog".equalsIgnoreCase(t.getStatus())).count();
        long inProgress = allDaily.stream().filter(t -> "in_progress".equalsIgnoreCase(t.getStatus())).count();
        long overdue = allDaily.stream()
                .filter(t -> "backlog".equalsIgnoreCase(t.getStatus()) || "in_progress".equalsIgnoreCase(t.getStatus()))
                .filter(t -> hasText(t.getDueDate()) && t.getDueDate().compareTo(todayVn) < 0)
                .count();
        long dueToday = allDaily.stream()
                .filter(t -> "backlog".equalsIgnoreCase(t.getStatus()) || "in_progress".equalsIgnoreCase(t.getStatus()))
                .filter(t -> todayVn.equals(t.getDueDate()))
                .count();
        long openProject = projectTaskRepository.findAll().stream()
                .filter(t -> !"completed".equalsIgnoreCase(t.getStatus()))
                .count();

        return "☀️ BẢN TIN CÔNG VIỆC SÁNG (" + todayVn + ")\n"
                + "• Việc hàng ngày tồn đọng: " + backlog + " | Đang làm: " + inProgress + "\n"
                + "• Việc quá hạn: " + overdue + " | Đến hạn hôm nay: " + dueToday + "\n"
                + "• Đầu việc dự án chưa hoàn thành: " + openProject + "\n\n"
                + "Gõ /tondong, /quahan hoặc /viectoi để xem chi tiết.";
    }

    private String resolveProjectTaskScopeName(ProjectTaskEntity task) {
        if (hasText(task.getProjectId())) {
            return projectRepository.findById(task.getProjectId())
                    .map(ProjectEntity::getName)
                    .orElse(task.getProjectId());
        }
        if (hasText(task.getBidPackageId())) {
            return bidPackageRepository.findById(task.getBidPackageId())
                    .map(BidPackageEntity::getDisplayName)
                    .orElse(task.getBidPackageId());
        }
        return "Dự án";
    }

    private Map<String, UserEntity> loadUserMap() {
        return userRepository.findAll().stream()
                .collect(Collectors.toMap(UserEntity::getId, Function.identity(), (a, b) -> a));
    }

    public static String parseCommand(String rawText) {
        if (!hasText(rawText)) {
            return "";
        }
        String firstToken = rawText.trim().split("\\s+")[0];
        if (!firstToken.startsWith("/")) {
            return "";
        }
        int atIdx = firstToken.indexOf('@');
        String cmd = atIdx >= 0 ? firstToken.substring(0, atIdx) : firstToken;
        return cmd.toLowerCase(Locale.ROOT);
    }

    public static String truncateMessage(String text) {
        if (text == null) {
            return "";
        }
        if (text.length() <= MAX_MESSAGE_LENGTH) {
            return text;
        }
        return text.substring(0, MAX_MESSAGE_LENGTH - 24) + "\n...(đã rút gọn)";
    }

    private static String formatDailyStatus(String status) {
        if ("in_progress".equalsIgnoreCase(status)) {
            return "Đang làm";
        }
        if ("completed".equalsIgnoreCase(status)) {
            return "Hoàn thành";
        }
        if ("cancelled".equalsIgnoreCase(status)) {
            return "Hủy";
        }
        return "Tồn đọng";
    }

    private static String normalizeUsernameSafe(String raw) {
        if (!hasText(raw)) {
            return "";
        }
        try {
            return UsersService.normalizeTelegramUsername(raw);
        } catch (DomainException ex) {
            return "";
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object value) {
        return value instanceof Map<?, ?> map ? (Map<String, Object>) map : null;
    }

    private static String asString(Object value) {
        return value != null ? String.valueOf(value) : null;
    }

    private static String stringifyId(Object value) {
        if (value == null) {
            return "";
        }
        if (value instanceof Number num) {
            return String.valueOf(num.longValue());
        }
        return String.valueOf(value).trim();
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}

package com.yb04.backend.module.notifications;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.DailyTaskEntity;
import com.yb04.backend.entity.NotificationEntity;
import com.yb04.backend.entity.ProjectTaskEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.telegram.TelegramBotService;
import com.yb04.backend.repository.DailyTaskRepository;
import com.yb04.backend.repository.NotificationRepository;
import com.yb04.backend.repository.ProjectTaskRepository;
import com.yb04.backend.repository.UserRepository;
import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Service
public class NotificationsService {
    private static final long SSE_TIMEOUT_MS = 30 * 60 * 1000L;

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final DailyTaskRepository dailyTaskRepository;
    private final ProjectTaskRepository projectTaskRepository;
    private final TelegramBotService telegramBotService;
    private final AuthService authService;

    private final Map<String, CopyOnWriteArrayList<SseEmitter>> emittersByUser = new ConcurrentHashMap<>();

    public NotificationsService(
            NotificationRepository notificationRepository,
            UserRepository userRepository,
            DailyTaskRepository dailyTaskRepository,
            ProjectTaskRepository projectTaskRepository,
            TelegramBotService telegramBotService,
            AuthService authService
    ) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.dailyTaskRepository = dailyTaskRepository;
        this.projectTaskRepository = projectTaskRepository;
        this.telegramBotService = telegramBotService;
        this.authService = authService;
    }

    public SseEmitter subscribe() {
        UserEntity actor = authService.requireAuthenticated(null);
        SseEmitter emitter = new SseEmitter(SSE_TIMEOUT_MS);
        emittersByUser.computeIfAbsent(actor.getId(), k -> new CopyOnWriteArrayList<>()).add(emitter);

        Runnable cleanup = () -> {
            CopyOnWriteArrayList<SseEmitter> list = emittersByUser.get(actor.getId());
            if (list != null) {
                list.remove(emitter);
            }
        };
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError((e) -> cleanup.run());

        try {
            emitter.send(SseEmitter.event().name("connected").data(Map.of("ok", true)));
        } catch (IOException ex) {
            cleanup.run();
        }
        return emitter;
    }

    public Map<String, Object> listMine() {
        UserEntity actor = authService.requireAuthenticated(null);
        List<NotificationEntity> items = notificationRepository.findTop50ByRecipientUserIdOrderByCreatedAtDesc(actor.getId());
        long unreadCount = items.stream().filter(n -> !Boolean.TRUE.equals(n.getIsRead())).count();
        return Map.of("unreadCount", unreadCount, "items", items);
    }

    @Transactional
    public NotificationEntity markRead(String notificationId) {
        UserEntity actor = authService.requireAuthenticated(null);
        NotificationEntity entity = notificationRepository.findById(notificationId)
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy thông báo."));
        if (!actor.getId().equals(entity.getRecipientUserId())) {
            throw new DomainException(
                    ErrorCode.FORBIDDEN,
                    org.springframework.http.HttpStatus.FORBIDDEN,
                    "Không có quyền thao tác thông báo này."
            );
        }
        entity.setIsRead(true);
        return notificationRepository.save(entity);
    }

    @Transactional
    public Map<String, Object> markAllRead() {
        UserEntity actor = authService.requireAuthenticated(null);
        List<NotificationEntity> unread = notificationRepository.findByRecipientUserIdAndIsReadFalse(actor.getId());
        for (NotificationEntity n : unread) {
            n.setIsRead(true);
        }
        notificationRepository.saveAll(unread);
        return Map.of("updated", unread.size());
    }

    public void notifyStaffTaskAssigned(UserEntity assignee, String title, String message, String targetType, String targetId, String projectId) {
        if (assignee == null) return;
        createAndPush(assignee, "TASK_ASSIGNED", title, message, targetType, targetId, projectId, null, true);
    }

    public void notifyStaffTicketMention(UserEntity target, String title, String message, String ticketId) {
        if (target == null) return;
        createAndPush(target, "TICKET_MENTION", title, message, "daily_ticket", ticketId, null, null, true);
    }

    @Scheduled(fixedDelay = 25000L, initialDelay = 25000L)
    public void sendSseHeartbeat() {
        for (Map.Entry<String, CopyOnWriteArrayList<SseEmitter>> entry : emittersByUser.entrySet()) {
            CopyOnWriteArrayList<SseEmitter> list = entry.getValue();
            if (list == null || list.isEmpty()) continue;
            for (SseEmitter emitter : list) {
                try {
                    emitter.send(SseEmitter.event().name("ping").data("ok"));
                } catch (Exception ex) {
                    list.remove(emitter);
                }
            }
        }
    }

    public void notifyStaffDocReviewed(UserEntity owner, boolean approved, String docName, String reason, String projectId, String targetId) {
        if (owner == null) return;
        String eventType = approved ? "DOC_APPROVED" : "DOC_REJECTED";
        String title = approved ? "Tài liệu đã được Leader duyệt" : "Tài liệu bị từ chối";
        String msg = docName + (!approved && reason != null && !reason.isBlank() ? " — Lý do: " + reason : "");
        createAndPush(owner, eventType, title, msg, "DOCUMENT", targetId, projectId, null, true);
    }

    public void notifyLeadersTaskStatus(String eventType, String title, String message, String targetType, String targetId, String projectId) {
        List<UserEntity> leaders = userRepository.findAll().stream()
                .filter(u -> Boolean.TRUE.equals(u.getActive()) && "LEADER".equalsIgnoreCase(u.getSystemRole()))
                .toList();
        for (UserEntity leader : leaders) {
            createAndPush(leader, eventType, title, message, targetType, targetId, projectId, null, false);
        }
    }

    @Scheduled(fixedDelay = 300000L, initialDelay = 30000L)
    public void scanDeadlines() {
        LocalDateTime nowVn = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toLocalDateTime();
        LocalDate today = nowVn.toLocalDate();
        Map<String, UserEntity> usersById = userRepository.findAll().stream()
                .collect(java.util.stream.Collectors.toMap(UserEntity::getId, u -> u, (a, b) -> a));
        List<UserEntity> leaders = usersById.values().stream()
                .filter(u -> Boolean.TRUE.equals(u.getActive()) && "LEADER".equalsIgnoreCase(u.getSystemRole()))
                .toList();

        for (DailyTaskEntity dt : dailyTaskRepository.findAllByOrderByCreatedAtDesc()) {
            if ("completed".equalsIgnoreCase(dt.getStatus()) || "cancelled".equalsIgnoreCase(dt.getStatus())) {
                continue;
            }
            List<UserEntity> assignees = resolveAssignees(dt.getAssigneeId(), dt.getSecondaryAssigneeId(), dt.getAssigneeIds(), usersById);
            evaluateAndDispatchDue(
                    "DAILY", dt.getId(), null, dt.getTitle(), dt.getDueDate(),
                    assignees, leaders, nowVn, today
            );
        }

        for (ProjectTaskEntity pt : projectTaskRepository.findAll()) {
            if ("completed".equalsIgnoreCase(pt.getStatus())) {
                continue;
            }
            List<UserEntity> assignees = resolveAssignees(pt.getAssigneeId(), pt.getSecondaryAssigneeId(), pt.getAssigneeIds(), usersById);
            evaluateAndDispatchDue(
                    "PROJECT_TASK", pt.getId(), pt.getProjectId(), pt.getTitle(), pt.getDueDate(),
                    assignees, leaders, nowVn, today
            );
        }
    }

    private List<UserEntity> resolveAssignees(
            String primaryId,
            String secondaryId,
            List<String> assigneeIds,
            Map<String, UserEntity> usersById
    ) {
        java.util.LinkedHashSet<String> ids = new java.util.LinkedHashSet<>();
        if (primaryId != null && !primaryId.isBlank()) ids.add(primaryId.trim());
        if (secondaryId != null && !secondaryId.isBlank()) ids.add(secondaryId.trim());
        if (assigneeIds != null) {
            for (String id : assigneeIds) {
                if (id != null && !id.isBlank()) ids.add(id.trim());
            }
        }
        List<UserEntity> result = new java.util.ArrayList<>();
        for (String id : ids) {
            UserEntity u = usersById.get(id);
            if (u != null && !Boolean.FALSE.equals(u.getActive())) {
                result.add(u);
            }
        }
        return result;
    }

    private void evaluateAndDispatchDue(
            String targetType,
            String targetId,
            String projectId,
            String title,
            String rawDueDate,
            List<UserEntity> assignees,
            List<UserEntity> leaders,
            LocalDateTime nowVn,
            LocalDate today
    ) {
        if (rawDueDate == null || rawDueDate.isBlank()) return;
        String datePart = rawDueDate.trim().length() >= 10 ? rawDueDate.trim().substring(0, 10) : "";
        LocalDate dueDate;
        try {
            dueDate = LocalDate.parse(datePart);
        } catch (Exception ex) {
            return;
        }
        long daysDiff = ChronoUnit.DAYS.between(today, dueDate);

        if (daysDiff < 0) {
            String dedupeBase = targetType + ":" + targetId + ":OVERDUE:" + datePart;
            String personalMsg = "\"" + title + "\" đã quá hạn (Hạn: " + datePart + ").";
            for (UserEntity assignee : assignees) {
                createAndPush(assignee, "OVERDUE", "Công việc của bạn đã quá hạn", personalMsg, targetType, targetId, projectId,
                        dedupeBase + ":USER:" + assignee.getId(), true);
            }
            String assigneeNames = assignees.stream().map(UserEntity::getFullName).collect(java.util.stream.Collectors.joining(" & "));
            String leaderMsg = "\"" + title + "\" đã quá hạn (Hạn: " + datePart + ")"
                    + (!assigneeNames.isBlank() ? " — Phụ trách: " + assigneeNames : "");
            for (UserEntity leader : leaders) {
                createAndPush(leader, "OVERDUE", "Công việc đã quá hạn", leaderMsg, targetType, targetId, projectId,
                        dedupeBase + ":" + leader.getId(), false);
            }
            return;
        }

        if (daysDiff == 1 && !assignees.isEmpty()) {
            for (UserEntity assignee : assignees) {
                createAndPush(assignee, "DUE_1D", "Sắp đến hạn (còn 1 ngày)", "\"" + title + "\" sẽ đến hạn vào ngày mai (" + datePart + ").",
                        targetType, targetId, projectId, targetType + ":" + targetId + ":DUE_1D:" + datePart + ":" + assignee.getId(), true);
            }
        }

        if (daysDiff == 0) {
            LocalDateTime eod = dueDate.atTime(17, 30);
            long minsLeft = ChronoUnit.MINUTES.between(nowVn, eod);
            if (minsLeft > 0 && minsLeft <= 60) {
                for (UserEntity assignee : assignees) {
                    createAndPush(assignee, "DUE_1H", "Sắp đến hạn (còn 1 giờ)", "\"" + title + "\" còn khoảng " + minsLeft + " phút nữa là hết hạn hôm nay.",
                            targetType, targetId, projectId, targetType + ":" + targetId + ":DUE_1H:" + datePart + ":" + assignee.getId(), true);
                }
                String assigneeNames = assignees.stream().map(UserEntity::getFullName).collect(java.util.stream.Collectors.joining(" & "));
                String leaderMsg = "\"" + title + "\" sắp quá hạn trong chưa đầy 1 giờ" + (!assigneeNames.isBlank() ? " — Phụ trách: " + assigneeNames : "");
                for (UserEntity leader : leaders) {
                    createAndPush(leader, "DUE_1H", "Công việc sắp quá hạn (1 giờ)", leaderMsg, targetType, targetId, projectId,
                            targetType + ":" + targetId + ":LEADER_1H:" + datePart + ":" + leader.getId(), false);
                }
            }
        }
    }

    private boolean createAndPush(
            UserEntity recipient,
            String eventType,
            String title,
            String message,
            String targetType,
            String targetId,
            String projectId,
            String dedupeKey,
            boolean sendPersonalTelegram
    ) {
        if (recipient == null) return false;
        if (dedupeKey != null && notificationRepository.existsByDedupeKey(dedupeKey)) {
            return false;
        }
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        NotificationEntity entity = new NotificationEntity();
        entity.setId("notif-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setRecipientUserId(recipient.getId());
        entity.setEventType(eventType);
        entity.setTitle(title);
        entity.setMessage(message);
        entity.setTargetType(targetType);
        entity.setTargetId(targetId);
        entity.setProjectId(projectId);
        entity.setIsRead(false);
        entity.setDedupeKey(dedupeKey);
        entity.setCreatedAt(now);
        NotificationEntity saved = notificationRepository.save(entity);

        pushSse(recipient.getId(), saved);
        if (sendPersonalTelegram) {
            telegramBotService.sendPrivateMessageToUser(recipient, "🔔 " + title + "\n" + message);
        }
        return true;
    }

    private void pushSse(String userId, NotificationEntity notif) {
        CopyOnWriteArrayList<SseEmitter> list = emittersByUser.get(userId);
        if (list == null || list.isEmpty()) return;
        for (SseEmitter emitter : list) {
            try {
                emitter.send(SseEmitter.event().name("notification").data(notif));
            } catch (Exception ex) {
                list.remove(emitter);
            }
        }
    }
}

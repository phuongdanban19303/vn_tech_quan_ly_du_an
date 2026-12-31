package com.yb04.backend.module.dailytickets;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.DailyTaskEntity;
import com.yb04.backend.entity.DailyTicketEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.dailytasks.DailyTasksService;
import com.yb04.backend.module.notifications.NotificationsService;
import com.yb04.backend.module.users.UsersService;
import com.yb04.backend.repository.DailyTicketRepository;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DailyTicketsService {
    private static final DateTimeFormatter CODE_MONTH_FMT = DateTimeFormatter.ofPattern("yyyyMM");

    private final DailyTicketRepository dailyTicketRepository;
    private final DailyTasksService dailyTasksService;
    private final AuthService authService;
    private final UsersService usersService;
    private final ObjectProvider<NotificationsService> notificationsServiceProvider;

    public DailyTicketsService(
            DailyTicketRepository dailyTicketRepository,
            DailyTasksService dailyTasksService,
            AuthService authService,
            UsersService usersService,
            ObjectProvider<NotificationsService> notificationsServiceProvider
    ) {
        this.dailyTicketRepository = dailyTicketRepository;
        this.dailyTasksService = dailyTasksService;
        this.authService = authService;
        this.usersService = usersService;
        this.notificationsServiceProvider = notificationsServiceProvider;
    }

    public List<DailyTicketEntity> list(String rawQuery) {
        authService.requireAuthenticated(null);
        String query = rawQuery != null ? rawQuery.trim().toLowerCase(Locale.ROOT) : "";
        return dailyTicketRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(t -> query.isEmpty() || matchesQuery(t, query))
                .toList();
    }

    @Transactional
    public DailyTicketEntity create(Map<String, Object> body) {
        UserEntity actor = authService.requireAuthenticated(null);
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu Ticket không hợp lệ.");
        }

        String content = ValidationUtils.optionalString(asString(body.get("content")));
        List<Map<String, Object>> attachments = body.get("attachments") instanceof List<?> rawList
                ? castMapList(rawList)
                : new ArrayList<>();

        if (content.isBlank() && attachments.isEmpty()) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    "Vui lòng nhập nội dung ghi chú hoặc đính kèm ít nhất 1 ảnh/tệp."
            );
        }

        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        List<String> mentionedIds = extractStringList(body.get("mentionedUserIds"));

        DailyTicketEntity entity = new DailyTicketEntity();
        entity.setId(body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "dticket-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setCode(generateNextCode());
        entity.setContent(content);
        entity.setAttachments(attachments);
        entity.setLinkedTasks(new ArrayList<>());
        entity.setMentionedUserIds(mentionedIds);
        entity.setCreatedBy(actor.getId());
        entity.setCreatedByName(actor.getFullName() != null ? actor.getFullName() : actor.getUsername());
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);
        DailyTicketEntity saved = dailyTicketRepository.save(entity);
        notifyMentionedUsers(saved, actor, mentionedIds);
        return saved;
    }

    @Transactional
    public DailyTicketEntity update(String ticketId, Map<String, Object> body) {
        UserEntity actor = authService.requireAuthenticated(null);
        DailyTicketEntity current = getOrThrow(ticketId);
        if (!canManageTicket(actor, current)) {
            throw new DomainException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "Chỉ người tạo Ticket hoặc Leader mới được chỉnh sửa Ticket này."
            );
        }
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu cập nhật Ticket không hợp lệ.");
        }

        String nextContent = body.containsKey("content")
                ? ValidationUtils.optionalString(asString(body.get("content")))
                : current.getContent();
        List<Map<String, Object>> nextAttachments = body.containsKey("attachments") && body.get("attachments") instanceof List<?> rawList
                ? castMapList(rawList)
                : current.getAttachments();

        if ((nextContent == null || nextContent.isBlank()) && (nextAttachments == null || nextAttachments.isEmpty())) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    "Ticket phải có nội dung hoặc ít nhất 1 ảnh/tệp đính kèm."
            );
        }

        List<String> prevMentioned = current.getMentionedUserIds() != null
                ? new ArrayList<>(current.getMentionedUserIds())
                : new ArrayList<>();
        List<String> nextMentioned = body.containsKey("mentionedUserIds")
                ? extractStringList(body.get("mentionedUserIds"))
                : prevMentioned;

        current.setContent(nextContent);
        current.setAttachments(nextAttachments);
        current.setMentionedUserIds(nextMentioned);
        current.setUpdatedAt(OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString());
        DailyTicketEntity saved = dailyTicketRepository.save(current);

        List<String> newlyMentioned = nextMentioned.stream()
                .filter(uid -> !prevMentioned.contains(uid))
                .toList();
        notifyMentionedUsers(saved, actor, newlyMentioned);
        return saved;
    }

    @Transactional
    public Map<String, Object> delete(String ticketId) {
        UserEntity actor = authService.requireAuthenticated(null);
        DailyTicketEntity current = getOrThrow(ticketId);
        if (!canManageTicket(actor, current)) {
            throw new DomainException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "Chỉ người tạo Ticket hoặc Leader mới được xóa Ticket này."
            );
        }
        dailyTicketRepository.delete(current);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("deletedTicketId", ticketId);
        return res;
    }

    @Transactional
    public Map<String, Object> createTaskFromTicket(String ticketId, Map<String, Object> body) {
        UserEntity actor = authService.requireAuthenticated(null);
        DailyTicketEntity ticket = getOrThrow(ticketId);
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu tạo công việc không hợp lệ.");
        }

        Map<String, Object> taskPayload = new LinkedHashMap<>(body);
        taskPayload.put("sourceTicketId", ticket.getId());
        taskPayload.put("sourceTicketCode", ticket.getCode());
        taskPayload.put("sourceTicketContent", ticket.getContent());
        taskPayload.put("sourceTicketAttachments", ticket.getAttachments());

        // Merge ticket attachments into task attachments if caller didn't explicitly pass them
        List<Map<String, Object>> callerAttachments = taskPayload.get("attachments") instanceof List<?> rawAtts
                ? castMapList(rawAtts)
                : new ArrayList<>();
        if (callerAttachments.isEmpty() && ticket.getAttachments() != null && !ticket.getAttachments().isEmpty()) {
            taskPayload.put("attachments", new ArrayList<>(ticket.getAttachments()));
        }

        DailyTaskEntity createdTask = dailyTasksService.create(taskPayload);

        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        Map<String, Object> linkEntry = new LinkedHashMap<>();
        linkEntry.put("taskId", createdTask.getId());
        linkEntry.put("taskTitle", createdTask.getTitle());
        linkEntry.put("createdBy", actor.getId());
        linkEntry.put("createdByName", actor.getFullName() != null ? actor.getFullName() : actor.getUsername());
        linkEntry.put("createdAt", now);

        List<Map<String, Object>> nextLinks = new ArrayList<>(
                ticket.getLinkedTasks() != null ? ticket.getLinkedTasks() : List.of()
        );
        nextLinks.add(linkEntry);
        ticket.setLinkedTasks(nextLinks);
        ticket.setUpdatedAt(now);
        DailyTicketEntity savedTicket = dailyTicketRepository.save(ticket);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ticket", savedTicket);
        result.put("task", createdTask);
        return result;
    }

    private DailyTicketEntity getOrThrow(String ticketId) {
        if (ticketId == null || ticketId.isBlank()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Mã Ticket không hợp lệ.");
        }
        return dailyTicketRepository.findById(ticketId.trim())
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy Ticket."));
    }

    private boolean canManageTicket(UserEntity actor, DailyTicketEntity ticket) {
        if (actor == null || ticket == null) return false;
        if (authService.isLeader(actor)) return true;
        return actor.getId() != null && actor.getId().equals(ticket.getCreatedBy());
    }

    private String generateNextCode() {
        String monthKey = LocalDate.now(ValidationUtils.VN_ZONE_OFFSET).format(CODE_MONTH_FMT);
        String prefix = "TK-" + monthKey + "-";
        int maxSeq = 0;
        for (DailyTicketEntity item : dailyTicketRepository.findAll()) {
            String code = item.getCode();
            if (code != null && code.startsWith(prefix)) {
                String suffix = code.substring(prefix.length());
                try {
                    int n = Integer.parseInt(suffix);
                    if (n > maxSeq) maxSeq = n;
                } catch (NumberFormatException ignored) {
                    // Ignore non-numeric custom codes
                }
            }
        }
        return String.format("%s%03d", prefix, maxSeq + 1);
    }

    private boolean matchesQuery(DailyTicketEntity ticket, String query) {
        if (ticket.getCode() != null && ticket.getCode().toLowerCase(Locale.ROOT).contains(query)) return true;
        if (ticket.getContent() != null && ticket.getContent().toLowerCase(Locale.ROOT).contains(query)) return true;
        if (ticket.getCreatedByName() != null && ticket.getCreatedByName().toLowerCase(Locale.ROOT).contains(query)) return true;
        if (ticket.getAttachments() != null) {
            for (Map<String, Object> att : ticket.getAttachments()) {
                Object fn = att.get("fileName");
                if (fn != null && String.valueOf(fn).toLowerCase(Locale.ROOT).contains(query)) return true;
            }
        }
        return false;
    }

    private void notifyMentionedUsers(DailyTicketEntity ticket, UserEntity actor, List<String> targetUserIds) {
        NotificationsService notif = notificationsServiceProvider != null
                ? notificationsServiceProvider.getIfAvailable()
                : null;
        if (notif == null || targetUserIds == null || targetUserIds.isEmpty()) {
            return;
        }
        String actorId = actor != null ? actor.getId() : "";
        String actorName = actor != null && actor.getFullName() != null ? actor.getFullName() : "Thành viên";
        String snippet = ticket.getContent() != null && ticket.getContent().length() > 100
                ? ticket.getContent().substring(0, 100) + "..."
                : (ticket.getContent() != null && !ticket.getContent().isBlank() ? ticket.getContent() : "Có tệp / ảnh đính kèm mới");
        for (String uid : targetUserIds) {
            if (uid == null || uid.isBlank() || uid.equals(actorId)) continue;
            try {
                UserEntity target = usersService.assertActiveUser(uid, "Nhân sự được nhắc đến");
                notif.notifyStaffTaskAssigned(
                        target,
                        actorName + " đã nhắc đến bạn trong Ticket " + ticket.getCode(),
                        snippet,
                        "daily_ticket",
                        ticket.getId(),
                        null
                );
            } catch (Exception ignored) {
                // Ignore invalid/inactive mention target without failing ticket save
            }
        }
    }

    private List<String> extractStringList(Object raw) {
        if (!(raw instanceof List<?> list)) {
            return new ArrayList<>();
        }
        Set<String> set = new LinkedHashSet<>();
        for (Object item : list) {
            if (item != null) {
                String s = String.valueOf(item).trim();
                if (!s.isBlank()) set.add(s);
            }
        }
        return new ArrayList<>(set);
    }

    private String asString(Object value) {
        return value == null ? null : String.valueOf(value);
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> castMapList(List<?> rawList) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object item : rawList) {
            if (item instanceof Map<?, ?> map) {
                Map<String, Object> copy = new LinkedHashMap<>();
                map.forEach((k, v) -> copy.put(String.valueOf(k), v));
                out.add(copy);
            }
        }
        return out;
    }
}

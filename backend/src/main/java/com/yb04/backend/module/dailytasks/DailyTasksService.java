package com.yb04.backend.module.dailytasks;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.DailyTaskEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.notifications.NotificationsService;
import com.yb04.backend.module.telegram.TelegramBotService;
import com.yb04.backend.module.users.UsersService;
import com.yb04.backend.repository.DailyTaskRepository;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DailyTasksService {
    public static final Set<String> VALID_PRIORITIES = Set.of("urgent", "medium");
    public static final Set<String> VALID_STATUSES = Set.of("backlog", "in_progress", "completed", "cancelled");

    private final DailyTaskRepository dailyTaskRepository;
    private final UsersService usersService;
    private final AuthService authService;
    private final ObjectProvider<TelegramBotService> telegramBotServiceProvider;
    private final ObjectProvider<NotificationsService> notificationsServiceProvider;

    public DailyTasksService(
            DailyTaskRepository dailyTaskRepository,
            UsersService usersService,
            AuthService authService,
            ObjectProvider<TelegramBotService> telegramBotServiceProvider,
            ObjectProvider<NotificationsService> notificationsServiceProvider
    ) {
        this.dailyTaskRepository = dailyTaskRepository;
        this.usersService = usersService;
        this.authService = authService;
        this.telegramBotServiceProvider = telegramBotServiceProvider;
        this.notificationsServiceProvider = notificationsServiceProvider;
    }

    public List<DailyTaskEntity> list(
            String rawStatus,
            String rawPriority,
            String rawAssigneeId,
            Boolean mineOnly,
            String rawQuery
    ) {
        UserEntity actor = authService.requireAuthenticated(null);
        String statusFilter = rawStatus != null && !rawStatus.isBlank() ? rawStatus.trim().toLowerCase(Locale.ROOT) : "all";
        String priorityFilter = rawPriority != null && !rawPriority.isBlank() ? rawPriority.trim().toLowerCase(Locale.ROOT) : "all";
        String assigneeFilter = rawAssigneeId != null && !rawAssigneeId.isBlank() ? rawAssigneeId.trim() : null;
        String query = rawQuery != null ? rawQuery.trim().toLowerCase(Locale.ROOT) : "";

        return dailyTaskRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(t -> "all".equals(statusFilter) || statusFilter.equalsIgnoreCase(t.getStatus()))
                .filter(t -> "all".equals(priorityFilter) || priorityFilter.equalsIgnoreCase(t.getPriority()))
                .filter(t -> assigneeFilter == null || effectiveAssigneeIds(t).contains(assigneeFilter))
                .filter(t -> !Boolean.TRUE.equals(mineOnly)
                        || effectiveAssigneeIds(t).contains(actor.getId()))
                .filter(t -> query.isEmpty()
                        || t.getTitle().toLowerCase(Locale.ROOT).contains(query)
                        || (t.getDescription() != null && t.getDescription().toLowerCase(Locale.ROOT).contains(query)))
                .toList();
    }

    @Transactional
    public DailyTaskEntity create(Map<String, Object> body) {
        UserEntity actor = authService.requireAuthenticated(null);
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu công việc hàng ngày không hợp lệ.");
        }
        String title = ValidationUtils.requireNonEmpty(asString(body.get("title")), "Tên công việc hàng ngày");
        String priority = normalizePriority(asString(body.get("priority")));
        String rawStatus = asString(body.get("status"));
        String status = normalizeStatus(rawStatus);
        List<String> assigneeIds = resolveAssigneeIdsFromBody(body);
        String assigneeId = assigneeIds.isEmpty() ? null : assigneeIds.get(0);
        String secondaryAssigneeId = assigneeIds.size() > 1 ? assigneeIds.get(1) : null;

        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        String todayVn = LocalDate.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        String createdDate = normalizeDateOrDefault(asString(body.get("createdDate")), todayVn, "Ngày tạo");
        String dueDate = normalizeOptionalDate(asString(body.get("dueDate")), "Ngày kết thúc");
        assertDateOrder(createdDate, dueDate);

        if (assigneeId != null && "backlog".equals(status) && (rawStatus == null || rawStatus.isBlank())) {
            status = "in_progress";
        }

        DailyTaskEntity entity = new DailyTaskEntity();
        entity.setId(body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "dtask-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setTitle(title);
        entity.setDescription(ValidationUtils.optionalString(asString(body.get("description"))));
        entity.setAssigneeId(assigneeId);
        entity.setSecondaryAssigneeId(secondaryAssigneeId);
        entity.setAssigneeIds(assigneeIds);
        entity.setPriority(priority);
        entity.setStatus(status);
        entity.setCreatedDate(createdDate);
        entity.setDueDate(dueDate);
        entity.setClaimedAt(assigneeId != null ? now : null);
        entity.setCompletedAt("completed".equals(status) ? now : null);
        entity.setResultNote(ValidationUtils.optionalString(asString(body.get("resultNote"))));
        if (body.get("attachments") instanceof List<?> rawList) {
            entity.setAttachments(castMapList(rawList));
        }
        if (body.get("handoverDocs") instanceof List<?> rawHandoverList) {
            entity.setHandoverDocs(castMapList(rawHandoverList));
        }
        String srcTicketId = asString(body.get("sourceTicketId"));
        if (srcTicketId != null && !srcTicketId.isBlank()) {
            entity.setSourceTicketId(srcTicketId.trim());
        }
        String srcTicketCode = asString(body.get("sourceTicketCode"));
        if (srcTicketCode != null && !srcTicketCode.isBlank()) {
            entity.setSourceTicketCode(srcTicketCode.trim());
        }
        entity.setSourceTicketContent(ValidationUtils.optionalString(asString(body.get("sourceTicketContent"))));
        if (body.get("sourceTicketAttachments") instanceof List<?> rawTicketAtts) {
            entity.setSourceTicketAttachments(castMapList(rawTicketAtts));
        }
        entity.setCreatedBy(actor.getId());
        entity.setCreatedAt(now);
        DailyTaskEntity saved = dailyTaskRepository.save(entity);
        notifyTelegram(saved, actor, "CÔNG VIỆC HÀNG NGÀY MỚI");
        notifyAssignedStaff(saved, actor);
        return saved;
    }

    @Transactional
    public DailyTaskEntity claim(String taskId) {
        UserEntity actor = authService.requireAuthenticated(null);
        DailyTaskEntity current = getOrThrow(taskId);
        if (current.getAssigneeId() != null && !current.getAssigneeId().isBlank()) {
            throw DomainException.conflict(
                    ErrorCode.TASK_ALREADY_CLAIMED,
                    "Công việc này đã có nhân sự nhận trước đó."
            );
        }
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        current.setAssigneeId(actor.getId());
        current.setClaimedAt(now);
        if ("backlog".equals(current.getStatus())) {
            current.setStatus("in_progress");
        }
        DailyTaskEntity saved = dailyTaskRepository.save(current);
        notifyTelegram(saved, actor, "NHÂN SỰ ĐÃ NHẬN VIỆC HÀNG NGÀY");
        return saved;
    }

    @Transactional
    public DailyTaskEntity update(String taskId, Map<String, Object> body) {
        UserEntity actor = authService.requireAuthenticated(null);
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu cập nhật không hợp lệ.");
        }
        DailyTaskEntity current = getOrThrow(taskId);
        boolean isLeader = authService.isLeader(actor);
        List<String> currentIds = effectiveAssigneeIds(current);
        boolean isAssignee = currentIds.contains(actor.getId());
        boolean isUnassignedCreator = currentIds.isEmpty()
                && actor.getId().equals(current.getCreatedBy());
        if (!isLeader && !isAssignee && !isUnassignedCreator) {
            throw new DomainException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "Bạn chỉ được cập nhật công việc hàng ngày được giao cho mình."
            );
        }

        boolean canEditMeta = isLeader || actor.getId().equals(current.getCreatedBy());
        List<String> previousAssigneeIds = effectiveAssigneeIds(current);
        String previousStatus = current.getStatus();
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();

        if (canEditMeta) {
            if (body.containsKey("title")) {
                current.setTitle(ValidationUtils.requireNonEmpty(asString(body.get("title")), "Tên công việc hàng ngày"));
            }
            if (body.containsKey("description")) {
                current.setDescription(ValidationUtils.optionalString(asString(body.get("description"))));
            }
            if (body.containsKey("priority")) {
                current.setPriority(normalizePriority(asString(body.get("priority"))));
            }
            if (body.containsKey("createdDate")) {
                current.setCreatedDate(normalizeDateOrDefault(asString(body.get("createdDate")), current.getCreatedDate(), "Ngày tạo"));
            }
            if (body.containsKey("dueDate")) {
                current.setDueDate(normalizeOptionalDate(asString(body.get("dueDate")), "Ngày kết thúc"));
            }
            assertDateOrder(current.getCreatedDate(), current.getDueDate());
        }

        if (canEditMeta && body.containsKey("assigneeIds")) {
            List<String> nextIds = resolveAssigneeIdsList(body.get("assigneeIds"));
            if (!isLeader && nextIds.isEmpty()) {
                current.setAssigneeIds(List.of());
                current.setAssigneeId(null);
                current.setSecondaryAssigneeId(null);
                current.setClaimedAt(null);
            } else if (isLeader) {
                String nextFirst = nextIds.isEmpty() ? null : nextIds.get(0);
                if (nextFirst == null) {
                    current.setClaimedAt(null);
                } else if (!nextFirst.equals(current.getAssigneeId())) {
                    current.setClaimedAt(now);
                }
                current.setAssigneeIds(nextIds);
                current.setAssigneeId(nextFirst);
                current.setSecondaryAssigneeId(nextIds.size() > 1 ? nextIds.get(1) : null);
            } else {
                List<String> merged = new ArrayList<>();
                if (current.getAssigneeId() != null && !current.getAssigneeId().isBlank()) {
                    merged.add(current.getAssigneeId());
                }
                for (String uid : nextIds) {
                    if (!merged.contains(uid)) merged.add(uid);
                }
                current.setAssigneeIds(merged);
                current.setSecondaryAssigneeId(merged.size() > 1 ? merged.get(1) : null);
            }
        } else {
            if (isLeader && body.containsKey("assigneeId")) {
                String nextAssignee = resolveOptionalAssignee(asString(body.get("assigneeId")));
                if (nextAssignee == null) {
                    current.setAssigneeId(null);
                    current.setClaimedAt(null);
                } else {
                    if (!nextAssignee.equals(current.getAssigneeId())) {
                        current.setClaimedAt(now);
                    }
                    current.setAssigneeId(nextAssignee);
                }
            }
            if (canEditMeta && body.containsKey("secondaryAssigneeId")) {
                String nextSecondary = resolveOptionalAssignee(asString(body.get("secondaryAssigneeId")));
                if (nextSecondary != null && nextSecondary.equals(current.getAssigneeId())) {
                    nextSecondary = null;
                }
                current.setSecondaryAssigneeId(nextSecondary);
            }
            if (body.containsKey("assigneeId") || body.containsKey("secondaryAssigneeId")) {
                List<String> synced = new ArrayList<>();
                if (current.getAssigneeId() != null && !current.getAssigneeId().isBlank()) synced.add(current.getAssigneeId());
                if (current.getSecondaryAssigneeId() != null && !current.getSecondaryAssigneeId().isBlank() && !synced.contains(current.getSecondaryAssigneeId())) {
                    synced.add(current.getSecondaryAssigneeId());
                }
                current.setAssigneeIds(synced);
            }
        }

        if (body.containsKey("status")) {
            String nextStatus = normalizeStatus(asString(body.get("status")));
            current.setStatus(nextStatus);
            current.setCompletedAt("completed".equals(nextStatus)
                    ? (current.getCompletedAt() != null ? current.getCompletedAt() : now)
                    : null);
        }
        if (body.containsKey("resultNote")) {
            current.setResultNote(ValidationUtils.optionalString(asString(body.get("resultNote"))));
        }
        if (body.containsKey("attachments") && body.get("attachments") instanceof List<?> rawList) {
            current.setAttachments(castMapList(rawList));
        }
        if (body.containsKey("handoverDocs") && body.get("handoverDocs") instanceof List<?> rawHandoverList) {
            current.setHandoverDocs(castMapList(rawHandoverList));
        }

        DailyTaskEntity saved = dailyTaskRepository.save(current);
        List<String> newAssigneeIds = effectiveAssigneeIds(saved).stream()
                .filter(id -> !previousAssigneeIds.contains(id))
                .toList();
        if (!newAssigneeIds.isEmpty()) {
            notifyTelegram(saved, actor, "GIAO / CHUYỂN VIỆC HÀNG NGÀY");
            notifyAssignedStaffList(saved, actor, newAssigneeIds);
        }
        if (saved.getStatus() != null && !saved.getStatus().equals(previousStatus)) {
            notifyStatusToLeaders(saved, actor);
        }
        return saved;
    }

    private void notifyTelegram(DailyTaskEntity task, UserEntity actor, String actionLabel) {
        TelegramBotService bot = telegramBotServiceProvider != null ? telegramBotServiceProvider.getIfAvailable() : null;
        if (bot != null) {
            bot.notifyDailyTaskCreatedOrAssigned(task, actor, actionLabel);
        }
    }

    private void notifyAssignedStaff(DailyTaskEntity task, UserEntity actor) {
        notifyAssignedStaffList(task, actor, effectiveAssigneeIds(task));
    }

    private void notifyAssignedStaffList(DailyTaskEntity task, UserEntity actor, List<String> targetAssigneeIds) {
        NotificationsService notif = notificationsServiceProvider != null ? notificationsServiceProvider.getIfAvailable() : null;
        if (notif == null || targetAssigneeIds == null || targetAssigneeIds.isEmpty()) {
            return;
        }
        String actorName = actor != null ? actor.getFullName() : "Hệ thống";
        String formattedDue = ValidationUtils.formatVnDisplayDateTime(task.getDueDate());
        String due = !formattedDue.isEmpty() ? " (Hạn: " + formattedDue + ")" : "";
        for (String uid : targetAssigneeIds) {
            if (uid == null || uid.isBlank()) continue;
            UserEntity assignee = usersService.assertActiveUser(uid, "Nhân sự phụ trách");
            notif.notifyStaffTaskAssigned(
                    assignee,
                    "Bạn được giao việc hàng ngày mới",
                    "\"" + task.getTitle() + "\"" + due + " — giao bởi " + actorName,
                    "daily_task",
                    task.getId(),
                    null
            );
        }
    }

    private void notifyStatusToLeaders(DailyTaskEntity task, UserEntity actor) {
        NotificationsService notif = notificationsServiceProvider != null ? notificationsServiceProvider.getIfAvailable() : null;
        if (notif == null) {
            return;
        }
        String actorName = actor != null ? actor.getFullName() : "Nhân sự";
        if ("completed".equals(task.getStatus())) {
            notif.notifyLeadersTaskStatus(
                    "TASK_COMPLETED",
                    "Nhân sự đã hoàn thành việc hàng ngày",
                    "\"" + task.getTitle() + "\" — thực hiện bởi " + actorName,
                    "daily_task",
                    task.getId(),
                    null
            );
        } else if ("cancelled".equals(task.getStatus())) {
            notif.notifyLeadersTaskStatus(
                    "TASK_CANCELLED",
                    "Công việc hàng ngày đã bị hủy",
                    "\"" + task.getTitle() + "\" — cập nhật bởi " + actorName,
                    "daily_task",
                    task.getId(),
                    null
            );
        }
    }

    @Transactional
    public Map<String, Object> delete(String taskId) {
        UserEntity actor = authService.requireAuthenticated(null);
        DailyTaskEntity current = getOrThrow(taskId);
        boolean allowed = authService.isLeader(actor)
                || ((current.getAssigneeId() == null || current.getAssigneeId().isBlank())
                        && actor.getId().equals(current.getCreatedBy()));
        if (!allowed) {
            throw new DomainException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "Chỉ Leader mới được xóa công việc hàng ngày đã giao."
            );
        }
        dailyTaskRepository.delete(current);
        return Map.of("deletedTaskId", current.getId());
    }

    public Map<String, Object> getOverview(String rawPeriod, String rawDate, String rawWorkloadScope) {
        authService.requireAuthenticated(null);
        List<DailyTaskEntity> all = dailyTaskRepository.findAllByOrderByCreatedAtDesc();
        Map<String, UserEntity> userMap = usersService.findAll().stream()
                .collect(Collectors.toMap(UserEntity::getId, u -> u, (a, b) -> a));

        String todayVn = LocalDate.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        String period = rawPeriod != null && !rawPeriod.isBlank() ? rawPeriod.trim().toLowerCase(Locale.ROOT) : "all";
        String anchorDate = normalizeDateOrDefault(rawDate, todayVn, "Ngày lọc");
        String workloadScope = rawWorkloadScope != null && !rawWorkloadScope.isBlank()
                ? rawWorkloadScope.trim().toLowerCase(Locale.ROOT)
                : "all";

        Map<String, Integer> counts = new LinkedHashMap<>();
        counts.put("backlog", 0);
        counts.put("in_progress", 0);
        counts.put("completed", 0);
        counts.put("cancelled", 0);

        Map<String, List<Map<String, Object>>> tasksByStatus = new LinkedHashMap<>();
        for (String st : List.of("backlog", "in_progress", "completed", "cancelled")) {
            tasksByStatus.put(st, new ArrayList<>());
        }

        Map<String, List<DailyTaskEntity>> byUser = new LinkedHashMap<>();
        for (DailyTaskEntity t : all) {
            String st = VALID_STATUSES.contains(t.getStatus()) ? t.getStatus() : "backlog";
            counts.put(st, counts.get(st) + 1);
            tasksByStatus.get(st).add(toDto(t, userMap));
            if (t.getAssigneeId() != null && !t.getAssigneeId().isBlank()) {
                byUser.computeIfAbsent(t.getAssigneeId(), k -> new ArrayList<>()).add(t);
            }
        }

        List<Map<String, Object>> personnelProgress = new ArrayList<>();
        for (Map.Entry<String, List<DailyTaskEntity>> entry : byUser.entrySet()) {
            String userId = entry.getKey();
            List<DailyTaskEntity> uTasks = entry.getValue();
            UserEntity u = userMap.get(userId);
            int totalTasks = uTasks.size();
            int completedTasks = (int) uTasks.stream().filter(t -> "completed".equals(t.getStatus())).count();
            int overdueCount = (int) uTasks.stream()
                    .filter(t -> t.getDueDate() != null
                            && t.getDueDate().compareTo(todayVn) < 0
                            && !"completed".equals(t.getStatus())
                            && !"cancelled".equals(t.getStatus()))
                    .count();
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("userId", userId);
            row.put("fullName", u != null ? u.getFullName() : userId);
            row.put("department", u != null && "LEADER".equals(u.getSystemRole()) ? "Leader dự án" : "Nhân viên");
            row.put("totalTasks", totalTasks);
            row.put("completedTasks", completedTasks);
            row.put("completionRate", totalTasks > 0 ? Math.round((completedTasks * 100.0) / totalTasks) : 0);
            row.put("overdueCount", overdueCount);
            row.put("tasks", uTasks.stream().map(t -> toDto(t, userMap)).toList());
            personnelProgress.add(row);
        }
        personnelProgress.sort(Comparator.comparingInt((Map<String, Object> m) -> (Integer) m.get("totalTasks")).reversed());

        String[] range = resolveRange(period, anchorDate);
        String rangeStart = range[0];
        String rangeEnd = range[1];

        List<DailyTaskEntity> periodTasks = all.stream()
                .filter(t -> !"in_progress".equals(workloadScope) || "in_progress".equals(t.getStatus()))
                .filter(t -> {
                    if (rangeStart == null || rangeEnd == null) return true;
                    String refDate = t.getCreatedDate() != null ? t.getCreatedDate() : todayVn;
                    return refDate.compareTo(rangeStart) >= 0 && refDate.compareTo(rangeEnd) <= 0;
                })
                .toList();

        Map<String, Integer> workloadCounts = new LinkedHashMap<>();
        for (DailyTaskEntity t : periodTasks) {
            String key = (t.getAssigneeId() != null && !t.getAssigneeId().isBlank()) ? t.getAssigneeId() : "__unassigned__";
            workloadCounts.put(key, workloadCounts.getOrDefault(key, 0) + 1);
        }
        int totalPeriod = periodTasks.size();
        List<Map<String, Object>> workloadItems = new ArrayList<>();
        for (Map.Entry<String, Integer> e : workloadCounts.entrySet()) {
            String uid = e.getKey();
            int count = e.getValue();
            UserEntity u = "__unassigned__".equals(uid) ? null : userMap.get(uid);
            Map<String, Object> w = new LinkedHashMap<>();
            w.put("userId", uid);
            w.put("fullName", "__unassigned__".equals(uid) ? "Chưa giao" : (u != null ? u.getFullName() : uid));
            w.put("taskCount", count);
            w.put("percentage", totalPeriod > 0 ? Math.round((count * 1000.0) / totalPeriod) / 10.0 : 0.0);
            workloadItems.add(w);
        }
        workloadItems.sort(Comparator.comparingInt((Map<String, Object> m) -> (Integer) m.get("taskCount")).reversed());

        Map<String, Object> statusSummary = new LinkedHashMap<>();
        statusSummary.put("total", all.size());
        statusSummary.put("counts", counts);
        statusSummary.put("tasksByStatus", tasksByStatus);

        Map<String, Object> workloadPie = new LinkedHashMap<>();
        workloadPie.put("period", period);
        workloadPie.put("rangeStart", rangeStart);
        workloadPie.put("rangeEnd", rangeEnd);
        workloadPie.put("totalTasks", totalPeriod);
        workloadPie.put("items", workloadItems);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("statusSummary", statusSummary);
        out.put("personnelProgress", personnelProgress);
        out.put("workloadPie", workloadPie);
        return out;
    }

    private String[] resolveRange(String period, String anchorIso) {
        if ("all".equals(period)) {
            return new String[]{null, null};
        }
        LocalDate anchor = LocalDate.parse(anchorIso);
        if ("day".equals(period)) {
            return new String[]{anchor.toString(), anchor.toString()};
        }
        if ("month".equals(period)) {
            LocalDate start = anchor.withDayOfMonth(1);
            LocalDate end = anchor.withDayOfMonth(anchor.lengthOfMonth());
            return new String[]{start.toString(), end.toString()};
        }
        LocalDate mon = anchor.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalDate sun = anchor.with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY));
        return new String[]{mon.toString(), sun.toString()};
    }

    private Map<String, Object> toDto(DailyTaskEntity t, Map<String, UserEntity> userMap) {
        List<String> assigneeIds = effectiveAssigneeIds(t);
        List<String> assigneeNames = new ArrayList<>();
        for (String uid : assigneeIds) {
            UserEntity u = userMap.get(uid);
            if (u != null) assigneeNames.add(u.getFullName());
        }
        UserEntity assignee = t.getAssigneeId() != null ? userMap.get(t.getAssigneeId()) : null;
        UserEntity secondaryAssignee = t.getSecondaryAssigneeId() != null ? userMap.get(t.getSecondaryAssigneeId()) : null;
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", t.getId());
        dto.put("title", t.getTitle());
        dto.put("description", t.getDescription());
        dto.put("assigneeId", t.getAssigneeId());
        dto.put("assigneeName", assignee != null ? assignee.getFullName() : null);
        dto.put("secondaryAssigneeId", t.getSecondaryAssigneeId());
        dto.put("secondaryAssigneeName", secondaryAssignee != null ? secondaryAssignee.getFullName() : null);
        dto.put("assigneeIds", assigneeIds);
        dto.put("assigneeNames", assigneeNames);
        dto.put("priority", t.getPriority());
        dto.put("status", t.getStatus());
        dto.put("createdDate", t.getCreatedDate());
        dto.put("dueDate", t.getDueDate());
        dto.put("claimedAt", t.getClaimedAt());
        dto.put("completedAt", t.getCompletedAt());
        dto.put("resultNote", t.getResultNote());
        dto.put("attachments", t.getAttachments());
        dto.put("createdBy", t.getCreatedBy());
        dto.put("createdAt", t.getCreatedAt());
        return dto;
    }

    private DailyTaskEntity getOrThrow(String taskId) {
        String cleanId = ValidationUtils.requireNonEmpty(taskId, "Mã công việc hàng ngày");
        return dailyTaskRepository.findById(cleanId)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy công việc hàng ngày \"" + cleanId + "\"."
                ));
    }

    private String normalizePriority(String raw) {
        String val = (raw == null || raw.isBlank()) ? "medium" : raw.trim().toLowerCase(Locale.ROOT);
        if (!VALID_PRIORITIES.contains(val)) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Mức độ \"" + val + "\" không hợp lệ.");
        }
        return val;
    }

    private String normalizeStatus(String raw) {
        String val = (raw == null || raw.isBlank()) ? "backlog" : raw.trim().toLowerCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(val)) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Trạng thái \"" + val + "\" không hợp lệ.");
        }
        return val;
    }

    private String normalizeDateOrDefault(String raw, String fallback, String label) {
        if (raw == null || raw.isBlank()) return fallback;
        String clean = ValidationUtils.optionalIsoOrDate(raw, label);
        return clean != null ? clean : fallback;
    }

    private String normalizeOptionalDate(String raw, String label) {
        return ValidationUtils.optionalIsoOrDate(raw, label);
    }

    private void assertDateOrder(String createdDate, String dueDate) {
        if (createdDate != null && dueDate != null && dueDate.compareTo(createdDate) < 0) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Ngày kết thúc không được nhỏ hơn ngày tạo.");
        }
    }

    private String resolveOptionalAssignee(String rawId) {
        if (rawId == null || rawId.isBlank()) return null;
        return usersService.assertActiveUser(rawId.trim(), "Người thực hiện").getId();
    }

    private List<String> resolveAssigneeIdsList(Object rawListObj) {
        List<String> result = new ArrayList<>();
        if (rawListObj instanceof List<?> rawList) {
            for (Object item : rawList) {
                String resolved = resolveOptionalAssignee(asString(item));
                if (resolved != null && !result.contains(resolved)) {
                    result.add(resolved);
                }
            }
        }
        return result;
    }

    private List<String> resolveAssigneeIdsFromBody(Map<String, Object> body) {
        if (body.get("assigneeIds") instanceof List<?>) {
            return resolveAssigneeIdsList(body.get("assigneeIds"));
        }
        List<String> result = new ArrayList<>();
        String primary = resolveOptionalAssignee(asString(body.get("assigneeId")));
        if (primary != null) result.add(primary);
        String secondary = resolveOptionalAssignee(asString(body.get("secondaryAssigneeId")));
        if (secondary != null && !result.contains(secondary)) result.add(secondary);
        return result;
    }

    private List<String> effectiveAssigneeIds(DailyTaskEntity t) {
        List<String> result = new ArrayList<>();
        if (t.getAssigneeIds() != null) {
            for (String uid : t.getAssigneeIds()) {
                if (uid != null && !uid.isBlank() && !result.contains(uid)) {
                    result.add(uid);
                }
            }
        }
        if (t.getAssigneeId() != null && !t.getAssigneeId().isBlank() && !result.contains(t.getAssigneeId())) {
            result.add(0, t.getAssigneeId());
        }
        if (t.getSecondaryAssigneeId() != null && !t.getSecondaryAssigneeId().isBlank() && !result.contains(t.getSecondaryAssigneeId())) {
            result.add(t.getSecondaryAssigneeId());
        }
        return result;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> castMapList(List<?> rawList) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Object item : rawList) {
            if (item instanceof Map<?, ?> map) {
                result.add((Map<String, Object>) map);
            }
        }
        return result;
    }

    private String asString(Object val) {
        return val == null ? null : String.valueOf(val);
    }
}

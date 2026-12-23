package com.yb04.backend.module.telegram;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.entity.BidPackageEntity;
import com.yb04.backend.entity.DailyTaskEntity;
import com.yb04.backend.entity.ProjectDocumentEntity;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.ProjectTaskEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthContextHolder;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.dailytasks.DailyTasksService;
import com.yb04.backend.module.documents.ProjectDocumentsService;
import com.yb04.backend.module.tasks.ProjectTasksService;
import com.yb04.backend.repository.BidPackageRepository;
import com.yb04.backend.repository.ProjectRepository;
import com.yb04.backend.repository.ProjectTaskRepository;
import com.yb04.backend.repository.UserRepository;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * RBAC-safe bridge exposed only internally to the `ai-bot` Vercel AI SDK sidecar.
 * All queries return compact summaries (max 10 items) to keep token usage low.
 */
@Service
public class TelegramAiBridgeService {
    private static final int MAX_ITEMS = 10;

    private final UserRepository userRepository;
    private final ProjectRepository projectRepository;
    private final BidPackageRepository bidPackageRepository;
    private final ProjectTaskRepository projectTaskRepository;
    private final AuthService authService;
    private final ProjectTasksService projectTasksService;
    private final DailyTasksService dailyTasksService;
    private final ProjectDocumentsService projectDocumentsService;

    public TelegramAiBridgeService(
            UserRepository userRepository,
            ProjectRepository projectRepository,
            BidPackageRepository bidPackageRepository,
            ProjectTaskRepository projectTaskRepository,
            AuthService authService,
            ProjectTasksService projectTasksService,
            DailyTasksService dailyTasksService,
            ProjectDocumentsService projectDocumentsService
    ) {
        this.userRepository = userRepository;
        this.projectRepository = projectRepository;
        this.bidPackageRepository = bidPackageRepository;
        this.projectTaskRepository = projectTaskRepository;
        this.authService = authService;
        this.projectTasksService = projectTasksService;
        this.dailyTasksService = dailyTasksService;
        this.projectDocumentsService = projectDocumentsService;
    }

    public UserEntity resolveActiveActor(String actorUserId) {
        if (actorUserId == null || actorUserId.isBlank()) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Thiếu định danh actorUserId.");
        }
        UserEntity user = userRepository.findById(actorUserId.trim())
                .orElseThrow(() -> new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Không tìm thấy tài khoản thực hiện."));
        if (Boolean.FALSE.equals(user.getActive())) {
            throw new DomainException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, "Tài khoản đã bị khóa.");
        }
        return user;
    }

    public Map<String, Object> searchEntities(String rawQuery, String rawStage) {
        String q = rawQuery != null ? rawQuery.trim().toLowerCase(Locale.ROOT) : "";
        String stageFilter = rawStage != null ? rawStage.trim().toLowerCase(Locale.ROOT) : "";

        List<ProjectEntity> projects = authService.filterAccessibleProjects(null, projectRepository.findAll());
        List<BidPackageEntity> bids = authService.filterAccessibleBidPackages(bidPackageRepository.findAll());
        Map<String, ProjectEntity> projById = projects.stream()
                .collect(Collectors.toMap(ProjectEntity::getId, p -> p, (a, b) -> a));

        List<Map<String, Object>> out = new ArrayList<>();
        List<String> consumedProjectIds = new ArrayList<>();

        for (BidPackageEntity bid : bids) {
            ProjectEntity linked = bid.getLinkedProjectId() != null ? projById.get(bid.getLinkedProjectId()) : null;
            if (linked != null) consumedProjectIds.add(linked.getId());
            String stage = linked != null
                    ? ("completed".equalsIgnoreCase(linked.getStatus()) ? "completed" : "execution")
                    : ("won_contract_signed".equalsIgnoreCase(bid.getOverallStatus()) ? "execution" : "bidding");
            String name = linked != null ? linked.getName() : bid.getDisplayName();
            String code = linked != null ? linked.getCode() : bid.getCode();
            if (!stageFilter.isEmpty() && !stageFilter.equals(stage)) continue;
            if (!q.isEmpty() && !containsIgnoreCase(code, q) && !containsIgnoreCase(name, q)) continue;

            Map<String, Object> item = new LinkedHashMap<>();
            item.put("entityKey", linked != null ? ("proj:" + linked.getId()) : ("bid:" + bid.getId()));
            item.put("code", code);
            item.put("name", name);
            item.put("stage", stage);
            out.add(item);
            if (out.size() >= MAX_ITEMS) break;
        }

        if (out.size() < MAX_ITEMS) {
            for (ProjectEntity proj : projects) {
                if (consumedProjectIds.contains(proj.getId())) continue;
                String stage = "completed".equalsIgnoreCase(proj.getStatus()) ? "completed" : "execution";
                if (!stageFilter.isEmpty() && !stageFilter.equals(stage)) continue;
                if (!q.isEmpty() && !containsIgnoreCase(proj.getCode(), q) && !containsIgnoreCase(proj.getName(), q)) continue;
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("entityKey", "proj:" + proj.getId());
                item.put("code", proj.getCode());
                item.put("name", proj.getName());
                item.put("stage", stage);
                out.add(item);
                if (out.size() >= MAX_ITEMS) break;
            }
        }
        return Map.of("items", out, "count", out.size());
    }

    public Map<String, Object> getEntitySummary(String entityKey) {
        if (entityKey == null || entityKey.isBlank()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Thiếu entityKey.");
        }
        String key = entityKey.trim();
        Map<String, Object> summary = new LinkedHashMap<>();
        if (key.startsWith("bid:")) {
            String bidId = key.substring(4);
            BidPackageEntity bid = bidPackageRepository.findById(bidId)
                    .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy gói thầu."));
            authService.assertBidPackageAccess(bid);
            summary.put("entityKey", key);
            summary.put("code", bid.getCode());
            summary.put("name", bid.getDisplayName());
            summary.put("overallStatus", bid.getOverallStatus());
            summary.put("b1SendStatus", bid.getStep1() != null ? bid.getStep1().get("sendStatus") : null);
            summary.put("b1Result", bid.getStep1() != null ? bid.getStep1().get("result") : null);
            summary.put("b2Status", bid.getStep2() != null ? bid.getStep2().get("status") : null);
            summary.put("b3Result", bid.getStep3() != null ? bid.getStep3().get("result") : null);
            summary.put("b4SignStatus", bid.getStep4() != null ? bid.getStep4().get("signStatus") : null);
            summary.put("linkedProjectId", bid.getLinkedProjectId());
            return summary;
        }

        String projectId = key.startsWith("proj:") ? key.substring(5) : key;
        ProjectEntity proj = projectRepository.findById(projectId)
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy dự án."));
        authService.assertProjectAccess(proj);
        List<ProjectTaskEntity> tasks = projectTaskRepository.findAllForProjectOrBid(proj.getId(), proj.getSourceBidPackageId());
        long completed = tasks.stream().filter(t -> "completed".equalsIgnoreCase(t.getStatus())).count();
        long unclaimed = tasks.stream().filter(t -> t.getAssigneeId() == null || t.getAssigneeId().isBlank()).count();
        summary.put("entityKey", "proj:" + proj.getId());
        summary.put("code", proj.getCode());
        summary.put("name", proj.getName());
        summary.put("status", proj.getStatus());
        summary.put("dueDate", proj.getDueDate());
        summary.put("totalTasks", tasks.size());
        summary.put("completedTasks", completed);
        summary.put("unclaimedTasks", unclaimed);
        return summary;
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> listProjectTasks(String scope, String status, String stepCode, String entityKey) {
        String bidId = entityKey != null && entityKey.startsWith("bid:") ? entityKey.substring(4) : null;
        String projId = entityKey != null && entityKey.startsWith("proj:") ? entityKey.substring(5) : null;
        Map<String, Object> ws = projectTasksService.getWorkspaceTasks("ALL", status, scope, bidId, projId);
        List<Map<String, Object>> rawTasks = ws.get("tasks") instanceof List<?> list
                ? (List<Map<String, Object>>) list
                : List.of();
        String stepFilter = stepCode != null ? stepCode.trim().toUpperCase(Locale.ROOT) : "";

        List<Map<String, Object>> compact = rawTasks.stream()
                .filter(t -> stepFilter.isEmpty() || stepFilter.equalsIgnoreCase(String.valueOf(t.get("stepCode"))))
                .limit(MAX_ITEMS)
                .map(t -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("id", t.get("id"));
                    item.put("stepCode", t.get("stepCode"));
                    item.put("title", t.get("title"));
                    item.put("status", t.get("status"));
                    item.put("assignee", t.get("assigneeName"));
                    item.put("dueDate", t.get("dueDate"));
                    item.put("projectName", firstNonNull(t.get("projectName"), t.get("bidDisplayName")));
                    return item;
                })
                .toList();
        return Map.of("items", compact, "summary", ws.getOrDefault("summary", Map.of()));
    }

    public Map<String, Object> listDailyTasks(String scope, String status, String priority) {
        boolean mineOnly = "mine".equalsIgnoreCase(scope);
        boolean unclaimedOnly = "unclaimed".equalsIgnoreCase(scope);
        Map<String, String> userNames = loadUserNames();

        List<DailyTaskEntity> raw = dailyTasksService.list(status, priority, null, mineOnly, null);
        List<Map<String, Object>> compact = raw.stream()
                .filter(t -> !unclaimedOnly || t.getAssigneeId() == null || t.getAssigneeId().isBlank())
                .limit(MAX_ITEMS)
                .map(t -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("id", t.getId());
                    item.put("title", t.getTitle());
                    item.put("status", t.getStatus());
                    item.put("priority", t.getPriority());
                    item.put("dueDate", t.getDueDate());
                    item.put("assignee", t.getAssigneeId() != null ? userNames.get(t.getAssigneeId()) : null);
                    return item;
                })
                .toList();
        return Map.of("items", compact, "count", compact.size());
    }

    public Map<String, Object> listDocuments(String entityKey, String uploadStatus) {
        String bidId = entityKey != null && entityKey.startsWith("bid:") ? entityKey.substring(4) : null;
        String projId = entityKey != null && entityKey.startsWith("proj:") ? entityKey.substring(5) : null;
        Map<String, String> userNames = loadUserNames();

        List<ProjectDocumentEntity> docs = projectDocumentsService.listAllAccessible();
        List<Map<String, Object>> compact = docs.stream()
                .filter(d -> bidId == null || bidId.equals(d.getBidPackageId()))
                .filter(d -> projId == null || projId.equals(d.getProjectId()))
                .filter(d -> {
                    if (uploadStatus == null || uploadStatus.isBlank()) return true;
                    boolean hasFile = d.getFile() != null && !d.getFile().isEmpty();
                    return "uploaded".equalsIgnoreCase(uploadStatus) ? hasFile : !hasFile;
                })
                .limit(MAX_ITEMS)
                .map(d -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("id", d.getId());
                    item.put("stepCode", d.getStepCode());
                    item.put("title", d.getTitle());
                    item.put("uploaded", d.getFile() != null && !d.getFile().isEmpty());
                    item.put("dueDate", d.getDueDate());
                    item.put("assignee", d.getAssigneeId() != null ? userNames.get(d.getAssigneeId()) : null);
                    return item;
                })
                .toList();
        return Map.of("items", compact, "count", compact.size());
    }

    public Map<String, Object> findUsers(String rawQuery) {
        String q = rawQuery != null ? rawQuery.trim().toLowerCase(Locale.ROOT) : "";
        List<Map<String, Object>> users = userRepository.findAll().stream()
                .filter(u -> !Boolean.FALSE.equals(u.getActive()))
                .filter(u -> q.isEmpty() || containsIgnoreCase(u.getFullName(), q))
                .limit(MAX_ITEMS)
                .map(u -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("id", u.getId());
                    item.put("fullName", u.getFullName());
                    item.put("systemRole", u.getSystemRole());
                    return item;
                })
                .toList();
        return Map.of("items", users);
    }

    /**
     * Execute a confirmed Human-in-the-loop proposal under the initiating user's AuthContextHolder.
     */
    @Transactional
    public String executeConfirmedAction(UserEntity actor, String actionType, Map<String, Object> payload) {
        UserEntity previous = AuthContextHolder.getCurrentUser();
        AuthContextHolder.setCurrentUser(actor);
        try {
            Map<String, Object> safePayload = payload != null ? payload : Map.of();
            return switch (String.valueOf(actionType)) {
                case "CREATE_DAILY_TASK" -> {
                    DailyTaskEntity created = dailyTasksService.create(safePayload);
                    yield "✅ Đã tạo việc hàng ngày: \"" + created.getTitle() + "\"";
                }
                case "UPDATE_DAILY_TASK_STATUS" -> {
                    String taskId = asString(safePayload.get("taskId"));
                    Map<String, Object> patch = new LinkedHashMap<>();
                    patch.put("status", safePayload.get("status"));
                    if (safePayload.get("resultNote") != null) {
                        patch.put("resultNote", safePayload.get("resultNote"));
                    }
                    DailyTaskEntity updated = dailyTasksService.update(taskId, patch);
                    yield "✅ Đã cập nhật việc hàng ngày \"" + updated.getTitle() + "\" → " + updated.getStatus();
                }
                case "CLAIM_TASK" -> {
                    String kind = asString(safePayload.get("taskKind"));
                    String taskId = asString(safePayload.get("taskId"));
                    if ("daily".equalsIgnoreCase(kind)) {
                        DailyTaskEntity claimed = dailyTasksService.claim(taskId);
                        yield "✅ Đã nhận việc hàng ngày: \"" + claimed.getTitle() + "\"";
                    }
                    ProjectTaskEntity pTask = projectTaskRepository.findById(taskId)
                            .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy đầu việc dự án."));
                    ProjectTaskEntity claimed = pTask.getProjectId() != null
                            ? projectTasksService.claim(pTask.getProjectId(), taskId)
                            : projectTasksService.claimForBid(pTask.getBidPackageId(), taskId);
                    yield "✅ Đã nhận đầu việc dự án: \"" + claimed.getTitle() + "\"";
                }
                case "ASSIGN_TASK" -> {
                    authService.assertLeader();
                    String kind = asString(safePayload.get("taskKind"));
                    String taskId = asString(safePayload.get("taskId"));
                    String assigneeId = asString(safePayload.get("assigneeId"));
                    if ("daily".equalsIgnoreCase(kind)) {
                        DailyTaskEntity updated = dailyTasksService.update(taskId, Map.of("assigneeId", assigneeId));
                        yield "✅ Đã giao việc hàng ngày \"" + updated.getTitle() + "\" thành công.";
                    }
                    ProjectTaskEntity pTask = projectTaskRepository.findById(taskId)
                            .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy đầu việc dự án."));
                    ProjectTaskEntity updated = pTask.getProjectId() != null
                            ? projectTasksService.update(pTask.getProjectId(), taskId, Map.of("assigneeId", assigneeId))
                            : projectTasksService.updateForBid(pTask.getBidPackageId(), taskId, Map.of("assigneeId", assigneeId));
                    yield "✅ Đã giao đầu việc dự án \"" + updated.getTitle() + "\" thành công.";
                }
                case "UPDATE_PROJECT_TASK_STATUS" -> {
                    String taskId = asString(safePayload.get("taskId"));
                    ProjectTaskEntity pTask = projectTaskRepository.findById(taskId)
                            .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy đầu việc dự án."));
                    Map<String, Object> patch = new LinkedHashMap<>();
                    patch.put("status", safePayload.get("status"));
                    if (safePayload.get("resultNote") != null) {
                        patch.put("resultNote", safePayload.get("resultNote"));
                    }
                    ProjectTaskEntity updated = pTask.getProjectId() != null
                            ? projectTasksService.update(pTask.getProjectId(), taskId, patch)
                            : projectTasksService.updateForBid(pTask.getBidPackageId(), taskId, patch);
                    yield "✅ Đã cập nhật đầu việc dự án \"" + updated.getTitle() + "\" → " + updated.getStatus();
                }
                default -> throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Loại thao tác AI không được hỗ trợ.");
            };
        } finally {
            if (previous != null) AuthContextHolder.setCurrentUser(previous);
            else AuthContextHolder.clear();
        }
    }

    private Map<String, String> loadUserNames() {
        return userRepository.findAll().stream()
                .collect(Collectors.toMap(UserEntity::getId, u -> Objects.toString(u.getFullName(), ""), (a, b) -> a));
    }

    private boolean containsIgnoreCase(String value, String lowerQuery) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(lowerQuery);
    }

    private Object firstNonNull(Object a, Object b) {
        return a != null ? a : b;
    }

    private String asString(Object val) {
        return val == null ? "" : String.valueOf(val).trim();
    }
}

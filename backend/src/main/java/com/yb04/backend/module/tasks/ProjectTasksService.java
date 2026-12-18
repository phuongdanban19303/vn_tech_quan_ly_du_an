package com.yb04.backend.module.tasks;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.ProjectTaskEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.projects.ProjectsService;
import com.yb04.backend.module.users.UsersService;
import com.yb04.backend.repository.ProjectTaskRepository;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectTasksService {
    public static final Set<String> VALID_STEPS = Set.of("B1", "B2", "B3", "B4", "B5", "CHUNG");
    public static final Set<String> VALID_STATUSES = Set.of("pending", "in_progress", "completed");

    private record TemplateDef(String stepCode, int sortOrder, String title, String description) {}

    private static final List<TemplateDef> DEFAULT_TEMPLATE = List.of(
            new TemplateDef("B1", 1, "Rà soát danh mục & định mức hàng hóa hợp đồng",
                    "Kiểm tra mã hàng, số lượng theo hợp đồng và chuẩn bị định mức đối soát."),
            new TemplateDef("B1", 2, "Lập Đơn nhập mua & đặt hàng Nhà cung cấp",
                    "Chọn mặt hàng, thống nhất đơn giá, ngày NCC giao và địa điểm nhận hàng (TH1/TH2/TH3)."),
            new TemplateDef("B1", 3, "Thu thập Hóa đơn đầu vào & CO-CQ / GTCNXX",
                    "Kiểm tra và tải lên đầy đủ chứng từ đầu vào khi hàng về."),
            new TemplateDef("B2", 4, "Điều phối lịch giao nhận đến điểm trường / kho",
                    "Liên hệ đầu mối nhận hàng tại trường hoặc kho tạm để chốt lịch bàn giao."),
            new TemplateDef("B2", 5, "Cập nhật chi phí vận chuyển & Biên bản giao nhận",
                    "Ghi nhận chi phí phát sinh (nếu có) và tải biên bản giao nhận có xác nhận."),
            new TemplateDef("B3", 6, "Kiểm tra phân loại hàng Có lắp đặt / Không lắp đặt",
                    "Đối chiếu các đơn/lô hàng đã giao xong để chuyển luồng thi công hoặc sang nghiệm thu."),
            new TemplateDef("B4", 7, "Phân công đội thợ / nhân công thi công lắp đặt",
                    "Giao thợ lắp đặt tại các điểm trường, theo dõi tiến độ & ngày thợ cam kết."),
            new TemplateDef("B4", 8, "Nghiệm thu lắp đặt & chốt chi phí thi công",
                    "Xác nhận hoàn thành tại điểm, cập nhật chi phí nhân công / phụ cấp & cam kết thanh toán."),
            new TemplateDef("B5", 9, "Hoàn thiện bộ hồ sơ Bàn giao Nghiệm thu tổng",
                    "Thu thập đủ hồ sơ ký kết từ các điểm trường và trình Leader duyệt đóng dự án.")
    );

    private final ProjectTaskRepository taskRepository;
    private final ProjectsService projectsService;
    private final UsersService usersService;
    private final AuthService authService;

    public ProjectTasksService(
            ProjectTaskRepository taskRepository,
            ProjectsService projectsService,
            UsersService usersService,
            AuthService authService
    ) {
        this.taskRepository = taskRepository;
        this.projectsService = projectsService;
        this.usersService = usersService;
        this.authService = authService;
    }

    public static List<ProjectTaskEntity> buildDefaultTasks(String projectId, String createdBy) {
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        List<ProjectTaskEntity> list = new ArrayList<>();
        for (TemplateDef def : DEFAULT_TEMPLATE) {
            ProjectTaskEntity e = new ProjectTaskEntity();
            e.setId("ptask-" + projectId + "-" + def.sortOrder() + "-" + UUID.randomUUID().toString().substring(0, 4));
            e.setProjectId(projectId);
            e.setStepCode(def.stepCode());
            e.setSortOrder(def.sortOrder());
            e.setTitle(def.title());
            e.setDescription(def.description());
            e.setAssigneeId(null);
            e.setStatus("pending");
            e.setCreatedBy(createdBy);
            e.setCreatedAt(now);
            list.add(e);
        }
        return list;
    }

    public List<ProjectTaskEntity> list(String projectId) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        authService.assertProjectAccess(project);
        return taskRepository.findByProjectIdOrderBySortOrderAscCreatedAtAsc(project.getId());
    }

    @Transactional
    public List<ProjectTaskEntity> applyTemplate(String projectId, String rawMode) {
        authService.assertLeader();
        ProjectEntity project = projectsService.getOrThrow(projectId);
        String mode = (rawMode != null && "append".equalsIgnoreCase(rawMode.trim())) ? "append" : "skip_if_exists";
        if ("skip_if_exists".equals(mode) && taskRepository.existsByProjectId(project.getId())) {
            return taskRepository.findByProjectIdOrderBySortOrderAscCreatedAtAsc(project.getId());
        }
        UserEntity actor = authService.getCurrentActor();
        List<ProjectTaskEntity> generated = buildDefaultTasks(project.getId(), actor != null ? actor.getId() : project.getLeaderId());
        taskRepository.saveAll(generated);
        return taskRepository.findByProjectIdOrderBySortOrderAscCreatedAtAsc(project.getId());
    }

    @Transactional
    public ProjectTaskEntity create(String projectId, Map<String, Object> body) {
        authService.assertLeader();
        ProjectEntity project = projectsService.getOrThrow(projectId);
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu đầu việc không hợp lệ.");
        }
        String title = ValidationUtils.requireNonEmpty(asString(body.get("title")), "Tên đầu việc");
        String stepCode = normalizeStepCode(asString(body.get("stepCode")));
        String status = normalizeStatus(asString(body.get("status")));
        String assigneeId = resolveOptionalAssignee(asString(body.get("assigneeId")));
        String dueDate = ValidationUtils.optionalIsoOrDate(asString(body.get("dueDate")), "Hạn hoàn thành");
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        UserEntity actor = authService.getCurrentActor();

        ProjectTaskEntity entity = new ProjectTaskEntity();
        entity.setId(body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "ptask-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setProjectId(project.getId());
        entity.setStepCode(stepCode);
        int nextOrder = body.get("sortOrder") instanceof Number num
                ? num.intValue()
                : taskRepository.findByProjectIdOrderBySortOrderAscCreatedAtAsc(project.getId()).size() + 1;
        entity.setSortOrder(nextOrder);
        entity.setTitle(title);
        entity.setDescription(ValidationUtils.optionalString(asString(body.get("description"))));
        entity.setAssigneeId(assigneeId);
        entity.setClaimedAt(assigneeId != null ? now : null);
        entity.setDueDate(dueDate);
        entity.setStatus(status);
        entity.setCompletedAt("completed".equals(status) ? now : null);
        entity.setResultNote(ValidationUtils.optionalString(asString(body.get("resultNote"))));
        if (body.get("attachments") instanceof List<?> rawList) {
            entity.setAttachments(castMapList(rawList));
        }
        entity.setCreatedBy(actor != null ? actor.getId() : project.getLeaderId());
        entity.setCreatedAt(now);

        ProjectTaskEntity saved = taskRepository.save(entity);
        if (assigneeId != null) {
            projectsService.ensureProjectMember(project.getId(), assigneeId);
        }
        return saved;
    }

    @Transactional
    public ProjectTaskEntity update(String projectId, String taskId, Map<String, Object> body) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        authService.assertProjectAccess(project);
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu cập nhật đầu việc không hợp lệ.");
        }
        ProjectTaskEntity current = getTaskOrThrow(project.getId(), taskId);
        authService.assertTaskOwnerOrLeader(current.getAssigneeId());

        UserEntity actor = authService.getCurrentActor();
        boolean isLeader = actor == null || authService.isLeader(actor);
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();

        if (isLeader) {
            if (body.containsKey("stepCode")) {
                current.setStepCode(normalizeStepCode(asString(body.get("stepCode"))));
            }
            if (body.containsKey("sortOrder") && body.get("sortOrder") instanceof Number num) {
                current.setSortOrder(num.intValue());
            }
            if (body.containsKey("title")) {
                current.setTitle(ValidationUtils.requireNonEmpty(asString(body.get("title")), "Tên đầu việc"));
            }
            if (body.containsKey("description")) {
                current.setDescription(ValidationUtils.optionalString(asString(body.get("description"))));
            }
            if (body.containsKey("dueDate")) {
                current.setDueDate(ValidationUtils.optionalIsoOrDate(asString(body.get("dueDate")), "Hạn hoàn thành"));
            }
            if (body.containsKey("assigneeId")) {
                String nextAssignee = resolveOptionalAssignee(asString(body.get("assigneeId")));
                if (nextAssignee == null) {
                    current.setAssigneeId(null);
                    current.setClaimedAt(null);
                } else {
                    if (!nextAssignee.equals(current.getAssigneeId())) {
                        current.setClaimedAt(now);
                    }
                    current.setAssigneeId(nextAssignee);
                    projectsService.ensureProjectMember(project.getId(), nextAssignee);
                }
            }
        }

        if (body.containsKey("status")) {
            String nextStatus = normalizeStatus(asString(body.get("status")));
            current.setStatus(nextStatus);
            current.setCompletedAt("completed".equals(nextStatus) ? (current.getCompletedAt() != null ? current.getCompletedAt() : now) : null);
        }
        if (body.containsKey("resultNote")) {
            current.setResultNote(ValidationUtils.optionalString(asString(body.get("resultNote"))));
        }
        if (body.containsKey("attachments") && body.get("attachments") instanceof List<?> rawList) {
            current.setAttachments(castMapList(rawList));
        }

        return taskRepository.save(current);
    }

    @Transactional
    public ProjectTaskEntity claim(String projectId, String taskId) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        authService.assertProjectAccess(project);
        UserEntity actor = authService.requireAuthenticated(null);
        ProjectTaskEntity current = getTaskOrThrow(project.getId(), taskId);

        if (current.getAssigneeId() != null && !current.getAssigneeId().isBlank()) {
            throw DomainException.conflict(
                    ErrorCode.TASK_ALREADY_CLAIMED,
                    "Đầu việc này đã có nhân sự khác nhận trước đó."
            );
        }

        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        current.setAssigneeId(actor.getId());
        current.setClaimedAt(now);
        if (!"completed".equals(current.getStatus())) {
            current.setStatus("in_progress");
        }
        ProjectTaskEntity saved = taskRepository.save(current);
        projectsService.ensureProjectMember(project.getId(), actor.getId());
        return saved;
    }

    @Transactional
    public Map<String, Object> delete(String projectId, String taskId) {
        authService.assertLeader();
        ProjectEntity project = projectsService.getOrThrow(projectId);
        ProjectTaskEntity current = getTaskOrThrow(project.getId(), taskId);
        taskRepository.delete(current);
        return Map.of("deletedTaskId", taskId, "projectId", project.getId());
    }

    private ProjectTaskEntity getTaskOrThrow(String projectId, String taskId) {
        String cleanId = ValidationUtils.requireNonEmpty(taskId, "Mã đầu việc");
        return taskRepository.findByProjectIdAndId(projectId, cleanId)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy đầu việc \"" + cleanId + "\"."
                ));
    }

    private String normalizeStepCode(String raw) {
        String val = (raw == null || raw.isBlank()) ? "CHUNG" : raw.trim().toUpperCase(Locale.ROOT);
        if (!VALID_STEPS.contains(val)) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Bước \"" + val + "\" không hợp lệ.");
        }
        return val;
    }

    private String normalizeStatus(String raw) {
        String val = (raw == null || raw.isBlank()) ? "pending" : raw.trim().toLowerCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(val)) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Trạng thái đầu việc \"" + val + "\" không hợp lệ.");
        }
        return val;
    }

    private String resolveOptionalAssignee(String rawId) {
        if (rawId == null || rawId.isBlank()) {
            return null;
        }
        return usersService.assertActiveUser(rawId.trim(), "Người phụ trách").getId();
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

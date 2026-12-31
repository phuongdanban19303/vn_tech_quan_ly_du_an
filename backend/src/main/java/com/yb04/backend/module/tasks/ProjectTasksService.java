package com.yb04.backend.module.tasks;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.AcceptanceDossierEntity;
import com.yb04.backend.entity.BidPackageEntity;
import com.yb04.backend.entity.ConstructionTaskEntity;
import com.yb04.backend.entity.DeliveryBatchEntity;
import com.yb04.backend.entity.ProcurementBatchEntity;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.ProjectTaskEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.notifications.NotificationsService;
import com.yb04.backend.module.projects.ProjectsService;
import com.yb04.backend.module.telegram.TelegramBotService;
import com.yb04.backend.module.users.UsersService;
import com.yb04.backend.repository.AcceptanceDossierRepository;
import com.yb04.backend.repository.BidPackageRepository;
import com.yb04.backend.repository.ConstructionTaskRepository;
import com.yb04.backend.repository.DeliveryBatchRepository;
import com.yb04.backend.repository.ProcurementBatchRepository;
import com.yb04.backend.repository.ProjectRepository;
import com.yb04.backend.repository.ProjectTaskRepository;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectTasksService {
    public static final String PHASE_PRE_PROJECT = "PRE_PROJECT";
    public static final String PHASE_EXECUTION = "EXECUTION";

    public static final Set<String> VALID_PHASES = Set.of(PHASE_PRE_PROJECT, PHASE_EXECUTION);
    public static final Set<String> VALID_STEPS = Set.of(
            "DT_B1", "DT_B2", "DT_B3", "DT_B4",
            "B1", "B2", "B3", "B4", "B5", "CHUNG"
    );
    public static final Set<String> VALID_STATUSES = Set.of("pending", "in_progress", "completed");

    private record TemplateDef(String phase, String stepCode, int sortOrder, String title, String description) {}

    private static final List<TemplateDef> DEFAULT_BIDDING_TEMPLATE = List.of(
            new TemplateDef(PHASE_PRE_PROJECT, "DT_B1", 1, "Thu thập bảng kê hàng hóa & gửi báo giá Chủ đầu tư",
                    "Kiểm tra khối lượng thiết bị theo yêu cầu, liên hệ NCC lấy giá đầu vào và gửi báo giá."),
            new TemplateDef(PHASE_PRE_PROJECT, "DT_B2", 2, "Lập bảng dự toán chi tiết & kiểm soát giá vốn",
                    "Hoàn thiện File dự toán gốc, tính chi phí triển khai và rà soát biên lợi nhuận."),
            new TemplateDef(PHASE_PRE_PROJECT, "DT_B3", 3, "Chuẩn bị 6 bộ hồ sơ dự thầu & nộp thầu đúng hạn",
                    "Hoàn thiện hồ sơ pháp lý, phân bổ chi phí, bảo lãnh, năng lực, kỹ thuật, cam kết và nộp thầu."),
            new TemplateDef(PHASE_PRE_PROJECT, "DT_B4", 4, "Thương thảo ký kết Hợp đồng & chuyển giao Dự án",
                    "Đàm phán điều khoản, trình ký hợp đồng và bàn giao sang giai đoạn Triển khai.")
    );

    private static final List<TemplateDef> DEFAULT_EXECUTION_TEMPLATE = List.of(
            new TemplateDef(PHASE_EXECUTION, "B1", 1, "Lập Đơn nhập mua & đặt hàng Nhà cung cấp",
                    "Chọn mặt hàng, thống nhất đơn giá, ngày NCC giao, chứng từ đầu vào & địa điểm nhận hàng."),
            new TemplateDef(PHASE_EXECUTION, "B2", 2, "Điều phối giao nhận hàng hóa & Biên bản bàn giao",
                    "Nhận hàng tại Kho Công ty / Điểm tập kết / Điểm lắp đặt, chuyển tiếp & lưu biên bản bàn giao."),
            new TemplateDef(PHASE_EXECUTION, "B3", 3, "Tổ chức thi công lắp đặt & theo dõi tiến độ",
                    "Giao đội thợ lắp đặt các mặt hàng Có LĐ, theo dõi tiến độ & chi phí thi công."),
            new TemplateDef(PHASE_EXECUTION, "B4", 4, "Hoàn thiện bộ hồ sơ Bàn giao Nghiệm thu tổng",
                    "Thu thập đủ hồ sơ ký kết từ các điểm trường và trình Leader duyệt đóng dự án.")
    );

    private final ProjectTaskRepository taskRepository;
    private final ProjectsService projectsService;
    private final ProjectRepository projectRepository;
    private final BidPackageRepository bidPackageRepository;
    private final ProcurementBatchRepository procurementRepository;
    private final DeliveryBatchRepository deliveryRepository;
    private final ConstructionTaskRepository constructionRepository;
    private final AcceptanceDossierRepository acceptanceRepository;
    private final UsersService usersService;
    private final AuthService authService;
    private final ObjectProvider<TelegramBotService> telegramBotServiceProvider;
    private final ObjectProvider<NotificationsService> notificationsServiceProvider;

    public ProjectTasksService(
            ProjectTaskRepository taskRepository,
            ProjectsService projectsService,
            ProjectRepository projectRepository,
            BidPackageRepository bidPackageRepository,
            ProcurementBatchRepository procurementRepository,
            DeliveryBatchRepository deliveryRepository,
            ConstructionTaskRepository constructionRepository,
            AcceptanceDossierRepository acceptanceRepository,
            UsersService usersService,
            AuthService authService,
            ObjectProvider<TelegramBotService> telegramBotServiceProvider,
            ObjectProvider<NotificationsService> notificationsServiceProvider
    ) {
        this.taskRepository = taskRepository;
        this.projectsService = projectsService;
        this.projectRepository = projectRepository;
        this.bidPackageRepository = bidPackageRepository;
        this.procurementRepository = procurementRepository;
        this.deliveryRepository = deliveryRepository;
        this.constructionRepository = constructionRepository;
        this.acceptanceRepository = acceptanceRepository;
        this.usersService = usersService;
        this.authService = authService;
        this.telegramBotServiceProvider = telegramBotServiceProvider;
        this.notificationsServiceProvider = notificationsServiceProvider;
    }

    public static List<ProjectTaskEntity> buildDefaultTasks(String projectId, String createdBy) {
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        List<ProjectTaskEntity> list = new ArrayList<>();
        for (TemplateDef def : DEFAULT_EXECUTION_TEMPLATE) {
            list.add(instantiateTemplateTask(def, projectId, null, def.sortOrder(), createdBy, now, "ptask-" + projectId));
        }
        return list;
    }

    @SuppressWarnings("unchecked")
    public static List<ProjectTaskEntity> buildInitialBidTasks(
            String bidPackageId,
            String createdBy,
            Object rawInitialTasks,
            boolean autoApplyTemplate,
            Function<String, String> assigneeResolver
    ) {
        if (rawInitialTasks == null) {
            return autoApplyTemplate ? buildDefaultBidTasks(bidPackageId, null, createdBy) : List.of();
        }
        if (!(rawInitialTasks instanceof List<?> rawList)) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    "Danh sách công việc khởi tạo (initialTasks) phải là một mảng."
            );
        }
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        List<ProjectTaskEntity> result = new ArrayList<>();
        int index = 0;
        for (Object itemObj : rawList) {
            index++;
            if (!(itemObj instanceof Map<?, ?> itemMapRaw)) {
                throw DomainException.badRequest(
                        ErrorCode.INVALID_INPUT,
                        "Mỗi đầu việc khởi tạo (#" + index + ") phải là đối tượng JSON hợp lệ."
                );
            }
            Map<String, Object> item = (Map<String, Object>) itemMapRaw;
            String title = ValidationUtils.requireNonEmpty(
                    item.get("title") != null ? String.valueOf(item.get("title")) : null,
                    "Tên đầu việc khởi tạo #" + index
            );
            String defaultStep = (item.get("phase") != null && PHASE_EXECUTION.equalsIgnoreCase(String.valueOf(item.get("phase"))))
                    ? "B1"
                    : "DT_B1";
            String stepCode = normalizeStepCodeStatic(
                    item.get("stepCode") != null ? String.valueOf(item.get("stepCode")) : defaultStep
            );
            String phase = resolvePhaseStatic(
                    stepCode,
                    item.get("phase") != null ? String.valueOf(item.get("phase")) : null
            );
            String status = normalizeStatusStatic(item.get("status") != null ? String.valueOf(item.get("status")) : null);
            String rawAssignee = item.get("assigneeId") != null ? String.valueOf(item.get("assigneeId")) : null;
            String assigneeId = (rawAssignee == null || rawAssignee.isBlank())
                    ? null
                    : (assigneeResolver != null ? assigneeResolver.apply(rawAssignee.trim()) : rawAssignee.trim());
            String dueDate = ValidationUtils.optionalIsoOrDate(
                    item.get("dueDate") != null ? String.valueOf(item.get("dueDate")) : null,
                    "Hạn hoàn thành"
            );
            int sortOrder = item.get("sortOrder") instanceof Number num ? num.intValue() : index;

            ProjectTaskEntity e = new ProjectTaskEntity();
            e.setId(item.get("id") != null && !String.valueOf(item.get("id")).isBlank()
                    ? String.valueOf(item.get("id")).trim()
                    : "ptask-bid-" + bidPackageId + "-" + index + "-" + UUID.randomUUID().toString().substring(0, 4));
            e.setProjectId(null);
            e.setBidPackageId(bidPackageId);
            e.setPhase(phase);
            e.setStepCode(stepCode);
            e.setSortOrder(sortOrder);
            e.setTitle(title);
            e.setDescription(ValidationUtils.optionalString(item.get("description") != null ? String.valueOf(item.get("description")) : null));
            e.setAssigneeId(assigneeId);
            e.setClaimedAt(assigneeId != null ? now : null);
            e.setDueDate(dueDate);
            e.setStatus(status);
            e.setCompletedAt("completed".equals(status) ? now : null);
            e.setCreatedBy(createdBy);
            e.setCreatedAt(now);
            result.add(e);
        }
        return result;
    }

    private static String normalizeStepCodeStatic(String raw) {
        String val = (raw == null || raw.isBlank()) ? "CHUNG" : raw.trim().toUpperCase(Locale.ROOT);
        if (!VALID_STEPS.contains(val)) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Bước \"" + val + "\" không hợp lệ.");
        }
        return val;
    }

    private static String resolvePhaseStatic(String stepCode, String rawPhase) {
        if (rawPhase != null && !rawPhase.isBlank()) {
            String normalized = rawPhase.trim().toUpperCase(Locale.ROOT);
            if (!VALID_PHASES.contains(normalized)) {
                throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Giai đoạn \"" + normalized + "\" không hợp lệ.");
            }
            return normalized;
        }
        return (stepCode != null && stepCode.toUpperCase(Locale.ROOT).startsWith("DT_"))
                ? PHASE_PRE_PROJECT
                : PHASE_EXECUTION;
    }

    private static String normalizeStatusStatic(String raw) {
        String val = (raw == null || raw.isBlank()) ? "pending" : raw.trim().toLowerCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(val)) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Trạng thái đầu việc \"" + val + "\" không hợp lệ.");
        }
        return val;
    }

    public static List<ProjectTaskEntity> buildDefaultBidTasks(String bidPackageId, String projectId, String createdBy) {
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        List<ProjectTaskEntity> list = new ArrayList<>();
        int order = 1;
        for (TemplateDef def : DEFAULT_BIDDING_TEMPLATE) {
            list.add(instantiateTemplateTask(def, projectId, bidPackageId, order, createdBy, now, "ptask-bid-" + bidPackageId));
            order++;
        }
        for (TemplateDef def : DEFAULT_EXECUTION_TEMPLATE) {
            list.add(instantiateTemplateTask(def, projectId, bidPackageId, order, createdBy, now, "ptask-bid-" + bidPackageId));
            order++;
        }
        return list;
    }

    private static ProjectTaskEntity instantiateTemplateTask(
            TemplateDef def,
            String projectId,
            String bidPackageId,
            int sortOrder,
            String createdBy,
            String now,
            String idPrefix
    ) {
        ProjectTaskEntity e = new ProjectTaskEntity();
        e.setId(idPrefix + "-" + sortOrder + "-" + UUID.randomUUID().toString().substring(0, 4));
        e.setProjectId(projectId);
        e.setBidPackageId(bidPackageId);
        e.setPhase(def.phase());
        e.setStepCode(def.stepCode());
        e.setSortOrder(sortOrder);
        e.setTitle(def.title());
        e.setDescription(def.description());
        e.setAssigneeId(null);
        e.setStatus("pending");
        e.setCreatedBy(createdBy);
        e.setCreatedAt(now);
        return e;
    }

    @Transactional
    public List<ProjectTaskEntity> list(String projectId) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        authService.assertProjectAccess(project);
        if (project.getSourceBidPackageId() != null && !project.getSourceBidPackageId().isBlank()) {
            bidPackageRepository.findById(project.getSourceBidPackageId()).ifPresent(this::syncStepTasksForBid);
        }
        syncStepTasksForProject(project);
        return taskRepository.findAllForProjectOrBid(project.getId(), project.getSourceBidPackageId());
    }

    @Transactional
    public List<ProjectTaskEntity> listForBid(String bidPackageId) {
        BidPackageEntity pkg = getBidOrThrow(bidPackageId);
        authService.assertBidPackageAccess(pkg);
        syncStepTasksForBid(pkg);
        if (pkg.getLinkedProjectId() != null && !pkg.getLinkedProjectId().isBlank()) {
            projectRepository.findById(pkg.getLinkedProjectId()).ifPresent(this::syncStepTasksForProject);
        }
        return taskRepository.findByBidPackageIdOrderBySortOrderAscCreatedAtAsc(pkg.getId());
    }

    /**
     * Đồng bộ người phụ trách & trạng thái từ Đấu thầu B1–B4 sang các đầu việc tương ứng (chỉ điền khi trống / nâng cấp trạng thái).
     */
    @Transactional
    public void syncStepTasksForBid(BidPackageEntity pkg) {
        if (pkg == null) return;
        List<ProjectTaskEntity> tasks = taskRepository.findByBidPackageIdOrderBySortOrderAscCreatedAtAsc(pkg.getId());
        if (tasks.isEmpty()) return;

        Map<String, Object> s1 = pkg.getStep1() != null ? pkg.getStep1() : Map.of();
        Map<String, Object> s2 = pkg.getStep2() != null ? pkg.getStep2() : Map.of();
        Map<String, Object> s3 = pkg.getStep3() != null ? pkg.getStep3() : Map.of();
        Map<String, Object> s4 = pkg.getStep4() != null ? pkg.getStep4() : Map.of();

        String s1Assignee = trimToNull(asString(s1.get("assigneeId")));
        String s1Status = "thanh_cong".equals(s1.get("result"))
                ? "completed"
                : ("da_gui".equals(s1.get("sendStatus")) || s1Assignee != null ? "in_progress" : "pending");

        String s2Assignee = trimToNull(asString(s2.get("assigneeId")));
        String s2Status = "completed".equals(s2.get("status"))
                ? "completed"
                : ("in_progress".equals(s2.get("status")) || s2Assignee != null ? "in_progress" : "pending");

        String s3Assignee = trimToNull(asString(s3.get("assigneeId")));
        boolean s3HasAnyFile = hasAnyStep3DocumentFile(s3);
        String s3Status = "duyet".equals(s3.get("result"))
                ? "completed"
                : (s3HasAnyFile || "in_progress".equals(s3.get("stepStatus")) || s3Assignee != null ? "in_progress" : "pending");

        String s4Assignee = trimToNull(asString(s4.get("signerId")));
        String s4Status = "da_ky".equals(s4.get("signStatus"))
                ? "completed"
                : (s4Assignee != null ? "in_progress" : "pending");

        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        List<ProjectTaskEntity> changed = new ArrayList<>();
        for (ProjectTaskEntity task : tasks) {
            if (!PHASE_PRE_PROJECT.equalsIgnoreCase(task.getPhase())) continue;
            String targetAssignee = null;
            String targetStatus = null;
            switch (task.getStepCode() != null ? task.getStepCode().toUpperCase(Locale.ROOT) : "") {
                case "DT_B1" -> { targetAssignee = s1Assignee; targetStatus = s1Status; }
                case "DT_B2" -> { targetAssignee = s2Assignee; targetStatus = s2Status; }
                case "DT_B3" -> { targetAssignee = s3Assignee; targetStatus = s3Status; }
                case "DT_B4" -> { targetAssignee = s4Assignee; targetStatus = s4Status; }
                default -> { continue; }
            }
            if (applyMonotonicStepSync(task, targetAssignee, targetStatus, now)) {
                changed.add(task);
            }
        }
        if (!changed.isEmpty()) {
            taskRepository.saveAll(changed);
        }
    }

    /**
     * Đồng bộ người phụ trách & trạng thái từ Triển khai GĐ2 (B1, B2, B4, B5) sang các đầu việc đang trống.
     */
    @Transactional
    public void syncStepTasksForProject(ProjectEntity project) {
        if (project == null) return;
        List<ProjectTaskEntity> tasks = taskRepository.findAllForProjectOrBid(project.getId(), project.getSourceBidPackageId());
        if (tasks.isEmpty()) return;

        List<ProcurementBatchEntity> procs = procurementRepository.findByProjectId(project.getId());
        List<DeliveryBatchEntity> dels = deliveryRepository.findByProjectId(project.getId());
        List<ConstructionTaskEntity> cons = constructionRepository.findByProjectId(project.getId());
        AcceptanceDossierEntity acc = acceptanceRepository.findByProjectId(project.getId()).orElse(null);

        String b1Assignee = procs.stream().map(ProcurementBatchEntity::getAssigneeId).map(this::trimToNull).filter(v -> v != null).findFirst().orElse(null);
        String b1Status = !procs.isEmpty() && procs.stream().allMatch(p -> "received".equals(p.getStatus()))
                ? "completed"
                : (!procs.isEmpty() ? "in_progress" : "pending");

        String b2Assignee = dels.stream().map(DeliveryBatchEntity::getAssigneeId).map(this::trimToNull).filter(v -> v != null).findFirst().orElse(null);
        String b2Status = !dels.isEmpty() && dels.stream().allMatch(d -> "delivered".equals(d.getStatus()))
                ? "completed"
                : (!dels.isEmpty() ? "in_progress" : "pending");

        String b4Assignee = cons.stream().map(ConstructionTaskEntity::getAssigneeId).map(this::trimToNull).filter(v -> v != null).findFirst().orElse(null);
        String b4Status = !cons.isEmpty() && cons.stream().allMatch(c -> "da_xong".equals(c.getConstructionStatus()))
                ? "completed"
                : (!cons.isEmpty() ? "in_progress" : "pending");

        String b5Assignee = acc != null ? trimToNull(acc.getAssigneeId()) : null;
        String b5Status = acc != null && "completed".equals(acc.getAcceptanceStatus())
                ? "completed"
                : (b5Assignee != null ? "in_progress" : "pending");

        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        List<ProjectTaskEntity> changed = new ArrayList<>();
        for (ProjectTaskEntity task : tasks) {
            if (!PHASE_EXECUTION.equalsIgnoreCase(task.getPhase())) continue;
            String targetAssignee = null;
            String targetStatus = null;
            switch (task.getStepCode() != null ? task.getStepCode().toUpperCase(Locale.ROOT) : "") {
                case "B1" -> { targetAssignee = b1Assignee; targetStatus = b1Status; }
                case "B2" -> { targetAssignee = b2Assignee; targetStatus = b2Status; }
                case "B4" -> { targetAssignee = b4Assignee; targetStatus = b4Status; }
                case "B5" -> { targetAssignee = b5Assignee; targetStatus = b5Status; }
                default -> { continue; }
            }
            if (applyMonotonicStepSync(task, targetAssignee, targetStatus, now)) {
                changed.add(task);
            }
        }
        if (!changed.isEmpty()) {
            taskRepository.saveAll(changed);
        }
    }

    private boolean applyMonotonicStepSync(ProjectTaskEntity task, String targetAssignee, String targetStatus, String now) {
        boolean dirty = false;
        if ((task.getAssigneeId() == null || task.getAssigneeId().isBlank()) && targetAssignee != null) {
            task.setAssigneeId(targetAssignee);
            if (task.getClaimedAt() == null || task.getClaimedAt().isBlank()) {
                task.setClaimedAt(now);
            }
            dirty = true;
        }
        int currentRank = statusRank(task.getStatus());
        int targetRank = statusRank(targetStatus);
        if (targetRank > currentRank) {
            task.setStatus(targetStatus);
            if ("completed".equals(targetStatus) && (task.getCompletedAt() == null || task.getCompletedAt().isBlank())) {
                task.setCompletedAt(now);
            }
            dirty = true;
        }
        return dirty;
    }

    private int statusRank(String status) {
        if ("completed".equals(status)) return 2;
        if ("in_progress".equals(status)) return 1;
        return 0;
    }

    private boolean hasAnyStep3DocumentFile(Map<String, Object> step3) {
        if (step3 == null) return false;
        if (step3.get("requiredDocuments") instanceof List<?> reqDocs) {
            for (Object rawDoc : reqDocs) {
                if (rawDoc instanceof Map<?, ?> docMap
                        && docMap.get("files") instanceof List<?> files
                        && !files.isEmpty()) {
                    return true;
                }
            }
        }
        return false;
    }

    private String trimToNull(String val) {
        if (val == null || val.isBlank()) return null;
        return val.trim();
    }

    @Transactional
    public List<ProjectTaskEntity> applyTemplate(String projectId, String rawMode) {
        return applyTemplate(projectId, rawMode != null ? Map.of("mode", rawMode) : Map.of());
    }

    @Transactional
    public List<ProjectTaskEntity> applyTemplate(String projectId, Map<String, Object> body) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        authService.assertProjectAccess(project);
        List<ProjectTaskEntity> existing = taskRepository.findAllForProjectOrBid(project.getId(), project.getSourceBidPackageId());
        boolean hasLinkedBid = project.getSourceBidPackageId() != null && !project.getSourceBidPackageId().isBlank();
        applyTemplateInternal(
                project.getId(),
                hasLinkedBid ? project.getSourceBidPackageId() : null,
                existing,
                project.getLeaderId(),
                hasLinkedBid,
                body
        );
        return taskRepository.findAllForProjectOrBid(project.getId(), project.getSourceBidPackageId());
    }

    @Transactional
    public List<ProjectTaskEntity> applyTemplateForBid(String bidPackageId, String rawMode) {
        return applyTemplateForBid(bidPackageId, rawMode != null ? Map.of("mode", rawMode) : Map.of());
    }

    @Transactional
    public List<ProjectTaskEntity> applyTemplateForBid(String bidPackageId, Map<String, Object> body) {
        BidPackageEntity pkg = getBidOrThrow(bidPackageId);
        authService.assertBidPackageAccess(pkg);
        List<ProjectTaskEntity> existing = (pkg.getLinkedProjectId() != null && !pkg.getLinkedProjectId().isBlank())
                ? taskRepository.findAllForProjectOrBid(pkg.getLinkedProjectId(), pkg.getId())
                : taskRepository.findByBidPackageIdOrderBySortOrderAscCreatedAtAsc(pkg.getId());
        applyTemplateInternal(
                pkg.getLinkedProjectId(),
                pkg.getId(),
                existing,
                pkg.getCreatedBy(),
                true,
                body
        );
        return taskRepository.findByBidPackageIdOrderBySortOrderAscCreatedAtAsc(pkg.getId());
    }

    @SuppressWarnings("unchecked")
    private void applyTemplateInternal(
            String projectId,
            String bidPackageId,
            List<ProjectTaskEntity> existing,
            String defaultCreatedBy,
            boolean includeBiddingPhase,
            Map<String, Object> body
    ) {
        String rawMode = body != null && body.get("mode") != null ? asString(body.get("mode")) : "skip_if_exists";
        String mode = rawMode != null ? rawMode.trim().toLowerCase(Locale.ROOT) : "skip_if_exists";
        if (!List.of("skip_if_exists", "append", "fill_missing").contains(mode)) {
            mode = "skip_if_exists";
        }
        UserEntity actor = authService.getCurrentActor();
        String createdBy = actor != null ? actor.getId() : defaultCreatedBy;
        boolean hasItems = body != null && body.containsKey("items") && body.get("items") != null;

        if (!hasItems && "skip_if_exists".equals(mode) && !existing.isEmpty()) {
            return;
        }

        Set<String> existingTitles = new java.util.HashSet<>();
        for (ProjectTaskEntity t : existing) {
            if (t.getTitle() != null) {
                existingTitles.add(t.getTitle().trim().toLowerCase(Locale.ROOT));
            }
        }
        boolean skipDuplicates = !"append".equals(mode);
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        List<ProjectTaskEntity> toSave = new ArrayList<>();

        if (hasItems) {
            if (!(body.get("items") instanceof List<?> rawList) || rawList.isEmpty()) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Vui lòng chọn ít nhất 1 đầu việc từ khung mẫu.");
            }
            int orderOffset = existing.size();
            int index = 0;
            for (Object itemObj : rawList) {
                index++;
                if (!(itemObj instanceof Map<?, ?> itemMapRaw)) {
                    throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Mục khung mẫu #" + index + " không hợp lệ.");
                }
                Map<String, Object> item = (Map<String, Object>) itemMapRaw;
                String title = ValidationUtils.requireNonEmpty(asString(item.get("title")), "Tên đầu việc mẫu #" + index);
                if (skipDuplicates && existingTitles.contains(title.toLowerCase(Locale.ROOT))) {
                    continue;
                }
                orderOffset++;
                String stepCode = normalizeStepCode(item.get("stepCode") != null ? asString(item.get("stepCode")) : "CHUNG");
                String phase = resolvePhase(stepCode, asString(item.get("phase")));
                String assigneeId = resolveOptionalAssignee(asString(item.get("assigneeId")));
                String dueDate = ValidationUtils.optionalIsoOrDate(asString(item.get("dueDate")), "Hạn hoàn thành");

                ProjectTaskEntity e = new ProjectTaskEntity();
                e.setId("ptask-tpl-" + orderOffset + "-" + UUID.randomUUID().toString().substring(0, 6));
                e.setProjectId(projectId);
                e.setBidPackageId(bidPackageId);
                e.setPhase(phase);
                e.setStepCode(stepCode);
                e.setSortOrder(item.get("sortOrder") instanceof Number num ? num.intValue() : orderOffset);
                e.setTitle(title);
                e.setDescription(ValidationUtils.optionalString(asString(item.get("description"))));
                e.setAssigneeId(assigneeId);
                e.setClaimedAt(assigneeId != null ? now : null);
                e.setDueDate(dueDate);
                e.setStatus("pending");
                e.setCreatedBy(createdBy);
                e.setCreatedAt(now);
                toSave.add(e);
                existingTitles.add(title.toLowerCase(Locale.ROOT));
                if (assigneeId != null && projectId != null) {
                    projectsService.ensureProjectMember(projectId, assigneeId);
                }
            }
        } else {
            List<TemplateDef> templates = new ArrayList<>();
            if (includeBiddingPhase) {
                templates.addAll(DEFAULT_BIDDING_TEMPLATE);
            }
            templates.addAll(DEFAULT_EXECUTION_TEMPLATE);
            String idPrefix = bidPackageId != null ? ("ptask-bid-" + bidPackageId) : ("ptask-" + projectId);
            int orderOffset = existing.size();
            for (TemplateDef def : templates) {
                if (skipDuplicates && existingTitles.contains(def.title().trim().toLowerCase(Locale.ROOT))) {
                    continue;
                }
                orderOffset++;
                toSave.add(instantiateTemplateTask(def, projectId, bidPackageId, orderOffset, createdBy, now, idPrefix));
                existingTitles.add(def.title().trim().toLowerCase(Locale.ROOT));
            }
        }

        if (!toSave.isEmpty()) {
            taskRepository.saveAll(toSave);
        }
    }

    @Transactional
    public ProjectTaskEntity create(String projectId, Map<String, Object> body) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        authService.assertProjectAccess(project);
        int existingSize = taskRepository.findAllForProjectOrBid(project.getId(), project.getSourceBidPackageId()).size();
        UserEntity actor = authService.getCurrentActor();
        return createTaskEntity(
                project.getId(),
                project.getSourceBidPackageId(),
                actor != null ? actor.getId() : project.getLeaderId(),
                existingSize,
                body,
                false
        );
    }

    @Transactional
    public ProjectTaskEntity createForBid(String bidPackageId, Map<String, Object> body) {
        BidPackageEntity pkg = getBidOrThrow(bidPackageId);
        authService.assertBidPackageAccess(pkg);
        int existingSize = taskRepository.findByBidPackageIdOrderBySortOrderAscCreatedAtAsc(pkg.getId()).size();
        UserEntity actor = authService.getCurrentActor();
        return createTaskEntity(
                pkg.getLinkedProjectId(),
                pkg.getId(),
                actor != null ? actor.getId() : pkg.getCreatedBy(),
                existingSize,
                body,
                true
        );
    }

    @Transactional
    public ProjectTaskEntity update(String projectId, String taskId, Map<String, Object> body) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        authService.assertProjectAccess(project);
        ProjectTaskEntity current = getProjectTaskOrThrow(project, taskId);
        return updateTaskEntity(current, project.getId(), body);
    }

    @Transactional
    public ProjectTaskEntity updateForBid(String bidPackageId, String taskId, Map<String, Object> body) {
        BidPackageEntity pkg = getBidOrThrow(bidPackageId);
        authService.assertBidPackageAccess(pkg);
        ProjectTaskEntity current = getBidTaskOrThrow(pkg.getId(), taskId);
        return updateTaskEntity(current, pkg.getLinkedProjectId(), body);
    }

    @Transactional
    public ProjectTaskEntity claim(String projectId, String taskId) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        authService.assertProjectAccess(project);
        ProjectTaskEntity current = getProjectTaskOrThrow(project, taskId);
        return claimTaskEntity(current, project.getId());
    }

    @Transactional
    public ProjectTaskEntity claimForBid(String bidPackageId, String taskId) {
        BidPackageEntity pkg = getBidOrThrow(bidPackageId);
        authService.assertBidPackageAccess(pkg);
        ProjectTaskEntity current = getBidTaskOrThrow(pkg.getId(), taskId);
        return claimTaskEntity(current, pkg.getLinkedProjectId());
    }

    @Transactional
    public Map<String, Object> delete(String projectId, String taskId) {
        UserEntity actor = authService.requireAuthenticated(null);
        ProjectEntity project = projectsService.getOrThrow(projectId);
        ProjectTaskEntity current = getProjectTaskOrThrow(project, taskId);
        if (!authService.isLeader(actor) && (current.getCreatedBy() == null || !current.getCreatedBy().equals(actor.getId()))) {
            throw new DomainException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "Chỉ Admin hoặc người tạo đầu việc mới có quyền xóa."
            );
        }
        taskRepository.delete(current);
        return Map.of("deletedTaskId", taskId, "projectId", project.getId());
    }

    @Transactional
    public Map<String, Object> deleteForBid(String bidPackageId, String taskId) {
        UserEntity actor = authService.requireAuthenticated(null);
        BidPackageEntity pkg = getBidOrThrow(bidPackageId);
        ProjectTaskEntity current = getBidTaskOrThrow(pkg.getId(), taskId);
        if (!authService.isLeader(actor) && (current.getCreatedBy() == null || !current.getCreatedBy().equals(actor.getId()))) {
            throw new DomainException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "Chỉ Admin hoặc người tạo đầu việc mới có quyền xóa."
            );
        }
        taskRepository.delete(current);
        return Map.of("deletedTaskId", taskId, "bidPackageId", pkg.getId());
    }

    public Map<String, Object> getWorkspaceTasks(String rawPhase, String rawStatus, String rawScope) {
        return getWorkspaceTasks(rawPhase, rawStatus, rawScope, null, null);
    }

    @Transactional
    public Map<String, Object> getWorkspaceTasks(
            String rawPhase,
            String rawStatus,
            String rawScope,
            String rawBidPackageId,
            String rawProjectId
    ) {
        UserEntity actor = authService.requireAuthenticated(null);
        List<ProjectEntity> accessibleProjects = authService.filterAccessibleProjects(null, projectRepository.findAll());
        List<BidPackageEntity> accessibleBids = authService.filterAccessibleBidPackages(bidPackageRepository.findAll());

        for (BidPackageEntity bid : accessibleBids) {
            syncStepTasksForBid(bid);
        }
        for (ProjectEntity proj : accessibleProjects) {
            syncStepTasksForProject(proj);
        }

        Map<String, ProjectEntity> projectMap = accessibleProjects.stream()
                .collect(Collectors.toMap(ProjectEntity::getId, p -> p, (a, b) -> a));
        Map<String, BidPackageEntity> bidMap = accessibleBids.stream()
                .collect(Collectors.toMap(BidPackageEntity::getId, b -> b, (a, b) -> a));
        Map<String, UserEntity> userMap = usersService.findAll().stream()
                .collect(Collectors.toMap(UserEntity::getId, u -> u, (a, b) -> a));

        String phaseFilter = rawPhase != null && !rawPhase.isBlank() ? rawPhase.trim().toUpperCase(Locale.ROOT) : "ALL";
        String statusFilter = rawStatus != null && !rawStatus.isBlank() ? rawStatus.trim().toLowerCase(Locale.ROOT) : "all";
        String scopeFilter = rawScope != null && !rawScope.isBlank() ? rawScope.trim().toLowerCase(Locale.ROOT) : "all";
        String bidIdFilter = rawBidPackageId != null && !rawBidPackageId.isBlank() ? rawBidPackageId.trim() : null;
        String projectIdFilter = rawProjectId != null && !rawProjectId.isBlank() ? rawProjectId.trim() : null;

        BidPackageEntity targetBid = bidIdFilter != null ? bidMap.get(bidIdFilter) : null;
        ProjectEntity targetProj = projectIdFilter != null ? projectMap.get(projectIdFilter) : null;

        List<ProjectTaskEntity> visibleTasks = taskRepository.findAll().stream()
                .filter(t -> (t.getProjectId() != null && projectMap.containsKey(t.getProjectId()))
                        || (t.getBidPackageId() != null && bidMap.containsKey(t.getBidPackageId())))
                .filter(t -> {
                    if (bidIdFilter != null) {
                        boolean byBid = bidIdFilter.equals(t.getBidPackageId());
                        boolean byLinkedProj = targetBid != null && targetBid.getLinkedProjectId() != null
                                && targetBid.getLinkedProjectId().equals(t.getProjectId());
                        if (!byBid && !byLinkedProj) return false;
                    }
                    if (projectIdFilter != null) {
                        boolean byProj = projectIdFilter.equals(t.getProjectId());
                        boolean bySourceBid = targetProj != null && targetProj.getSourceBidPackageId() != null
                                && targetProj.getSourceBidPackageId().equals(t.getBidPackageId());
                        if (!byProj && !bySourceBid) return false;
                    }
                    return true;
                })
                .sorted(Comparator
                        .comparingInt((ProjectTaskEntity t) -> PHASE_PRE_PROJECT.equals(t.getPhase()) ? 0 : 1)
                        .thenComparingInt(ProjectTaskEntity::getSortOrder)
                        .thenComparing(ProjectTaskEntity::getCreatedAt))
                .toList();

        int total = visibleTasks.size();
        int pending = 0;
        int inProgress = 0;
        int completed = 0;
        int unclaimed = 0;
        int mine = 0;

        List<Map<String, Object>> filteredDtos = new ArrayList<>();
        for (ProjectTaskEntity task : visibleTasks) {
            if ("pending".equals(task.getStatus())) pending++;
            else if ("in_progress".equals(task.getStatus())) inProgress++;
            else if ("completed".equals(task.getStatus())) completed++;
            List<String> taskAssignees = effectiveAssigneeIds(task);
            boolean isUnclaimed = taskAssignees.isEmpty();
            boolean isMine = taskAssignees.contains(actor.getId());
            if (isUnclaimed) unclaimed++;
            if (isMine) mine++;

            if (!"ALL".equalsIgnoreCase(phaseFilter) && !phaseFilter.equalsIgnoreCase(task.getPhase())) continue;
            if (!"all".equalsIgnoreCase(statusFilter) && !statusFilter.equalsIgnoreCase(task.getStatus())) continue;
            if ("mine".equals(scopeFilter) && !isMine) continue;
            if ("unclaimed".equals(scopeFilter) && !isUnclaimed) continue;

            filteredDtos.add(toWorkspaceTaskDto(task, projectMap, bidMap, userMap));
        }

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("total", total);
        summary.put("pending", pending);
        summary.put("inProgress", inProgress);
        summary.put("completed", completed);
        summary.put("unclaimed", unclaimed);
        summary.put("mine", mine);

        List<Map<String, Object>> scopeBids = accessibleBids.stream().map(b -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", b.getId());
            m.put("code", b.getCode());
            m.put("displayName", b.getDisplayName());
            m.put("overallStatus", b.getOverallStatus());
            m.put("linkedProjectId", b.getLinkedProjectId());
            m.put("recordType", b.getRecordType());
            m.put("enabledSteps", b.getEnabledSteps());
            return m;
        }).toList();

        List<Map<String, Object>> scopeProjects = accessibleProjects.stream().map(p -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.getId());
            m.put("code", p.getCode());
            m.put("name", p.getName());
            m.put("status", p.getStatus());
            m.put("sourceBidPackageId", p.getSourceBidPackageId());
            m.put("recordType", p.getRecordType());
            m.put("enabledSteps", p.getEnabledSteps());
            return m;
        }).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("tasks", filteredDtos);
        result.put("summary", summary);
        result.put("scopes", Map.of("bidPackages", scopeBids, "projects", scopeProjects));
        return result;
    }

    private ProjectTaskEntity createTaskEntity(
            String projectId,
            String bidPackageId,
            String createdBy,
            int existingCount,
            Map<String, Object> body,
            boolean defaultBiddingPhase
    ) {
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu đầu việc không hợp lệ.");
        }
        String title = ValidationUtils.requireNonEmpty(asString(body.get("title")), "Tên đầu việc");
        String defaultStep = defaultBiddingPhase ? "DT_B1" : "CHUNG";
        String stepCode = normalizeStepCode(body.get("stepCode") != null ? asString(body.get("stepCode")) : defaultStep);
        String phase = resolvePhase(stepCode, asString(body.get("phase")));
        String status = normalizeStatus(asString(body.get("status")));
        List<String> assigneeIds = resolveAssigneeIdsFromBody(body);
        String assigneeId = assigneeIds.isEmpty() ? null : assigneeIds.get(0);
        String secondaryAssigneeId = assigneeIds.size() > 1 ? assigneeIds.get(1) : null;
        String dueDate = ValidationUtils.optionalIsoOrDate(asString(body.get("dueDate")), "Hạn hoàn thành");
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();

        ProjectTaskEntity entity = new ProjectTaskEntity();
        entity.setId(body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "ptask-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setProjectId(projectId);
        entity.setBidPackageId(bidPackageId);
        entity.setPhase(phase);
        entity.setStepCode(stepCode);
        int nextOrder = body.get("sortOrder") instanceof Number num ? num.intValue() : existingCount + 1;
        entity.setSortOrder(nextOrder);
        entity.setTitle(title);
        entity.setDescription(ValidationUtils.optionalString(asString(body.get("description"))));
        entity.setAssigneeId(assigneeId);
        entity.setSecondaryAssigneeId(secondaryAssigneeId);
        entity.setAssigneeIds(assigneeIds);
        entity.setClaimedAt(assigneeId != null ? now : null);
        entity.setDueDate(dueDate);
        entity.setStatus(status);
        entity.setCompletedAt("completed".equals(status) ? now : null);
        entity.setResultNote(ValidationUtils.optionalString(asString(body.get("resultNote"))));
        if (body.get("attachments") instanceof List<?> rawList) {
            entity.setAttachments(castMapList(rawList));
        }
        entity.setCreatedBy(createdBy);
        entity.setCreatedAt(now);

        ProjectTaskEntity saved = taskRepository.save(entity);
        if (projectId != null) {
            for (String uid : assigneeIds) {
                projectsService.ensureProjectMember(projectId, uid);
            }
        }
        notifyTelegram(saved, authService.getCurrentActor(), "ĐẦU VIỆC DỰ ÁN MỚI");
        notifyAssignedStaff(saved, authService.getCurrentActor());
        return saved;
    }

    private ProjectTaskEntity updateTaskEntity(ProjectTaskEntity current, String linkedProjectId, Map<String, Object> body) {
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu cập nhật đầu việc không hợp lệ.");
        }
        UserEntity actor = authService.getCurrentActor();
        List<String> currentAssignees = effectiveAssigneeIds(current);
        boolean isAnyOwner = actor != null && currentAssignees.contains(actor.getId());
        if (!isAnyOwner) {
            authService.assertTaskOwnerOrLeader(current.getAssigneeId());
        }
        boolean isLeader = actor == null || authService.isLeader(actor);
        List<String> previousAssigneeIds = effectiveAssigneeIds(current);
        String previousStatus = current.getStatus();
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();

        if (isLeader) {
            if (body.containsKey("stepCode")) {
                String nextStep = normalizeStepCode(asString(body.get("stepCode")));
                current.setStepCode(nextStep);
                if (!body.containsKey("phase")) {
                    current.setPhase(resolvePhase(nextStep, null));
                }
            }
            if (body.containsKey("phase")) {
                current.setPhase(resolvePhase(current.getStepCode(), asString(body.get("phase"))));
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
            if (body.containsKey("assigneeIds")) {
                List<String> nextIds = resolveAssigneeIdsList(body.get("assigneeIds"));
                String nextFirst = nextIds.isEmpty() ? null : nextIds.get(0);
                if (nextFirst == null) {
                    current.setClaimedAt(null);
                } else if (!nextFirst.equals(current.getAssigneeId())) {
                    current.setClaimedAt(now);
                }
                current.setAssigneeIds(nextIds);
                current.setAssigneeId(nextFirst);
                current.setSecondaryAssigneeId(nextIds.size() > 1 ? nextIds.get(1) : null);
                if (linkedProjectId != null) {
                    for (String uid : nextIds) {
                        projectsService.ensureProjectMember(linkedProjectId, uid);
                    }
                }
            } else {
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
                        if (linkedProjectId != null) {
                            projectsService.ensureProjectMember(linkedProjectId, nextAssignee);
                        }
                    }
                }
                if (body.containsKey("secondaryAssigneeId")) {
                    String nextSecondary = resolveOptionalAssignee(asString(body.get("secondaryAssigneeId")));
                    if (nextSecondary != null && nextSecondary.equals(current.getAssigneeId())) {
                        nextSecondary = null;
                    }
                    current.setSecondaryAssigneeId(nextSecondary);
                    if (nextSecondary != null && linkedProjectId != null) {
                        projectsService.ensureProjectMember(linkedProjectId, nextSecondary);
                    }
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
        } else if (body.containsKey("assigneeId")) {
            String nextAssignee = resolveOptionalAssignee(asString(body.get("assigneeId")));
            if (nextAssignee == null) {
                current.setAssigneeId(null);
                current.setClaimedAt(null);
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
        ProjectTaskEntity saved = taskRepository.save(current);
        List<String> newAssigneeIds = effectiveAssigneeIds(saved).stream()
                .filter(id -> !previousAssigneeIds.contains(id))
                .toList();
        if (!newAssigneeIds.isEmpty()) {
            notifyTelegram(saved, actor, "GIAO / CHUYỂN ĐẦU VIỆC DỰ ÁN");
            notifyAssignedStaffList(saved, actor, newAssigneeIds);
        }
        if (saved.getStatus() != null && !saved.getStatus().equals(previousStatus)) {
            notifyStatusToLeaders(saved, actor);
        }
        return saved;
    }

    private ProjectTaskEntity claimTaskEntity(ProjectTaskEntity current, String linkedProjectId) {
        UserEntity actor = authService.requireAuthenticated(null);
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
        if (linkedProjectId != null) {
            projectsService.ensureProjectMember(linkedProjectId, actor.getId());
        }
        notifyTelegram(saved, actor, "NHÂN SỰ ĐÃ NHẬN ĐẦU VIỆC DỰ ÁN");
        return saved;
    }

    private void notifyTelegram(ProjectTaskEntity task, UserEntity actor, String actionLabel) {
        TelegramBotService bot = telegramBotServiceProvider != null ? telegramBotServiceProvider.getIfAvailable() : null;
        if (bot != null) {
            bot.notifyProjectTaskCreatedOrAssigned(task, actor, actionLabel);
        }
    }

    private void notifyAssignedStaff(ProjectTaskEntity task, UserEntity actor) {
        notifyAssignedStaffList(task, actor, effectiveAssigneeIds(task));
    }

    private void notifyAssignedStaffList(ProjectTaskEntity task, UserEntity actor, List<String> targetAssigneeIds) {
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
                    "Bạn được giao đầu việc dự án mới",
                    "[" + task.getStepCode() + "] \"" + task.getTitle() + "\"" + due + " — giao bởi " + actorName,
                    "project_task",
                    task.getId(),
                    task.getProjectId()
            );
        }
    }

    private void notifyStatusToLeaders(ProjectTaskEntity task, UserEntity actor) {
        NotificationsService notif = notificationsServiceProvider != null ? notificationsServiceProvider.getIfAvailable() : null;
        if (notif == null) {
            return;
        }
        String actorName = actor != null ? actor.getFullName() : "Nhân sự";
        if ("completed".equals(task.getStatus())) {
            notif.notifyLeadersTaskStatus(
                    "TASK_COMPLETED",
                    "Nhân sự đã hoàn thành đầu việc dự án",
                    "[" + task.getStepCode() + "] \"" + task.getTitle() + "\" — thực hiện bởi " + actorName,
                    "project_task",
                    task.getId(),
                    task.getProjectId()
            );
        }
    }

    private Map<String, Object> toWorkspaceTaskDto(
            ProjectTaskEntity task,
            Map<String, ProjectEntity> projectMap,
            Map<String, BidPackageEntity> bidMap,
            Map<String, UserEntity> userMap
    ) {
        List<String> assigneeIds = effectiveAssigneeIds(task);
        List<String> assigneeNames = new ArrayList<>();
        for (String uid : assigneeIds) {
            UserEntity u = userMap.get(uid);
            if (u != null) assigneeNames.add(u.getFullName());
        }
        ProjectEntity project = task.getProjectId() != null ? projectMap.get(task.getProjectId()) : null;
        BidPackageEntity bid = task.getBidPackageId() != null ? bidMap.get(task.getBidPackageId()) : null;
        UserEntity assignee = task.getAssigneeId() != null ? userMap.get(task.getAssigneeId()) : null;
        UserEntity secondaryAssignee = task.getSecondaryAssigneeId() != null ? userMap.get(task.getSecondaryAssigneeId()) : null;

        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", task.getId());
        dto.put("projectId", task.getProjectId());
        dto.put("projectCode", project != null ? project.getCode() : null);
        dto.put("projectName", project != null ? project.getName() : null);
        dto.put("bidPackageId", task.getBidPackageId());
        dto.put("bidCode", bid != null ? bid.getCode() : null);
        dto.put("bidDisplayName", bid != null ? bid.getDisplayName() : null);
        dto.put("phase", task.getPhase());
        dto.put("stepCode", task.getStepCode());
        dto.put("sortOrder", task.getSortOrder());
        dto.put("title", task.getTitle());
        dto.put("description", task.getDescription());
        dto.put("assigneeId", task.getAssigneeId());
        dto.put("assigneeName", assignee != null ? assignee.getFullName() : null);
        dto.put("secondaryAssigneeId", task.getSecondaryAssigneeId());
        dto.put("secondaryAssigneeName", secondaryAssignee != null ? secondaryAssignee.getFullName() : null);
        dto.put("assigneeIds", assigneeIds);
        dto.put("assigneeNames", assigneeNames);
        dto.put("claimedAt", task.getClaimedAt());
        dto.put("dueDate", task.getDueDate());
        dto.put("completedAt", task.getCompletedAt());
        dto.put("status", task.getStatus());
        dto.put("resultNote", task.getResultNote());
        dto.put("attachments", task.getAttachments());
        dto.put("createdBy", task.getCreatedBy());
        dto.put("createdAt", task.getCreatedAt());
        return dto;
    }

    private BidPackageEntity getBidOrThrow(String bidPackageId) {
        String id = ValidationUtils.requireNonEmpty(bidPackageId, "Mã gói thầu");
        return bidPackageRepository.findById(id)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy gói thầu \"" + id + "\"."
                ));
    }

    private ProjectTaskEntity getProjectTaskOrThrow(ProjectEntity project, String taskId) {
        String cleanId = ValidationUtils.requireNonEmpty(taskId, "Mã đầu việc");
        return taskRepository.findByProjectIdAndId(project.getId(), cleanId)
                .or(() -> project.getSourceBidPackageId() != null
                        ? taskRepository.findByBidPackageIdAndId(project.getSourceBidPackageId(), cleanId)
                        : java.util.Optional.empty())
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy đầu việc \"" + cleanId + "\"."
                ));
    }

    private ProjectTaskEntity getBidTaskOrThrow(String bidPackageId, String taskId) {
        String cleanId = ValidationUtils.requireNonEmpty(taskId, "Mã đầu việc");
        return taskRepository.findByBidPackageIdAndId(bidPackageId, cleanId)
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

    private String resolvePhase(String stepCode, String rawPhase) {
        if (rawPhase != null && !rawPhase.isBlank()) {
            String normalized = rawPhase.trim().toUpperCase(Locale.ROOT);
            if (!VALID_PHASES.contains(normalized)) {
                throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Giai đoạn \"" + normalized + "\" không hợp lệ.");
            }
            return normalized;
        }
        return (stepCode != null && stepCode.toUpperCase(Locale.ROOT).startsWith("DT_"))
                ? PHASE_PRE_PROJECT
                : PHASE_EXECUTION;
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

    private List<String> effectiveAssigneeIds(ProjectTaskEntity t) {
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

package com.yb04.backend.module.bidding;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.BidPackageEntity;
import com.yb04.backend.entity.UserEntity;
import org.springframework.http.HttpStatus;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.ProjectTaskEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.projects.ProjectsService;
import com.yb04.backend.module.tasks.ProjectTasksService;
import com.yb04.backend.module.users.UsersService;
import com.yb04.backend.repository.BidPackageRepository;
import com.yb04.backend.repository.ProjectTaskRepository;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BiddingService {
    private static final Set<String> STEP1_EXT = Set.of(".doc", ".docx", ".pdf", ".xlsx");
    private static final Set<String> STEP2_EXT = Set.of(".xlsx", ".xls", ".pdf", ".doc", ".docx");
    private static final Set<String> STEP3_EXT = Set.of(".pdf", ".doc", ".docx", ".xlsx", ".xls", ".png", ".jpg", ".jpeg", ".zip");
    private static final Set<String> STEP4_EXT = Set.of(".pdf", ".doc", ".docx");

    private static final List<String[]> DEFAULT_STEP3_DOCS = List.of(
            new String[]{"PHAP_LY", "Hồ sơ pháp lý"},
            new String[]{"PHAN_BO_CHI_PHI", "File phân bổ chi phí"},
            new String[]{"BAO_LANH_NGAN_HANG", "Bảo lãnh ngân hàng"},
            new String[]{"HO_SO_NANG_LUC", "Hồ sơ năng lực"},
            new String[]{"HO_SO_KY_THUAT", "Hồ sơ kỹ thuật"},
            new String[]{"HO_SO_CAM_KET", "Hồ sơ cam kết"}
    );

    private final BidPackageRepository bidRepository;
    private final UsersService usersService;
    private final ProjectsService projectsService;
    private final BiddingSlaEvaluator slaEvaluator;
    private final AuthService authService;
    private final ProjectTaskRepository projectTaskRepository;
    private final org.springframework.beans.factory.ObjectProvider<ProjectTasksService> projectTasksServiceProvider;

    public BiddingService(
            BidPackageRepository bidRepository,
            UsersService usersService,
            ProjectsService projectsService,
            BiddingSlaEvaluator slaEvaluator,
            AuthService authService,
            ProjectTaskRepository projectTaskRepository,
            org.springframework.beans.factory.ObjectProvider<ProjectTasksService> projectTasksServiceProvider
    ) {
        this.bidRepository = bidRepository;
        this.usersService = usersService;
        this.projectsService = projectsService;
        this.slaEvaluator = slaEvaluator;
        this.authService = authService;
        this.projectTaskRepository = projectTaskRepository;
        this.projectTasksServiceProvider = projectTasksServiceProvider;
    }

    private BidPackageEntity saveAndSyncTasks(BidPackageEntity pkg) {
        BidPackageEntity saved = bidRepository.save(pkg);
        ProjectTasksService tasksService = projectTasksServiceProvider != null ? projectTasksServiceProvider.getIfAvailable() : null;
        if (tasksService != null) {
            tasksService.syncStepTasksForBid(saved);
        }
        return saved;
    }

    public List<BidPackageEntity> findAll(String folderPeriod, String overallStatus, String query) {
        String pFilter = ValidationUtils.optionalString(folderPeriod);
        String sFilter = ValidationUtils.optionalString(overallStatus);
        String qFilter = ValidationUtils.optionalString(query).toLowerCase(Locale.ROOT);

        List<BidPackageEntity> scoped = authService.filterAccessibleBidPackages(bidRepository.findAll());
        return scoped.stream()
                .filter(pkg -> pFilter.isEmpty() || pFilter.equals(pkg.getFolderPeriod()))
                .filter(pkg -> sFilter.isEmpty() || sFilter.equals(pkg.getOverallStatus()))
                .filter(pkg -> qFilter.isEmpty()
                        || (pkg.getCode() + " " + pkg.getDisplayName() + " " + pkg.getBaseName())
                                .toLowerCase(Locale.ROOT).contains(qFilter))
                .toList();
    }

    public BidPackageEntity getOrThrow(String id) {
        String targetId = ValidationUtils.requireNonEmpty(id, "ID gói thầu");
        return bidRepository.findById(targetId)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy gói thầu \"" + targetId + "\"."
                ));
    }

    @Transactional
    public BidPackageEntity create(Map<String, Object> body) {
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu gói thầu không hợp lệ.");
        }
        String code = ValidationUtils.requireNonEmpty(asString(body.get("code")), "Mã gói thầu").toUpperCase(Locale.ROOT);
        String baseName = ValidationUtils.requireNonEmpty(asString(body.get("baseName")), "Tên gói thầu");
        if (bidRepository.existsByCodeIgnoreCase(code)) {
            throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Mã gói thầu \"" + code + "\" đã tồn tại.");
        }

        String createdBy = body.get("createdBy") != null && !asString(body.get("createdBy")).isBlank()
                ? usersService.assertActiveUser(asString(body.get("createdBy")), "Người tạo gói thầu").getId()
                : (authService.getCurrentActor() != null
                        ? authService.getCurrentActor().getId()
                        : usersService.assertActiveUser(asString(body.get("createdBy")), "Người tạo gói thầu").getId());
        String createdAt = body.get("createdAt") != null && !asString(body.get("createdAt")).isBlank()
                ? asString(body.get("createdAt")).trim()
                : OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        Instant createdInstant = ValidationUtils.parseIsoOrDate(createdAt, "Thời điểm tạo gói thầu");
        OffsetDateTime vnTime = createdInstant.atOffset(ValidationUtils.VN_ZONE_OFFSET);
        String folderPeriod = String.format("%02d/%04d", vnTime.getMonthValue(), vnTime.getYear());
        String cleanBase = stripTrailingPeriod(baseName, folderPeriod);
        String displayName = cleanBase + " – " + folderPeriod;

        String id = body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "bid-" + UUID.randomUUID().toString().substring(0, 8);

        String step1Assignee = body.get("step1AssigneeId") != null && !asString(body.get("step1AssigneeId")).isBlank()
                ? usersService.assertActiveUser(asString(body.get("step1AssigneeId")), "Người báo giá").getId()
                : createdBy;

        BidPackageEntity entity = new BidPackageEntity();
        entity.setId(id);
        entity.setCode(code);
        entity.setBaseName(cleanBase);
        entity.setFolderPeriod(folderPeriod);
        entity.setDisplayName(displayName);
        entity.setCreatedAt(createdAt);
        entity.setCreatedBy(createdBy);
        entity.setOverallStatus("step1_quoting");
        String recordType = "contract".equalsIgnoreCase(asString(body.get("recordType"))) ? "contract" : "project";
        entity.setRecordType(recordType);
        List<String> enabledSteps = body.get("enabledSteps") instanceof List<?> rawSteps
                ? normalizeEnabledSteps(rawSteps, recordType)
                : ("contract".equals(recordType)
                        ? new ArrayList<>(List.of("DT_B1", "DT_B2", "DT_B4", "B1", "B2", "B3", "B4"))
                        : null);
        entity.setEnabledSteps(enabledSteps);
        if ("contract".equals(recordType) && enabledSteps != null) {
            if (enabledSteps.contains("DT_B1")) {
                entity.setOverallStatus("step1_quoting");
            } else if (enabledSteps.contains("DT_B2")) {
                entity.setOverallStatus("step2_estimating");
            } else if (enabledSteps.contains("DT_B4")) {
                entity.setOverallStatus("step4_contracting");
            } else {
                entity.setOverallStatus("won_contract_signed");
            }
        }
        entity.setLinkedProjectId(null);

        Map<String, Object> step1 = new LinkedHashMap<>();
        step1.put("assigneeId", step1Assignee);
        step1.put("startDate", null);
        step1.put("dueDate", null);
        step1.put("executedAt", null);
        step1.put("files", new ArrayList<>());
        step1.put("sendStatus", "chua_gui");
        step1.put("result", "pending");
        step1.put("resultNote", "");
        entity.setStep1(step1);

        Map<String, Object> step2 = new LinkedHashMap<>();
        step2.put("assigneeId", null);
        step2.put("startDate", null);
        step2.put("dueDate", null);
        step2.put("completedAt", null);
        step2.put("estimatedAmount", 0);
        step2.put("files", new ArrayList<>());
        step2.put("status", "not_started");
        step2.put("note", "");
        entity.setStep2(step2);

        Map<String, Object> step3 = new LinkedHashMap<>();
        step3.put("assigneeId", null);
        step3.put("biddingStartAt", null);
        step3.put("biddingDurationDays", null);
        step3.put("submissionDeadline", null);
        step3.put("requiredDocuments", buildDefaultStep3Documents(id));
        step3.put("stepStatus", "not_started");
        step3.put("firstCompleteAt", null);
        step3.put("submittedAt", null);
        step3.put("slaRating", "CHUA_HOAN_THANH");
        step3.put("result", "pending");
        step3.put("resultNote", "");
        entity.setStep3(step3);

        Map<String, Object> step4 = new LinkedHashMap<>();
        step4.put("signerId", null);
        step4.put("counterpartyName", "");
        step4.put("expectedSignDate", null);
        step4.put("signedAt", null);
        step4.put("contractValue", 0);
        step4.put("files", new ArrayList<>());
        step4.put("signStatus", "cho_ky");
        step4.put("note", "");
        entity.setStep4(step4);

        BidPackageEntity saved = bidRepository.save(entity);
        if (!projectTaskRepository.existsByBidPackageId(saved.getId())) {
            List<ProjectTaskEntity> initialTasks = ProjectTasksService.buildInitialBidTasks(
                    saved.getId(),
                    createdBy,
                    body.get("initialTasks"),
                    !Boolean.FALSE.equals(body.get("autoApplyTaskTemplate")),
                    rawId -> usersService.assertActiveUser(rawId, "Người phụ trách").getId()
            );
            if (!initialTasks.isEmpty()) {
                projectTaskRepository.saveAll(initialTasks);
            }
        }
        return saved;
    }

    @Transactional
    public BidPackageEntity update(String id, Map<String, Object> body) {
        authService.assertLeader();
        BidPackageEntity pkg = getOrThrow(id);
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu cập nhật gói thầu không hợp lệ.");
        }
        if (body.containsKey("code")) {
            String nextCode = ValidationUtils.requireNonEmpty(asString(body.get("code")), "Mã gói thầu").toUpperCase(Locale.ROOT);
            if (bidRepository.existsByCodeIgnoreCaseAndIdNot(nextCode, pkg.getId())) {
                throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Mã gói thầu \"" + nextCode + "\" đã tồn tại.");
            }
            pkg.setCode(nextCode);
        }
        if (body.containsKey("baseName")) {
            String nextBase = stripTrailingPeriod(
                    ValidationUtils.requireNonEmpty(asString(body.get("baseName")), "Tên gói thầu"),
                    pkg.getFolderPeriod()
            );
            pkg.setBaseName(nextBase);
            pkg.setDisplayName(nextBase + " – " + pkg.getFolderPeriod());
        }
        if (body.containsKey("recordType")) {
            String nextType = "contract".equalsIgnoreCase(asString(body.get("recordType"))) ? "contract" : "project";
            pkg.setRecordType(nextType);
        }
        if (body.containsKey("enabledSteps") && body.get("enabledSteps") instanceof List<?> rawSteps) {
            List<String> normalized = normalizeEnabledSteps(rawSteps, pkg.getRecordType());
            pkg.setEnabledSteps(normalized);
            if (pkg.getLinkedProjectId() != null && !pkg.getLinkedProjectId().isBlank()) {
                projectsService.update(pkg.getLinkedProjectId(), Map.of("recordType", pkg.getRecordType(), "enabledSteps", normalized));
            }
        }
        return bidRepository.save(pkg);
    }

    @Transactional
    public BidPackageEntity addStep1File(String id, Map<String, Object> fileInput) {
        BidPackageEntity pkg = getOrThrow(id);
        Map<String, Object> step1 = new LinkedHashMap<>(pkg.getStep1());
        authService.assertTaskOwnerOrLeader(asString(step1.get("assigneeId")));
        List<Map<String, Object>> files = copyList(step1.get("files"));
        files.add(buildAttachment(fileInput, STEP1_EXT, "STEP1", files));
        step1.put("files", files);
        pkg.setStep1(step1);
        return bidRepository.save(pkg);
    }

    @Transactional
    public BidPackageEntity updateStep1(String id, Map<String, Object> body) {
        BidPackageEntity pkg = getOrThrow(id);
        Map<String, Object> step1 = new LinkedHashMap<>(pkg.getStep1());
        authService.assertTaskOwnerOrLeader(asString(step1.get("assigneeId")));

        if (body.containsKey("assigneeId") && body.get("assigneeId") != null) {
            String nextAssignee = usersService.assertActiveUser(asString(body.get("assigneeId")), "Người báo giá").getId();
            if (!nextAssignee.equals(asString(step1.get("assigneeId")))) {
                authService.assertLeader();
            }
            step1.put("assigneeId", nextAssignee);
        }
        if (body.containsKey("secondaryAssigneeId")) {
            String rawSec = asString(body.get("secondaryAssigneeId"));
            String nextSec = rawSec == null || rawSec.isBlank() ? null : usersService.assertActiveUser(rawSec, "Người báo giá phụ").getId();
            if (nextSec != null && nextSec.equals(asString(step1.get("assigneeId")))) nextSec = null;
            step1.put("secondaryAssigneeId", nextSec);
        }
        if (body.containsKey("startDate")) {
            step1.put("startDate", ValidationUtils.optionalIsoOrDate(asString(body.get("startDate")), "Ngày bắt đầu B1"));
        }
        if (body.containsKey("dueDate")) {
            step1.put("dueDate", ValidationUtils.optionalIsoOrDate(asString(body.get("dueDate")), "Hạn hoàn thành B1"));
        }
        ValidationUtils.validateDateRange(asString(step1.get("startDate")), asString(step1.get("dueDate")), "Ngày bắt đầu B1", "Hạn hoàn thành B1");
        if (body.containsKey("executedAt")) {
            step1.put("executedAt", ValidationUtils.optionalIsoOrDate(asString(body.get("executedAt")), "Thời gian thực hiện B1"));
        }
        if (body.containsKey("sendStatus")) {
            String sendStatus = ValidationUtils.requireEnum(asString(body.get("sendStatus")), Set.of("chua_gui", "da_gui"), "Trạng thái gửi báo giá");
            step1.put("sendStatus", sendStatus);
        }
        if (body.containsKey("result")) {
            String result = ValidationUtils.requireEnum(asString(body.get("result")), Set.of("pending", "thanh_cong", "bi_tu_choi"), "Kết quả Bước 1");
            if ("thanh_cong".equals(result) && !"da_gui".equals(step1.get("sendStatus"))) {
                throw DomainException.conflict(ErrorCode.INVALID_STATE_TRANSITION, "Báo giá phải ở trạng thái Đã gửi trước khi chốt Thành công.");
            }
            step1.put("result", result);
            if ("thanh_cong".equals(result)) {
                pkg.setOverallStatus(nextG1OverallStatusAfter(pkg, 1));
            } else if ("bi_tu_choi".equals(result)) {
                pkg.setOverallStatus("step1_rejected");
            }
        }
        if (body.containsKey("resultNote")) {
            step1.put("resultNote", ValidationUtils.optionalString(asString(body.get("resultNote"))));
        }
        pkg.setStep1(step1);
        return saveAndSyncTasks(pkg);
    }

    @Transactional
    public BidPackageEntity addStep2File(String id, Map<String, Object> fileInput) {
        BidPackageEntity pkg = getOrThrow(id);
        assertStep1Approved(pkg);
        Map<String, Object> step2 = new LinkedHashMap<>(pkg.getStep2());
        authService.assertTaskOwnerOrLeader(asString(step2.get("assigneeId")));
        List<Map<String, Object>> files = copyList(step2.get("files"));
        files.add(buildAttachment(fileInput, STEP2_EXT, "STEP2", files));
        step2.put("files", files);
        pkg.setStep2(step2);
        return bidRepository.save(pkg);
    }

    @Transactional
    public BidPackageEntity updateStep2(String id, Map<String, Object> body) {
        BidPackageEntity pkg = getOrThrow(id);
        assertStep1Approved(pkg);
        Map<String, Object> step2 = new LinkedHashMap<>(pkg.getStep2());
        authService.assertTaskOwnerOrLeader(asString(step2.get("assigneeId")));

        if (body.containsKey("assigneeId") && body.get("assigneeId") != null) {
            String nextAssignee = usersService.assertActiveUser(asString(body.get("assigneeId")), "Người lập dự toán").getId();
            if (!nextAssignee.equals(asString(step2.get("assigneeId")))) {
                authService.assertLeader();
            }
            step2.put("assigneeId", nextAssignee);
        }
        if (body.containsKey("secondaryAssigneeId")) {
            String rawSec = asString(body.get("secondaryAssigneeId"));
            String nextSec = rawSec == null || rawSec.isBlank() ? null : usersService.assertActiveUser(rawSec, "Người lập dự toán phụ").getId();
            if (nextSec != null && nextSec.equals(asString(step2.get("assigneeId")))) nextSec = null;
            step2.put("secondaryAssigneeId", nextSec);
        }
        if (body.containsKey("startDate")) {
            step2.put("startDate", ValidationUtils.optionalIsoOrDate(asString(body.get("startDate")), "Ngày bắt đầu B2"));
        }
        if (body.containsKey("dueDate")) {
            step2.put("dueDate", ValidationUtils.optionalIsoOrDate(asString(body.get("dueDate")), "Hạn hoàn thành B2"));
        }
        ValidationUtils.validateDateRange(asString(step2.get("startDate")), asString(step2.get("dueDate")), "Ngày bắt đầu B2", "Hạn hoàn thành B2");
        if (body.containsKey("estimatedAmount")) {
            step2.put("estimatedAmount", ValidationUtils.requireNonNegative(asDouble(body.get("estimatedAmount")), "Giá trị dự toán"));
        }
        if (body.containsKey("note")) {
            step2.put("note", ValidationUtils.optionalString(asString(body.get("note"))));
        }
        if (body.containsKey("status")) {
            String status = ValidationUtils.requireEnum(asString(body.get("status")), Set.of("not_started", "in_progress", "completed"), "Trạng thái Bước 2");
            if ("completed".equals(status)) {
                step2.put("completedAt", OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString());
                pkg.setOverallStatus(nextG1OverallStatusAfter(pkg, 2));
            }
            step2.put("status", status);
        }
        pkg.setStep2(step2);
        return saveAndSyncTasks(pkg);
    }

    @Transactional
    public BidPackageEntity updateStep3(String id, Map<String, Object> body) {
        authService.assertLeader();
        BidPackageEntity pkg = getOrThrow(id);
        assertStep2Completed(pkg);
        Map<String, Object> step3 = new LinkedHashMap<>(pkg.getStep3());

        // Finalize Step 3 result (duyet / bi_tu_choi)
        if (body.containsKey("result") && body.get("result") != null && !"pending".equals(body.get("result"))) {
            String result = ValidationUtils.requireEnum(asString(body.get("result")), Set.of("pending", "duyet", "bi_tu_choi"), "Kết quả Bước 3");
            if ("duyet".equals(result)) {
                step3.put("stepStatus", "completed");
                pkg.setOverallStatus("step4_contracting");
            } else if ("bi_tu_choi".equals(result)) {
                step3.put("stepStatus", "completed");
                pkg.setOverallStatus("step3_rejected");
            }
            step3.put("result", result);
            if (body.containsKey("resultNote")) {
                step3.put("resultNote", ValidationUtils.optionalString(asString(body.get("resultNote"))));
            }
            pkg.setStep3(step3);
            return saveAndSyncTasks(pkg);
        }

        if (body.containsKey("assigneeId") && body.get("assigneeId") != null) {
            step3.put("assigneeId", usersService.assertActiveUser(asString(body.get("assigneeId")), "Người phụ trách Bước 3").getId());
        }
        if (body.containsKey("biddingStartAt")) {
            step3.put("biddingStartAt", ValidationUtils.optionalIsoOrDate(asString(body.get("biddingStartAt")), "Thời điểm bắt đầu đấu thầu"));
        }
        if (body.containsKey("biddingDurationDays") && body.get("biddingDurationDays") != null && !asString(body.get("biddingDurationDays")).isBlank()) {
            Integer days = asInt(body.get("biddingDurationDays"));
            if (days != null && days >= 1) {
                step3.put("biddingDurationDays", days);
            }
        }
        if (body.containsKey("submissionDeadline")) {
            String newDeadline = ValidationUtils.optionalIsoOrDate(asString(body.get("submissionDeadline")), "Hạn nộp thầu");
            step3.put("submissionDeadline", newDeadline);
        }

        // Auto-compute submissionDeadline if only biddingDurationDays provided, OR auto-compute biddingDurationDays from start->deadline
        String deadlineIso = asString(step3.get("submissionDeadline"));
        String startIso = asString(step3.get("biddingStartAt"));
        Integer durationDays = asInt(step3.get("biddingDurationDays"));
        if ((deadlineIso == null || deadlineIso.isBlank()) && startIso != null && !startIso.isBlank() && durationDays != null && durationDays >= 1) {
            Instant startInst = ValidationUtils.parseIsoOrDate(startIso, "Thời điểm bắt đầu đấu thầu");
            OffsetDateTime vnTarget = startInst.atOffset(ValidationUtils.VN_ZONE_OFFSET).plusDays(durationDays);
            deadlineIso = String.format("%04d-%02d-%02dT17:00:00+07:00",
                    vnTarget.getYear(), vnTarget.getMonthValue(), vnTarget.getDayOfMonth());
            step3.put("submissionDeadline", deadlineIso);
        } else if (deadlineIso != null && !deadlineIso.isBlank() && startIso != null && !startIso.isBlank()) {
            Instant startInst = ValidationUtils.parseIsoOrDate(startIso, "Thời điểm bắt đầu đấu thầu");
            Instant endInst = ValidationUtils.parseIsoOrDate(deadlineIso, "Hạn nộp thầu");
            if (!endInst.isAfter(startInst)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Ngày kết thúc dự thầu phải sau ngày bắt đầu.");
            }
            long computedDays = Math.max(1L, ChronoUnit.DAYS.between(startInst, endInst));
            step3.put("biddingDurationDays", (int) computedDays);
        }

        // Compute default targetDueAt (< submissionDeadline) for docs without targetDueAt, and validate existing targetDueAt
        if (deadlineIso != null && !deadlineIso.isBlank()) {
            Instant deadline = ValidationUtils.parseIsoOrDate(deadlineIso, "Hạn nộp thầu");
            Instant defaultDue = deadline.minus(48, ChronoUnit.HOURS);
            if (startIso != null && !startIso.isBlank()) {
                Instant start = ValidationUtils.parseIsoOrDate(startIso, "Thời điểm bắt đầu đấu thầu");
                if (!defaultDue.isAfter(start)) {
                    defaultDue = start.plusMillis((deadline.toEpochMilli() - start.toEpochMilli()) / 2);
                }
            }
            List<Map<String, Object>> docs = copyList(step3.get("requiredDocuments"));
            for (Map<String, Object> doc : docs) {
                String currentDue = asString(doc.get("targetDueAt"));
                if (currentDue == null || currentDue.isBlank()) {
                    doc.put("targetDueAt", defaultDue.atOffset(ValidationUtils.VN_ZONE_OFFSET).toString());
                } else {
                    Instant existingDue = ValidationUtils.parseIsoOrDate(currentDue, "Hạn nội bộ hồ sơ");
                    if (!existingDue.isBefore(deadline)) {
                        throw DomainException.badRequest(
                                ErrorCode.INVALID_DOC_DEADLINE,
                                "Hạn nội bộ của \"" + doc.get("name") + "\" phải nhỏ hơn hạn nộp thầu của nhà thầu."
                        );
                    }
                }
            }
            step3.put("requiredDocuments", docs);
        }

        if ("not_started".equals(step3.get("stepStatus"))) {
            step3.put("stepStatus", "in_progress");
        }
        pkg.setStep3(step3);
        return saveAndSyncTasks(pkg);
    }

    @Transactional
    public BidPackageEntity finalizeStep3(String id, Map<String, Object> body) {
        authService.assertLeader();
        Map<String, Object> payload = new LinkedHashMap<>();
        if (body != null) {
            payload.putAll(body);
        }
        if (!payload.containsKey("result")) {
            payload.put("result", "duyet");
        }
        return updateStep3(id, payload);
    }

    @Transactional
    public BidPackageEntity addStep3Document(String id, Map<String, Object> body) {
        BidPackageEntity pkg = getOrThrow(id);
        authService.assertBidPackageAccess(pkg);
        assertStep2Completed(pkg);
        Map<String, Object> step3 = new LinkedHashMap<>(pkg.getStep3());
        List<Map<String, Object>> docs = copyList(step3.get("requiredDocuments"));

        String name = ValidationUtils.requireNonEmpty(asString(body.get("name")), "Tên hồ sơ bổ sung");
        String targetDueAt = ValidationUtils.optionalIsoOrDate(asString(body.get("targetDueAt")), "Hạn nội bộ hồ sơ");
        validateDocDeadlineBeforeSubmission(targetDueAt, asString(step3.get("submissionDeadline")));

        Map<String, Object> doc = new LinkedHashMap<>();
        doc.put("id", body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : pkg.getId() + "-doc-" + (docs.size() + 1));
        doc.put("docType", "CUSTOM");
        doc.put("name", name);
        doc.put("isRequired", Boolean.TRUE.equals(body.get("isRequired")));
        doc.put("ownerId", body.get("ownerId") != null && !asString(body.get("ownerId")).isBlank()
                ? usersService.assertActiveUser(asString(body.get("ownerId")), "Người phụ trách hồ sơ").getId()
                : null);
        doc.put("targetDueAt", targetDueAt);
        doc.put("status", "missing");
        doc.put("firstUploadedAt", null);
        doc.put("files", new ArrayList<>());
        doc.put("reviewNote", "");
        doc.put("unlockRequest", null);
        doc.put("unlockedHistory", new ArrayList<>());
        docs.add(doc);

        step3.put("requiredDocuments", docs);
        pkg.setStep3(step3);
        return bidRepository.save(pkg);
    }

    @Transactional
    public BidPackageEntity updateStep3Document(String id, String docId, Map<String, Object> body) {
        authService.assertLeader();
        BidPackageEntity pkg = getOrThrow(id);
        assertStep2Completed(pkg);
        Map<String, Object> step3 = new LinkedHashMap<>(pkg.getStep3());
        List<Map<String, Object>> docs = copyList(step3.get("requiredDocuments"));
        Map<String, Object> doc = findDocOrThrow(docs, docId);
        assertDocNotApproved(doc);

        if (body.containsKey("ownerId")) {
            String rawOwner = asString(body.get("ownerId"));
            doc.put("ownerId", rawOwner == null || rawOwner.isBlank()
                    ? null
                    : usersService.assertActiveUser(rawOwner, "Người phụ trách hồ sơ").getId());
        }
        if (body.containsKey("targetDurationDays") && body.get("targetDurationDays") != null) {
            Integer docDays = asInt(body.get("targetDurationDays"));
            String resolvedDue = computeDocTargetDueFromDays(
                    docDays,
                    asString(step3.get("biddingStartAt")),
                    asString(step3.get("submissionDeadline")),
                    asInt(step3.get("biddingDurationDays"))
            );
            doc.put("targetDurationDays", docDays);
            doc.put("targetDueAt", resolvedDue);
        } else if (body.containsKey("targetDueAt")) {
            String nextDue = ValidationUtils.optionalIsoOrDate(asString(body.get("targetDueAt")), "Hạn nội bộ hồ sơ");
            validateDocDeadlineBeforeSubmission(nextDue, asString(step3.get("submissionDeadline")));
            doc.put("targetDueAt", nextDue);
        }

        step3.put("requiredDocuments", docs);
        pkg.setStep3(step3);
        return bidRepository.save(pkg);
    }

    @Transactional
    public BidPackageEntity addStep3DocumentFile(String id, String docId, Map<String, Object> fileInput) {
        BidPackageEntity pkg = getOrThrow(id);
        assertStep2Completed(pkg);
        Map<String, Object> step3 = new LinkedHashMap<>(pkg.getStep3());
        List<Map<String, Object>> docs = copyList(step3.get("requiredDocuments"));
        Map<String, Object> doc = findDocOrThrow(docs, docId);
        authService.assertTaskOwnerOrLeader(asString(doc.get("ownerId")));
        assertDocNotApproved(doc);

        List<Map<String, Object>> files = copyList(doc.get("files"));
        Map<String, Object> attachment = buildAttachment(fileInput, STEP3_EXT, "STEP3", files);
        files.add(attachment);
        doc.put("files", files);
        if (doc.get("firstUploadedAt") == null) {
            doc.put("firstUploadedAt", attachment.get("uploadedAt"));
        }
        doc.put("status", "uploaded");

        String firstCompleteAt = step3.get("firstCompleteAt") != null
                ? asString(step3.get("firstCompleteAt"))
                : slaEvaluator.computeFirstCompleteAt(docs);
        step3.put("firstCompleteAt", firstCompleteAt);
        if (firstCompleteAt != null && step3.get("submissionDeadline") != null) {
            step3.put("slaRating", slaEvaluator.classifySlaRating(firstCompleteAt, asString(step3.get("submissionDeadline"))));
            step3.put("stepStatus", "reviewing");
        }
        step3.put("requiredDocuments", docs);
        pkg.setStep3(step3);
        return bidRepository.save(pkg);
    }

    @Transactional
    public BidPackageEntity deleteStep3DocumentFile(String id, String docId, String fileId) {
        BidPackageEntity pkg = getOrThrow(id);
        assertStep2Completed(pkg);
        Map<String, Object> step3 = new LinkedHashMap<>(pkg.getStep3());
        List<Map<String, Object>> docs = copyList(step3.get("requiredDocuments"));
        Map<String, Object> doc = findDocOrThrow(docs, docId);
        authService.assertTaskOwnerOrLeader(asString(doc.get("ownerId")));
        assertDocNotApproved(doc);

        List<Map<String, Object>> files = copyList(doc.get("files"));
        Map<String, Object> targetFile = files.stream()
                .filter(f -> fileId.equals(f.get("id")) || fileId.equals(f.get("fileId")))
                .findFirst()
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy file \"" + fileId + "\"."));

        UserEntity actor = authService.requireAuthenticated(null);
        if (!authService.isLeader(actor)) {
            String uploadedBy = asString(targetFile.get("uploadedBy"));
            if (uploadedBy == null || uploadedBy.isBlank() || !uploadedBy.equals(actor.getId())) {
                throw new DomainException(
                        ErrorCode.FORBIDDEN,
                        HttpStatus.FORBIDDEN,
                        "Chỉ Admin hoặc người đã tải file lên mới có quyền xóa file hồ sơ này."
                );
            }
        }
        files.remove(targetFile);
        doc.put("files", files);
        if (files.isEmpty()) {
            doc.put("status", "missing");
        }
        step3.put("requiredDocuments", docs);
        pkg.setStep3(step3);
        return bidRepository.save(pkg);
    }

    @Transactional
    public BidPackageEntity reviewStep3Document(String id, String docId, Map<String, Object> body) {
        authService.assertLeader();
        BidPackageEntity pkg = getOrThrow(id);
        assertStep2Completed(pkg);
        Map<String, Object> step3 = new LinkedHashMap<>(pkg.getStep3());
        List<Map<String, Object>> docs = copyList(step3.get("requiredDocuments"));
        Map<String, Object> doc = findDocOrThrow(docs, docId);
        assertDocNotApproved(doc);

        String status = ValidationUtils.requireEnum(asString(body.get("status")), Set.of("approved", "revision_needed"), "Trạng thái rà soát");
        doc.put("status", status);
        if (body.containsKey("reviewNote")) {
            doc.put("reviewNote", ValidationUtils.optionalString(asString(body.get("reviewNote"))));
        }
        step3.put("requiredDocuments", docs);
        pkg.setStep3(step3);
        return bidRepository.save(pkg);
    }

    @Transactional
    public BidPackageEntity requestUnlockStep3Document(String id, String docId, Map<String, Object> body) {
        BidPackageEntity pkg = getOrThrow(id);
        Map<String, Object> step3 = new LinkedHashMap<>(pkg.getStep3());
        List<Map<String, Object>> docs = copyList(step3.get("requiredDocuments"));
        Map<String, Object> doc = findDocOrThrow(docs, docId);
        if (!"approved".equals(doc.get("status"))) {
            throw DomainException.conflict(ErrorCode.INVALID_STATE_TRANSITION, "Chỉ gửi yêu cầu mở khóa khi hồ sơ đang ở trạng thái Đã duyệt.");
        }
        String requestedBy = usersService.assertActiveUser(asString(body.get("requestedBy")), "Người yêu cầu mở khóa").getId();
        String reason = ValidationUtils.requireNonEmpty(asString(body.get("reason")), "Lý do mở khóa");
        doc.put("unlockRequest", Map.of(
                "requestedBy", requestedBy,
                "reason", reason,
                "requestedAt", OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString()
        ));
        step3.put("requiredDocuments", docs);
        pkg.setStep3(step3);
        return bidRepository.save(pkg);
    }

    @Transactional
    public BidPackageEntity unlockApprovedStep3Document(String id, String docId, Map<String, Object> body) {
        authService.assertLeader();
        BidPackageEntity pkg = getOrThrow(id);
        Map<String, Object> step3 = new LinkedHashMap<>(pkg.getStep3());
        List<Map<String, Object>> docs = copyList(step3.get("requiredDocuments"));
        Map<String, Object> doc = findDocOrThrow(docs, docId);
        if (!"approved".equals(doc.get("status"))) {
            throw DomainException.conflict(ErrorCode.INVALID_STATE_TRANSITION, "Hồ sơ chưa ở trạng thái Đã duyệt.");
        }
        String leaderId = usersService.assertActiveUser(asString(body.get("leaderId")), "Leader mở khóa").getId();
        String reason = ValidationUtils.optionalString(asString(body.get("reason")));
        List<Map<String, Object>> history = copyList(doc.get("unlockedHistory"));
        history.add(Map.of(
                "leaderId", leaderId,
                "reason", reason,
                "unlockedAt", OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString()
        ));
        doc.put("status", "revision_needed");
        doc.put("unlockRequest", null);
        doc.put("unlockedHistory", history);
        step3.put("requiredDocuments", docs);
        pkg.setStep3(step3);
        return bidRepository.save(pkg);
    }

    public Map<String, Object> evaluateStep3(String id, String now) {
        BidPackageEntity pkg = getOrThrow(id);
        return slaEvaluator.evaluateStep3(pkg.getStep3(), now);
    }

    @Transactional
    public BidPackageEntity addStep4File(String id, Map<String, Object> fileInput) {
        BidPackageEntity pkg = getOrThrow(id);
        assertStep3Approved(pkg);
        Map<String, Object> step4 = new LinkedHashMap<>(pkg.getStep4());
        authService.assertTaskOwnerOrLeader(asString(step4.get("signerId")));
        List<Map<String, Object>> files = copyList(step4.get("files"));
        files.add(buildAttachment(fileInput, STEP4_EXT, "STEP4", files));
        step4.put("files", files);
        pkg.setStep4(step4);
        return bidRepository.save(pkg);
    }

    @Transactional
    public BidPackageEntity updateStep4(String id, Map<String, Object> body) {
        BidPackageEntity pkg = getOrThrow(id);
        assertStep3Approved(pkg);
        Map<String, Object> step4 = new LinkedHashMap<>(pkg.getStep4());
        authService.assertTaskOwnerOrLeader(asString(step4.get("signerId")));

        if (body.containsKey("signerId")) {
            String rawSigner = asString(body.get("signerId"));
            String nextSigner = rawSigner == null || rawSigner.isBlank()
                    ? null
                    : usersService.assertActiveUser(rawSigner, "Người ký hợp đồng").getId();
            if (nextSigner != null && !nextSigner.equals(asString(step4.get("signerId")))) {
                authService.assertLeader();
            }
            step4.put("signerId", nextSigner);
        }
        if (body.containsKey("counterpartyName")) {
            step4.put("counterpartyName", ValidationUtils.optionalString(asString(body.get("counterpartyName"))));
        }
        if (body.containsKey("expectedSignDate")) {
            step4.put("expectedSignDate", ValidationUtils.optionalIsoOrDate(asString(body.get("expectedSignDate")), "Ngày dự kiến ký"));
        }
        if (body.containsKey("signedAt")) {
            step4.put("signedAt", ValidationUtils.optionalIsoOrDate(asString(body.get("signedAt")), "Thời gian ký hợp đồng"));
        }
        if (body.containsKey("contractValue")) {
            step4.put("contractValue", ValidationUtils.requireNonNegative(asDouble(body.get("contractValue")), "Giá trị hợp đồng"));
        }
        if (body.containsKey("note")) {
            step4.put("note", ValidationUtils.optionalString(asString(body.get("note"))));
        }
        if (body.containsKey("signStatus")) {
            String signStatus = ValidationUtils.requireEnum(asString(body.get("signStatus")), Set.of("cho_ky", "da_ky"), "Trạng thái ký hợp đồng");
            if ("da_ky".equals(signStatus)) {
                ValidationUtils.requireNonEmpty(asString(step4.get("signerId")), "Người ký hợp đồng");
                pkg.setOverallStatus("won_contract_signed");
            } else {
                pkg.setOverallStatus("step4_contracting");
            }
            step4.put("signStatus", signStatus);
        }
        pkg.setStep4(step4);
        return saveAndSyncTasks(pkg);
    }

    @Transactional
    public Map<String, Object> convertToProject(String id, Map<String, Object> body) {
        authService.assertLeader();
        BidPackageEntity pkg = getOrThrow(id);
        if (pkg.getLinkedProjectId() != null && !pkg.getLinkedProjectId().isBlank()) {
            throw DomainException.conflict(
                    ErrorCode.ALREADY_CONVERTED_TO_PROJECT,
                    "Gói thầu \"" + pkg.getDisplayName() + "\" đã được chuyển giao sang dự án \"" + pkg.getLinkedProjectId() + "\"."
            );
        }
        if (!"da_ky".equals(pkg.getStep4().get("signStatus"))) {
            throw DomainException.conflict(
                    ErrorCode.INVALID_STATE_TRANSITION,
                    "Chỉ được chuyển sang Dự án triển khai sau khi Hợp đồng đạt trạng thái Đã ký."
            );
        }

        String leaderId = body != null && body.get("leaderId") != null && !asString(body.get("leaderId")).isBlank()
                ? asString(body.get("leaderId"))
                : firstNonBlank(asString(pkg.getStep4().get("signerId")), asString(pkg.getStep3().get("assigneeId")), pkg.getCreatedBy());
        String projectCode = body != null && body.get("projectCode") != null && !asString(body.get("projectCode")).isBlank()
                ? asString(body.get("projectCode"))
                : pkg.getCode();
        Double contractVal = asDouble(pkg.getStep4().get("contractValue"));
        Double estVal = asDouble(pkg.getStep2().get("estimatedAmount"));
        double budget = (contractVal != null && contractVal > 0) ? contractVal : (estVal != null ? estVal : 0.0);
        String signedAt = asString(pkg.getStep4().get("signedAt"));

        Map<String, Object> projInput = new LinkedHashMap<>();
        projInput.put("code", projectCode);
        projInput.put("name", pkg.getDisplayName());
        projInput.put("leaderId", leaderId);
        projInput.put("startDate", signedAt != null && signedAt.length() >= 10 ? signedAt.substring(0, 10) : null);
        projInput.put("totalBudget", budget);
        projInput.put("externalCostBudget", 0.0);
        projInput.put("sourceBidPackageId", pkg.getId());
        projInput.put("recordType", pkg.getRecordType());
        if (pkg.getEnabledSteps() != null) {
            projInput.put("enabledSteps", pkg.getEnabledSteps());
        }
        projInput.put("description", "Chuyển giao từ " + ("contract".equals(pkg.getRecordType()) ? "hợp đồng " : "gói thầu ") + pkg.getCode() + " (" + pkg.getDisplayName() + ").");

        ProjectEntity project = projectsService.create(projInput);
        pkg.setLinkedProjectId(project.getId());
        bidRepository.save(pkg);

        return Map.of("bidPackage", pkg, "project", project);
    }

    @Transactional
    public Map<String, Object> delete(String authHeader, String bidId) {
        authService.assertLeaderIfPresent(authHeader);
        BidPackageEntity current = getOrThrow(bidId);
        if (current.getLinkedProjectId() != null && !current.getLinkedProjectId().isBlank()) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    "Gói thầu đã chuyển sang Dự án triển khai. Vui lòng xóa Dự án tương ứng."
            );
        }
        List<ProjectTaskEntity> tasks = projectTaskRepository.findByBidPackageIdOrderBySortOrderAscCreatedAtAsc(current.getId());
        if (!tasks.isEmpty()) {
            projectTaskRepository.deleteAll(tasks);
        }
        bidRepository.delete(current);
        return Map.of("deletedBidPackageId", current.getId());
    }

    private void assertStep1Approved(BidPackageEntity pkg) {
        if (!isStepEnabled(pkg, "DT_B1")) return;
        if (!"thanh_cong".equals(pkg.getStep1().get("result"))) {
            throw DomainException.conflict(ErrorCode.STEP_PREREQUISITE_NOT_MET, "Bước 1 (Báo giá) phải đạt Thành công trước khi sang bước tiếp theo.");
        }
    }

    private void assertStep2Completed(BidPackageEntity pkg) {
        if (!isStepEnabled(pkg, "DT_B2")) {
            assertStep1Approved(pkg);
            return;
        }
        if (!"completed".equals(pkg.getStep2().get("status"))) {
            throw DomainException.conflict(ErrorCode.STEP_PREREQUISITE_NOT_MET, "Bước 2 (Lập dự toán) phải hoàn thành trước khi thực hiện bước tiếp theo.");
        }
    }

    private void assertStep3Approved(BidPackageEntity pkg) {
        if (!isStepEnabled(pkg, "DT_B3")) {
            assertStep2Completed(pkg);
            return;
        }
        if (!"duyet".equals(pkg.getStep3().get("result"))) {
            throw DomainException.conflict(ErrorCode.STEP_PREREQUISITE_NOT_MET, "Bước 3 (Thực hiện đấu thầu) phải đạt kết quả Duyệt trước khi sang Bước 4.");
        }
    }

    private boolean isStepEnabled(BidPackageEntity pkg, String stepCode) {
        List<String> steps = pkg.getEnabledSteps();
        if (steps == null) {
            return !"contract".equalsIgnoreCase(pkg.getRecordType()) || !"DT_B3".equals(stepCode);
        }
        return steps.contains(stepCode);
    }

    private String nextG1OverallStatusAfter(BidPackageEntity pkg, int stepNum) {
        if (stepNum < 2 && isStepEnabled(pkg, "DT_B2")) return "step2_estimating";
        if (stepNum < 3 && isStepEnabled(pkg, "DT_B3")) return "step3_bidding";
        if (stepNum < 4 && isStepEnabled(pkg, "DT_B4")) return "step4_contracting";
        return "won_contract_signed";
    }

    private static List<String> normalizeEnabledSteps(List<?> rawSteps, String recordType) {
        List<String> allowed = "contract".equalsIgnoreCase(recordType)
                ? List.of("DT_B1", "DT_B2", "DT_B4", "B1", "B2", "B3", "B4")
                : List.of("DT_B1", "DT_B2", "DT_B3", "DT_B4", "B1", "B2", "B3", "B4");
        List<String> out = new ArrayList<>();
        for (String step : allowed) {
            for (Object item : rawSteps) {
                if (item != null && step.equalsIgnoreCase(String.valueOf(item).trim())) {
                    out.add(step);
                    break;
                }
            }
        }
        return out;
    }

    private void assertDocNotApproved(Map<String, Object> doc) {
        if ("approved".equals(doc.get("status"))) {
            throw DomainException.conflict(
                    ErrorCode.DOCUMENT_LOCKED_APPROVED,
                    "Hồ sơ \"" + doc.get("name") + "\" đã được duyệt và khóa chỉnh sửa. Muốn sửa phải báo Leader mở khóa."
            );
        }
    }

    private String computeDocTargetDueFromDays(
            Integer targetDurationDays,
            String biddingStartAt,
            String submissionDeadline,
            Integer biddingDurationDays
    ) {
        if (targetDurationDays == null || targetDurationDays < 1) {
            throw DomainException.badRequest(ErrorCode.INVALID_DOC_DEADLINE, "Số ngày hoàn thành nội bộ phải là số nguyên >= 1.");
        }
        if (biddingDurationDays != null && biddingDurationDays >= 2 && targetDurationDays >= biddingDurationDays) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_DOC_DEADLINE,
                    "Số ngày hoàn thành nội bộ (" + targetDurationDays + ") phải ngắn hơn hạn gói thầu (" + biddingDurationDays + " ngày)."
            );
        }
        if (biddingStartAt == null || biddingStartAt.isBlank() || submissionDeadline == null || submissionDeadline.isBlank()) {
            throw DomainException.badRequest(ErrorCode.INVALID_DOC_DEADLINE, "Cần thiết lập thời điểm bắt đầu và hạn nộp thầu trước khi gán số ngày nội bộ.");
        }
        Instant start = ValidationUtils.parseIsoOrDate(biddingStartAt, "Thời điểm bắt đầu đấu thầu");
        Instant deadline = ValidationUtils.parseIsoOrDate(submissionDeadline, "Hạn nộp thầu");
        Instant candidate = start.plus(targetDurationDays, ChronoUnit.DAYS);
        Instant latestAllowed = deadline.minus(1, ChronoUnit.HOURS);
        if (candidate.isAfter(latestAllowed)) {
            candidate = latestAllowed;
        }
        if (!candidate.isAfter(start) || !candidate.isBefore(deadline)) {
            throw DomainException.badRequest(ErrorCode.INVALID_DOC_DEADLINE, "Thời hạn nội bộ phải nằm giữa thời điểm bắt đầu và ngắn hơn hạn nộp thầu.");
        }
        return candidate.atOffset(ValidationUtils.VN_ZONE_OFFSET).toString();
    }

    private void validateDocDeadlineBeforeSubmission(String docDueIso, String submissionDeadlineIso) {
        if (docDueIso == null || submissionDeadlineIso == null || submissionDeadlineIso.isBlank()) {
            return;
        }
        Instant docDue = ValidationUtils.parseIsoOrDate(docDueIso, "Hạn nội bộ hồ sơ");
        Instant submissionDeadline = ValidationUtils.parseIsoOrDate(submissionDeadlineIso, "Hạn nộp thầu");
        if (!docDue.isBefore(submissionDeadline)) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_DOC_DEADLINE,
                    "Thời hạn hoàn thành nội bộ của hồ sơ phải ngắn hơn hạn nộp thầu của nhà thầu."
            );
        }
    }

    private Map<String, Object> findDocOrThrow(List<Map<String, Object>> docs, String docId) {
        return docs.stream()
                .filter(d -> docId.equals(d.get("id")))
                .findFirst()
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.DOCUMENT_ITEM_NOT_FOUND,
                        "Không tìm thấy hồ sơ \"" + docId + "\" trong Bước 3."
                ));
    }

    private List<Map<String, Object>> buildDefaultStep3Documents(String packageId) {
        List<Map<String, Object>> docs = new ArrayList<>();
        int idx = 1;
        for (String[] spec : DEFAULT_STEP3_DOCS) {
            Map<String, Object> doc = new LinkedHashMap<>();
            doc.put("id", packageId + "-doc-" + idx++);
            doc.put("docType", spec[0]);
            doc.put("name", spec[1]);
            doc.put("isRequired", true);
            doc.put("ownerId", null);
            doc.put("targetDueAt", null);
            doc.put("status", "missing");
            doc.put("firstUploadedAt", null);
            doc.put("files", new ArrayList<>());
            doc.put("reviewNote", "");
            doc.put("unlockRequest", null);
            doc.put("unlockedHistory", new ArrayList<>());
            docs.add(doc);
        }
        return docs;
    }

    private Map<String, Object> buildAttachment(
            Map<String, Object> input,
            Set<String> allowedExt,
            String stepLabel,
            List<Map<String, Object>> existingFiles
    ) {
        if (input == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu tài liệu đính kèm không hợp lệ.");
        }
        boolean isHardCopy = "HARD_COPY".equalsIgnoreCase(asString(input.get("fileType")))
                || "hardcopy://physical".equalsIgnoreCase(asString(input.get("storageRef")));
        String fileName = ValidationUtils.requireNonEmpty(asString(input.get("fileName")), "Tên file");
        Long sizeBytes = isHardCopy ? 0L : asLong(input.get("sizeBytes"));
        String ext = isHardCopy
                ? ""
                : ValidationUtils.validateAttachmentExtensionAndSize(fileName, sizeBytes, allowedExt, stepLabel);

        String uploadedBy = null;
        if (input.get("uploadedBy") != null && !asString(input.get("uploadedBy")).isBlank()) {
            uploadedBy = usersService.assertActiveUser(asString(input.get("uploadedBy")), "Người tải file").getId();
        } else if (authService.getCurrentActor() != null) {
            uploadedBy = authService.getCurrentActor().getId();
        }
        String uploadedAt = input.get("uploadedAt") != null && !asString(input.get("uploadedAt")).isBlank()
                ? ValidationUtils.optionalIsoOrDate(asString(input.get("uploadedAt")), "Thời điểm tải file")
                : OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();

        int maxVersion = existingFiles.stream()
                .map(f -> asInt(f.get("version")))
                .filter(v -> v != null)
                .max(Integer::compareTo)
                .orElse(0);

        Map<String, Object> file = new LinkedHashMap<>();
        String providedId = input.get("id") != null && !asString(input.get("id")).isBlank()
                ? asString(input.get("id")).trim()
                : (isHardCopy ? "hardcopy-" : "file-") + UUID.randomUUID().toString().substring(0, 8);
        file.put("id", providedId);
        file.put("fileName", fileName);
        if (isHardCopy) {
            file.put("fileType", "HARD_COPY");
            file.put("storageRef", "hardcopy://physical");
        }
        String relativePath = com.yb04.backend.module.files.FileStorageService.sanitizeRelativePath(asString(input.get("relativePath")));
        if (!relativePath.isEmpty()) {
            file.put("relativePath", relativePath);
        }
        file.put("extension", ext);
        file.put("mimeType", input.get("mimeType") != null ? asString(input.get("mimeType")) : "application/octet-stream");
        file.put("sizeBytes", sizeBytes);
        file.put("version", maxVersion + 1);
        file.put("uploadedAt", uploadedAt);
        file.put("uploadedBy", uploadedBy);
        if (input.get("fileId") != null && !asString(input.get("fileId")).isBlank()) {
            file.put("fileId", asString(input.get("fileId")).trim());
        }
        if (input.get("fileUrl") != null && !asString(input.get("fileUrl")).isBlank()) {
            file.put("fileUrl", asString(input.get("fileUrl")).trim());
        }
        file.put("approvalStatus", input.get("approvalStatus") != null ? asString(input.get("approvalStatus")) : "pending");
        file.put("approvedBy", input.get("approvedBy"));
        file.put("approvedAt", input.get("approvedAt"));
        file.put("note", ValidationUtils.optionalString(asString(input.get("note"))));
        return file;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> copyList(Object raw) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (raw instanceof List<?> list) {
            for (Object item : list) {
                if (item instanceof Map<?, ?> map) {
                    out.add(new LinkedHashMap<>((Map<String, Object>) map));
                }
            }
        }
        return out;
    }

    private String stripTrailingPeriod(String baseName, String period) {
        String regex = "\\s*[–-]\\s*" + period.replace("/", "\\/") + "$";
        String stripped = baseName.replaceAll(regex, "").trim();
        return stripped.isEmpty() ? baseName.trim() : stripped;
    }

    private String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) return v;
        }
        return null;
    }

    private String asString(Object val) { return val == null ? null : String.valueOf(val); }
    private Integer asInt(Object val) {
        if (val == null) return null;
        if (val instanceof Number n) return n.intValue();
        try { return Integer.parseInt(String.valueOf(val)); } catch (NumberFormatException ex) { return null; }
    }
    private Long asLong(Object val) {
        if (val == null) return null;
        if (val instanceof Number n) return n.longValue();
        try { return Long.parseLong(String.valueOf(val)); } catch (NumberFormatException ex) { return null; }
    }
    private Double asDouble(Object val) {
        if (val == null) return null;
        if (val instanceof Number n) return n.doubleValue();
        try { return Double.parseDouble(String.valueOf(val)); } catch (NumberFormatException ex) { return null; }
    }
}

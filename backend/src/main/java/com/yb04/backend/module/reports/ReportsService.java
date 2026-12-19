package com.yb04.backend.module.reports;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.AcceptanceDossierEntity;
import com.yb04.backend.entity.BidPackageEntity;
import com.yb04.backend.entity.ConstructionTaskEntity;
import com.yb04.backend.entity.DeliveryBatchEntity;
import com.yb04.backend.entity.ProcurementBatchEntity;
import com.yb04.backend.entity.ProductEntity;
import com.yb04.backend.entity.ProjectAllocationEntity;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.ProjectTaskEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.projects.ProjectsService;
import com.yb04.backend.repository.AcceptanceDossierRepository;
import com.yb04.backend.repository.BidPackageRepository;
import com.yb04.backend.repository.ConstructionTaskRepository;
import com.yb04.backend.repository.DeliveryBatchRepository;
import com.yb04.backend.repository.ProcurementBatchRepository;
import com.yb04.backend.repository.ProductRepository;
import com.yb04.backend.repository.ProjectAllocationRepository;
import com.yb04.backend.repository.ProjectRepository;
import com.yb04.backend.repository.ProjectTaskRepository;
import com.yb04.backend.repository.UserRepository;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class ReportsService {
    public static final double OVERLOAD_THRESHOLD_PERCENT = 40.0;
    public static final double DEFAULT_COST_ALERT_RATIO_PERCENT = 8.0;
    private static final int TOP_EXTRA_ITEMS_LIMIT = 8;
    private static final Set<String> VALID_PERIODS = Set.of("all", "month", "quarter", "year");

    private final ProjectsService projectsService;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final BidPackageRepository bidPackageRepository;
    private final ProductRepository productRepository;
    private final ProjectAllocationRepository allocationRepository;
    private final ProcurementBatchRepository procurementRepository;
    private final DeliveryBatchRepository deliveryRepository;
    private final ConstructionTaskRepository constructionRepository;
    private final AcceptanceDossierRepository acceptanceRepository;
    private final ProjectTaskRepository projectTaskRepository;

    public ReportsService(
            ProjectsService projectsService,
            ProjectRepository projectRepository,
            UserRepository userRepository,
            BidPackageRepository bidPackageRepository,
            ProductRepository productRepository,
            ProjectAllocationRepository allocationRepository,
            ProcurementBatchRepository procurementRepository,
            DeliveryBatchRepository deliveryRepository,
            ConstructionTaskRepository constructionRepository,
            AcceptanceDossierRepository acceptanceRepository,
            ProjectTaskRepository projectTaskRepository
    ) {
        this.projectsService = projectsService;
        this.projectRepository = projectRepository;
        this.userRepository = userRepository;
        this.bidPackageRepository = bidPackageRepository;
        this.productRepository = productRepository;
        this.allocationRepository = allocationRepository;
        this.procurementRepository = procurementRepository;
        this.deliveryRepository = deliveryRepository;
        this.constructionRepository = constructionRepository;
        this.acceptanceRepository = acceptanceRepository;
        this.projectTaskRepository = projectTaskRepository;
    }

    public Map<String, Object> getProjectOverview(String projectId, String nowIso, boolean activeOnly) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        String evalNow = (nowIso == null || nowIso.isBlank())
                ? OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString()
                : nowIso;
        Instant now = ValidationUtils.parseIsoOrDate(evalNow, "Thời điểm phân tích");

        Map<String, UserEntity> userMap = userRepository.findAll().stream()
                .collect(Collectors.toMap(UserEntity::getId, u -> u, (a, b) -> a));
        Map<String, ProjectEntity> projectMap = Map.of(project.getId(), project);

        List<BidPackageEntity> linkedBids = bidPackageRepository.findAll().stream()
                .filter(b -> (project.getSourceBidPackageId() != null && project.getSourceBidPackageId().equals(b.getId()))
                        || project.getId().equals(b.getLinkedProjectId()))
                .toList();

        List<ProjectAllocationEntity> allocations = allocationRepository.findByProjectId(projectId);
        List<ProcurementBatchEntity> procurements = procurementRepository.findByProjectId(projectId);
        List<DeliveryBatchEntity> deliveries = deliveryRepository.findByProjectId(projectId);
        List<ConstructionTaskEntity> constructions = constructionRepository.findByProjectId(projectId);
        List<AcceptanceDossierEntity> acceptances = acceptanceRepository.findByProjectId(projectId)
                .map(List::of).orElse(List.of());
        List<ProjectTaskEntity> projectTasks = projectTaskRepository.findAllForProjectOrBid(project.getId(), project.getSourceBidPackageId());

        List<TaskRecord> preTasks = extractPreProjectTasks(linkedBids, projectMap, projectTasks, now);
        List<TaskRecord> executionTasks = extractExecutionTasks(List.of(project), procurements, deliveries, constructions, acceptances, projectTasks, now);
        List<TaskRecord> combinedTasks = new ArrayList<>(preTasks.size() + executionTasks.size());
        combinedTasks.addAll(preTasks);
        combinedTasks.addAll(executionTasks);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("projectId", project.getId());
        result.put("projectCode", project.getCode());
        result.put("projectName", project.getName());
        result.put("generatedAt", evalNow);
        result.put("workloadPie", buildWorkloadPie(combinedTasks, userMap, activeOnly));
        result.put("workloadPieActive", buildWorkloadPie(combinedTasks, userMap, true));
        result.put("personnelProgress", buildPersonnelProgress(combinedTasks, userMap));
        result.put("twoPhaseProgress", buildTwoPhaseProgress(linkedBids, allocations, procurements, deliveries, constructions, acceptances));
        result.put("externalCosts", buildExternalCosts(List.of(project), deliveries, constructions));
        result.put("goodsFunnel", buildGoodsFunnel(allocations, procurements, deliveries, constructions));
        result.put("riskAlerts", buildRiskAlerts(List.of(project), procurements, deliveries, constructions, acceptances, now));
        result.put("exceptionItems", buildExceptionItems(allocations, productRepository.findAll(), deliveries));
        return result;
    }

    public Map<String, Object> getPortfolio(String periodParam, String statusParam, String nowIso, boolean activeOnly) {
        String period = (periodParam == null || periodParam.isBlank()) ? "all" : periodParam.trim();
        if (!VALID_PERIODS.contains(period)) {
            throw DomainException.badRequest(ErrorCode.INVALID_ENUM_VALUE, "Bộ lọc kỳ báo cáo \"" + period + "\" không hợp lệ.");
        }
        String statusFilter = (statusParam == null || statusParam.isBlank()) ? "all" : statusParam.trim();
        String evalNow = (nowIso == null || nowIso.isBlank())
                ? OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString()
                : nowIso;
        Instant now = ValidationUtils.parseIsoOrDate(evalNow, "Thời điểm phân tích");
        OffsetDateTime nowVn = now.atOffset(ValidationUtils.VN_ZONE_OFFSET);

        Map<String, UserEntity> userMap = userRepository.findAll().stream()
                .collect(Collectors.toMap(UserEntity::getId, u -> u, (a, b) -> a));

        List<ProjectEntity> scopedProjects = projectRepository.findAll().stream()
                .filter(p -> "all".equals(statusFilter) || statusFilter.equals(p.getStatus()))
                .filter(p -> matchesPeriod(p.getStartDate() != null ? p.getStartDate() : p.getDueDate(), period, nowVn))
                .toList();

        Map<String, ProjectEntity> projectMap = scopedProjects.stream()
                .collect(Collectors.toMap(ProjectEntity::getId, p -> p, (a, b) -> a));
        Set<String> projectIds = projectMap.keySet();

        List<BidPackageEntity> scopedBids = bidPackageRepository.findAll().stream()
                .filter(b -> matchesPeriod(b.getCreatedAt(), period, nowVn))
                .toList();

        List<ProjectAllocationEntity> scopedAllocs = allocationRepository.findAll().stream()
                .filter(a -> projectIds.contains(a.getProjectId())).toList();
        List<ProcurementBatchEntity> scopedProcs = procurementRepository.findAll().stream()
                .filter(p -> projectIds.contains(p.getProjectId())).toList();
        List<DeliveryBatchEntity> scopedDels = deliveryRepository.findAll().stream()
                .filter(d -> projectIds.contains(d.getProjectId())).toList();
        List<ConstructionTaskEntity> scopedCons = constructionRepository.findAll().stream()
                .filter(c -> projectIds.contains(c.getProjectId())).toList();
        List<AcceptanceDossierEntity> scopedAccs = acceptanceRepository.findAll().stream()
                .filter(a -> projectIds.contains(a.getProjectId())).toList();
        Set<String> bidIds = scopedBids.stream().map(BidPackageEntity::getId).collect(Collectors.toSet());
        List<ProjectTaskEntity> scopedProjectTasks = projectTaskRepository.findAll().stream()
                .filter(t -> (t.getProjectId() != null && projectIds.contains(t.getProjectId()))
                        || (t.getBidPackageId() != null && bidIds.contains(t.getBidPackageId())))
                .toList();

        List<TaskRecord> allTasks = new ArrayList<>();
        allTasks.addAll(extractPreProjectTasks(scopedBids, projectMap, scopedProjectTasks, now));
        allTasks.addAll(extractExecutionTasks(scopedProjects, scopedProcs, scopedDels, scopedCons, scopedAccs, scopedProjectTasks, now));

        Map<String, Object> externalCosts = buildExternalCosts(scopedProjects, scopedDels, scopedCons);
        List<Map<String, Object>> riskAlerts = buildRiskAlerts(scopedProjects, scopedProcs, scopedDels, scopedCons, scopedAccs, now);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> byProjectCosts = (List<Map<String, Object>>) externalCosts.get("byProject");
        Map<String, Map<String, Object>> costMap = byProjectCosts.stream()
                .collect(Collectors.toMap(m -> String.valueOf(m.get("projectId")), m -> m, (a, b) -> a));

        List<Map<String, Object>> healthMatrix = new ArrayList<>();
        int completedProjects = 0;
        double totalContractValue = 0.0;
        for (ProjectEntity p : scopedProjects) {
            totalContractValue += p.getTotalBudget() != null ? p.getTotalBudget() : 0.0;
            List<ProjectAllocationEntity> pAllocs = scopedAllocs.stream().filter(a -> p.getId().equals(a.getProjectId())).toList();
            List<ProcurementBatchEntity> pProcs = scopedProcs.stream().filter(x -> p.getId().equals(x.getProjectId())).toList();
            List<DeliveryBatchEntity> pDels = scopedDels.stream().filter(x -> p.getId().equals(x.getProjectId())).toList();
            List<ConstructionTaskEntity> pCons = scopedCons.stream().filter(x -> p.getId().equals(x.getProjectId())).toList();
            List<AcceptanceDossierEntity> pAccs = scopedAccs.stream().filter(x -> p.getId().equals(x.getProjectId())).toList();

            @SuppressWarnings("unchecked")
            Map<String, Object> execPhase = (Map<String, Object>) buildTwoPhaseProgress(List.of(), pAllocs, pProcs, pDels, pCons, pAccs).get("execution");
            List<Map<String, Object>> pRisks = riskAlerts.stream().filter(r -> p.getId().equals(r.get("projectId"))).toList();
            Map<String, Object> pCost = costMap.getOrDefault(p.getId(), Map.of());
            String accStatus = pAccs.isEmpty() ? "not_started" : pAccs.get(0).getAcceptanceStatus();
            if ("completed".equals(accStatus) || "completed".equals(p.getStatus())) {
                completedProjects++;
            }
            UserEntity leader = userMap.get(p.getLeaderId());

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("projectId", p.getId());
            row.put("code", p.getCode());
            row.put("name", p.getName());
            row.put("leaderId", p.getLeaderId());
            row.put("leaderName", leader != null ? leader.getFullName() : p.getLeaderId());
            row.put("status", p.getStatus());
            row.put("totalBudget", p.getTotalBudget());
            row.put("executionPercent", execPhase.get("completionPercent"));
            row.put("riskCount", pRisks.size());
            row.put("highRiskCount", (int) pRisks.stream().filter(r -> "high".equals(r.get("severity"))).count());
            row.put("externalCostTotal", pCost.getOrDefault("grandTotal", 0.0));
            row.put("costRatioPercent", pCost.getOrDefault("costRatioPercent", 0.0));
            row.put("isOverBudget", pCost.getOrDefault("isOverBudget", false));
            row.put("acceptanceStatus", accStatus);
            healthMatrix.add(row);
        }

        int totalBids = scopedBids.size();
        int wonBids = (int) scopedBids.stream().filter(b -> "won_contract_signed".equals(b.getOverallStatus())).count();
        int rejectedBids = (int) scopedBids.stream()
                .filter(b -> "step1_rejected".equals(b.getOverallStatus()) || "step3_rejected".equals(b.getOverallStatus())).count();
        int quotingCount = (int) scopedBids.stream().filter(b -> "step1_quoting".equals(b.getOverallStatus())).count();
        int estimatingCount = (int) scopedBids.stream().filter(b -> "step2_estimating".equals(b.getOverallStatus())).count();
        int biddingCount = (int) scopedBids.stream()
                .filter(b -> "step3_bidding".equals(b.getOverallStatus()) || "step4_contracting".equals(b.getOverallStatus())).count();

        Map<String, Object> businessFunnel = new LinkedHashMap<>();
        businessFunnel.put("totalBids", totalBids);
        businessFunnel.put("quotingCount", quotingCount);
        businessFunnel.put("estimatingCount", estimatingCount);
        businessFunnel.put("biddingCount", biddingCount);
        businessFunnel.put("wonBids", wonBids);
        businessFunnel.put("rejectedBids", rejectedBids);
        businessFunnel.put("winRatePercent", safePercentDouble(wonBids, totalBids, 1));
        businessFunnel.put("activeProjects", Math.max(0, scopedProjects.size() - completedProjects));
        businessFunnel.put("completedProjects", completedProjects);
        businessFunnel.put("totalContractValue", totalContractValue);
        businessFunnel.put("totalExternalCost", externalCosts.get("grandTotal"));

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("filters", Map.of("period", period, "status", statusFilter));
        result.put("generatedAt", evalNow);
        result.put("workloadPie", buildWorkloadPie(allTasks, userMap, activeOnly));
        result.put("workloadPieActive", buildWorkloadPie(allTasks, userMap, true));
        result.put("personnelProgress", buildPersonnelProgress(allTasks, userMap));
        result.put("twoPhaseProgress", buildTwoPhaseProgress(scopedBids, scopedAllocs, scopedProcs, scopedDels, scopedCons, scopedAccs));
        result.put("externalCosts", externalCosts);
        result.put("goodsFunnel", buildGoodsFunnel(scopedAllocs, scopedProcs, scopedDels, scopedCons));
        result.put("riskAlerts", riskAlerts);
        result.put("projectHealthMatrix", healthMatrix);
        result.put("businessFunnel", businessFunnel);
        return result;
    }

    // ==================== PRIVATE ANALYTICS HELPERS ====================
    private record TaskRecord(
            String id,
            String userId,
            String projectId,
            String projectName,
            String phase,
            String stepLabel,
            String title,
            int progressPercent,
            String status,
            String dueDate,
            boolean completed,
            boolean overdue
    ) {
        Map<String, Object> toDrilldownMap() {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", id);
            m.put("userId", userId);
            m.put("projectId", projectId);
            m.put("projectName", projectName);
            m.put("phase", phase);
            m.put("stepLabel", stepLabel);
            m.put("title", title);
            m.put("progressPercent", progressPercent);
            m.put("status", status);
            m.put("dueDate", dueDate);
            m.put("isOverdue", overdue);
            return m;
        }
    }

    @SuppressWarnings("unchecked")
    private List<TaskRecord> extractPreProjectTasks(
            List<BidPackageEntity> bids,
            Map<String, ProjectEntity> projectMap,
            List<ProjectTaskEntity> projectTasks,
            Instant now
    ) {
        List<TaskRecord> tasks = new ArrayList<>();
        Map<String, BidPackageEntity> bidMap = bids.stream()
                .collect(Collectors.toMap(BidPackageEntity::getId, b -> b, (a, b) -> a));
        for (BidPackageEntity bid : bids) {
            ProjectEntity linked = bid.getLinkedProjectId() != null ? projectMap.get(bid.getLinkedProjectId()) : null;
            String projId = linked != null ? linked.getId() : bid.getId();
            String projName = linked != null ? linked.getName() : bid.getDisplayName();

            Map<String, Object> s1 = bid.getStep1();
            if (s1 != null && s1.get("assigneeId") != null) {
                boolean done = "thanh_cong".equals(s1.get("result"));
                String due = asString(s1.get("dueDate"));
                tasks.add(new TaskRecord(
                        bid.getId() + "-s1", asString(s1.get("assigneeId")), projId, projName,
                        "PRE_PROJECT", "Tiền DA · B1 Báo giá", "Báo giá (" + bid.getCode() + ")",
                        done ? 100 : ("da_gui".equals(s1.get("sendStatus")) ? 70 : 30),
                        asString(s1.get("result")), due, done, !done && isDatePast(due, now)
                ));
            }

            Map<String, Object> s2 = bid.getStep2();
            if (s2 != null && s2.get("assigneeId") != null) {
                boolean done = "completed".equals(s2.get("status"));
                String due = asString(s2.get("dueDate"));
                tasks.add(new TaskRecord(
                        bid.getId() + "-s2", asString(s2.get("assigneeId")), projId, projName,
                        "PRE_PROJECT", "Tiền DA · B2 Dự toán", "Lập dự toán (" + bid.getCode() + ")",
                        done ? 100 : ("in_progress".equals(s2.get("status")) ? 50 : 0),
                        asString(s2.get("status")), due, done, !done && isDatePast(due, now)
                ));
            }

            Map<String, Object> s3 = bid.getStep3();
            if (s3 != null && s3.get("requiredDocuments") instanceof List<?> rawDocs) {
                String fallbackDue = asString(s3.get("submissionDeadline"));
                for (Object item : rawDocs) {
                    if (!(item instanceof Map<?, ?> doc)) continue;
                    String owner = asString(doc.get("ownerId"));
                    if (owner == null || owner.isBlank()) continue;
                    String docStatus = asString(doc.get("status"));
                    boolean done = "approved".equals(docStatus);
                    boolean hasFiles = doc.get("files") instanceof List<?> fl && !fl.isEmpty();
                    String due = doc.get("targetDueAt") != null ? asString(doc.get("targetDueAt")) : fallbackDue;
                    tasks.add(new TaskRecord(
                            bid.getId() + "-s3-" + doc.get("id"), owner, projId, projName,
                            "PRE_PROJECT", "Tiền DA · B3 Đấu thầu", doc.get("name") + " (" + bid.getCode() + ")",
                            done ? 100 : (hasFiles ? 60 : 0), docStatus, due, done, !done && isDatePast(due, now)
                    ));
                }
            }

            Map<String, Object> s4 = bid.getStep4();
            boolean s4Started = s4 != null && ("da_ky".equals(s4.get("signStatus")) || s4.get("signerId") != null || "duyet".equals(s3 != null ? s3.get("result") : null));
            if (s4Started) {
                String signer = s4.get("signerId") != null ? asString(s4.get("signerId")) : bid.getCreatedBy();
                if (signer != null && !signer.isBlank()) {
                    boolean done = "da_ky".equals(s4.get("signStatus"));
                    String due = asString(s4.get("expectedSignDate"));
                    tasks.add(new TaskRecord(
                            bid.getId() + "-s4", signer, projId, projName,
                            "PRE_PROJECT", "Tiền DA · B4 Ký HĐ", "Ký hợp đồng (" + bid.getCode() + ")",
                            done ? 100 : 50, asString(s4.get("signStatus")), due, done, !done && isDatePast(due, now)
                    ));
                }
            }
        }
        for (ProjectTaskEntity pt : projectTasks) {
            if (pt.getAssigneeId() == null || pt.getAssigneeId().isBlank()) continue;
            boolean isPre = "PRE_PROJECT".equalsIgnoreCase(pt.getPhase())
                    || (pt.getStepCode() != null && pt.getStepCode().toUpperCase(Locale.ROOT).startsWith("DT_"));
            if (!isPre) continue;
            BidPackageEntity linkedBid = pt.getBidPackageId() != null ? bidMap.get(pt.getBidPackageId()) : null;
            ProjectEntity proj = pt.getProjectId() != null
                    ? projectMap.get(pt.getProjectId())
                    : (linkedBid != null && linkedBid.getLinkedProjectId() != null ? projectMap.get(linkedBid.getLinkedProjectId()) : null);
            if (linkedBid == null && proj == null) continue;
            String resolvedProjId = proj != null ? proj.getId() : linkedBid.getId();
            String resolvedProjName = proj != null ? proj.getName() : linkedBid.getDisplayName();
            boolean done = "completed".equals(pt.getStatus());
            int pct = done ? 100 : ("in_progress".equals(pt.getStatus()) ? 50 : 0);
            tasks.add(new TaskRecord(
                    "pre-ptask-" + pt.getId(), pt.getAssigneeId(), resolvedProjId, resolvedProjName,
                    "PRE_PROJECT", "Kế hoạch ĐT · " + pt.getStepCode(), pt.getTitle(),
                    pct, pt.getStatus(), pt.getDueDate(), done, !done && isDatePast(pt.getDueDate(), now)
            ));
        }
        return tasks;
    }

    private List<TaskRecord> extractExecutionTasks(
            List<ProjectEntity> projects,
            List<ProcurementBatchEntity> procurements,
            List<DeliveryBatchEntity> deliveries,
            List<ConstructionTaskEntity> constructions,
            List<AcceptanceDossierEntity> acceptances,
            List<ProjectTaskEntity> projectTasks,
            Instant now
    ) {
        Map<String, ProjectEntity> projMap = projects.stream().collect(Collectors.toMap(ProjectEntity::getId, p -> p, (a, b) -> a));
        List<TaskRecord> tasks = new ArrayList<>();

        for (ProcurementBatchEntity p : procurements) {
            ProjectEntity proj = projMap.get(p.getProjectId());
            if (proj == null || p.getAssigneeId() == null) continue;
            boolean done = "received".equals(p.getStatus());
            int pct = done ? 100 : ("in_transit".equals(p.getStatus()) ? 60 : 25);
            String title = (p.getBatchName() != null && !p.getBatchName().isBlank())
                    ? p.getCode() + " · " + p.getBatchName()
                    : "Nhập mua " + p.getCode();
            tasks.add(new TaskRecord(
                    "exec-proc-" + p.getId(), p.getAssigneeId(), proj.getId(), proj.getName(),
                    "EXECUTION", "Triển khai · B1 Nhập mua", title,
                    pct, p.getStatus(), p.getSupplierPromisedAt(), done, !done && isDatePast(p.getSupplierPromisedAt(), now)
            ));
        }

        for (DeliveryBatchEntity d : deliveries) {
            ProjectEntity proj = projMap.get(d.getProjectId());
            if (proj == null || d.getAssigneeId() == null) continue;
            boolean done = "delivered".equals(d.getStatus());
            int pct = done ? 100 : ("in_delivery".equals(d.getStatus()) ? 60 : 20);
            String title = (d.getBatchName() != null && !d.getBatchName().isBlank())
                    ? d.getCode() + " · " + d.getBatchName()
                    : "Giao nhận " + d.getCode();
            tasks.add(new TaskRecord(
                    "exec-del-" + d.getId(), d.getAssigneeId(), proj.getId(), proj.getName(),
                    "EXECUTION", "Triển khai · B2 Giao nhận", title,
                    pct, d.getStatus(), d.getPlannedDeliveryAt(), done, !done && isDatePast(d.getPlannedDeliveryAt(), now)
            ));
        }

        for (ConstructionTaskEntity c : constructions) {
            ProjectEntity proj = projMap.get(c.getProjectId());
            if (proj == null || c.getAssigneeId() == null) continue;
            boolean done = "da_xong".equals(c.getConstructionStatus()) && Boolean.TRUE.equals(c.getHandoverConfirmed());
            int pct = done ? 100 : ("dang_nhan_lam".equals(c.getConstructionStatus()) ? 50 : 0);
            String title = (c.getWorkTitle() != null && !c.getWorkTitle().isBlank())
                    ? c.getCode() + " · " + c.getWorkTitle()
                    : "Thi công " + c.getCode();
            tasks.add(new TaskRecord(
                    "exec-con-" + c.getId(), c.getAssigneeId(), proj.getId(), proj.getName(),
                    "EXECUTION", "Triển khai · B4 Thi công", title,
                    pct, c.getConstructionStatus(), c.getPromisedHandoverAt(), done, !done && isDatePast(c.getPromisedHandoverAt(), now)
            ));
        }

        for (AcceptanceDossierEntity a : acceptances) {
            ProjectEntity proj = projMap.get(a.getProjectId());
            if (proj == null || a.getAssigneeId() == null) continue;
            List<Map<String, Object>> reqDocs = a.getDocuments().stream()
                    .filter(d -> Boolean.TRUE.equals(d.get("isRequired"))).toList();
            long approved = reqDocs.stream().filter(d -> "da_duoc_duyet".equals(d.get("approvalStatus"))).count();
            boolean done = "completed".equals(a.getAcceptanceStatus());
            int pct = done ? 100 : (reqDocs.isEmpty() ? 0 : (int) Math.round((approved * 90.0) / reqDocs.size()));
            tasks.add(new TaskRecord(
                    "exec-acc-" + a.getId(), a.getAssigneeId(), proj.getId(), proj.getName(),
                    "EXECUTION", "Triển khai · B5 Nghiệm thu", "Bàn giao nghiệm thu " + proj.getCode(),
                    pct, a.getAcceptanceStatus(), proj.getDueDate(), done, !done && isDatePast(proj.getDueDate(), now)
            ));
        }

        for (ProjectTaskEntity pt : projectTasks) {
            ProjectEntity proj = projMap.get(pt.getProjectId());
            if (proj == null || pt.getAssigneeId() == null || pt.getAssigneeId().isBlank()) continue;
            if ("PRE_PROJECT".equalsIgnoreCase(pt.getPhase())
                    || (pt.getStepCode() != null && pt.getStepCode().toUpperCase(Locale.ROOT).startsWith("DT_"))) {
                continue;
            }
            boolean done = "completed".equals(pt.getStatus());
            int pct = done ? 100 : ("in_progress".equals(pt.getStatus()) ? 50 : 0);
            tasks.add(new TaskRecord(
                    "exec-ptask-" + pt.getId(), pt.getAssigneeId(), proj.getId(), proj.getName(),
                    "EXECUTION", "Kế hoạch · " + pt.getStepCode(), pt.getTitle(),
                    pct, pt.getStatus(), pt.getDueDate(), done, !done && isDatePast(pt.getDueDate(), now)
            ));
        }

        return tasks;
    }

    private List<Map<String, Object>> buildWorkloadPie(List<TaskRecord> tasks, Map<String, UserEntity> userMap, boolean activeOnly) {
        List<TaskRecord> filtered = activeOnly ? tasks.stream().filter(t -> !t.completed()).toList() : tasks;
        int total = filtered.size();
        if (total == 0) return List.of();

        Map<String, Integer> counts = new HashMap<>();
        for (TaskRecord t : filtered) {
            counts.merge(t.userId(), 1, Integer::sum);
        }

        return counts.entrySet().stream()
                .filter(e -> e.getValue() > 0)
                .sorted((a, b) -> Integer.compare(b.getValue(), a.getValue()))
                .map(e -> {
                    UserEntity u = userMap.get(e.getKey());
                    double share = safePercentDouble(e.getValue(), total, 1);
                    Map<String, Object> slice = new LinkedHashMap<>();
                    slice.put("userId", e.getKey());
                    slice.put("fullName", u != null ? u.getFullName() : e.getKey());
                    slice.put("taskCount", e.getValue());
                    slice.put("sharePercent", share);
                    slice.put("overloaded", share > OVERLOAD_THRESHOLD_PERCENT);
                    return slice;
                })
                .toList();
    }

    private List<Map<String, Object>> buildPersonnelProgress(List<TaskRecord> tasks, Map<String, UserEntity> userMap) {
        Map<String, List<TaskRecord>> grouped = new LinkedHashMap<>();
        for (TaskRecord t : tasks) {
            grouped.computeIfAbsent(t.userId(), k -> new ArrayList<>()).add(t);
        }

        return grouped.entrySet().stream()
                .map(e -> {
                    List<TaskRecord> list = e.getValue();
                    int total = list.size();
                    int completed = (int) list.stream().filter(TaskRecord::completed).count();
                    int overdue = (int) list.stream().filter(TaskRecord::overdue).count();
                    UserEntity u = userMap.get(e.getKey());

                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("userId", e.getKey());
                    item.put("fullName", u != null ? u.getFullName() : e.getKey());
                    item.put("totalTasks", total);
                    item.put("completedTasks", completed);
                    item.put("completionPercent", safePercentInt(completed, total));
                    item.put("overdueCount", overdue);
                    item.put("tasks", list.stream().map(TaskRecord::toDrilldownMap).toList());
                    return item;
                })
                .sorted((a, b) -> Integer.compare((Integer) b.get("totalTasks"), (Integer) a.get("totalTasks")))
                .toList();
    }

    private Map<String, Object> buildTwoPhaseProgress(
            List<BidPackageEntity> bids,
            List<ProjectAllocationEntity> allocs,
            List<ProcurementBatchEntity> procs,
            List<DeliveryBatchEntity> dels,
            List<ConstructionTaskEntity> cons,
            List<AcceptanceDossierEntity> accs
    ) {
        int bidCount = bids.size();
        int b1Done = (int) bids.stream().filter(b -> "thanh_cong".equals(b.getStep1().get("result"))).count();
        int b2Done = (int) bids.stream().filter(b -> "completed".equals(b.getStep2().get("status"))).count();
        int b3Done = (int) bids.stream().filter(b -> "duyet".equals(b.getStep3().get("result"))).count();
        int b4Done = (int) bids.stream().filter(b -> "da_ky".equals(b.getStep4().get("signStatus"))).count();

        List<Map<String, Object>> preSteps = List.of(
                stepBucket("B1_BAO_GIA", "B1 Báo giá", b1Done, Math.max(0, bidCount - b1Done)),
                stepBucket("B2_DU_TOAN", "B2 Lập dự toán", b2Done, Math.max(0, bidCount - b2Done)),
                stepBucket("B3_DAU_THAU", "B3 Đấu thầu", b3Done, Math.max(0, bidCount - b3Done)),
                stepBucket("B4_HOP_DONG", "B4 Ký hợp đồng", b4Done, Math.max(0, bidCount - b4Done))
        );
        int preDone = b1Done + b2Done + b3Done + b4Done;
        int preTotal = bidCount * 4;

        Map<String, Object> prePhase = new LinkedHashMap<>();
        prePhase.put("hasLinkedBid", bidCount > 0);
        prePhase.put("total", preTotal);
        prePhase.put("completed", preDone);
        prePhase.put("pending", Math.max(0, preTotal - preDone));
        prePhase.put("completionPercent", safePercentInt(preDone, preTotal));
        prePhase.put("byStep", preSteps);

        int procDone = (int) procs.stream().filter(p -> "received".equals(p.getStatus())).count();
        int delDone = (int) dels.stream().filter(d -> "delivered".equals(d.getStatus())).count();
        int routedAllocs = (int) allocs.stream()
                .filter(a -> !"pending_purchase".equals(a.getFulfillmentStatus()) && !"purchased".equals(a.getFulfillmentStatus())).count();
        int conDone = (int) cons.stream()
                .filter(c -> "da_xong".equals(c.getConstructionStatus()) && Boolean.TRUE.equals(c.getHandoverConfirmed())).count();
        List<Map<String, Object>> reqAccDocs = accs.stream()
                .flatMap(a -> a.getDocuments().stream())
                .filter(d -> Boolean.TRUE.equals(d.get("isRequired"))).toList();
        int accDone = (int) reqAccDocs.stream().filter(d -> "da_duoc_duyet".equals(d.get("approvalStatus"))).count();

        List<Map<String, Object>> execSteps = List.of(
                stepBucket("B1_NHAP_MUA", "B1 Nhập mua", procDone, Math.max(0, procs.size() - procDone)),
                stepBucket("B2_GIAO_NHAN", "B2 Giao nhận", delDone, Math.max(0, dels.size() - delDone)),
                stepBucket("B3_PHAN_LOAI_LD", "B3 Phân loại LĐ", routedAllocs, Math.max(0, allocs.size() - routedAllocs)),
                stepBucket("B4_THI_CONG", "B4 Thi công (Có LĐ)", conDone, Math.max(0, cons.size() - conDone)),
                stepBucket("B5_NGHIEM_THU", "B5 Nghiệm thu", accDone, Math.max(0, reqAccDocs.size() - accDone))
        );
        int execDone = procDone + delDone + routedAllocs + conDone + accDone;
        int execTotal = procs.size() + dels.size() + allocs.size() + cons.size() + reqAccDocs.size();

        Map<String, Object> execPhase = new LinkedHashMap<>();
        execPhase.put("total", execTotal);
        execPhase.put("completed", execDone);
        execPhase.put("pending", Math.max(0, execTotal - execDone));
        execPhase.put("completionPercent", safePercentInt(execDone, execTotal));
        execPhase.put("byStep", execSteps);

        return Map.of("preProject", prePhase, "execution", execPhase);
    }

    private Map<String, Object> buildExternalCosts(
            List<ProjectEntity> projects,
            List<DeliveryBatchEntity> deliveries,
            List<ConstructionTaskEntity> constructions
    ) {
        Map<String, ProjectEntity> projMap = projects.stream().collect(Collectors.toMap(ProjectEntity::getId, p -> p, (a, b) -> a));
        Map<String, double[]> sumsByProj = new LinkedHashMap<>();
        for (ProjectEntity p : projects) {
            sumsByProj.put(p.getId(), new double[4]); // 0: ship, 1: delExtra, 2: labor, 3: allow
        }
        List<Map<String, Object>> extraItems = new ArrayList<>();

        for (DeliveryBatchEntity d : deliveries) {
            double[] arr = sumsByProj.get(d.getProjectId());
            if (arr == null) continue;
            ProjectEntity proj = projMap.get(d.getProjectId());
            arr[0] += d.getShippingCost() != null ? d.getShippingCost() : 0.0;
            for (Map<String, Object> ex : d.getExtraCosts()) {
                double amt = asDouble(ex.get("amount"));
                arr[1] += amt;
                if (amt > 0) {
                    extraItems.add(Map.of(
                            "id", String.valueOf(ex.getOrDefault("id", "del-ex-" + d.getId())),
                            "projectId", d.getProjectId(),
                            "projectName", proj.getName(),
                            "stepLabel", "B2 Giao nhận (" + d.getCode() + ")",
                            "name", String.valueOf(ex.getOrDefault("name", "")),
                            "amount", amt,
                            "note", String.valueOf(ex.getOrDefault("note", ""))
                    ));
                }
            }
        }

        for (ConstructionTaskEntity c : constructions) {
            double[] arr = sumsByProj.get(c.getProjectId());
            if (arr == null) continue;
            ProjectEntity proj = projMap.get(c.getProjectId());
            arr[2] += c.getLaborCost() != null ? c.getLaborCost() : 0.0;
            for (Map<String, Object> ex : c.getAllowanceExtraCosts()) {
                double amt = asDouble(ex.get("amount"));
                arr[3] += amt;
                if (amt > 0) {
                    extraItems.add(Map.of(
                            "id", String.valueOf(ex.getOrDefault("id", "con-ex-" + c.getId())),
                            "projectId", c.getProjectId(),
                            "projectName", proj.getName(),
                            "stepLabel", "B4 Thi công (" + c.getCode() + ")",
                            "name", String.valueOf(ex.getOrDefault("name", "")),
                            "amount", amt,
                            "note", String.valueOf(ex.getOrDefault("note", ""))
                    ));
                }
            }
        }

        double shipAll = 0, delExAll = 0, laborAll = 0, allowAll = 0, budgetAll = 0, valueAll = 0;
        List<Map<String, Object>> byProject = new ArrayList<>();
        for (ProjectEntity p : projects) {
            double[] arr = sumsByProj.get(p.getId());
            double grand = arr[0] + arr[1] + arr[2] + arr[3];
            double pBudget = p.getExternalCostBudget() != null ? p.getExternalCostBudget() : 0.0;
            double pValue = p.getTotalBudget() != null ? p.getTotalBudget() : 0.0;
            double ratio = safePercentDouble(grand, pValue, 2);
            boolean over = (pBudget > 0 && grand > pBudget) || ratio > DEFAULT_COST_ALERT_RATIO_PERCENT;

            shipAll += arr[0];
            delExAll += arr[1];
            laborAll += arr[2];
            allowAll += arr[3];
            budgetAll += pBudget;
            valueAll += pValue;

            Map<String, Object> pb = new LinkedHashMap<>();
            pb.put("projectId", p.getId());
            pb.put("projectName", p.getName());
            pb.put("shippingTotal", arr[0]);
            pb.put("deliveryExtraTotal", arr[1]);
            pb.put("constructionLaborTotal", arr[2]);
            pb.put("constructionAllowanceTotal", arr[3]);
            pb.put("grandTotal", grand);
            pb.put("budgetAmount", pBudget);
            pb.put("projectValueTotal", pValue);
            pb.put("costRatioPercent", ratio);
            pb.put("isOverBudget", over);
            byProject.add(pb);
        }
        byProject.sort((a, b) -> Double.compare((Double) b.get("grandTotal"), (Double) a.get("grandTotal")));

        double grandAll = shipAll + delExAll + laborAll + allowAll;
        double ratioAll = safePercentDouble(grandAll, valueAll, 2);
        boolean overAll = (budgetAll > 0 && grandAll > budgetAll) || ratioAll > DEFAULT_COST_ALERT_RATIO_PERCENT;

        List<Map<String, Object>> topExtra = extraItems.stream()
                .sorted((a, b) -> Double.compare((Double) b.get("amount"), (Double) a.get("amount")))
                .limit(TOP_EXTRA_ITEMS_LIMIT)
                .toList();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("shippingTotal", shipAll);
        out.put("deliveryExtraTotal", delExAll);
        out.put("constructionLaborTotal", laborAll);
        out.put("constructionAllowanceTotal", allowAll);
        out.put("grandTotal", grandAll);
        out.put("budgetAmount", budgetAll);
        out.put("projectValueTotal", valueAll);
        out.put("costRatioPercent", ratioAll);
        out.put("isOverBudget", overAll);
        out.put("topExtraItems", topExtra);
        out.put("byProject", byProject);
        return out;
    }

    private Map<String, Object> buildGoodsFunnel(
            List<ProjectAllocationEntity> allocs,
            List<ProcurementBatchEntity> procs,
            List<DeliveryBatchEntity> dels,
            List<ConstructionTaskEntity> cons
    ) {
        int totalBatches = 0, purchasedBatches = 0, deliveredBatches = 0, offsiteBatches = 0;
        int nonTotalBatches = 0, nonDoneBatches = 0;
        int insTotalBatches = 0, insWaitBatches = 0, insProgBatches = 0, insDoneBatches = 0, insFailBatches = 0;

        Set<String> usedDelIds = new java.util.HashSet<>();
        for (ProcurementBatchEntity p : procs) {
            totalBatches++;
            if ("received".equals(p.getStatus())) purchasedBatches++;
            List<DeliveryBatchEntity> linkedDels = dels.stream().filter(d -> p.getId().equals(d.getProcurementBatchId())).toList();
            linkedDels.forEach(d -> usedDelIds.add(d.getId()));
            boolean delivered = linkedDels.stream().anyMatch(d -> "delivered".equals(d.getStatus()));
            if (delivered) deliveredBatches++;
            boolean hasOffsite = linkedDels.stream().anyMatch(d -> (d.getOffsiteStoredPercent() != null && d.getOffsiteStoredPercent() > 0)
                    || d.getItems().stream().anyMatch(it -> asInt(it.get("offsiteStoredQty")) > 0));
            if (hasOffsite) offsiteBatches++;

            if (Boolean.FALSE.equals(p.getRequiresInstallation())) {
                nonTotalBatches++;
                if (delivered) nonDoneBatches++;
            } else {
                insTotalBatches++;
                if (delivered) {
                    Set<String> delIds = linkedDels.stream().map(DeliveryBatchEntity::getId).collect(Collectors.toSet());
                    List<ConstructionTaskEntity> relCons = cons.stream()
                            .filter(c -> p.getId().equals(c.getProcurementBatchId()) || (c.getDeliveryBatchId() != null && delIds.contains(c.getDeliveryBatchId())))
                            .toList();
                    if (relCons.stream().anyMatch(c -> "khong_lam_duoc".equals(c.getConstructionStatus()))) insFailBatches++;
                    else if (!relCons.isEmpty() && relCons.stream().allMatch(c -> "da_xong".equals(c.getConstructionStatus()) && Boolean.TRUE.equals(c.getHandoverConfirmed()))) insDoneBatches++;
                    else if (!relCons.isEmpty()) insProgBatches++;
                    else insWaitBatches++;
                }
            }
        }
        for (DeliveryBatchEntity d : dels) {
            if (usedDelIds.contains(d.getId())) continue;
            totalBatches++;
            boolean delivered = "delivered".equals(d.getStatus());
            if (delivered) deliveredBatches++;
            boolean hasOffsite = (d.getOffsiteStoredPercent() != null && d.getOffsiteStoredPercent() > 0)
                    || d.getItems().stream().anyMatch(it -> asInt(it.get("offsiteStoredQty")) > 0);
            if (hasOffsite) offsiteBatches++;
            if (Boolean.FALSE.equals(d.getRequiresInstallation())) {
                nonTotalBatches++;
                if (delivered) nonDoneBatches++;
            } else {
                insTotalBatches++;
                if (delivered) {
                    List<ConstructionTaskEntity> relCons = cons.stream().filter(c -> d.getId().equals(c.getDeliveryBatchId())).toList();
                    if (relCons.stream().anyMatch(c -> "khong_lam_duoc".equals(c.getConstructionStatus()))) insFailBatches++;
                    else if (!relCons.isEmpty() && relCons.stream().allMatch(c -> "da_xong".equals(c.getConstructionStatus()) && Boolean.TRUE.equals(c.getHandoverConfirmed()))) insDoneBatches++;
                    else if (!relCons.isEmpty()) insProgBatches++;
                    else insWaitBatches++;
                }
            }
        }

        Map<String, Integer> purchasedMap = new HashMap<>();
        for (ProcurementBatchEntity p : procs) {
            if (!"received".equals(p.getStatus())) continue;
            for (Map<String, Object> it : p.getItems()) {
                purchasedMap.merge(asString(it.get("allocationId")), asInt(it.get("qty")), Integer::sum);
            }
        }
        int siteReceived = 0, offsiteStored = 0;
        for (DeliveryBatchEntity d : dels) {
            if (!"delivered".equals(d.getStatus())) continue;
            for (Map<String, Object> it : d.getItems()) {
                siteReceived += asInt(it.get("siteReceivedQty"));
                offsiteStored += asInt(it.get("offsiteStoredQty"));
            }
        }
        int total = 0, purchased = 0, nonTotal = 0, nonDone = 0;
        int insTotal = 0, insWait = 0, insProg = 0, insDone = 0, insFail = 0;
        for (ProjectAllocationEntity a : allocs) {
            int qty = a.getTotalQty() != null ? a.getTotalQty() : 0;
            total += qty;
            purchased += Math.min(qty, purchasedMap.getOrDefault(a.getId(), 0));
            String st = a.getFulfillmentStatus();
            if (Boolean.FALSE.equals(a.getRequiresInstallation())) {
                nonTotal += qty;
                if ("completed".equals(st) || "accepted".equals(st)) nonDone += qty;
                continue;
            }
            insTotal += qty;
            if ("waiting_installation".equals(st)) insWait += qty;
            else if ("installing".equals(st)) insProg += qty;
            else if ("completed".equals(st) || "accepted".equals(st)) insDone += qty;
            else if ("installation_failed".equals(st)) insFail += qty;
        }

        Map<String, Object> funnel = new LinkedHashMap<>();
        funnel.put("unitMode", "BATCH");
        funnel.put("totalBatches", totalBatches);
        funnel.put("purchasedBatches", purchasedBatches);
        funnel.put("deliveredBatches", deliveredBatches);
        funnel.put("offsiteStoredBatches", offsiteBatches);
        funnel.put("nonInstallTotalBatches", nonTotalBatches);
        funnel.put("nonInstallDoneBatches", nonDoneBatches);
        funnel.put("installTotalBatches", insTotalBatches);
        funnel.put("installWaitingBatches", insWaitBatches);
        funnel.put("installInProgressBatches", insProgBatches);
        funnel.put("installDoneBatches", insDoneBatches);
        funnel.put("installFailedBatches", insFailBatches);
        funnel.put("totalQty", total);
        funnel.put("purchasedQty", purchased);
        funnel.put("siteReceivedQty", siteReceived);
        funnel.put("offsiteStoredQty", offsiteStored);
        funnel.put("nonInstallTotalQty", nonTotal);
        funnel.put("nonInstallCompletedQty", nonDone);
        funnel.put("installTotalQty", insTotal);
        funnel.put("installWaitingQty", insWait);
        funnel.put("installInProgressQty", insProg);
        funnel.put("installDoneQty", insDone);
        funnel.put("installFailedQty", insFail);
        return funnel;
    }

    private List<Map<String, Object>> buildRiskAlerts(
            List<ProjectEntity> projects,
            List<ProcurementBatchEntity> procs,
            List<DeliveryBatchEntity> dels,
            List<ConstructionTaskEntity> cons,
            List<AcceptanceDossierEntity> accs,
            Instant now
    ) {
        Map<String, ProjectEntity> projMap = projects.stream().collect(Collectors.toMap(ProjectEntity::getId, p -> p, (a, b) -> a));
        List<Map<String, Object>> alerts = new ArrayList<>();

        for (ProcurementBatchEntity p : procs) {
            ProjectEntity proj = projMap.get(p.getProjectId());
            if (proj == null) continue;
            if (!"received".equals(p.getStatus()) && isDatePast(p.getSupplierPromisedAt(), now)) {
                alerts.add(risk("risk-b1-" + p.getId(), "high", "B1", proj, "NCC trễ hạn giao đợt " + p.getCode(),
                        "Hẹn giao " + p.getSupplierPromisedAt() + ", hiện đang " + p.getStatus() + "."));
            }
        }
        for (DeliveryBatchEntity d : dels) {
            ProjectEntity proj = projMap.get(d.getProjectId());
            if (proj == null) continue;
            int offsitePct = d.getOffsiteStoredPercent() != null ? d.getOffsiteStoredPercent() : 0;
            int offsite = d.getItems().stream().mapToInt(it -> asInt(it.get("offsiteStoredQty"))).sum();
            if (offsitePct > 0 || offsite > 0) {
                String label = offsitePct > 0
                        ? offsitePct + "% lô " + (d.getBatchName().isBlank() ? d.getCode() : d.getBatchName())
                        : offsite + " đơn vị (" + d.getCode() + ")";
                String detail = !d.getOffsiteWarehouseNote().isBlank()
                        ? d.getOffsiteWarehouseNote()
                        : (d.getIncidentNote().isBlank() ? "Cần điều chuyển hàng gửi kho tạm." : d.getIncidentNote());
                alerts.add(risk("risk-b2-off-" + d.getId(), "medium", "B2", proj,
                        "Phát sinh gửi kho tạm " + label,
                        detail));
            }
        }
        for (ConstructionTaskEntity c : cons) {
            ProjectEntity proj = projMap.get(c.getProjectId());
            if (proj == null) continue;
            if ("khong_lam_duoc".equals(c.getConstructionStatus())) {
                alerts.add(risk("risk-b4-fail-" + c.getId(), "high", "B4", proj,
                        "Thi công " + c.getCode() + " báo \"Không làm được\"",
                        c.getIssueReason().isBlank() ? "Cần Leader điều phối đội thợ thay thế." : c.getIssueReason()));
            } else if (!"da_xong".equals(c.getConstructionStatus()) && isDatePast(c.getPromisedHandoverAt(), now)) {
                alerts.add(risk("risk-b4-late-" + c.getId(), "high", "B4", proj,
                        "Thi công " + c.getCode() + " trễ hạn thợ cam kết",
                        "Hạn cam kết " + c.getPromisedHandoverAt() + "."));
            }
            if (Boolean.TRUE.equals(c.getUsesExternalWorkers()) && c.getPaymentCommitmentFiles().isEmpty()) {
                alerts.add(risk("risk-b4-nctm-" + c.getId(), "high", "B4", proj,
                        "Thiếu Cam kết thanh toán NCTM (" + c.getCode() + ")",
                        "Phiếu có dùng Nhân công thuê ngoài nhưng chưa tải văn bản cam kết."));
            }
        }
        for (AcceptanceDossierEntity a : accs) {
            ProjectEntity proj = projMap.get(a.getProjectId());
            if (proj == null) continue;
            List<Map<String, Object>> pendingDocs = a.getDocuments().stream()
                    .filter(d -> Boolean.TRUE.equals(d.get("isRequired")) && !"da_duoc_duyet".equals(d.get("approvalStatus")))
                    .toList();
            if (!pendingDocs.isEmpty()) {
                alerts.add(risk("risk-b5-" + a.getId(), "medium", "B5", proj,
                        "Còn " + pendingDocs.size() + " hồ sơ BGNThu chưa được duyệt",
                        pendingDocs.stream().map(d -> String.valueOf(d.get("name"))).collect(Collectors.joining(", "))));
            }
        }
        alerts.sort(Comparator.comparingInt(a -> "high".equals(a.get("severity")) ? 0 : 1));
        return alerts;
    }

    private List<Map<String, Object>> buildExceptionItems(
            List<ProjectAllocationEntity> allocs,
            List<ProductEntity> products,
            List<DeliveryBatchEntity> deliveries
    ) {
        Map<String, ProductEntity> prodMap = products.stream()
                .collect(Collectors.toMap(ProductEntity::getId, p -> p, (a, b) -> a));
        Map<String, Integer> offsiteQtyMap = new HashMap<>();
        Map<String, String> offsiteNoteMap = new HashMap<>();

        for (DeliveryBatchEntity d : deliveries) {
            for (Map<String, Object> item : d.getItems()) {
                String aId = asString(item.get("allocationId"));
                int offQty = asInt(item.get("offsiteStoredQty"));
                if (aId == null || offQty <= 0) continue;
                offsiteQtyMap.merge(aId, offQty, Integer::sum);
                if (!offsiteNoteMap.containsKey(aId)) {
                    String itemNote = asString(item.get("offsiteWarehouseNote"));
                    String fallback = !d.getOffsiteWarehouseNote().isBlank() ? d.getOffsiteWarehouseNote() : d.getIncidentNote();
                    offsiteNoteMap.put(aId, (itemNote != null && !itemNote.isBlank()) ? itemNote : fallback);
                }
            }
        }

        List<Map<String, Object>> out = new ArrayList<>();
        for (ProjectAllocationEntity a : allocs) {
            int totalQty = a.getTotalQty() != null ? a.getTotalQty() : 0;
            int receivedQty = a.getReceivedQty() != null ? a.getReceivedQty() : 0;
            int offQty = offsiteQtyMap.getOrDefault(a.getId(), 0);
            String st = a.getFulfillmentStatus();
            boolean isFailed = "installation_failed".equals(st);
            boolean isDone = "completed".equals(st) || "accepted".equals(st);

            String issueType = null;
            String issueLabel = "";
            int priority = 3;
            if (isFailed) {
                issueType = "INSTALL_FAILED";
                issueLabel = "Vướng mắc lắp đặt (B4)";
                priority = 0;
            } else if (offQty > 0) {
                issueType = "OFFSITE_WAREHOUSE";
                issueLabel = "Đang gửi kho tạm " + offQty + "/" + totalQty;
                priority = 1;
            } else if (!isDone && receivedQty < totalQty) {
                issueType = "SHORT_DELIVERY";
                issueLabel = "Chưa giao đủ (" + receivedQty + "/" + totalQty + ")";
                priority = 2;
            }
            if (issueType == null) continue;

            ProductEntity p = prodMap.get(a.getProductId());
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("allocationId", a.getId());
            row.put("productId", a.getProductId());
            row.put("productName", p != null ? p.getName() : a.getProductId());
            row.put("sku", p != null ? p.getSku() : "");
            row.put("unit", p != null ? p.getUnit() : "");
            row.put("requiresInstallation", !Boolean.FALSE.equals(a.getRequiresInstallation()));
            row.put("totalQty", totalQty);
            row.put("receivedQty", receivedQty);
            row.put("offsiteStoredQty", offQty);
            row.put("offsiteWarehouseNote", offsiteNoteMap.getOrDefault(a.getId(), ""));
            row.put("fulfillmentStatus", st);
            row.put("issueType", issueType);
            row.put("issueLabel", issueLabel);
            row.put("_priority", priority);
            out.add(row);
        }

        out.sort(Comparator.comparingInt(m -> (Integer) m.get("_priority")));
        out.forEach(m -> m.remove("_priority"));
        return out;
    }

    private Map<String, Object> risk(String id, String severity, String stepCode, ProjectEntity proj, String title, String detail) {
        return Map.of(
                "id", id,
                "severity", severity,
                "stepCode", stepCode,
                "projectId", proj.getId(),
                "projectName", proj.getName(),
                "title", title,
                "detail", detail
        );
    }

    private Map<String, Object> stepBucket(String code, String label, int completed, int pending) {
        return Map.of("stepCode", code, "label", label, "completed", completed, "pending", pending);
    }

    private boolean matchesPeriod(String dateStr, String period, OffsetDateTime nowVn) {
        if ("all".equals(period) || dateStr == null || dateStr.isBlank()) {
            return true;
        }
        try {
            OffsetDateTime target = ValidationUtils.parseIsoOrDate(dateStr, "Ngày").atOffset(ValidationUtils.VN_ZONE_OFFSET);
            if (target.getYear() != nowVn.getYear()) return false;
            if ("year".equals(period)) return true;
            if ("month".equals(period)) return target.getMonthValue() == nowVn.getMonthValue();
            if ("quarter".equals(period)) return (target.getMonthValue() - 1) / 3 == (nowVn.getMonthValue() - 1) / 3;
            return true;
        } catch (Exception ex) {
            return true;
        }
    }

    private boolean isDatePast(String dateStr, Instant now) {
        if (dateStr == null || dateStr.isBlank()) return false;
        try {
            return ValidationUtils.parseIsoOrDate(dateStr, "Ngày").isBefore(now);
        } catch (Exception ex) {
            return false;
        }
    }

    private int safePercentInt(double part, double total) {
        if (total <= 0.0) return 0;
        return (int) Math.round((part / total) * 100.0);
    }

    private double safePercentDouble(double part, double total, int decimals) {
        if (total <= 0.0) return 0.0;
        double scale = Math.pow(10, decimals);
        return Math.round(((part / total) * 100.0) * scale) / scale;
    }

    private String asString(Object val) { return val == null ? null : String.valueOf(val); }
    private int asInt(Object val) {
        if (val == null) return 0;
        if (val instanceof Number n) return n.intValue();
        try { return Integer.parseInt(String.valueOf(val)); } catch (NumberFormatException ex) { return 0; }
    }
    private double asDouble(Object val) {
        if (val == null) return 0.0;
        if (val instanceof Number n) return n.doubleValue();
        try { return Double.parseDouble(String.valueOf(val)); } catch (NumberFormatException ex) { return 0.0; }
    }
}

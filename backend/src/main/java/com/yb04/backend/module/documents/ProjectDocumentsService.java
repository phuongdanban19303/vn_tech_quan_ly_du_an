package com.yb04.backend.module.documents;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.AcceptanceDossierEntity;
import com.yb04.backend.entity.BidPackageEntity;
import com.yb04.backend.entity.ConstructionTaskEntity;
import com.yb04.backend.entity.DeliveryBatchEntity;
import com.yb04.backend.entity.ProcurementBatchEntity;
import com.yb04.backend.entity.ProjectDocumentEntity;
import org.springframework.http.HttpStatus;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.projects.ProjectsService;
import com.yb04.backend.module.users.UsersService;
import com.yb04.backend.repository.AcceptanceDossierRepository;
import com.yb04.backend.repository.BidPackageRepository;
import com.yb04.backend.repository.ConstructionTaskRepository;
import com.yb04.backend.repository.DeliveryBatchRepository;
import com.yb04.backend.repository.ProcurementBatchRepository;
import com.yb04.backend.repository.ProjectDocumentRepository;
import com.yb04.backend.repository.ProjectRepository;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectDocumentsService {
    private static final Set<String> VALID_PHASES = Set.of("PRE_PROJECT", "EXECUTION");
    private static final Set<String> VALID_STEPS = Set.of(
            "DT_B1", "DT_B2", "DT_B3", "DT_B4",
            "B1", "B2", "B3", "B4", "B5", "CHUNG"
    );

    private static final Map<String, String> DOC_TYPE_LABELS = Map.of(
            "HD_VAO", "Hóa đơn đầu vào",
            "CO", "Chứng nhận xuất xứ (CO)",
            "CQ", "Chứng nhận chất lượng (CQ)",
            "CO_CQ", "Chứng nhận CO-CQ",
            "GTCNXX", "Giấy chứng nhận xuất xưởng",
            "BAO_HANH", "Phiếu bảo hành",
            "BIEN_BAN_BAN_GIAO", "Biên bản bàn giao",
            "KHAC", "Tài liệu khác"
    );

    private final ProjectDocumentRepository documentRepository;
    private final ProjectRepository projectRepository;
    private final BidPackageRepository bidPackageRepository;
    private final ProcurementBatchRepository procurementRepository;
    private final DeliveryBatchRepository deliveryRepository;
    private final ConstructionTaskRepository constructionRepository;
    private final AcceptanceDossierRepository acceptanceRepository;
    private final ProjectsService projectsService;
    private final UsersService usersService;
    private final AuthService authService;

    public ProjectDocumentsService(
            ProjectDocumentRepository documentRepository,
            ProjectRepository projectRepository,
            BidPackageRepository bidPackageRepository,
            ProcurementBatchRepository procurementRepository,
            DeliveryBatchRepository deliveryRepository,
            ConstructionTaskRepository constructionRepository,
            AcceptanceDossierRepository acceptanceRepository,
            ProjectsService projectsService,
            UsersService usersService,
            AuthService authService
    ) {
        this.documentRepository = documentRepository;
        this.projectRepository = projectRepository;
        this.bidPackageRepository = bidPackageRepository;
        this.procurementRepository = procurementRepository;
        this.deliveryRepository = deliveryRepository;
        this.constructionRepository = constructionRepository;
        this.acceptanceRepository = acceptanceRepository;
        this.projectsService = projectsService;
        this.usersService = usersService;
        this.authService = authService;
    }

    public List<ProjectDocumentEntity> listAllAccessible() {
        List<ProjectEntity> accessibleProjects = authService.filterAccessibleProjects(null, projectRepository.findAll());
        Set<String> projIds = accessibleProjects.stream().map(ProjectEntity::getId).collect(Collectors.toSet());
        List<BidPackageEntity> accessibleBids = authService.filterAccessibleBidPackages(bidPackageRepository.findAll());
        Set<String> bidIds = accessibleBids.stream().map(BidPackageEntity::getId).collect(Collectors.toSet());

        List<ProjectDocumentEntity> result = new ArrayList<>(documentRepository.findAll().stream()
                .filter(d -> (d.getProjectId() != null && projIds.contains(d.getProjectId()))
                        || (d.getBidPackageId() != null && bidIds.contains(d.getBidPackageId())))
                .toList());

        // Aggregate existing uploaded files from Bidding (DT_B1..DT_B4)
        for (BidPackageEntity bid : accessibleBids) {
            appendStepFiles(result, null, bid.getId(), "PRE_PROJECT", "DT_B1", bid.getStep1(), bid.getCreatedBy(), bid.getCreatedAt());
            appendStepFiles(result, null, bid.getId(), "PRE_PROJECT", "DT_B2", bid.getStep2(), bid.getCreatedBy(), bid.getCreatedAt());
            appendStepFiles(result, null, bid.getId(), "PRE_PROJECT", "DT_B3", bid.getStep3(), bid.getCreatedBy(), bid.getCreatedAt());
            appendStepFiles(result, null, bid.getId(), "PRE_PROJECT", "DT_B4", bid.getStep4(), bid.getCreatedBy(), bid.getCreatedAt());
        }

        // Aggregate existing uploaded files from Fulfillment (B1, B2, B4, B5)
        for (ProcurementBatchEntity proc : procurementRepository.findAll()) {
            if (!projIds.contains(proc.getProjectId())) continue;
            if (proc.getItemListFile() != null) {
                result.add(buildSourceDoc(
                        "src-proc-list-" + proc.getId(),
                        proc.getProjectId(), null, proc.getId(),
                        "EXECUTION", "B1", "KHAC",
                        "Bảng kê mặt hàng — " + firstNonBlank(proc.getBatchName(), proc.getCode()),
                        proc.getAssigneeId(), proc.getSupplierPromisedAt(), proc.getItemListFile(), proc.getOrderedAt()
                ));
            }
            int idx = 0;
            for (Map<String, Object> doc : proc.getDocuments() != null ? proc.getDocuments() : List.<Map<String, Object>>of()) {
                idx++;
                String docType = doc.get("docType") != null ? String.valueOf(doc.get("docType")) : "KHAC";
                result.add(buildSourceDoc(
                        "src-proc-doc-" + proc.getId() + "-" + idx,
                        proc.getProjectId(), null, proc.getId(),
                        "EXECUTION", "B1", docType,
                        DOC_TYPE_LABELS.getOrDefault(docType, docType) + " — " + firstNonBlank(proc.getBatchName(), proc.getCode()),
                        proc.getAssigneeId(), proc.getSupplierPromisedAt(), doc, proc.getOrderedAt()
                ));
            }
        }

        for (DeliveryBatchEntity del : deliveryRepository.findAll()) {
            if (!projIds.contains(del.getProjectId())) continue;
            int idx = 0;
            for (Map<String, Object> file : del.getHandoverReceiptFiles() != null ? del.getHandoverReceiptFiles() : List.<Map<String, Object>>of()) {
                idx++;
                result.add(buildSourceDoc(
                        "src-del-" + del.getId() + "-" + idx,
                        del.getProjectId(), null, null,
                        "EXECUTION", "B2", "BIEN_BAN_BAN_GIAO",
                        "Biên bản giao nhận — " + firstNonBlank(del.getBatchName(), del.getCode()),
                        del.getAssigneeId(), del.getPlannedDeliveryAt(), file, del.getDeliveredAt()
                ));
            }
        }

        for (ConstructionTaskEntity con : constructionRepository.findAll()) {
            if (!projIds.contains(con.getProjectId())) continue;
            int idx = 0;
            for (Map<String, Object> file : con.getPaymentCommitmentFiles() != null ? con.getPaymentCommitmentFiles() : List.<Map<String, Object>>of()) {
                idx++;
                result.add(buildSourceDoc(
                        "src-con-" + con.getId() + "-" + idx,
                        con.getProjectId(), null, null,
                        "EXECUTION", "B4", "KHAC",
                        "Cam kết thanh toán NCTM — " + firstNonBlank(con.getWorkTitle(), con.getCode()),
                        con.getAssigneeId(), con.getPromisedHandoverAt(), file, con.getCompletedAt()
                ));
            }
        }

        for (AcceptanceDossierEntity acc : acceptanceRepository.findAll()) {
            if (!projIds.contains(acc.getProjectId())) continue;
            int idx = 0;
            for (Map<String, Object> doc : acc.getDocuments() != null ? acc.getDocuments() : List.<Map<String, Object>>of()) {
                idx++;
                String fileName = doc.get("fileName") != null ? String.valueOf(doc.get("fileName")) : "Hồ sơ nghiệm thu #" + idx;
                result.add(buildSourceDoc(
                        "src-acc-" + acc.getId() + "-" + idx,
                        acc.getProjectId(), null, null,
                        "EXECUTION", "B5", "BIEN_BAN_NGHIEM_THU",
                        "Hồ sơ nghiệm thu: " + fileName,
                        acc.getAssigneeId(), null, doc, acc.getCompletedAt()
                ));
            }
        }

        return result;
    }

    private void appendStepFiles(
            List<ProjectDocumentEntity> out,
            String projectId,
            String bidPackageId,
            String phase,
            String stepCode,
            Map<String, Object> stepMap,
            String defaultAssigneeId,
            String createdAt
    ) {
        if (stepMap == null) return;
        String defaultDocType = switch (stepCode) {
            case "DT_B1" -> "BAO_GIA";
            case "DT_B2" -> "DU_TOAN";
            case "DT_B3" -> "HO_SO_THAU";
            case "DT_B4" -> "HOP_DONG";
            default -> "KHAC";
        };
        String stepAssigneeId = switch (stepCode) {
            case "DT_B4" -> firstNonBlank(asString(stepMap.get("signerId")), defaultAssigneeId);
            default -> firstNonBlank(asString(stepMap.get("assigneeId")), defaultAssigneeId);
        };

        // Direct files array (DT_B1, DT_B2, DT_B4, or optional flat files on DT_B3)
        Object rawFiles = stepMap.get("files");
        if (rawFiles instanceof List<?> files) {
            int idx = 0;
            for (Object item : files) {
                if (!(item instanceof Map<?, ?> rawFile)) continue;
                idx++;
                Map<String, Object> file = copyMap(rawFile);
                String fileName = file.get("fileName") != null ? String.valueOf(file.get("fileName")) : ("Tài liệu " + stepCode + " #" + idx);
                String docType = file.get("docType") != null && !String.valueOf(file.get("docType")).isBlank()
                        ? String.valueOf(file.get("docType"))
                        : defaultDocType;
                String uploaderOrOwner = firstNonBlank(asString(file.get("uploadedBy")), stepAssigneeId);
                out.add(buildSourceDoc(
                        "src-bid-" + bidPackageId + "-" + stepCode + "-" + idx,
                        projectId, bidPackageId, null,
                        phase, stepCode, docType,
                        fileName,
                        uploaderOrOwner, null, file, createdAt
                ));
            }
        }

        // Nested requiredDocuments[*].files (DT_B3 Checklist 6 bộ hồ sơ)
        if ("DT_B3".equals(stepCode) && stepMap.get("requiredDocuments") instanceof List<?> reqDocs) {
            int docIdx = 0;
            for (Object rawDoc : reqDocs) {
                if (!(rawDoc instanceof Map<?, ?> docMap)) continue;
                docIdx++;
                Object docFilesObj = docMap.get("files");
                if (!(docFilesObj instanceof List<?> docFiles) || docFiles.isEmpty()) continue;

                String docId = docMap.get("id") != null && !String.valueOf(docMap.get("id")).isBlank()
                        ? String.valueOf(docMap.get("id")).trim()
                        : ("doc" + docIdx);
                String docName = docMap.get("name") != null ? String.valueOf(docMap.get("name")).trim() : ("Hồ sơ #" + docIdx);
                String docOwner = firstNonBlank(asString(docMap.get("ownerId")), stepAssigneeId);
                String docDue = asString(docMap.get("targetDueAt"));

                int fileIdx = 0;
                for (Object item : docFiles) {
                    if (!(item instanceof Map<?, ?> rawFile)) continue;
                    fileIdx++;
                    Map<String, Object> file = copyMap(rawFile);
                    String fileName = file.get("fileName") != null ? String.valueOf(file.get("fileName")) : ("Tệp #" + fileIdx);
                    String title = docName.isEmpty() ? fileName : (docName + " — " + fileName);
                    String assignee = firstNonBlank(docOwner, asString(file.get("uploadedBy")));
                    out.add(buildSourceDoc(
                            "src-bid-" + bidPackageId + "-DT_B3-" + docId + "-" + fileIdx,
                            projectId, bidPackageId, null,
                            phase, stepCode, "HO_SO_THAU",
                            title,
                            assignee, docDue, file, createdAt
                    ));
                }
            }
        }
    }

    private ProjectDocumentEntity buildSourceDoc(
            String id,
            String projectId,
            String bidPackageId,
            String procurementBatchId,
            String phase,
            String stepCode,
            String docType,
            String title,
            String assigneeId,
            String dueDate,
            Map<String, Object> file,
            String fallbackTimestamp
    ) {
        ProjectDocumentEntity e = new ProjectDocumentEntity();
        e.setId(id);
        e.setProjectId(projectId);
        e.setBidPackageId(bidPackageId);
        e.setProcurementBatchId(procurementBatchId);
        e.setPhase(phase);
        e.setStepCode(stepCode);
        e.setDocType(docType);
        e.setTitle(title);
        e.setAssigneeId(assigneeId);
        e.setDueDate(dueDate != null && dueDate.length() >= 10 ? dueDate.substring(0, 10) : dueDate);
        e.setFile(file);
        String uploadedAt = file != null && file.get("uploadedAt") != null
                ? String.valueOf(file.get("uploadedAt"))
                : fallbackTimestamp;
        e.setUploadedAt(uploadedAt);
        e.setCreatedAt(fallbackTimestamp != null ? fallbackTimestamp : OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString());
        return e;
    }

    private String firstNonBlank(String a, String b) {
        if (a != null && !a.isBlank()) return a;
        return b != null ? b : "";
    }

    @Transactional
    public ProjectDocumentEntity create(Map<String, Object> body) {
        UserEntity actor = authService.requireAuthenticated(null);
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu tài liệu không hợp lệ.");
        }
        String projectId = body.get("projectId") != null && !asString(body.get("projectId")).isBlank()
                ? asString(body.get("projectId")).trim()
                : null;
        String bidPackageId = body.get("bidPackageId") != null && !asString(body.get("bidPackageId")).isBlank()
                ? asString(body.get("bidPackageId")).trim()
                : null;
        if (projectId == null && bidPackageId == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Tài liệu phải gắn với Dự án hoặc Gói thầu.");
        }
        if (projectId != null) {
            authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        }

        String stepCode = normalizeStepCode(asString(body.get("stepCode")));
        String phase = resolvePhase(stepCode, asString(body.get("phase")));
        String docType = body.get("docType") != null && !asString(body.get("docType")).isBlank()
                ? asString(body.get("docType")).trim().toUpperCase(Locale.ROOT)
                : "KHAC";
        String title = ValidationUtils.requireNonEmpty(asString(body.get("title")), "Tên tài liệu");
        String assigneeId = body.get("assigneeId") != null && !asString(body.get("assigneeId")).isBlank()
                ? usersService.assertActiveUser(asString(body.get("assigneeId")), "Người phụ trách tài liệu").getId()
                : null;
        String dueDate = ValidationUtils.optionalIsoOrDate(asString(body.get("dueDate")), "Hạn nộp tài liệu");
        Map<String, Object> file = body.get("file") instanceof Map<?, ?> rawFile ? copyMap(rawFile) : null;
        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        String uploadedAt = file != null
                ? (body.get("uploadedAt") != null && !asString(body.get("uploadedAt")).isBlank()
                        ? asString(body.get("uploadedAt")).trim()
                        : now)
                : null;
        String lateReason = ValidationUtils.optionalString(asString(body.get("lateReason")));

        ProjectDocumentEntity entity = new ProjectDocumentEntity();
        entity.setId("doc-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setProjectId(projectId);
        entity.setBidPackageId(bidPackageId);
        entity.setProcurementBatchId(body.get("procurementBatchId") != null ? asString(body.get("procurementBatchId")).trim() : null);
        entity.setPhase(phase);
        entity.setStepCode(stepCode);
        entity.setDocType(docType);
        entity.setTitle(title);
        entity.setAssigneeId(assigneeId);
        entity.setDueDate(dueDate);
        entity.setFile(file);
        entity.setUploadedAt(uploadedAt);
        entity.setLateReason(lateReason);
        entity.setCreatedBy(actor.getId());
        entity.setCreatedAt(now);
        return documentRepository.save(entity);
    }

    @Transactional
    public ProjectDocumentEntity update(String docId, Map<String, Object> body) {
        authService.requireAuthenticated(null);
        ProjectDocumentEntity current = documentRepository.findById(docId)
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy tài liệu \"" + docId + "\"."));
        if (current.getProjectId() != null) {
            authService.assertProjectAccess(projectsService.getOrThrow(current.getProjectId()));
        }
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu cập nhật tài liệu không hợp lệ.");
        }

        if (body.containsKey("title")) {
            current.setTitle(ValidationUtils.requireNonEmpty(asString(body.get("title")), "Tên tài liệu"));
        }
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
        if (body.containsKey("docType") && body.get("docType") != null) {
            current.setDocType(asString(body.get("docType")).trim().toUpperCase(Locale.ROOT));
        }
        if (body.containsKey("assigneeId")) {
            String rawAssignee = asString(body.get("assigneeId"));
            current.setAssigneeId(rawAssignee == null || rawAssignee.isBlank()
                    ? null
                    : usersService.assertActiveUser(rawAssignee, "Người phụ trách tài liệu").getId());
        }
        if (body.containsKey("dueDate")) {
            current.setDueDate(ValidationUtils.optionalIsoOrDate(asString(body.get("dueDate")), "Hạn nộp tài liệu"));
        }
        if (body.containsKey("file")) {
            if (body.get("file") instanceof Map<?, ?> rawFile) {
                current.setFile(copyMap(rawFile));
                String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
                current.setUploadedAt(body.get("uploadedAt") != null && !asString(body.get("uploadedAt")).isBlank()
                        ? asString(body.get("uploadedAt")).trim()
                        : now);
            } else if (body.get("file") == null) {
                current.setFile(null);
                current.setUploadedAt(null);
            }
        }
        if (body.containsKey("lateReason")) {
            current.setLateReason(ValidationUtils.optionalString(asString(body.get("lateReason"))));
        }
        return documentRepository.save(current);
    }

    @Transactional
    public Map<String, Object> delete(String docId) {
        UserEntity actor = authService.requireAuthenticated(null);
        ProjectDocumentEntity current = documentRepository.findById(docId)
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy tài liệu \"" + docId + "\"."));
        boolean allowed = authService.isLeader(actor)
                || (current.getCreatedBy() != null && current.getCreatedBy().equals(actor.getId()));
        if (!allowed) {
            throw new DomainException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "Chỉ Admin hoặc người tạo tài liệu mới có quyền xóa."
            );
        }
        documentRepository.delete(current);
        return Map.of("deletedDocumentId", docId);
    }

    @Transactional
    public void syncFromProcurementBatch(ProcurementBatchEntity batch, String actorId) {
        if (batch == null) return;
        List<String> expected = batch.getExpectedDocTypes() != null ? batch.getExpectedDocTypes() : List.of();
        Set<String> expectedSet = expected.stream()
                .filter(s -> s != null && !s.isBlank())
                .map(s -> s.trim().toUpperCase(Locale.ROOT))
                .collect(Collectors.toSet());

        List<ProjectDocumentEntity> existing = documentRepository.findByProcurementBatchId(batch.getId());
        Map<String, ProjectDocumentEntity> byDocType = new LinkedHashMap<>();
        for (ProjectDocumentEntity d : existing) {
            byDocType.put(d.getDocType(), d);
            if (!expectedSet.contains(d.getDocType()) && d.getFile() == null) {
                documentRepository.delete(d);
            }
        }

        String now = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();
        String batchLabel = (batch.getBatchName() != null && !batch.getBatchName().isBlank())
                ? batch.getBatchName()
                : batch.getCode();
        String defaultDue = batch.getSupplierPromisedAt() != null && !batch.getSupplierPromisedAt().isBlank()
                ? batch.getSupplierPromisedAt().substring(0, Math.min(10, batch.getSupplierPromisedAt().length()))
                : (batch.getReceivedAt() != null && !batch.getReceivedAt().isBlank()
                        ? batch.getReceivedAt().substring(0, Math.min(10, batch.getReceivedAt().length()))
                        : null);

        for (String docType : expectedSet) {
            if (byDocType.containsKey(docType)) {
                continue;
            }
            ProjectDocumentEntity created = new ProjectDocumentEntity();
            created.setId("doc-" + UUID.randomUUID().toString().substring(0, 8));
            created.setProjectId(batch.getProjectId());
            created.setProcurementBatchId(batch.getId());
            created.setPhase("EXECUTION");
            created.setStepCode("B1");
            created.setDocType(docType);
            created.setTitle(DOC_TYPE_LABELS.getOrDefault(docType, docType) + " — " + batchLabel);
            created.setAssigneeId(batch.getAssigneeId());
            created.setDueDate(defaultDue);
            created.setCreatedBy(actorId);
            created.setCreatedAt(now);
            documentRepository.save(created);
        }
    }

    private String normalizeStepCode(String raw) {
        String val = (raw == null || raw.isBlank()) ? "B1" : raw.trim().toUpperCase(Locale.ROOT);
        if (!VALID_STEPS.contains(val)) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Bước \"" + val + "\" không hợp lệ.");
        }
        return val;
    }

    private String resolvePhase(String stepCode, String rawPhase) {
        if (rawPhase != null && !rawPhase.isBlank()) {
            String normalized = rawPhase.trim().toUpperCase(Locale.ROOT);
            if (!VALID_PHASES.contains(normalized)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Giai đoạn \"" + normalized + "\" không hợp lệ.");
            }
            return normalized;
        }
        return stepCode.startsWith("DT_") ? "PRE_PROJECT" : "EXECUTION";
    }

    private String asString(Object val) {
        return val == null ? null : String.valueOf(val);
    }

    private Map<String, Object> copyMap(Map<?, ?> raw) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<?, ?> entry : raw.entrySet()) {
            if (entry.getKey() != null) {
                out.put(String.valueOf(entry.getKey()), entry.getValue());
            }
        }
        return out;
    }
}

package com.yb04.backend.module.workspace;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.config.SeedDataInitializer;
import com.yb04.backend.entity.AcceptanceDossierEntity;
import com.yb04.backend.entity.BidPackageEntity;
import com.yb04.backend.entity.ConstructionTaskEntity;
import com.yb04.backend.entity.DeliveryBatchEntity;
import com.yb04.backend.entity.ProcurementBatchEntity;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.repository.AcceptanceDossierRepository;
import com.yb04.backend.repository.BidPackageRepository;
import com.yb04.backend.repository.ConstructionTaskRepository;
import com.yb04.backend.repository.DeliveryBatchRepository;
import com.yb04.backend.repository.LocationNodeRepository;
import com.yb04.backend.repository.PartnerRepository;
import com.yb04.backend.repository.ProcurementBatchRepository;
import com.yb04.backend.repository.ProductRepository;
import com.yb04.backend.repository.ProjectAllocationRepository;
import com.yb04.backend.repository.ProjectRepository;
import com.yb04.backend.repository.ProjectTaskRepository;
import com.yb04.backend.repository.StoredFileRepository;
import com.yb04.backend.repository.UserRepository;
import java.io.IOException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkspaceService {
    private final AuthService authService;
    private final SeedDataInitializer seedDataInitializer;
    private final UserRepository userRepository;
    private final PartnerRepository partnerRepository;
    private final ProductRepository productRepository;
    private final ProjectRepository projectRepository;
    private final LocationNodeRepository locationRepository;
    private final ProjectAllocationRepository allocationRepository;
    private final BidPackageRepository bidPackageRepository;
    private final ProcurementBatchRepository procurementRepository;
    private final DeliveryBatchRepository deliveryRepository;
    private final ConstructionTaskRepository constructionRepository;
    private final AcceptanceDossierRepository acceptanceRepository;
    private final StoredFileRepository storedFileRepository;
    private final ProjectTaskRepository projectTaskRepository;

    public WorkspaceService(
            AuthService authService,
            SeedDataInitializer seedDataInitializer,
            UserRepository userRepository,
            PartnerRepository partnerRepository,
            ProductRepository productRepository,
            ProjectRepository projectRepository,
            LocationNodeRepository locationRepository,
            ProjectAllocationRepository allocationRepository,
            BidPackageRepository bidPackageRepository,
            ProcurementBatchRepository procurementRepository,
            DeliveryBatchRepository deliveryRepository,
            ConstructionTaskRepository constructionRepository,
            AcceptanceDossierRepository acceptanceRepository,
            StoredFileRepository storedFileRepository,
            ProjectTaskRepository projectTaskRepository
    ) {
        this.authService = authService;
        this.seedDataInitializer = seedDataInitializer;
        this.userRepository = userRepository;
        this.partnerRepository = partnerRepository;
        this.productRepository = productRepository;
        this.projectRepository = projectRepository;
        this.locationRepository = locationRepository;
        this.allocationRepository = allocationRepository;
        this.bidPackageRepository = bidPackageRepository;
        this.procurementRepository = procurementRepository;
        this.deliveryRepository = deliveryRepository;
        this.constructionRepository = constructionRepository;
        this.acceptanceRepository = acceptanceRepository;
        this.storedFileRepository = storedFileRepository;
        this.projectTaskRepository = projectTaskRepository;
    }

    public Map<String, Object> getHealth() {
        long userCount = userRepository.count();
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("status", "UP");
        res.put("database", "connected");
        res.put("userCount", userCount);
        res.put("timestamp", OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString());
        return res;
    }

    public Map<String, Object> getBootstrapData() {
        List<ProjectEntity> accessibleProjects = authService.filterAccessibleProjects(null, projectRepository.findAll());
        Set<String> projectIds = accessibleProjects.stream()
                .map(ProjectEntity::getId)
                .collect(Collectors.toSet());

        List<BidPackageEntity> accessibleBids = authService.filterAccessibleBidPackages(bidPackageRepository.findAll());

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("users", userRepository.findAll().stream().map(authService::toUserDto).toList());
        data.put("partners", partnerRepository.findAll());
        data.put("products", productRepository.findAll());
        data.put("projects", accessibleProjects);
        data.put("locations", locationRepository.findAll().stream()
                .filter(l -> projectIds.contains(l.getProjectId()))
                .toList());
        data.put("allocations", allocationRepository.findAll().stream()
                .filter(a -> projectIds.contains(a.getProjectId()))
                .toList());
        data.put("bidPackages", accessibleBids);
        data.put("procurements", procurementRepository.findAll().stream()
                .filter(p -> projectIds.contains(p.getProjectId()))
                .toList());
        data.put("deliveries", deliveryRepository.findAll().stream()
                .filter(d -> projectIds.contains(d.getProjectId()))
                .toList());
        data.put("constructions", constructionRepository.findAll().stream()
                .filter(c -> projectIds.contains(c.getProjectId()))
                .toList());
        data.put("acceptances", acceptanceRepository.findAll().stream()
                .filter(a -> projectIds.contains(a.getProjectId()))
                .toList());
        data.put("projectTasks", projectTaskRepository.findAll().stream()
                .filter(t -> projectIds.contains(t.getProjectId()))
                .toList());
        data.put("steps", List.of());
        return data;
    }

    public Map<String, Object> getUsersWorkspace() {
        authService.assertLeader();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("users", userRepository.findAll().stream().map(authService::toUserDto).toList());
        data.put("projects", projectRepository.findAll());
        data.put("procurements", procurementRepository.findAll());
        data.put("deliveries", deliveryRepository.findAll());
        data.put("constructions", constructionRepository.findAll());
        data.put("acceptances", acceptanceRepository.findAll());
        data.put("projectTasks", projectTaskRepository.findAll());
        return data;
    }

    @Transactional
    public Map<String, Object> resetAndReseed() {
        authService.assertLeader();
        projectTaskRepository.deleteAll();
        acceptanceRepository.deleteAll();
        constructionRepository.deleteAll();
        deliveryRepository.deleteAll();
        procurementRepository.deleteAll();
        allocationRepository.deleteAll();
        locationRepository.deleteAll();
        bidPackageRepository.deleteAll();
        projectRepository.deleteAll();
        productRepository.deleteAll();
        partnerRepository.deleteAll();
        storedFileRepository.deleteAll();
        userRepository.deleteAll();
        userRepository.flush();
        try {
            seedDataInitializer.seedIfEmpty();
        } catch (IOException ex) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.INTERNAL_SERVER_ERROR, "Không thể nạp lại dữ liệu mẫu: " + ex.getMessage());
        }
        return getBootstrapData();
    }

    @Transactional
    public Map<String, Object> setAttachmentApproval(Map<String, Object> body) {
        authService.assertLeader();
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu duyệt file không hợp lệ.");
        }
        String entityType = ValidationUtils.requireNonEmpty(asString(body.get("entityType")), "Loại đối tượng").trim().toLowerCase();
        String entityId = ValidationUtils.requireNonEmpty(asString(body.get("entityId")), "ID đối tượng");
        String fileId = ValidationUtils.requireNonEmpty(asString(body.get("fileId")), "ID file");
        String docId = asString(body.get("docId"));
        boolean approve = Boolean.TRUE.equals(body.get("approve")) || "approved".equalsIgnoreCase(asString(body.get("approvalStatus")));

        UserEntity actor = authService.getCurrentActor();
        String actorId = actor != null ? actor.getId() : "user-1";
        String nowIso = OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString();

        return mutateAttachmentList(entityType, entityId, docId, fileId, false, files -> {
            Map<String, Object> target = findFileOrThrow(files, fileId);
            target.put("approvalStatus", approve ? "approved" : "pending");
            target.put("approvedBy", approve ? actorId : null);
            target.put("approvedAt", approve ? nowIso : null);
            return target;
        });
    }

    @Transactional
    public Map<String, Object> deleteAttachment(Map<String, Object> body) {
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu xóa file không hợp lệ.");
        }
        String entityType = ValidationUtils.requireNonEmpty(asString(body.get("entityType")), "Loại đối tượng").trim().toLowerCase();
        String entityId = ValidationUtils.requireNonEmpty(asString(body.get("entityId")), "ID đối tượng");
        String fileId = ValidationUtils.requireNonEmpty(asString(body.get("fileId")), "ID file");
        String docId = asString(body.get("docId"));

        UserEntity actor = authService.requireAuthenticated(null);
        boolean isLeader = authService.isLeader(actor);

        return mutateAttachmentList(entityType, entityId, docId, fileId, true, files -> {
            Map<String, Object> target = findFileOrThrow(files, fileId);
            if (!isLeader && "approved".equals(target.get("approvalStatus"))) {
                throw new DomainException(
                        ErrorCode.DOCUMENT_LOCKED_APPROVED,
                        HttpStatus.FORBIDDEN,
                        "Tài liệu đã được Leader duyệt, nhân viên không thể xóa."
                );
            }
            if (!isLeader) {
                String uploadedBy = asString(target.get("uploadedBy"));
                if (uploadedBy == null || uploadedBy.isBlank() || !uploadedBy.equals(actor.getId())) {
                    throw new DomainException(
                            ErrorCode.FORBIDDEN,
                            HttpStatus.FORBIDDEN,
                            "Chỉ Admin hoặc người đã tải file lên mới có quyền xóa file này."
                    );
                }
            }
            files.remove(target);
            return Map.of("deletedFileId", fileId, "remainingCount", files.size());
        });
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> mutateAttachmentList(
            String entityType,
            String entityId,
            String docId,
            String fileId,
            boolean checkOwnership,
            java.util.function.Function<List<Map<String, Object>>, Map<String, Object>> mutator
    ) {
        switch (entityType) {
            case "procurement" -> {
                ProcurementBatchEntity batch = procurementRepository.findById(entityId)
                        .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy đợt nhập mua."));
                if (checkOwnership) authService.assertTaskOwnerOrLeader(batch.getAssigneeId());
                List<Map<String, Object>> files = copyList(batch.getDocuments());
                Map<String, Object> result = mutator.apply(files);
                batch.setDocuments(files);
                procurementRepository.save(batch);
                return result;
            }
            case "delivery" -> {
                DeliveryBatchEntity batch = deliveryRepository.findById(entityId)
                        .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy đợt giao nhận."));
                if (checkOwnership) authService.assertTaskOwnerOrLeader(batch.getAssigneeId());
                List<Map<String, Object>> files = copyList(batch.getHandoverReceiptFiles());
                Map<String, Object> result = mutator.apply(files);
                batch.setHandoverReceiptFiles(files);
                deliveryRepository.save(batch);
                return result;
            }
            case "construction" -> {
                ConstructionTaskEntity task = constructionRepository.findById(entityId)
                        .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy phiếu thi công."));
                if (checkOwnership) authService.assertTaskOwnerOrLeader(task.getAssigneeId());
                List<Map<String, Object>> files = copyList(task.getPaymentCommitmentFiles());
                Map<String, Object> result = mutator.apply(files);
                task.setPaymentCommitmentFiles(files);
                constructionRepository.save(task);
                return result;
            }
            case "acceptance" -> {
                AcceptanceDossierEntity dossier = acceptanceRepository.findByProjectId(entityId)
                        .or(() -> acceptanceRepository.findById(entityId))
                        .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy hồ sơ nghiệm thu."));
                if (checkOwnership) authService.assertTaskOwnerOrLeader(dossier.getAssigneeId());
                List<Map<String, Object>> docs = copyList(dossier.getDocuments());
                Map<String, Object> doc = docs.stream()
                        .filter(d -> docId != null && docId.equals(d.get("id")))
                        .findFirst()
                        .orElseThrow(() -> DomainException.notFound(ErrorCode.DOCUMENT_ITEM_NOT_FOUND, "Không tìm thấy hạng mục nghiệm thu."));
                if (checkOwnership && "da_duoc_duyet".equals(doc.get("approvalStatus"))
                        && authService.getCurrentActor() != null && !authService.isLeader(authService.getCurrentActor())) {
                    throw new DomainException(ErrorCode.DOCUMENT_LOCKED_APPROVED, HttpStatus.FORBIDDEN, "Hồ sơ đã được Leader duyệt.");
                }
                List<Map<String, Object>> files = copyList(doc.get("files"));
                Map<String, Object> result = mutator.apply(files);
                doc.put("files", files);
                dossier.setDocuments(docs);
                acceptanceRepository.save(dossier);
                return result;
            }
            case "bid_step1", "bid_step2", "bid_step4" -> {
                BidPackageEntity pkg = bidPackageRepository.findById(entityId)
                        .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy gói thầu."));
                Map<String, Object> step = switch (entityType) {
                    case "bid_step1" -> new LinkedHashMap<>(pkg.getStep1());
                    case "bid_step2" -> new LinkedHashMap<>(pkg.getStep2());
                    default -> new LinkedHashMap<>(pkg.getStep4());
                };
                if (checkOwnership) {
                    String owner = "bid_step4".equals(entityType) ? asString(step.get("signerId")) : asString(step.get("assigneeId"));
                    authService.assertTaskOwnerOrLeader(owner);
                }
                List<Map<String, Object>> files = copyList(step.get("files"));
                Map<String, Object> result = mutator.apply(files);
                step.put("files", files);
                switch (entityType) {
                    case "bid_step1" -> pkg.setStep1(step);
                    case "bid_step2" -> pkg.setStep2(step);
                    default -> pkg.setStep4(step);
                }
                bidPackageRepository.save(pkg);
                return result;
            }
            default -> throw DomainException.badRequest(ErrorCode.INVALID_ENUM_VALUE, "Loại đối tượng file \"" + entityType + "\" không hợp lệ.");
        }
    }

    private Map<String, Object> findFileOrThrow(List<Map<String, Object>> files, String fileId) {
        return files.stream()
                .filter(f -> fileId.equals(f.get("id")) || fileId.equals(f.get("fileId")))
                .findFirst()
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy file \"" + fileId + "\"."));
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

    private String asString(Object val) {
        return val == null ? null : String.valueOf(val);
    }
}

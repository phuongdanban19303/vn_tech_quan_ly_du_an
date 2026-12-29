package com.yb04.backend.module.fulfillment;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.AcceptanceDossierEntity;
import com.yb04.backend.entity.BidPackageEntity;
import com.yb04.backend.entity.ConstructionTaskEntity;
import com.yb04.backend.entity.DeliveryBatchEntity;
import com.yb04.backend.entity.LocationNodeEntity;
import com.yb04.backend.entity.PartnerEntity;
import com.yb04.backend.entity.ProcurementBatchEntity;
import com.yb04.backend.entity.ProductEntity;
import com.yb04.backend.entity.ProjectAllocationEntity;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.documents.ProjectDocumentsService;
import com.yb04.backend.module.locations.LocationsService;
import com.yb04.backend.module.notifications.NotificationsService;
import com.yb04.backend.module.partners.PartnersService;
import com.yb04.backend.module.products.ProductsService;
import com.yb04.backend.module.projects.ProjectsService;
import com.yb04.backend.module.users.UsersService;
import com.yb04.backend.repository.AcceptanceDossierRepository;
import com.yb04.backend.repository.BidPackageRepository;
import com.yb04.backend.repository.ConstructionTaskRepository;
import com.yb04.backend.repository.DeliveryBatchRepository;
import com.yb04.backend.repository.ProcurementBatchRepository;
import com.yb04.backend.repository.ProductRepository;
import com.yb04.backend.repository.ProjectAllocationRepository;
import com.yb04.backend.repository.ProjectTaskRepository;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FulfillmentService {
    private static final Set<String> FULFILLMENT_EXT = Set.of(".pdf", ".doc", ".docx", ".xlsx", ".xls", ".png", ".jpg", ".jpeg", ".zip");
    private static final Set<String> PROCUREMENT_ROLES = Set.of("NGUOI_MUA_HANG", "KE_TOAN_MUA_HANG");
    private static final Set<String> PROCUREMENT_STATUSES = Set.of("ordered", "in_transit", "received");
    private static final Set<String> PROCUREMENT_DOC_TYPES = Set.of("HD_VAO", "CO_CQ", "GTCNXX", "CO", "CQ", "BAO_HANH", "KHAC");
    private static final Set<String> TAX_TYPES = Set.of("VAT", "TRUC_TIEP", "KHONG_CO");
    private static final Set<String> ORIGIN_SCOPES = Set.of("IMPORTED", "DOMESTIC_VN", "MIXED");
    private static final Set<String> DELIVERY_DESTINATION_TYPES = Set.of("DIRECT_TO_SITE", "COMPANY_WAREHOUSE", "OTHER_HUB");
    private static final String DEFAULT_COMPANY_WAREHOUSE_LABEL = "Kho chính Công ty";
    private static final int PERCENT_MIN = 0;
    private static final int PERCENT_MAX = 100;
    private static final Set<String> DELIVERY_STATUSES = Set.of("scheduled", "in_delivery", "delivered");
    private static final Set<String> FORWARD_STATUSES = Set.of("pending", "in_transit", "delivered");
    private static final Set<String> CONSTRUCTION_STATUSES = Set.of("dang_nhan_lam", "da_xong", "khong_lam_duoc");
    private static final Set<String> ACCEPTANCE_ROLES = Set.of("NGUOI_PHU_TRACH_DA", "KE_TOAN");
    private static final Set<String> ACCEPTANCE_APPROVAL_STATUSES = Set.of("chua_nop", "chua_duoc_duyet", "da_duoc_duyet");

    private final ProjectsService projectsService;
    private final UsersService usersService;
    private final AuthService authService;
    private final PartnersService partnersService;
    private final ProductsService productsService;
    private final LocationsService locationsService;
    private final ProjectAllocationRepository allocationRepository;
    private final ProductRepository productRepository;
    private final BidPackageRepository bidPackageRepository;
    private final ProcurementBatchRepository procurementRepository;
    private final DeliveryBatchRepository deliveryRepository;
    private final ConstructionTaskRepository constructionRepository;
    private final AcceptanceDossierRepository acceptanceRepository;
    private final ProjectTaskRepository projectTaskRepository;
    private final ProjectDocumentsService projectDocumentsService;
    private final org.springframework.beans.factory.ObjectProvider<NotificationsService> notificationsServiceProvider;

    public FulfillmentService(
            ProjectsService projectsService,
            UsersService usersService,
            AuthService authService,
            PartnersService partnersService,
            ProductsService productsService,
            LocationsService locationsService,
            ProjectAllocationRepository allocationRepository,
            ProductRepository productRepository,
            BidPackageRepository bidPackageRepository,
            ProcurementBatchRepository procurementRepository,
            DeliveryBatchRepository deliveryRepository,
            ConstructionTaskRepository constructionRepository,
            AcceptanceDossierRepository acceptanceRepository,
            ProjectTaskRepository projectTaskRepository,
            ProjectDocumentsService projectDocumentsService,
            org.springframework.beans.factory.ObjectProvider<NotificationsService> notificationsServiceProvider
    ) {
        this.projectsService = projectsService;
        this.usersService = usersService;
        this.authService = authService;
        this.partnersService = partnersService;
        this.productsService = productsService;
        this.locationsService = locationsService;
        this.allocationRepository = allocationRepository;
        this.productRepository = productRepository;
        this.bidPackageRepository = bidPackageRepository;
        this.procurementRepository = procurementRepository;
        this.deliveryRepository = deliveryRepository;
        this.constructionRepository = constructionRepository;
        this.acceptanceRepository = acceptanceRepository;
        this.projectTaskRepository = projectTaskRepository;
        this.projectDocumentsService = projectDocumentsService;
        this.notificationsServiceProvider = notificationsServiceProvider;
    }

    // ==================== AGGREGATED WORKSPACE (1-CALL SCREEN LOAD) ====================
    @Transactional
    public Map<String, Object> getFulfillmentWorkspace(String projectId) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        authService.assertProjectAccess(project);
        AcceptanceDossierEntity acceptance = acceptanceRepository.findByProjectId(projectId)
                .orElseGet(() -> initializeAcceptance(project));

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("projectId", projectId);
        data.put("procurements", procurementRepository.findByProjectId(projectId));
        data.put("deliveries", deliveryRepository.findByProjectId(projectId));
        data.put("constructions", constructionRepository.findByProjectId(projectId));
        data.put("acceptance", acceptance);
        data.put("allocations", allocationRepository.findByProjectId(projectId));
        data.put("projectTasks", projectTaskRepository.findAllForProjectOrBid(project.getId(), project.getSourceBidPackageId()));
        data.put("locations", locationsService.findAll(projectId));
        data.put("partners", partnersService.findAll(null));
        data.put("products", productRepository.findAll());
        return data;
    }

    // ==================== HUB-AND-SPOKE SUMMARY (SPEC-009 / SPEC-011) ====================
    public Map<String, Object> getFulfillmentSummary(String projectId) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        List<ProjectAllocationEntity> allocs = allocationRepository.findByProjectId(projectId);
        List<ProcurementBatchEntity> procs = procurementRepository.findByProjectId(projectId);
        List<DeliveryBatchEntity> dels = deliveryRepository.findByProjectId(projectId);
        Map<String, ProductEntity> prodMap = new HashMap<>();
        for (ProductEntity p : productRepository.findAll()) {
            prodMap.put(p.getId(), p);
        }

        // 1. Unprocured BOM items (for Step 1 pull-through)
        Map<String, Integer> procuredByAlloc = new HashMap<>();
        for (ProcurementBatchEntity p : procs) {
            for (Map<String, Object> it : copyList(p.getItems())) {
                String aId = asString(it.get("allocationId"));
                Integer qty = asInt(it.get("qty"));
                if (aId != null && qty != null && qty > 0) {
                    procuredByAlloc.merge(aId, qty, Integer::sum);
                }
            }
        }
        List<Map<String, Object>> unprocured = new ArrayList<>();
        for (ProjectAllocationEntity a : allocs) {
            int totalQty = a.getTotalQty() != null ? a.getTotalQty() : 0;
            int procuredQty = procuredByAlloc.getOrDefault(a.getId(), 0);
            int remainingQty = Math.max(0, totalQty - procuredQty);
            if (remainingQty <= 0) continue;
            ProductEntity prod = prodMap.get(a.getProductId());
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("allocationId", a.getId());
            row.put("productId", a.getProductId());
            row.put("productName", prod != null ? prod.getName() : a.getProductId());
            row.put("sku", prod != null ? prod.getSku() : "");
            row.put("unit", prod != null ? prod.getUnit() : "Chiếc");
            row.put("totalQty", totalQty);
            row.put("procuredQty", procuredQty);
            row.put("remainingQty", remainingQty);
            row.put("originType", a.getOriginType());
            row.put("requiresInstallation", Boolean.TRUE.equals(a.getRequiresInstallation()));
            row.put("siteAllocations", a.getSiteAllocations());
            unprocured.add(row);
        }

        // 2. Hub Inventory (received Step 1 batches minus Step 2 distributed quantities)
        Map<String, Map<String, Integer>> distributedByBatchAlloc = new HashMap<>();
        for (DeliveryBatchEntity d : dels) {
            String pId = d.getProcurementBatchId();
            if (pId == null || pId.isBlank()) continue;
            Map<String, Integer> byAlloc = distributedByBatchAlloc.computeIfAbsent(pId, k -> new HashMap<>());
            for (Map<String, Object> it : copyList(d.getItems())) {
                String aId = asString(it.get("allocationId"));
                Integer qty = asInt(it.get("totalDeliveredQty"));
                if (aId != null && qty != null && qty > 0) {
                    byAlloc.merge(aId, qty, Integer::sum);
                }
            }
        }
        Map<String, ProjectAllocationEntity> allocMap = new HashMap<>();
        for (ProjectAllocationEntity a : allocs) {
            allocMap.put(a.getId(), a);
        }
        List<Map<String, Object>> hubInventory = new ArrayList<>();
        for (ProcurementBatchEntity p : procs) {
            if (!"received".equals(p.getStatus())) continue;
            if ("DIRECT_TO_SITE".equals(p.getDeliveryDestinationType())) continue;
            Map<String, Integer> distMap = distributedByBatchAlloc.getOrDefault(p.getId(), Map.of());
            List<Map<String, Object>> remItems = new ArrayList<>();
            int totalReceived = 0;
            int totalRemaining = 0;
            for (Map<String, Object> it : copyList(p.getItems())) {
                String aId = asString(it.get("allocationId"));
                int qty = asInt(it.get("qty")) != null ? asInt(it.get("qty")) : 0;
                int dist = aId != null ? distMap.getOrDefault(aId, 0) : 0;
                int rem = Math.max(0, qty - dist);
                totalReceived += qty;
                totalRemaining += rem;
                if (rem <= 0) continue;
                ProjectAllocationEntity alloc = allocMap.get(aId);
                ProductEntity prod = alloc != null ? prodMap.get(alloc.getProductId()) : null;
                Map<String, Object> itemRow = new LinkedHashMap<>();
                itemRow.put("allocationId", aId);
                itemRow.put("productName", prod != null ? prod.getName() : aId);
                itemRow.put("sku", prod != null ? prod.getSku() : "");
                itemRow.put("unit", prod != null ? prod.getUnit() : "Chiếc");
                itemRow.put("receivedQty", qty);
                itemRow.put("distributedQty", dist);
                itemRow.put("remainingQty", rem);
                remItems.add(itemRow);
            }
            Map<String, Object> batchSummary = new LinkedHashMap<>();
            batchSummary.put("procurementBatchId", p.getId());
            batchSummary.put("code", p.getCode());
            batchSummary.put("batchName", p.getBatchName());
            batchSummary.put("hubLocationNote", p.getHubLocationNote());
            batchSummary.put("requiresInstallation", Boolean.TRUE.equals(p.getRequiresInstallation()));
            batchSummary.put("totalReceivedQty", totalReceived);
            batchSummary.put("totalRemainingQty", totalRemaining);
            batchSummary.put("items", remItems);
            hubInventory.add(batchSummary);
        }

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("projectId", projectId);
        summary.put("unprocuredAllocations", unprocured);
        summary.put("hubInventory", hubInventory);
        return summary;
    }

    // ==================== STEP 1: PROCUREMENT ====================
    public List<ProcurementBatchEntity> listProcurements(String projectId) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        return procurementRepository.findByProjectId(projectId);
    }

    @Transactional
    public List<ProcurementBatchEntity> bulkCreateProcurements(String projectId, List<Map<String, Object>> rows) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        if (rows == null || rows.isEmpty()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách đợt nhập mua import không được rỗng.");
        }
        List<ProcurementBatchEntity> created = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            created.add(createProcurement(projectId, row));
        }
        return created;
    }

    @Transactional
    public ProcurementBatchEntity createProcurement(String projectId, Map<String, Object> body) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu đợt nhập mua không hợp lệ.");
        }
        String code = ValidationUtils.requireNonEmpty(asString(body.get("code")), "Mã đợt nhập mua").toUpperCase(Locale.ROOT);
        if (procurementRepository.existsByProjectIdAndCodeIgnoreCase(projectId, code)) {
            throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Mã đợt nhập mua \"" + code + "\" đã tồn tại.");
        }

        String assigneeId = usersService.assertActiveUser(asString(body.get("assigneeId")), "Người đảm nhiệm nhập mua").getId();
        String assigneeRole = body.get("assigneeRole") != null && !asString(body.get("assigneeRole")).isBlank()
                ? ValidationUtils.requireEnum(asString(body.get("assigneeRole")), PROCUREMENT_ROLES, "Vai trò phụ trách nhập mua")
                : "NGUOI_MUA_HANG";
        PartnerEntity supplier = partnersService.assertValidPartnerReference(asString(body.get("supplierId")), "SUPPLIER", "Nhà cung cấp");

        String orderedAt = ValidationUtils.requireNonEmpty(asString(body.get("orderedAt")), "Ngày đặt mua");
        ValidationUtils.parseIsoOrDate(orderedAt, "Ngày đặt mua");
        String promisedAt = ValidationUtils.optionalIsoOrDate(asString(body.get("supplierPromisedAt")), "Ngày NCC hứa giao");
        String receivedAt = ValidationUtils.optionalIsoOrDate(asString(body.get("receivedAt")), "Ngày nhập hàng thực tế");
        ValidationUtils.validateDateRange(orderedAt, promisedAt, "Ngày đặt mua", "Ngày NCC hứa giao");
        ValidationUtils.validateDateRange(orderedAt, receivedAt, "Ngày đặt mua", "Ngày nhập hàng thực tế");

        List<Map<String, Object>> items = validateOptionalProcurementItems(body.get("items"), projectId);
        double totalAmount = sumProcurementTotalAmount(items);
        Map<String, String> dest = resolveProcurementDestination(body, projectId, null);
        String rawBatchName = ValidationUtils.optionalString(asString(body.get("batchName")));
        if (rawBatchName.isBlank() && items.isEmpty()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Tên lô hàng nhập mua (batchName) không được để trống.");
        }
        String batchName = rawBatchName.isBlank() ? ("Lô nhập mua " + code) : rawBatchName;
        String originScope = body.get("originScope") != null && !asString(body.get("originScope")).isBlank()
                ? ValidationUtils.requireEnum(asString(body.get("originScope")), ORIGIN_SCOPES, "Phạm vi nguồn gốc lô hàng")
                : inferOriginScopeFromItems(items);
        boolean requiresInstallation = body.containsKey("requiresInstallation") && body.get("requiresInstallation") != null
                ? Boolean.TRUE.equals(body.get("requiresInstallation"))
                : inferRequiresInstallationFromItems(items, projectId);
        String quantitySummary = ValidationUtils.optionalString(asString(body.get("quantitySummary")));
        Map<String, Object> itemListFile = copyOptionalMap(body.get("itemListFile"));

        List<Map<String, Object>> docs = copyList(body.get("documents"));
        String taxType = body.get("taxType") != null && !asString(body.get("taxType")).isBlank()
                ? ValidationUtils.requireEnum(asString(body.get("taxType")).toUpperCase(Locale.ROOT), TAX_TYPES, "Loại thuế NCC")
                : "VAT";
        List<String> expectedDocTypes = normalizeExpectedDocTypes(body.get("expectedDocTypes"));
        String status = body.get("status") != null && !asString(body.get("status")).isBlank()
                ? ValidationUtils.requireEnum(asString(body.get("status")), PROCUREMENT_STATUSES, "Trạng thái nhập mua")
                : "ordered";
        if ("received".equals(status)) {
            ValidationUtils.requireNonEmpty(receivedAt, "Ngày nhập hàng thực tế");
        }

        Map<String, Object> primaryContact = supplier.getContacts() != null && !supplier.getContacts().isEmpty()
                ? supplier.getContacts().get(0)
                : Map.of();

        ProcurementBatchEntity entity = new ProcurementBatchEntity();
        entity.setId(body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "proc-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setProjectId(projectId);
        entity.setCode(code);
        entity.setBatchName(batchName);
        entity.setOriginScope(originScope);
        entity.setRequiresInstallation(requiresInstallation);
        entity.setQuantitySummary(quantitySummary);
        entity.setItemListFile(itemListFile);
        entity.setAssigneeId(assigneeId);
        entity.setAssigneeRole(assigneeRole);
        entity.setSupplierId(supplier.getId());
        entity.setSupplierContactName(firstNonBlank(asString(body.get("supplierContactName")), asString(primaryContact.get("contactName"))));
        entity.setSupplierContactPhone(firstNonBlank(asString(body.get("supplierContactPhone")), asString(primaryContact.get("phone"))));
        entity.setRouteNote(ValidationUtils.optionalString(asString(body.get("routeNote"))));
        entity.setDeliveryDestinationType(dest.get("deliveryDestinationType"));
        entity.setDestinationLocationNodeId(dest.get("destinationLocationNodeId"));
        entity.setHubLocationNote(dest.get("hubLocationNote"));
        entity.setDestinationContactName(dest.get("destinationContactName"));
        entity.setDestinationContactPhone(dest.get("destinationContactPhone"));
        entity.setOrderedAt(orderedAt);
        entity.setSupplierPromisedAt(promisedAt);
        entity.setReceivedAt(receivedAt);
        entity.setItems(items);
        entity.setTotalAmount(totalAmount);
        entity.setDocuments(docs);
        entity.setTaxType(taxType);
        entity.setExpectedDocTypes(expectedDocTypes);
        entity.setHasWarranty(Boolean.TRUE.equals(body.get("hasWarranty")));
        entity.setStatus(status);
        entity.setNote(ValidationUtils.optionalString(asString(body.get("note"))));
        UserEntity actor = authService.getCurrentActor();
        entity.setCreatedBy(actor != null ? actor.getId() : null);
        ProcurementBatchEntity saved = procurementRepository.save(entity);
        projectsService.ensureProjectMember(projectId, assigneeId);
        projectDocumentsService.syncFromProcurementBatch(saved, assigneeId);
        if (!Boolean.FALSE.equals(body.get("autoCreateDelivery"))) {
            createDefaultDeliveryForProcurement(saved, supplier, actor);
        }
        return saved;
    }

    private void createDefaultDeliveryForProcurement(
            ProcurementBatchEntity proc,
            PartnerEntity supplier,
            UserEntity actor
    ) {
        if (proc == null || proc.getId() == null) {
            return;
        }
        String projectId = proc.getProjectId();
        String procCode = proc.getCode() != null ? proc.getCode().toUpperCase(Locale.ROOT) : "";
        String baseCode = procCode.startsWith("NM-") ? ("GN-" + procCode.substring(3)) : ("GN-" + procCode);
        String candidateCode = baseCode;
        int suffix = 1;
        while (deliveryRepository.existsByProjectIdAndCodeIgnoreCase(projectId, candidateCode)) {
            candidateCode = baseCode + "-" + String.format("%02d", suffix);
            suffix += 1;
        }

        String destType = proc.getDeliveryDestinationType() != null && !proc.getDeliveryDestinationType().isBlank()
                ? proc.getDeliveryDestinationType()
                : "DIRECT_TO_SITE";
        String locationNodeId = proc.getDestinationLocationNodeId();
        String hubNote = ValidationUtils.optionalString(proc.getHubLocationNote());

        if ("DIRECT_TO_SITE".equals(destType) && (locationNodeId == null || locationNodeId.isBlank())) {
            destType = "COMPANY_WAREHOUSE";
            hubNote = DEFAULT_COMPANY_WAREHOUSE_LABEL;
        } else if ("COMPANY_WAREHOUSE".equals(destType) && hubNote.isBlank()) {
            hubNote = DEFAULT_COMPANY_WAREHOUSE_LABEL;
        } else if ("OTHER_HUB".equals(destType) && hubNote.isBlank()) {
            hubNote = "Kho tập kết (" + procCode + ")";
        }

        String senderName = "";
        String senderPhone = "";
        if (supplier != null && supplier.getContacts() != null) {
            for (Map<String, Object> c : supplier.getContacts()) {
                if ("DRIVER".equalsIgnoreCase(asString(c.get("contactRole")))) {
                    senderName = ValidationUtils.optionalString(asString(c.get("contactName")));
                    senderPhone = ValidationUtils.optionalString(asString(c.get("phone")));
                    break;
                }
            }
        }

        String receiverName = ValidationUtils.optionalString(proc.getDestinationContactName());
        String receiverPhone = ValidationUtils.optionalString(proc.getDestinationContactPhone());
        if (locationNodeId != null && !locationNodeId.isBlank()) {
            for (LocationNodeEntity node : locationsService.findAll(projectId)) {
                if (locationNodeId.equals(node.getId()) && node.getContacts() != null && !node.getContacts().isEmpty()) {
                    Map<String, Object> picked = node.getContacts().get(0);
                    for (Map<String, Object> c : node.getContacts()) {
                        if ("RECEIVER".equalsIgnoreCase(asString(c.get("contactRole")))) {
                            picked = c;
                            break;
                        }
                    }
                    if (receiverName.isBlank()) {
                        receiverName = ValidationUtils.optionalString(asString(picked.get("contactName")));
                    }
                    if (receiverPhone.isBlank()) {
                        receiverPhone = ValidationUtils.optionalString(asString(picked.get("phone")));
                    }
                    break;
                }
            }
        }

        List<Map<String, Object>> delItems = new ArrayList<>();
        if (proc.getItems() != null) {
            for (Map<String, Object> it : proc.getItems()) {
                int qty = asInt(it.get("qty")) != null ? Math.max(0, asInt(it.get("qty"))) : 0;
                if (qty <= 0) continue;
                Map<String, Object> delIt = new LinkedHashMap<>();
                delIt.put("allocationId", it.get("allocationId"));
                delIt.put("productId", it.get("productId"));
                delIt.put("productName", ValidationUtils.optionalString(asString(it.get("productName"))));
                delIt.put("requiresInstallation", it.get("requiresInstallation") != null
                        ? Boolean.TRUE.equals(it.get("requiresInstallation"))
                        : Boolean.TRUE.equals(proc.getRequiresInstallation()));
                delIt.put("totalDeliveredQty", qty);
                delIt.put("siteReceivedQty", qty);
                delIt.put("offsiteStoredQty", 0);
                delIt.put("offsiteWarehouseNote", "");
                delIt.put("tempTransferStatus", "none");
                delItems.add(delIt);
            }
        }

        DeliveryBatchEntity del = new DeliveryBatchEntity();
        del.setId("del-" + UUID.randomUUID().toString().substring(0, 8));
        del.setProjectId(projectId);
        del.setCode(candidateCode);
        del.setProcurementBatchId(proc.getId());
        del.setBatchName(proc.getBatchName());
        del.setRequiresInstallation(proc.getRequiresInstallation() != null ? proc.getRequiresInstallation() : true);
        del.setSiteReceivedPercent(100);
        del.setOffsiteStoredPercent(0);
        del.setOffsiteWarehouseNote("");
        del.setAssigneeId(proc.getAssigneeId());
        del.setDeliveryDestinationType(destType);
        del.setHubLocationNote(hubNote);
        del.setLocationNodeId(locationNodeId);
        del.setSenderContactName(senderName);
        del.setSenderContactPhone(senderPhone);
        del.setReceiverContactName(receiverName);
        del.setReceiverContactPhone(receiverPhone);
        del.setForwardStatus("pending");
        del.setForwardShippingCost(0.0);
        del.setForwardNote("");
        String plannedAt = proc.getSupplierPromisedAt() != null && !proc.getSupplierPromisedAt().isBlank()
                ? proc.getSupplierPromisedAt()
                : proc.getOrderedAt();
        del.setPlannedDeliveryAt(plannedAt);
        del.setDeliveryTermsNote("");
        del.setIncidentNote("");
        del.setItems(delItems);
        del.setShippingCost(0.0);
        del.setExtraCosts(new ArrayList<>());
        del.setTotalDeliveryCost(0.0);
        del.setHandoverReceiptFiles(new ArrayList<>());
        del.setStatus("scheduled");
        del.setCreatedBy(actor != null ? actor.getId() : proc.getCreatedBy());
        deliveryRepository.save(del);
        syncAllocationsForProject(projectId);
    }

    @Transactional
    public Map<String, Object> deleteProcurement(String projectId, String batchId) {
        projectsService.getOrThrow(projectId);
        ProcurementBatchEntity batch = procurementRepository.findById(batchId)
                .filter(b -> b.getProjectId().equals(projectId))
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy đợt nhập mua \"" + batchId + "\"."));
        assertAdminOrCreator(batch.getCreatedBy(), "đơn nhập mua");
        List<DeliveryBatchEntity> linkedDeliveries = new ArrayList<>();
        for (DeliveryBatchEntity d : deliveryRepository.findByProjectId(projectId)) {
            if (batchId.equals(d.getProcurementBatchId()) && !"delivered".equals(d.getStatus())) {
                linkedDeliveries.add(d);
            }
        }
        if (!linkedDeliveries.isEmpty()) {
            deliveryRepository.deleteAll(linkedDeliveries);
        }
        procurementRepository.delete(batch);
        syncAllocationsForProject(projectId);
        return Map.of("deleted", true, "id", batchId);
    }

    @Transactional
    public ProcurementBatchEntity addProcurementFile(String projectId, String batchId, Map<String, Object> body) {
        projectsService.getOrThrow(projectId);
        ProcurementBatchEntity batch = procurementRepository.findById(batchId)
                .filter(b -> b.getProjectId().equals(projectId))
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy đợt nhập mua \"" + batchId + "\"."));
        authService.assertTaskOwnerOrLeader(batch.getAssigneeId());

        String docType = ValidationUtils.requireEnum(asString(body.get("docType")), PROCUREMENT_DOC_TYPES, "Loại chứng từ nhập mua");
        List<Map<String, Object>> docs = copyList(batch.getDocuments());
        Map<String, Object> attachment = buildAttachment(body, docs);
        attachment.put("docType", docType);
        docs.add(attachment);
        batch.setDocuments(docs);
        return procurementRepository.save(batch);
    }

    @Transactional
    public ProcurementBatchEntity updateProcurement(String projectId, String batchId, Map<String, Object> body) {
        projectsService.getOrThrow(projectId);
        ProcurementBatchEntity batch = procurementRepository.findById(batchId)
                .filter(b -> b.getProjectId().equals(projectId))
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy đợt nhập mua \"" + batchId + "\"."));
        authService.assertTaskOwnerOrLeader(batch.getAssigneeId());

        if (body.containsKey("assigneeId")) {
            String nextAssignee = usersService.assertActiveUser(asString(body.get("assigneeId")), "Người đảm nhiệm nhập mua").getId();
            if (!nextAssignee.equals(batch.getAssigneeId())) {
                authService.assertLeader();
            }
            batch.setAssigneeId(nextAssignee);
        }
        if (body.containsKey("assigneeRole")) {
            batch.setAssigneeRole(ValidationUtils.requireEnum(asString(body.get("assigneeRole")), PROCUREMENT_ROLES, "Vai trò phụ trách nhập mua"));
        }
        if (body.containsKey("supplierId")) {
            batch.setSupplierId(partnersService.assertValidPartnerReference(asString(body.get("supplierId")), "SUPPLIER", "Nhà cung cấp").getId());
        }
        if (body.containsKey("supplierContactName")) {
            batch.setSupplierContactName(ValidationUtils.optionalString(asString(body.get("supplierContactName"))));
        }
        if (body.containsKey("supplierContactPhone")) {
            batch.setSupplierContactPhone(ValidationUtils.optionalString(asString(body.get("supplierContactPhone"))));
        }
        if (body.containsKey("orderedAt")) {
            String nextOrdered = ValidationUtils.requireNonEmpty(asString(body.get("orderedAt")), "Ngày đặt mua");
            ValidationUtils.parseIsoOrDate(nextOrdered, "Ngày đặt mua");
            batch.setOrderedAt(nextOrdered);
        }
        if (body.containsKey("supplierPromisedAt")) {
            batch.setSupplierPromisedAt(ValidationUtils.optionalIsoOrDate(asString(body.get("supplierPromisedAt")), "Ngày NCC hứa giao"));
        }
        if (body.containsKey("receivedAt")) {
            batch.setReceivedAt(ValidationUtils.optionalIsoOrDate(asString(body.get("receivedAt")), "Ngày nhập hàng thực tế"));
        }
        ValidationUtils.validateDateRange(batch.getOrderedAt(), batch.getSupplierPromisedAt(), "Ngày đặt mua", "Ngày NCC hứa giao");
        ValidationUtils.validateDateRange(batch.getOrderedAt(), batch.getReceivedAt(), "Ngày đặt mua", "Ngày nhập hàng thực tế");

        if (body.containsKey("batchName")) {
            batch.setBatchName(ValidationUtils.requireNonEmpty(asString(body.get("batchName")), "Tên lô hàng nhập mua"));
        }
        if (body.containsKey("originScope")) {
            batch.setOriginScope(ValidationUtils.requireEnum(asString(body.get("originScope")), ORIGIN_SCOPES, "Phạm vi nguồn gốc lô hàng"));
        }
        if (body.containsKey("requiresInstallation") && body.get("requiresInstallation") != null) {
            batch.setRequiresInstallation(Boolean.TRUE.equals(body.get("requiresInstallation")));
        }
        if (body.containsKey("quantitySummary")) {
            batch.setQuantitySummary(ValidationUtils.optionalString(asString(body.get("quantitySummary"))));
        }
        if (body.containsKey("itemListFile")) {
            batch.setItemListFile(copyOptionalMap(body.get("itemListFile")));
        }
        if (body.containsKey("items")) {
            List<Map<String, Object>> nextItems = validateOptionalProcurementItems(body.get("items"), projectId);
            batch.setItems(nextItems);
            batch.setTotalAmount(sumProcurementTotalAmount(nextItems));
        }
        if (body.containsKey("routeNote")) {
            batch.setRouteNote(ValidationUtils.optionalString(asString(body.get("routeNote"))));
        }
        if (body.containsKey("deliveryDestinationType")
                || body.containsKey("destinationLocationNodeId")
                || body.containsKey("hubLocationNote")
                || body.containsKey("destinationContactName")
                || body.containsKey("destinationContactPhone")) {
            Map<String, String> dest = resolveProcurementDestination(body, projectId, batch);
            batch.setDeliveryDestinationType(dest.get("deliveryDestinationType"));
            batch.setDestinationLocationNodeId(dest.get("destinationLocationNodeId"));
            batch.setHubLocationNote(dest.get("hubLocationNote"));
            batch.setDestinationContactName(dest.get("destinationContactName"));
            batch.setDestinationContactPhone(dest.get("destinationContactPhone"));
        }
        if (body.containsKey("taxType") && body.get("taxType") != null && !asString(body.get("taxType")).isBlank()) {
            batch.setTaxType(ValidationUtils.requireEnum(asString(body.get("taxType")).toUpperCase(Locale.ROOT), TAX_TYPES, "Loại thuế NCC"));
        }
        if (body.containsKey("expectedDocTypes")) {
            batch.setExpectedDocTypes(normalizeExpectedDocTypes(body.get("expectedDocTypes")));
        }
        if (body.containsKey("hasWarranty")) {
            batch.setHasWarranty(Boolean.TRUE.equals(body.get("hasWarranty")));
        }
        if (body.containsKey("note")) {
            batch.setNote(ValidationUtils.optionalString(asString(body.get("note"))));
        }
        if (body.containsKey("status")) {
            String nextStatus = ValidationUtils.requireEnum(asString(body.get("status")), PROCUREMENT_STATUSES, "Trạng thái nhập mua");
            if ("received".equals(nextStatus)) {
                ValidationUtils.requireNonEmpty(batch.getReceivedAt(), "Ngày nhập hàng thực tế");
            }
            batch.setStatus(nextStatus);
        }
        ProcurementBatchEntity saved = procurementRepository.save(batch);
        projectsService.ensureProjectMember(projectId, batch.getAssigneeId());
        projectDocumentsService.syncFromProcurementBatch(saved, batch.getAssigneeId());
        return saved;
    }

    // ==================== STEP 2 & 3: DELIVERY & CLASSIFICATION ====================
    public List<DeliveryBatchEntity> listDeliveries(String projectId) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        return deliveryRepository.findByProjectId(projectId);
    }

    @Transactional
    public List<DeliveryBatchEntity> bulkCreateDeliveries(String projectId, List<Map<String, Object>> rows) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        if (rows == null || rows.isEmpty()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách đợt giao nhận import không được rỗng.");
        }
        List<DeliveryBatchEntity> created = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            created.add(createDelivery(projectId, row));
        }
        return created;
    }

    @Transactional
    public DeliveryBatchEntity createDelivery(String projectId, Map<String, Object> body) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu đợt giao nhận không hợp lệ.");
        }
        String code = ValidationUtils.requireNonEmpty(asString(body.get("code")), "Mã đợt giao nhận").toUpperCase(Locale.ROOT);
        if (deliveryRepository.existsByProjectIdAndCodeIgnoreCase(projectId, code)) {
            throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Mã đợt giao nhận \"" + code + "\" đã tồn tại.");
        }

        String assigneeId = usersService.assertActiveUser(asString(body.get("assigneeId")), "Người phụ trách giao nhận").getId();
        String rawDestNodeId = asString(body.get("locationNodeId"));
        String procurementBatchId = body.get("procurementBatchId") != null && !asString(body.get("procurementBatchId")).isBlank()
                ? asString(body.get("procurementBatchId")).trim()
                : null;
        ProcurementBatchEntity linkedProc = procurementBatchId != null
                ? procurementRepository.findById(procurementBatchId).filter(p -> projectId.equals(p.getProjectId())).orElse(null)
                : null;

        String destType = body.get("deliveryDestinationType") != null && !asString(body.get("deliveryDestinationType")).isBlank()
                ? ValidationUtils.requireEnum(asString(body.get("deliveryDestinationType")), DELIVERY_DESTINATION_TYPES, "Hình thức địa điểm NCC bàn giao")
                : "DIRECT_TO_SITE";
        String hubLocationNote = ValidationUtils.optionalString(asString(body.get("hubLocationNote")));
        if ("COMPANY_WAREHOUSE".equals(destType) && hubLocationNote.isBlank()) {
            hubLocationNote = DEFAULT_COMPANY_WAREHOUSE_LABEL;
        } else if ("OTHER_HUB".equals(destType) && hubLocationNote.isBlank()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "TH3 (Điểm tập kết khác) bắt buộc nhập tên / địa chỉ điểm tập kết.");
        }

        LocationNodeEntity location = null;
        if (rawDestNodeId != null && !rawDestNodeId.isBlank()) {
            location = locationsService.assertValidLeafLocation(rawDestNodeId, projectId, "Điểm nhận hàng");
        } else if (linkedProc != null && linkedProc.getDestinationLocationNodeId() != null && !linkedProc.getDestinationLocationNodeId().isBlank()) {
            location = locationsService.assertValidLeafLocation(linkedProc.getDestinationLocationNodeId(), projectId, "Điểm lắp đặt");
        } else if ("DIRECT_TO_SITE".equals(destType)) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "TH1 (Chở thẳng điểm lắp đặt) bắt buộc chọn điểm lắp đặt trên Cây địa điểm.");
        }

        String incidentNote = ValidationUtils.optionalString(asString(body.get("incidentNote")));

        List<Map<String, Object>> items = validateOptionalDeliveryItems(body.get("items"), projectId, incidentNote);
        String explicitBatchName = ValidationUtils.optionalString(asString(body.get("batchName")));
        String batchName = !explicitBatchName.isBlank()
                ? explicitBatchName
                : (linkedProc != null && !linkedProc.getBatchName().isBlank()
                        ? linkedProc.getBatchName()
                        : (!items.isEmpty() ? "Lô giao nhận " + code : ""));
        if (batchName.isBlank()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Tên lô hàng giao nhận (batchName) không được để trống.");
        }

        boolean requiresInstallation = body.containsKey("requiresInstallation") && body.get("requiresInstallation") != null
                ? Boolean.TRUE.equals(body.get("requiresInstallation"))
                : (linkedProc != null ? Boolean.TRUE.equals(linkedProc.getRequiresInstallation()) : true);

        String offsiteWarehouseNote = ValidationUtils.optionalString(asString(body.get("offsiteWarehouseNote")));
        int[] splitPercents = computeSplitPercentsFromItemsOrBody(
                items,
                body.containsKey("siteReceivedPercent") ? asInt(body.get("siteReceivedPercent")) : null,
                body.containsKey("offsiteStoredPercent") ? asInt(body.get("offsiteStoredPercent")) : null,
                offsiteWarehouseNote,
                incidentNote
        );

        double shippingCost = body.get("shippingCost") != null
                ? ValidationUtils.requireNonNegative(asDouble(body.get("shippingCost")), "Chi phí vận chuyển")
                : 0.0;
        double forwardShippingCost = body.get("forwardShippingCost") != null
                ? ValidationUtils.requireNonNegative(asDouble(body.get("forwardShippingCost")), "Chi phí vận chuyển Bước 2.1")
                : 0.0;
        List<Map<String, Object>> extraCosts = validateCostItems(body.get("extraCosts"), "chi phí phát sinh giao nhận");
        double totalDeliveryCost = shippingCost + forwardShippingCost + sumCosts(extraCosts);

        String forwardCarrierId = body.get("forwardCarrierId") != null && !asString(body.get("forwardCarrierId")).isBlank()
                ? asString(body.get("forwardCarrierId")).trim()
                : null;
        String forwardAssigneeId = body.get("forwardAssigneeId") != null && !asString(body.get("forwardAssigneeId")).isBlank()
                ? usersService.assertActiveUser(asString(body.get("forwardAssigneeId")), "Người phụ trách Bước 2.1").getId()
                : null;
        String forwardLocationNodeId = body.get("forwardLocationNodeId") != null && !asString(body.get("forwardLocationNodeId")).isBlank()
                ? locationsService.assertValidLeafLocation(asString(body.get("forwardLocationNodeId")), projectId, "Điểm lắp đặt đích Bước 2.1").getId()
                : null;
        String forwardStatus = body.get("forwardStatus") != null && !asString(body.get("forwardStatus")).isBlank()
                ? ValidationUtils.requireEnum(asString(body.get("forwardStatus")), FORWARD_STATUSES, "Trạng thái chuyển tiếp Bước 2.1")
                : "pending";

        List<Map<String, Object>> receipts = new ArrayList<>();
        for (Map<String, Object> rawReceipt : copyList(body.get("handoverReceiptFiles"))) {
            receipts.add(buildAttachment(rawReceipt, receipts));
        }
        String status = body.get("status") != null && !asString(body.get("status")).isBlank()
                ? ValidationUtils.requireEnum(asString(body.get("status")), DELIVERY_STATUSES, "Trạng thái giao nhận")
                : "scheduled";

        DeliveryBatchEntity entity = new DeliveryBatchEntity();
        entity.setId(body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "del-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setProjectId(projectId);
        entity.setCode(code);
        entity.setProcurementBatchId(procurementBatchId);
        entity.setBatchName(batchName);
        entity.setRequiresInstallation(requiresInstallation);
        entity.setSiteReceivedPercent(splitPercents[0]);
        entity.setOffsiteStoredPercent(splitPercents[1]);
        entity.setOffsiteWarehouseNote(offsiteWarehouseNote);
        entity.setAssigneeId(assigneeId);
        entity.setDeliveryDestinationType(destType);
        entity.setHubLocationNote(hubLocationNote);
        entity.setLocationNodeId(location != null ? location.getId() : null);
        entity.setSenderContactName(ValidationUtils.optionalString(asString(body.get("senderContactName"))));
        entity.setSenderContactPhone(ValidationUtils.optionalString(asString(body.get("senderContactPhone"))));
        entity.setReceiverContactName(ValidationUtils.optionalString(asString(body.get("receiverContactName"))));
        entity.setReceiverContactPhone(ValidationUtils.optionalString(asString(body.get("receiverContactPhone"))));
        entity.setForwardCarrierId(forwardCarrierId);
        entity.setForwardCarrierName(ValidationUtils.optionalString(asString(body.get("forwardCarrierName"))));
        entity.setForwardCarrierPhone(ValidationUtils.optionalString(asString(body.get("forwardCarrierPhone"))));
        entity.setForwardAssigneeId(forwardAssigneeId);
        entity.setForwardLocationNodeId(forwardLocationNodeId);
        entity.setForwardShippingCost(forwardShippingCost);
        entity.setForwardPlannedAt(ValidationUtils.optionalIsoOrDate(asString(body.get("forwardPlannedAt")), "Ngày chuyển tiếp Bước 2.1"));
        entity.setForwardStatus(forwardStatus);
        entity.setForwardNote(ValidationUtils.optionalString(asString(body.get("forwardNote"))));
        entity.setPlannedDeliveryAt(ValidationUtils.optionalIsoOrDate(asString(body.get("plannedDeliveryAt")), "Ngày dự kiến giao"));
        entity.setDeliveredAt(ValidationUtils.optionalIsoOrDate(asString(body.get("deliveredAt")), "Ngày giao thực tế"));
        entity.setDeliveryTermsNote(ValidationUtils.optionalString(asString(body.get("deliveryTermsNote"))));
        entity.setIncidentNote(incidentNote);
        entity.setItems(items);
        entity.setShippingCost(shippingCost);
        entity.setExtraCosts(extraCosts);
        entity.setTotalDeliveryCost(totalDeliveryCost);
        entity.setHandoverReceiptFiles(receipts);
        entity.setStatus(status);
        UserEntity actor = authService.getCurrentActor();
        entity.setCreatedBy(actor != null ? actor.getId() : null);

        DeliveryBatchEntity saved = deliveryRepository.save(entity);
        projectsService.ensureProjectMember(projectId, assigneeId);
        syncAllocationsForProject(projectId);
        return saved;
    }

    @Transactional
    public Map<String, Object> deleteDelivery(String projectId, String batchId) {
        projectsService.getOrThrow(projectId);
        DeliveryBatchEntity batch = deliveryRepository.findById(batchId)
                .filter(d -> d.getProjectId().equals(projectId))
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy đợt giao nhận \"" + batchId + "\"."));
        assertAdminOrCreator(batch.getCreatedBy(), "đợt giao nhận");
        deliveryRepository.delete(batch);
        syncAllocationsForProject(projectId);
        return Map.of("deleted", true, "id", batchId);
    }

    @Transactional
    public DeliveryBatchEntity addDeliveryFile(String projectId, String batchId, Map<String, Object> body) {
        projectsService.getOrThrow(projectId);
        DeliveryBatchEntity batch = deliveryRepository.findById(batchId)
                .filter(d -> d.getProjectId().equals(projectId))
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy đợt giao nhận \"" + batchId + "\"."));
        authService.assertTaskOwnerOrLeader(batch.getAssigneeId());

        List<Map<String, Object>> files = copyList(batch.getHandoverReceiptFiles());
        files.add(buildAttachment(body, files));
        batch.setHandoverReceiptFiles(files);
        return deliveryRepository.save(batch);
    }

    @Transactional
    public DeliveryBatchEntity updateDelivery(String projectId, String batchId, Map<String, Object> body) {
        projectsService.getOrThrow(projectId);
        DeliveryBatchEntity batch = deliveryRepository.findById(batchId)
                .filter(d -> d.getProjectId().equals(projectId))
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy đợt giao nhận \"" + batchId + "\"."));
        com.yb04.backend.entity.UserEntity actor = authService.getCurrentActor();
        boolean isForwardOwner = actor != null && actor.getId().equals(batch.getForwardAssigneeId());
        if (!isForwardOwner) {
            authService.assertTaskOwnerOrLeader(batch.getAssigneeId());
        }

        if (body.containsKey("assigneeId")) {
            String nextAssignee = usersService.assertActiveUser(asString(body.get("assigneeId")), "Người phụ trách giao nhận").getId();
            if (!nextAssignee.equals(batch.getAssigneeId()) && (actor == null || !nextAssignee.equals(actor.getId()))) {
                authService.assertLeader();
            }
            batch.setAssigneeId(nextAssignee);
        }
        if (body.containsKey("deliveryDestinationType") && body.get("deliveryDestinationType") != null && !asString(body.get("deliveryDestinationType")).isBlank()) {
            batch.setDeliveryDestinationType(ValidationUtils.requireEnum(asString(body.get("deliveryDestinationType")), DELIVERY_DESTINATION_TYPES, "Hình thức địa điểm NCC bàn giao"));
        }
        if (body.containsKey("hubLocationNote")) {
            batch.setHubLocationNote(ValidationUtils.optionalString(asString(body.get("hubLocationNote"))));
        }
        if (body.containsKey("locationNodeId")) {
            String rawLoc = asString(body.get("locationNodeId"));
            batch.setLocationNodeId(rawLoc != null && !rawLoc.isBlank()
                    ? locationsService.assertValidLeafLocation(rawLoc, projectId, "Điểm giao nhận").getId()
                    : null);
        }
        if (body.containsKey("procurementBatchId")) {
            String rawProcId = asString(body.get("procurementBatchId"));
            batch.setProcurementBatchId(rawProcId != null && !rawProcId.isBlank() ? rawProcId.trim() : null);
        }
        if (body.containsKey("senderContactName")) {
            batch.setSenderContactName(ValidationUtils.optionalString(asString(body.get("senderContactName"))));
        }
        if (body.containsKey("senderContactPhone")) {
            batch.setSenderContactPhone(ValidationUtils.optionalString(asString(body.get("senderContactPhone"))));
        }
        if (body.containsKey("receiverContactName")) {
            batch.setReceiverContactName(ValidationUtils.optionalString(asString(body.get("receiverContactName"))));
        }
        if (body.containsKey("receiverContactPhone")) {
            batch.setReceiverContactPhone(ValidationUtils.optionalString(asString(body.get("receiverContactPhone"))));
        }
        if (body.containsKey("forwardCarrierId")) {
            String rawCarrier = asString(body.get("forwardCarrierId"));
            batch.setForwardCarrierId(rawCarrier != null && !rawCarrier.isBlank() ? rawCarrier.trim() : null);
        }
        if (body.containsKey("forwardCarrierName")) {
            batch.setForwardCarrierName(ValidationUtils.optionalString(asString(body.get("forwardCarrierName"))));
        }
        if (body.containsKey("forwardCarrierPhone")) {
            batch.setForwardCarrierPhone(ValidationUtils.optionalString(asString(body.get("forwardCarrierPhone"))));
        }
        if (body.containsKey("forwardAssigneeId")) {
            String rawFwdUser = asString(body.get("forwardAssigneeId"));
            batch.setForwardAssigneeId(rawFwdUser != null && !rawFwdUser.isBlank()
                    ? usersService.assertActiveUser(rawFwdUser, "Người phụ trách Bước 2.1").getId()
                    : null);
        }
        if (body.containsKey("forwardLocationNodeId")) {
            String rawFwdLoc = asString(body.get("forwardLocationNodeId"));
            batch.setForwardLocationNodeId(rawFwdLoc != null && !rawFwdLoc.isBlank()
                    ? locationsService.assertValidLeafLocation(rawFwdLoc, projectId, "Điểm lắp đặt đích Bước 2.1").getId()
                    : null);
        }
        if (body.containsKey("forwardShippingCost") && body.get("forwardShippingCost") != null) {
            batch.setForwardShippingCost(ValidationUtils.requireNonNegative(asDouble(body.get("forwardShippingCost")), "Chi phí vận chuyển Bước 2.1"));
        }
        if (body.containsKey("forwardPlannedAt")) {
            batch.setForwardPlannedAt(ValidationUtils.optionalIsoOrDate(asString(body.get("forwardPlannedAt")), "Ngày chuyển tiếp Bước 2.1"));
        }
        if (body.containsKey("forwardStatus") && body.get("forwardStatus") != null && !asString(body.get("forwardStatus")).isBlank()) {
            batch.setForwardStatus(ValidationUtils.requireEnum(asString(body.get("forwardStatus")), FORWARD_STATUSES, "Trạng thái chuyển tiếp Bước 2.1"));
        }
        if (body.containsKey("forwardNote")) {
            batch.setForwardNote(ValidationUtils.optionalString(asString(body.get("forwardNote"))));
        }
        if (body.containsKey("deliveryTermsNote")) {
            batch.setDeliveryTermsNote(ValidationUtils.optionalString(asString(body.get("deliveryTermsNote"))));
        }
        if (body.containsKey("batchName")) {
            batch.setBatchName(ValidationUtils.requireNonEmpty(asString(body.get("batchName")), "Tên lô hàng giao nhận"));
        }
        if (body.containsKey("requiresInstallation") && body.get("requiresInstallation") != null) {
            batch.setRequiresInstallation(Boolean.TRUE.equals(body.get("requiresInstallation")));
        }
        if (body.containsKey("offsiteWarehouseNote")) {
            batch.setOffsiteWarehouseNote(ValidationUtils.optionalString(asString(body.get("offsiteWarehouseNote"))));
        }
        if (body.containsKey("incidentNote")) {
            batch.setIncidentNote(ValidationUtils.optionalString(asString(body.get("incidentNote"))));
        }
        if (body.containsKey("items")) {
            batch.setItems(validateOptionalDeliveryItems(body.get("items"), projectId, batch.getIncidentNote()));
            int[] derived = computeSplitPercentsFromItemsOrBody(
                    batch.getItems(),
                    body.containsKey("siteReceivedPercent") ? asInt(body.get("siteReceivedPercent")) : null,
                    body.containsKey("offsiteStoredPercent") ? asInt(body.get("offsiteStoredPercent")) : null,
                    batch.getOffsiteWarehouseNote(),
                    batch.getIncidentNote()
            );
            batch.setSiteReceivedPercent(derived[0]);
            batch.setOffsiteStoredPercent(derived[1]);
        } else if (body.containsKey("siteReceivedPercent") || body.containsKey("offsiteStoredPercent")) {
            int[] splitPercents = validateSplitPercentages(
                    body.containsKey("siteReceivedPercent") ? asInt(body.get("siteReceivedPercent")) : null,
                    body.containsKey("offsiteStoredPercent") ? asInt(body.get("offsiteStoredPercent")) : null,
                    batch.getOffsiteWarehouseNote(),
                    batch.getIncidentNote(),
                    batch.getItems()
            );
            batch.setSiteReceivedPercent(splitPercents[0]);
            batch.setOffsiteStoredPercent(splitPercents[1]);
        }
        if (body.containsKey("shippingCost")) {
            batch.setShippingCost(ValidationUtils.requireNonNegative(asDouble(body.get("shippingCost")), "Chi phí vận chuyển"));
        }
        if (body.containsKey("extraCosts")) {
            batch.setExtraCosts(validateCostItems(body.get("extraCosts"), "chi phí phát sinh giao nhận"));
        }
        double fwdCost = batch.getForwardShippingCost() != null ? batch.getForwardShippingCost() : 0.0;
        batch.setTotalDeliveryCost(batch.getShippingCost() + fwdCost + sumCosts(batch.getExtraCosts()));

        if (body.containsKey("plannedDeliveryAt")) {
            batch.setPlannedDeliveryAt(ValidationUtils.optionalIsoOrDate(asString(body.get("plannedDeliveryAt")), "Ngày dự kiến giao"));
        }
        if (body.containsKey("deliveredAt")) {
            batch.setDeliveredAt(ValidationUtils.optionalIsoOrDate(asString(body.get("deliveredAt")), "Ngày giao thực tế"));
        }
        if (body.containsKey("status")) {
            String nextStatus = ValidationUtils.requireEnum(asString(body.get("status")), DELIVERY_STATUSES, "Trạng thái giao nhận");
            batch.setStatus(nextStatus);
        }

        DeliveryBatchEntity saved = deliveryRepository.save(batch);
        projectsService.ensureProjectMember(projectId, batch.getAssigneeId());
        syncAllocationsForProject(projectId);
        return saved;
    }

    @Transactional
    public ProjectAllocationEntity updateClassification(String projectId, String allocId, Map<String, Object> body) {
        authService.assertLeader();
        projectsService.getOrThrow(projectId);
        ProjectAllocationEntity alloc = allocationRepository.findById(allocId)
                .filter(a -> a.getProjectId().equals(projectId))
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy phân bổ \"" + allocId + "\"."));

        if (body.containsKey("requiresInstallation")) {
            if (!(body.get("requiresInstallation") instanceof Boolean b)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Phân loại Có LĐ / Không LĐ phải là giá trị boolean.");
            }
            alloc.setRequiresInstallation(b);
        }
        if (body.containsKey("originType")) {
            alloc.setOriginType(productsService.validateOriginType(asString(body.get("originType"))));
        }
        allocationRepository.save(alloc);
        syncAllocationsForProject(projectId);
        return allocationRepository.findById(allocId).orElseThrow();
    }

    // ==================== STEP 4: CONSTRUCTION ====================
    public List<ConstructionTaskEntity> listConstructions(String projectId) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        return constructionRepository.findByProjectId(projectId);
    }

    @Transactional
    public List<ConstructionTaskEntity> bulkCreateConstructions(String projectId, List<Map<String, Object>> rows) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        if (rows == null || rows.isEmpty()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách phiếu thi công import không được rỗng.");
        }
        List<ConstructionTaskEntity> created = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            created.add(createConstruction(projectId, row));
        }
        return created;
    }

    @Transactional
    public ConstructionTaskEntity createConstruction(String projectId, Map<String, Object> body) {
        authService.assertProjectAccess(projectsService.getOrThrow(projectId));
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu phiếu thi công không hợp lệ.");
        }
        String code = ValidationUtils.requireNonEmpty(asString(body.get("code")), "Mã phiếu thi công").toUpperCase(Locale.ROOT);
        if (constructionRepository.existsByProjectIdAndCodeIgnoreCase(projectId, code)) {
            throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Mã phiếu thi công \"" + code + "\" đã tồn tại.");
        }

        String assigneeId = usersService.assertActiveUser(asString(body.get("assigneeId")), "Người phụ trách giám sát thi công").getId();
        LocationNodeEntity location = locationsService.assertValidLeafLocation(asString(body.get("locationNodeId")), projectId, "Điểm thi công");

        String installerId = null;
        if (body.get("installerId") != null && !asString(body.get("installerId")).isBlank()) {
            installerId = partnersService.assertValidPartnerReference(asString(body.get("installerId")), "INSTALLER", "Đối tác thi công").getId();
        }

        List<Map<String, Object>> items = validateOptionalConstructionItems(body.get("items"), projectId);
        String deliveryBatchId = body.get("deliveryBatchId") != null && !asString(body.get("deliveryBatchId")).isBlank()
                ? asString(body.get("deliveryBatchId")).trim()
                : null;
        String procurementBatchId = body.get("procurementBatchId") != null && !asString(body.get("procurementBatchId")).isBlank()
                ? asString(body.get("procurementBatchId")).trim()
                : null;

        String inheritedTitle = "";
        if (deliveryBatchId != null) {
            DeliveryBatchEntity linkedDel = deliveryRepository.findById(deliveryBatchId)
                    .filter(d -> projectId.equals(d.getProjectId()))
                    .orElse(null);
            if (linkedDel != null) {
                if (Boolean.FALSE.equals(linkedDel.getRequiresInstallation())) {
                    throw DomainException.conflict(
                            ErrorCode.INSTALLATION_NOT_REQUIRED,
                            "Lô giao nhận \"" + linkedDel.getBatchName() + "\" thuộc nhóm Không lắp đặt (Không LĐ), không được tạo phiếu Bước 4 Thi công."
                    );
                }
                inheritedTitle = linkedDel.getBatchName();
                if (procurementBatchId == null) {
                    procurementBatchId = linkedDel.getProcurementBatchId();
                }
            }
        }
        if (procurementBatchId != null) {
            ProcurementBatchEntity linkedProc = procurementRepository.findById(procurementBatchId)
                    .filter(p -> projectId.equals(p.getProjectId()))
                    .orElse(null);
            if (linkedProc != null) {
                if (Boolean.FALSE.equals(linkedProc.getRequiresInstallation())) {
                    throw DomainException.conflict(
                            ErrorCode.INSTALLATION_NOT_REQUIRED,
                            "Lô nhập mua \"" + linkedProc.getBatchName() + "\" thuộc nhóm Không lắp đặt (Không LĐ), không được tạo phiếu Bước 4 Thi công."
                    );
                }
                if (inheritedTitle.isBlank()) {
                    inheritedTitle = linkedProc.getBatchName();
                }
            }
        }

        String explicitTitle = ValidationUtils.optionalString(asString(body.get("workTitle")));
        String workTitle = !explicitTitle.isBlank()
                ? explicitTitle
                : (!inheritedTitle.isBlank() ? inheritedTitle : (!items.isEmpty() ? "Thi công " + code : ""));
        if (workTitle.isBlank()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Tên hạng mục / lô thi công (workTitle) không được để trống.");
        }

        boolean usesExternal = Boolean.TRUE.equals(body.get("usesExternalWorkers"));
        List<Map<String, Object>> workers = validateExternalWorkers(usesExternal, body.get("externalWorkers"));
        List<Map<String, Object>> commitments = copyList(body.get("paymentCommitmentFiles"));

        String status = body.get("constructionStatus") != null && !asString(body.get("constructionStatus")).isBlank()
                ? validateConstructionStatus(asString(body.get("constructionStatus")))
                : "dang_nhan_lam";
        String promisedAt = ValidationUtils.optionalIsoOrDate(asString(body.get("promisedHandoverAt")), "Ngày thợ cam kết bàn giao");
        String completedAt = ValidationUtils.optionalIsoOrDate(asString(body.get("completedAt")), "Ngày hoàn thành thi công");
        boolean handoverConfirmed = Boolean.TRUE.equals(body.get("handoverConfirmed"));
        String issueReason = ValidationUtils.optionalString(asString(body.get("issueReason")));

        assertConstructionStatusRules(status, usesExternal, commitments, completedAt, handoverConfirmed, issueReason);

        double laborCost = body.get("laborCost") != null
                ? ValidationUtils.requireNonNegative(asDouble(body.get("laborCost")), "Chi phí thi công / thuê thợ")
                : 0.0;
        List<Map<String, Object>> allowances = validateCostItems(body.get("allowanceExtraCosts"), "phụ cấp thi công");
        double totalConstructionCost = laborCost + sumCosts(allowances);

        ConstructionTaskEntity entity = new ConstructionTaskEntity();
        entity.setId(body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "con-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setProjectId(projectId);
        entity.setCode(code);
        entity.setDeliveryBatchId(deliveryBatchId);
        entity.setProcurementBatchId(procurementBatchId);
        entity.setWorkTitle(workTitle);
        entity.setAssigneeId(assigneeId);
        entity.setLocationNodeId(location.getId());
        entity.setInstallerId(installerId);
        entity.setUsesExternalWorkers(usesExternal);
        entity.setExternalWorkers(workers);
        entity.setPaymentCommitmentFiles(commitments);
        entity.setPromisedHandoverAt(promisedAt);
        entity.setCompletedAt(completedAt);
        entity.setHandoverConfirmed(handoverConfirmed);
        entity.setItems(items);
        entity.setConstructionStatus(status);
        entity.setIssueReason(issueReason);
        entity.setLaborCost(laborCost);
        entity.setAllowanceExtraCosts(allowances);
        entity.setTotalConstructionCost(totalConstructionCost);
        entity.setNote(ValidationUtils.optionalString(asString(body.get("note"))));
        UserEntity actor = authService.getCurrentActor();
        entity.setCreatedBy(actor != null ? actor.getId() : null);

        ConstructionTaskEntity saved = constructionRepository.save(entity);
        projectsService.ensureProjectMember(projectId, assigneeId);
        syncAllocationsForProject(projectId);
        return saved;
    }

    @Transactional
    public Map<String, Object> deleteConstruction(String projectId, String taskId) {
        projectsService.getOrThrow(projectId);
        ConstructionTaskEntity task = constructionRepository.findById(taskId)
                .filter(c -> c.getProjectId().equals(projectId))
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy phiếu thi công \"" + taskId + "\"."));
        assertAdminOrCreator(task.getCreatedBy(), "phiếu thi công");
        constructionRepository.delete(task);
        syncAllocationsForProject(projectId);
        return Map.of("deleted", true, "id", taskId);
    }

    private void assertAdminOrCreator(String createdBy, String label) {
        UserEntity actor = authService.requireAuthenticated(null);
        if (authService.isLeader(actor)) return;
        if (createdBy != null && !createdBy.isBlank() && createdBy.equals(actor.getId())) return;
        throw new DomainException(
                ErrorCode.FORBIDDEN,
                HttpStatus.FORBIDDEN,
                "Chỉ Admin hoặc người tạo " + label + " mới được phép xóa."
        );
    }

    @Transactional
    public ConstructionTaskEntity addConstructionCommitment(String projectId, String taskId, Map<String, Object> body) {
        projectsService.getOrThrow(projectId);
        ConstructionTaskEntity task = constructionRepository.findById(taskId)
                .filter(c -> c.getProjectId().equals(projectId))
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy phiếu thi công \"" + taskId + "\"."));
        authService.assertTaskOwnerOrLeader(task.getAssigneeId());

        List<Map<String, Object>> files = copyList(task.getPaymentCommitmentFiles());
        files.add(buildAttachment(body, files));
        task.setPaymentCommitmentFiles(files);
        return constructionRepository.save(task);
    }

    @Transactional
    public ConstructionTaskEntity updateConstruction(String projectId, String taskId, Map<String, Object> body) {
        projectsService.getOrThrow(projectId);
        ConstructionTaskEntity task = constructionRepository.findById(taskId)
                .filter(c -> c.getProjectId().equals(projectId))
                .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy phiếu thi công \"" + taskId + "\"."));
        authService.assertTaskOwnerOrLeader(task.getAssigneeId());

        if (body.containsKey("assigneeId")) {
            String nextAssignee = usersService.assertActiveUser(asString(body.get("assigneeId")), "Người giám sát thi công").getId();
            if (!nextAssignee.equals(task.getAssigneeId())) {
                authService.assertLeader();
            }
            task.setAssigneeId(nextAssignee);
        }
        if (body.containsKey("locationNodeId")) {
            task.setLocationNodeId(locationsService.assertValidLeafLocation(asString(body.get("locationNodeId")), projectId, "Điểm thi công").getId());
        }
        if (body.containsKey("installerId")) {
            String rawInst = asString(body.get("installerId"));
            task.setInstallerId(rawInst == null || rawInst.isBlank()
                    ? null
                    : partnersService.assertValidPartnerReference(rawInst, "INSTALLER", "Đối tác thi công").getId());
        }
        if (body.containsKey("workTitle")) {
            task.setWorkTitle(ValidationUtils.requireNonEmpty(asString(body.get("workTitle")), "Tên hạng mục / lô thi công"));
        }
        if (body.containsKey("items")) {
            task.setItems(validateOptionalConstructionItems(body.get("items"), projectId, task.getId()));
        }
        if (body.containsKey("usesExternalWorkers") && body.get("usesExternalWorkers") != null) {
            task.setUsesExternalWorkers(Boolean.TRUE.equals(body.get("usesExternalWorkers")));
        }
        if (body.containsKey("externalWorkers") || body.containsKey("usesExternalWorkers")) {
            Object rawWorkers = body.containsKey("externalWorkers") ? body.get("externalWorkers") : task.getExternalWorkers();
            task.setExternalWorkers(validateExternalWorkers(Boolean.TRUE.equals(task.getUsesExternalWorkers()), rawWorkers));
        }
        if (body.containsKey("constructionStatus")) {
            String nextStatus = validateConstructionStatus(asString(body.get("constructionStatus")));
            task.setConstructionStatus(nextStatus);
            if ("da_xong".equals(nextStatus) && !body.containsKey("items")) {
                List<Map<String, Object>> completedItems = new ArrayList<>();
                for (Map<String, Object> it : copyList(task.getItems())) {
                    int qty = asInt(it.get("qty")) != null ? asInt(it.get("qty")) : 0;
                    Map<String, Object> next = new LinkedHashMap<>(it);
                    next.put("completedQty", qty);
                    completedItems.add(next);
                }
                task.setItems(completedItems);
            }
        }
        if (body.containsKey("promisedHandoverAt")) {
            task.setPromisedHandoverAt(ValidationUtils.optionalIsoOrDate(asString(body.get("promisedHandoverAt")), "Ngày cam kết bàn giao"));
        }
        if (body.containsKey("completedAt")) {
            task.setCompletedAt(ValidationUtils.optionalIsoOrDate(asString(body.get("completedAt")), "Ngày hoàn thành thi công"));
        }
        if (body.containsKey("handoverConfirmed") && body.get("handoverConfirmed") != null) {
            task.setHandoverConfirmed(Boolean.TRUE.equals(body.get("handoverConfirmed")));
        }
        if (body.containsKey("issueReason")) {
            task.setIssueReason(ValidationUtils.optionalString(asString(body.get("issueReason"))));
        }
        assertConstructionStatusRules(
                task.getConstructionStatus(),
                Boolean.TRUE.equals(task.getUsesExternalWorkers()),
                task.getPaymentCommitmentFiles(),
                task.getCompletedAt(),
                Boolean.TRUE.equals(task.getHandoverConfirmed()),
                task.getIssueReason()
        );

        if (body.containsKey("laborCost")) {
            task.setLaborCost(ValidationUtils.requireNonNegative(asDouble(body.get("laborCost")), "Chi phí thi công"));
        }
        if (body.containsKey("allowanceExtraCosts")) {
            task.setAllowanceExtraCosts(validateCostItems(body.get("allowanceExtraCosts"), "phụ cấp thi công"));
        }
        task.setTotalConstructionCost(task.getLaborCost() + sumCosts(task.getAllowanceExtraCosts()));
        if (body.containsKey("note")) {
            task.setNote(ValidationUtils.optionalString(asString(body.get("note"))));
        }

        ConstructionTaskEntity saved = constructionRepository.save(task);
        projectsService.ensureProjectMember(projectId, task.getAssigneeId());
        syncAllocationsForProject(projectId);
        return saved;
    }

    // ==================== STEP 5: ACCEPTANCE ====================
    @Transactional
    public AcceptanceDossierEntity getAcceptance(String projectId) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        authService.assertProjectAccess(project);
        return acceptanceRepository.findByProjectId(projectId)
                .orElseGet(() -> initializeAcceptance(project));
    }

    @Transactional
    public AcceptanceDossierEntity updateAcceptance(String projectId, Map<String, Object> body) {
        AcceptanceDossierEntity dossier = getAcceptance(projectId);
        if (body == null) {
            return dossier;
        }
        if (body.containsKey("assigneeId")) {
            authService.assertLeader();
            String rawAssignee = asString(body.get("assigneeId"));
            dossier.setAssigneeId(rawAssignee == null || rawAssignee.isBlank()
                    ? null
                    : usersService.assertActiveUser(rawAssignee, "Người đảm nhiệm BGNThu").getId());
        } else {
            authService.assertTaskOwnerOrLeader(dossier.getAssigneeId());
        }
        if (body.containsKey("assigneeRole") && body.get("assigneeRole") != null) {
            dossier.setAssigneeRole(ValidationUtils.requireEnum(asString(body.get("assigneeRole")), ACCEPTANCE_ROLES, "Vai trò phụ trách BGNThu"));
        }
        if (body.containsKey("stakeholderNotes")) {
            dossier.setStakeholderNotes(ValidationUtils.optionalString(asString(body.get("stakeholderNotes"))));
        }
        if (Boolean.TRUE.equals(body.get("complete"))) {
            authService.assertLeader();
            completeAcceptanceInternal(projectId, dossier);
        }
        AcceptanceDossierEntity saved = acceptanceRepository.save(dossier);
        if (dossier.getAssigneeId() != null && !dossier.getAssigneeId().isBlank()) {
            projectsService.ensureProjectMember(projectId, dossier.getAssigneeId());
        }
        return saved;
    }

    @Transactional
    public AcceptanceDossierEntity completeAcceptance(String projectId) {
        authService.assertLeader();
        AcceptanceDossierEntity dossier = getAcceptance(projectId);
        completeAcceptanceInternal(projectId, dossier);
        AcceptanceDossierEntity saved = acceptanceRepository.save(dossier);
        if (dossier.getAssigneeId() != null && !dossier.getAssigneeId().isBlank()) {
            projectsService.ensureProjectMember(projectId, dossier.getAssigneeId());
        }
        return saved;
    }

    @Transactional
    public AcceptanceDossierEntity addAcceptanceDoc(String projectId, Map<String, Object> body) {
        AcceptanceDossierEntity dossier = getAcceptance(projectId);
        String name = ValidationUtils.requireNonEmpty(asString(body.get("name")), "Tên hồ sơ nghiệm thu");
        List<Map<String, Object>> docs = copyList(dossier.getDocuments());

        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "accdoc-" + UUID.randomUUID().toString().substring(0, 8));
        item.put("docType", "CUSTOM");
        item.put("name", name);
        item.put("isRequired", Boolean.TRUE.equals(body.get("isRequired")));
        item.put("approvalStatus", "chua_nop");
        item.put("files", new ArrayList<>());
        item.put("reviewerId", null);
        item.put("reviewedAt", null);
        item.put("note", ValidationUtils.optionalString(asString(body.get("note"))));
        docs.add(item);

        dossier.setDocuments(docs);
        AcceptanceDossierEntity saved = acceptanceRepository.save(dossier);
        if (dossier.getAssigneeId() != null && !dossier.getAssigneeId().isBlank()) {
            projectsService.ensureProjectMember(projectId, dossier.getAssigneeId());
        }
        return saved;
    }

    @Transactional
    public AcceptanceDossierEntity uploadAcceptanceDocFile(String projectId, String docId, Map<String, Object> body) {
        AcceptanceDossierEntity dossier = getAcceptance(projectId);
        authService.assertTaskOwnerOrLeader(dossier.getAssigneeId());
        List<Map<String, Object>> docs = copyList(dossier.getDocuments());
        Map<String, Object> doc = docs.stream()
                .filter(d -> docId.equals(d.get("id")))
                .findFirst()
                .orElseThrow(() -> DomainException.notFound(ErrorCode.DOCUMENT_ITEM_NOT_FOUND, "Không tìm thấy hạng mục hồ sơ \"" + docId + "\"."));

        UserEntity actor = authService.getCurrentActor();
        if ("da_duoc_duyet".equals(doc.get("approvalStatus")) && actor != null && !authService.isLeader(actor)) {
            throw new DomainException(
                    ErrorCode.DOCUMENT_LOCKED_APPROVED,
                    org.springframework.http.HttpStatus.FORBIDDEN,
                    "Tài liệu này đã được Leader duyệt, nhân viên không được phép chỉnh sửa hoặc tải đè."
            );
        }

        List<Map<String, Object>> files = copyList(doc.get("files"));
        files.add(buildAttachment(body, files));
        doc.put("files", files);
        if ("chua_nop".equals(doc.get("approvalStatus"))) {
            doc.put("approvalStatus", "chua_duoc_duyet");
        }
        if ("not_started".equals(dossier.getAcceptanceStatus())) {
            dossier.setAcceptanceStatus("in_progress");
        }
        dossier.setDocuments(docs);
        AcceptanceDossierEntity saved = acceptanceRepository.save(dossier);
        if (dossier.getAssigneeId() != null && !dossier.getAssigneeId().isBlank()) {
            projectsService.ensureProjectMember(projectId, dossier.getAssigneeId());
        }
        return saved;
    }

    @Transactional
    public AcceptanceDossierEntity updateAcceptanceDocStatus(String projectId, String docId, Map<String, Object> body) {
        authService.assertLeader();
        AcceptanceDossierEntity dossier = getAcceptance(projectId);
        List<Map<String, Object>> docs = copyList(dossier.getDocuments());
        Map<String, Object> doc = docs.stream()
                .filter(d -> docId.equals(d.get("id")))
                .findFirst()
                .orElseThrow(() -> DomainException.notFound(ErrorCode.DOCUMENT_ITEM_NOT_FOUND, "Không tìm thấy hạng mục hồ sơ \"" + docId + "\"."));

        String approvalStatus = ValidationUtils.requireEnum(
                asString(body.get("approvalStatus")),
                ACCEPTANCE_APPROVAL_STATUSES,
                "Trạng thái duyệt hồ sơ"
        );
        if ("da_duoc_duyet".equals(approvalStatus) && copyList(doc.get("files")).isEmpty()) {
            throw DomainException.badRequest(
                    ErrorCode.MISSING_REQUIRED_FILE,
                    "Không thể đánh dấu Đã được duyệt khi chưa có file đính kèm."
            );
        }
        if (body.get("reviewerId") != null && !asString(body.get("reviewerId")).isBlank()) {
            doc.put("reviewerId", usersService.assertActiveUser(asString(body.get("reviewerId")), "Người duyệt hồ sơ").getId());
        }
        doc.put("approvalStatus", approvalStatus);
        if ("da_duoc_duyet".equals(approvalStatus)) {
            doc.put("reviewedAt", OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString());
        }
        if (body.containsKey("note")) {
            doc.put("note", ValidationUtils.optionalString(asString(body.get("note"))));
        }
        if ("not_started".equals(dossier.getAcceptanceStatus())) {
            dossier.setAcceptanceStatus("in_progress");
        }
        dossier.setDocuments(docs);
        AcceptanceDossierEntity saved = acceptanceRepository.save(dossier);
        if (dossier.getAssigneeId() != null && !dossier.getAssigneeId().isBlank()) {
            projectsService.ensureProjectMember(projectId, dossier.getAssigneeId());
            NotificationsService notif = notificationsServiceProvider != null ? notificationsServiceProvider.getIfAvailable() : null;
            if (notif != null && ("da_duoc_duyet".equals(approvalStatus) || "chua_duoc_duyet".equals(approvalStatus))) {
                UserEntity owner = usersService.assertActiveUser(dossier.getAssigneeId(), "Nhân sự phụ trách");
                String docName = doc.get("title") != null ? String.valueOf(doc.get("title")) : docId;
                notif.notifyStaffDocReviewed(
                        owner,
                        "da_duoc_duyet".equals(approvalStatus),
                        docName,
                        asString(doc.get("note")),
                        projectId,
                        docId
                );
            }
        }
        return saved;
    }

    // ==================== PRIVATE HELPERS ====================
    private AcceptanceDossierEntity initializeAcceptance(ProjectEntity project) {
        BidPackageEntity sourceBid = null;
        if (project.getSourceBidPackageId() != null && !project.getSourceBidPackageId().isBlank()) {
            sourceBid = bidPackageRepository.findById(project.getSourceBidPackageId()).orElse(null);
        }
        List<Map<String, Object>> inheritedContractFiles = sourceBid != null && sourceBid.getStep4() != null
                ? copyList(sourceBid.getStep4().get("files"))
                : new ArrayList<>();

        List<Map<String, Object>> inheritedBiddingFiles = new ArrayList<>();
        if (sourceBid != null) {
            if (sourceBid.getStep1() != null) {
                inheritedBiddingFiles.addAll(copyList(sourceBid.getStep1().get("files")));
            }
            if (sourceBid.getStep2() != null) {
                inheritedBiddingFiles.addAll(copyList(sourceBid.getStep2().get("files")));
            }
            if (sourceBid.getStep3() != null) {
                for (Map<String, Object> reqDoc : copyList(sourceBid.getStep3().get("requiredDocuments"))) {
                    inheritedBiddingFiles.addAll(copyList(reqDoc.get("files")));
                }
            }
        }

        List<Map<String, Object>> docs = new ArrayList<>();
        Map<String, Object> contractDoc = new LinkedHashMap<>();
        contractDoc.put("id", "accdoc-" + project.getId() + "-hd");
        contractDoc.put("docType", "HOP_DONG");
        contractDoc.put("name", "Hợp đồng dự án (bản đã ký)");
        contractDoc.put("isRequired", true);
        contractDoc.put("approvalStatus", inheritedContractFiles.isEmpty() ? "chua_nop" : "chua_duoc_duyet");
        contractDoc.put("files", inheritedContractFiles);
        contractDoc.put("reviewerId", null);
        contractDoc.put("reviewedAt", null);
        contractDoc.put("note", inheritedContractFiles.isEmpty() ? "" : "Kế thừa tự động từ Hồ sơ Hợp đồng đã ký.");
        docs.add(contractDoc);

        docs.add(buildEmptyAccDoc("accdoc-" + project.getId() + "-bbbg", "BIEN_BAN_BAN_GIAO", "Biên bản bàn giao & nghiệm thu (đủ chữ ký các bên)"));
        docs.add(buildEmptyAccDoc("accdoc-" + project.getId() + "-cocq", "BO_CHUNG_TU_CO_CQ", "Bộ chứng từ nguồn gốc (CO-CQ / GTCNXX & Hóa đơn đầu vào)"));

        if (!inheritedBiddingFiles.isEmpty()) {
            Map<String, Object> biddingArchive = new LinkedHashMap<>();
            biddingArchive.put("id", "accdoc-" + project.getId() + "-dauthau");
            biddingArchive.put("docType", "HO_SO_DAU_THAU");
            biddingArchive.put("name", "Tài liệu Đấu thầu & Dự toán kế thừa (B1–B3)");
            biddingArchive.put("isRequired", false);
            biddingArchive.put("approvalStatus", "chua_duoc_duyet");
            biddingArchive.put("files", inheritedBiddingFiles);
            biddingArchive.put("reviewerId", null);
            biddingArchive.put("reviewedAt", null);
            biddingArchive.put("note", "Tự động đồng bộ từ gói thầu đã ký.");
            docs.add(biddingArchive);
        }

        AcceptanceDossierEntity entity = new AcceptanceDossierEntity();
        entity.setId("acc-" + project.getId());
        entity.setProjectId(project.getId());
        entity.setAssigneeId(null);
        entity.setAssigneeRole("NGUOI_PHU_TRACH_DA");
        entity.setStakeholderNotes("");
        entity.setDocuments(docs);
        entity.setAcceptanceStatus(inheritedContractFiles.isEmpty() && inheritedBiddingFiles.isEmpty() ? "not_started" : "in_progress");
        entity.setCompletedAt(null);
        return acceptanceRepository.save(entity);
    }

    private Map<String, Object> buildEmptyAccDoc(String id, String docType, String name) {
        Map<String, Object> doc = new LinkedHashMap<>();
        doc.put("id", id);
        doc.put("docType", docType);
        doc.put("name", name);
        doc.put("isRequired", true);
        doc.put("approvalStatus", "chua_nop");
        doc.put("files", new ArrayList<>());
        doc.put("reviewerId", null);
        doc.put("reviewedAt", null);
        doc.put("note", "");
        return doc;
    }

    private void completeAcceptanceInternal(String projectId, AcceptanceDossierEntity dossier) {
        List<Map<String, Object>> docs = copyList(dossier.getDocuments());
        boolean unapprovedReq = docs.stream()
                .anyMatch(d -> Boolean.TRUE.equals(d.get("isRequired")) && !"da_duoc_duyet".equals(d.get("approvalStatus")));
        if (unapprovedReq) {
            throw DomainException.conflict(
                    ErrorCode.ACCEPTANCE_DOCS_NOT_APPROVED,
                    "Chưa thể hoàn tất nghiệm thu vì còn hồ sơ bắt buộc chưa được duyệt."
            );
        }

        List<ProjectAllocationEntity> allocs = allocationRepository.findByProjectId(projectId);
        List<ProcurementBatchEntity> procs = procurementRepository.findByProjectId(projectId);
        List<DeliveryBatchEntity> dels = deliveryRepository.findByProjectId(projectId);
        List<ConstructionTaskEntity> constructions = constructionRepository.findByProjectId(projectId);

        boolean unfinishedInstallAlloc = allocs.stream()
                .anyMatch(a -> Boolean.TRUE.equals(a.getRequiresInstallation())
                        && !"completed".equals(a.getFulfillmentStatus())
                        && !"accepted".equals(a.getFulfillmentStatus()));
        boolean unfinishedConstruction = constructions.stream()
                .anyMatch(c -> "dang_nhan_lam".equals(c.getConstructionStatus())
                        || ("da_xong".equals(c.getConstructionStatus()) && !Boolean.TRUE.equals(c.getHandoverConfirmed())));
        boolean hasUnresolvedFailedTicket = constructions.stream()
                .anyMatch(c -> "khong_lam_duoc".equals(c.getConstructionStatus())) && unfinishedInstallAlloc;
        boolean unfinishedInstallBatch = allocs.isEmpty() && hasUnfinishedInstallBatches(procs, dels, constructions);

        if (unfinishedInstallAlloc || unfinishedConstruction || hasUnresolvedFailedTicket || unfinishedInstallBatch) {
            throw DomainException.conflict(
                    ErrorCode.CONSTRUCTION_NOT_COMPLETED,
                    "Chưa thể đóng nghiệm thu vì còn Lô Có LĐ / phiếu Bước 4 Thi công chưa hoàn thành."
            );
        }

        boolean unfinishedNonInstallAlloc = allocs.stream()
                .anyMatch(a -> Boolean.FALSE.equals(a.getRequiresInstallation())
                        && !"completed".equals(a.getFulfillmentStatus())
                        && !"accepted".equals(a.getFulfillmentStatus()));
        boolean unfinishedNonInstallBatch = allocs.isEmpty() && hasUnfinishedNonInstallBatches(procs, dels);
        if (unfinishedNonInstallAlloc || unfinishedNonInstallBatch) {
            throw DomainException.conflict(
                    ErrorCode.STEP_PREREQUISITE_NOT_MET,
                    "Chưa thể đóng nghiệm thu vì còn Lô Không LĐ chưa giao nhận xong ở Bước 2."
            );
        }

        dossier.setAcceptanceStatus("completed");
        dossier.setCompletedAt(OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString());
        for (ProjectAllocationEntity alloc : allocs) {
            alloc.setFulfillmentStatus("accepted");
        }
        allocationRepository.saveAll(allocs);
    }

    private void syncAllocationsForProject(String projectId) {
        List<ProjectAllocationEntity> allocs = allocationRepository.findByProjectId(projectId);
        List<DeliveryBatchEntity> deliveries = deliveryRepository.findByProjectId(projectId);
        List<ConstructionTaskEntity> constructions = constructionRepository.findByProjectId(projectId);

        Map<String, Integer> deliveredMap = new HashMap<>();
        for (DeliveryBatchEntity del : deliveries) {
            if (!"delivered".equals(del.getStatus())) continue;
            for (Map<String, Object> item : del.getItems()) {
                String aId = asString(item.get("allocationId"));
                int qty = asInt(item.get("totalDeliveredQty")) != null ? asInt(item.get("totalDeliveredQty")) : 0;
                deliveredMap.merge(aId, qty, Integer::sum);
            }
        }

        Map<String, List<ConstructionTaskEntity>> conByAlloc = new HashMap<>();
        for (ConstructionTaskEntity task : constructions) {
            for (Map<String, Object> item : task.getItems()) {
                String aId = asString(item.get("allocationId"));
                conByAlloc.computeIfAbsent(aId, k -> new ArrayList<>()).add(task);
            }
        }

        for (ProjectAllocationEntity alloc : allocs) {
            if ("accepted".equals(alloc.getFulfillmentStatus())) continue;
            int delivered = deliveredMap.getOrDefault(alloc.getId(), 0);
            int received = delivered > 0 ? Math.min(alloc.getTotalQty(), delivered) : alloc.getReceivedQty();
            alloc.setReceivedQty(received);
            if (received <= 0) continue;

            if (Boolean.FALSE.equals(alloc.getRequiresInstallation())) {
                alloc.setInstalledQty(0);
                alloc.setFulfillmentStatus(received >= alloc.getTotalQty() ? "completed" : "delivered");
                continue;
            }

            List<ConstructionTaskEntity> related = conByAlloc.getOrDefault(alloc.getId(), List.of());
            int installed = 0;
            for (ConstructionTaskEntity t : related) {
                for (Map<String, Object> it : t.getItems()) {
                    if (alloc.getId().equals(asString(it.get("allocationId")))) {
                        int qty = asInt(it.get("qty")) != null ? asInt(it.get("qty")) : 0;
                        Integer rawComp = asInt(it.get("completedQty"));
                        int comp = rawComp != null
                                ? Math.min(qty, Math.max(0, rawComp))
                                : ("da_xong".equals(t.getConstructionStatus()) ? qty : 0);
                        installed += "da_xong".equals(t.getConstructionStatus()) ? Math.max(comp, qty) : comp;
                    }
                }
            }
            alloc.setInstalledQty(Math.min(installed, received));
            boolean hasActiveTask = related.stream().anyMatch(t -> "dang_nhan_lam".equals(t.getConstructionStatus()));
            if (installed >= alloc.getTotalQty() && !hasActiveTask) {
                alloc.setFulfillmentStatus("completed");
            } else if (related.stream().anyMatch(t -> "khong_lam_duoc".equals(t.getConstructionStatus())) && !hasActiveTask) {
                alloc.setFulfillmentStatus("installation_failed");
            } else if (installed >= alloc.getTotalQty()) {
                alloc.setFulfillmentStatus("completed");
            } else if (related.stream().anyMatch(t -> "dang_nhan_lam".equals(t.getConstructionStatus())) || installed > 0) {
                alloc.setFulfillmentStatus("installing");
            } else {
                alloc.setFulfillmentStatus("waiting_installation");
            }
        }
        allocationRepository.saveAll(allocs);
    }

    private String inferOriginScopeFromItems(List<Map<String, Object>> items) {
        boolean hasImported = items.stream().anyMatch(it -> "IMPORTED".equals(it.get("originType")));
        boolean hasDomestic = items.stream().anyMatch(it -> "DOMESTIC_VN".equals(it.get("originType")));
        if (hasImported && hasDomestic) return "MIXED";
        if (hasImported) return "IMPORTED";
        return "DOMESTIC_VN";
    }

    private boolean inferRequiresInstallationFromItems(List<Map<String, Object>> items, String projectId) {
        if (items == null || items.isEmpty()) {
            return true;
        }
        boolean anyExplicit = false;
        for (Map<String, Object> it : items) {
            if (it.get("requiresInstallation") instanceof Boolean b) {
                anyExplicit = true;
                if (b) return true;
            }
        }
        if (anyExplicit) {
            return false;
        }
        Set<String> itemAllocIds = new HashSet<>();
        for (Map<String, Object> it : items) {
            String aId = asString(it.get("allocationId"));
            if (aId != null) itemAllocIds.add(aId);
        }
        List<ProjectAllocationEntity> allocs = allocationRepository.findByProjectId(projectId);
        return allocs.stream()
                .filter(a -> itemAllocIds.contains(a.getId()))
                .anyMatch(a -> Boolean.TRUE.equals(a.getRequiresInstallation()));
    }

    private boolean hasUnfinishedInstallBatches(
            List<ProcurementBatchEntity> procs,
            List<DeliveryBatchEntity> dels,
            List<ConstructionTaskEntity> constructions
    ) {
        Set<String> usedDelIds = new HashSet<>();
        for (ProcurementBatchEntity p : procs) {
            List<DeliveryBatchEntity> linkedDels = dels.stream().filter(d -> p.getId().equals(d.getProcurementBatchId())).toList();
            linkedDels.forEach(d -> usedDelIds.add(d.getId()));
            if (!Boolean.TRUE.equals(p.getRequiresInstallation())) continue;
            boolean delivered = linkedDels.stream().anyMatch(d -> "delivered".equals(d.getStatus()));
            if (!delivered) return true;
            Set<String> delIds = new HashSet<>(linkedDels.stream().map(DeliveryBatchEntity::getId).toList());
            List<ConstructionTaskEntity> relatedCons = constructions.stream()
                    .filter(c -> p.getId().equals(c.getProcurementBatchId()) || (c.getDeliveryBatchId() != null && delIds.contains(c.getDeliveryBatchId())))
                    .toList();
            if (relatedCons.isEmpty() || relatedCons.stream().anyMatch(c -> !"da_xong".equals(c.getConstructionStatus()) || !Boolean.TRUE.equals(c.getHandoverConfirmed()))) {
                return true;
            }
        }
        for (DeliveryBatchEntity d : dels) {
            if (usedDelIds.contains(d.getId()) || !Boolean.TRUE.equals(d.getRequiresInstallation())) continue;
            if (!"delivered".equals(d.getStatus())) return true;
            List<ConstructionTaskEntity> relatedCons = constructions.stream()
                    .filter(c -> d.getId().equals(c.getDeliveryBatchId()))
                    .toList();
            if (relatedCons.isEmpty() || relatedCons.stream().anyMatch(c -> !"da_xong".equals(c.getConstructionStatus()) || !Boolean.TRUE.equals(c.getHandoverConfirmed()))) {
                return true;
            }
        }
        return false;
    }

    private boolean hasUnfinishedNonInstallBatches(List<ProcurementBatchEntity> procs, List<DeliveryBatchEntity> dels) {
        Set<String> usedDelIds = new HashSet<>();
        for (ProcurementBatchEntity p : procs) {
            List<DeliveryBatchEntity> linkedDels = dels.stream().filter(d -> p.getId().equals(d.getProcurementBatchId())).toList();
            linkedDels.forEach(d -> usedDelIds.add(d.getId()));
            if (!Boolean.FALSE.equals(p.getRequiresInstallation())) continue;
            if (linkedDels.stream().noneMatch(d -> "delivered".equals(d.getStatus()))) return true;
        }
        for (DeliveryBatchEntity d : dels) {
            if (usedDelIds.contains(d.getId()) || !Boolean.FALSE.equals(d.getRequiresInstallation())) continue;
            if (!"delivered".equals(d.getStatus())) return true;
        }
        return false;
    }

    private int[] validateSplitPercentages(Integer siteRaw, Integer offsiteRaw, String offsiteNote, String incidentNote, List<Map<String, Object>> legacyItems) {
        int sitePct = PERCENT_MAX;
        int offsitePct = PERCENT_MIN;
        if (siteRaw != null && offsiteRaw != null) {
            sitePct = siteRaw;
            offsitePct = offsiteRaw;
        } else if (siteRaw != null) {
            sitePct = siteRaw;
            offsitePct = PERCENT_MAX - sitePct;
        } else if (offsiteRaw != null) {
            offsitePct = offsiteRaw;
            sitePct = PERCENT_MAX - offsitePct;
        } else if (!legacyItems.isEmpty()) {
            int totalQty = legacyItems.stream().mapToInt(it -> asInt(it.get("totalDeliveredQty")) != null ? asInt(it.get("totalDeliveredQty")) : 0).sum();
            int offQty = legacyItems.stream().mapToInt(it -> asInt(it.get("offsiteStoredQty")) != null ? asInt(it.get("offsiteStoredQty")) : 0).sum();
            if (totalQty > 0 && offQty > 0) {
                offsitePct = (int) Math.round((offQty * 100.0) / totalQty);
                sitePct = PERCENT_MAX - offsitePct;
            }
        }

        if (sitePct < PERCENT_MIN || sitePct > PERCENT_MAX || offsitePct < PERCENT_MIN || offsitePct > PERCENT_MAX || sitePct + offsitePct != PERCENT_MAX) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_SPLIT_QTY,
                    "Tỷ lệ nhận tại điểm (" + sitePct + "%) + gửi kho tạm (" + offsitePct + "%) phải nằm trong 0..100 và có tổng bằng 100%."
            );
        }
        if (offsitePct > 0 && (offsiteNote == null || offsiteNote.isBlank()) && (incidentNote == null || incidentNote.isBlank())) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    "Khi có hàng gửi kho tạm (> 0%) bắt buộc nhập ghi chú kho tạm hoặc ghi chú phát sinh."
            );
        }
        return new int[]{sitePct, offsitePct};
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> copyOptionalMap(Object raw) {
        if (raw == null) return null;
        if (raw instanceof Map<?, ?> map) {
            return new LinkedHashMap<>((Map<String, Object>) map);
        }
        return null;
    }

    private List<Map<String, Object>> validateOptionalProcurementItems(Object raw, String projectId) {
        if (raw == null) {
            return new ArrayList<>();
        }
        if (!(raw instanceof List<?> list)) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách mặt hàng nhập mua phải là mảng.");
        }
        if (list.isEmpty()) {
            return new ArrayList<>();
        }
        List<ProjectAllocationEntity> allocs = allocationRepository.findByProjectId(projectId);
        Map<String, ProjectAllocationEntity> allocById = new HashMap<>();
        for (ProjectAllocationEntity a : allocs) {
            allocById.put(a.getId(), a);
        }
        Map<String, ProductEntity> prodById = new HashMap<>();
        for (ProductEntity p : productRepository.findAll()) {
            prodById.put(p.getId(), p);
        }

        List<Map<String, Object>> normalized = new ArrayList<>();
        for (Object entry : list) {
            if (!(entry instanceof Map<?, ?> map)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Hàng hóa nhập mua không hợp lệ.");
            }
            String rawAllocId = map.get("allocationId") != null ? asString(map.get("allocationId")).trim() : "";
            String rawProdId = map.get("productId") != null ? asString(map.get("productId")).trim() : "";

            ProjectAllocationEntity alloc = !rawAllocId.isEmpty() ? allocById.get(rawAllocId) : null;
            if (!rawAllocId.isEmpty() && alloc == null && rawProdId.isEmpty()) {
                throw DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy hạng mục phân bổ \"" + rawAllocId + "\".");
            }
            String resolvedProdId = !rawProdId.isEmpty() ? rawProdId : (alloc != null ? alloc.getProductId() : "");
            if (alloc == null && resolvedProdId.isEmpty()) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Mỗi dòng hàng phải gắn với Sản phẩm hoặc Hạng mục phân bổ.");
            }
            ProductEntity prod = !resolvedProdId.isEmpty() ? prodById.get(resolvedProdId) : null;
            if (!rawProdId.isEmpty() && prod == null) {
                throw DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy sản phẩm \"" + rawProdId + "\" trong danh mục.");
            }

            int qty = ValidationUtils.requirePositiveInt(asInt(map.get("qty")), "Số lượng đặt mua");
            double defaultPrice = prod != null && prod.getUnitPriceVat() != null
                    ? prod.getUnitPriceVat()
                    : (alloc != null && alloc.getUnitPriceVat() != null ? alloc.getUnitPriceVat() : 0.0);
            double unitPrice = map.get("unitPrice") != null && !asString(map.get("unitPrice")).isBlank()
                    ? ValidationUtils.requireNonNegative(asDouble(map.get("unitPrice")), "Đơn giá nhập mua")
                    : defaultPrice;
            double lineTotal = Math.round(qty * unitPrice * 100.0) / 100.0;

            String originType = map.get("originType") != null && !asString(map.get("originType")).isBlank()
                    ? productsService.validateOriginType(asString(map.get("originType")))
                    : (alloc != null ? alloc.getOriginType() : (prod != null ? prod.getOriginType() : "DOMESTIC_VN"));
            boolean reqInstall = map.get("requiresInstallation") instanceof Boolean b
                    ? b
                    : (alloc != null ? Boolean.TRUE.equals(alloc.getRequiresInstallation())
                            : (prod != null ? Boolean.TRUE.equals(prod.getDefaultRequiresInstallation()) : true));
            String itemTaxType = map.get("taxType") != null && !asString(map.get("taxType")).isBlank()
                    ? ValidationUtils.requireEnum(asString(map.get("taxType")).toUpperCase(Locale.ROOT), TAX_TYPES, "Loại thuế NCC sản phẩm")
                    : "VAT";
            List<String> itemExpectedDocs = normalizeExpectedDocTypes(map.get("expectedDocTypes"));
            boolean itemHasWarranty = Boolean.TRUE.equals(map.get("hasWarranty"));

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("allocationId", alloc != null ? alloc.getId() : null);
            row.put("productId", !resolvedProdId.isEmpty() ? resolvedProdId : null);
            row.put("sku", firstNonBlank(asString(map.get("sku")), prod != null ? prod.getSku() : ""));
            row.put("productName", firstNonBlank(asString(map.get("productName")), prod != null ? prod.getName() : ""));
            row.put("unit", firstNonBlank(asString(map.get("unit")), prod != null ? prod.getUnit() : "Chiếc"));
            row.put("qty", qty);
            row.put("unitPrice", unitPrice);
            row.put("lineTotal", lineTotal);
            row.put("originType", originType);
            row.put("requiresInstallation", reqInstall);
            row.put("taxType", itemTaxType);
            row.put("expectedDocTypes", itemExpectedDocs);
            row.put("hasWarranty", itemHasWarranty);
            row.put("note", ValidationUtils.optionalString(asString(map.get("note"))));
            normalized.add(row);
        }
        return normalized;
    }

    private double sumProcurementTotalAmount(List<Map<String, Object>> items) {
        double sum = 0.0;
        if (items == null) return sum;
        for (Map<String, Object> it : items) {
            Double lt = asDouble(it.get("lineTotal"));
            if (lt != null) {
                sum += lt;
            }
        }
        return Math.round(sum * 100.0) / 100.0;
    }

    private Map<String, String> resolveProcurementDestination(
            Map<String, Object> body,
            String projectId,
            ProcurementBatchEntity current
    ) {
        boolean hasExplicitType = body.containsKey("deliveryDestinationType")
                && body.get("deliveryDestinationType") != null
                && !asString(body.get("deliveryDestinationType")).isBlank();
        String destType = hasExplicitType
                ? ValidationUtils.requireEnum(asString(body.get("deliveryDestinationType")), DELIVERY_DESTINATION_TYPES, "Hình thức địa điểm NCC bàn giao")
                : (current != null && current.getDeliveryDestinationType() != null ? current.getDeliveryDestinationType() : "OTHER_HUB");

        String destNodeId = body.containsKey("destinationLocationNodeId")
                ? (body.get("destinationLocationNodeId") != null && !asString(body.get("destinationLocationNodeId")).isBlank()
                        ? asString(body.get("destinationLocationNodeId")).trim() : null)
                : (current != null ? current.getDestinationLocationNodeId() : null);
        String hubNote = body.containsKey("hubLocationNote")
                ? ValidationUtils.optionalString(asString(body.get("hubLocationNote")))
                : (current != null && current.getHubLocationNote() != null ? current.getHubLocationNote() : "");
        String contactName = body.containsKey("destinationContactName")
                ? ValidationUtils.optionalString(asString(body.get("destinationContactName")))
                : (current != null && current.getDestinationContactName() != null ? current.getDestinationContactName() : "");
        String contactPhone = body.containsKey("destinationContactPhone")
                ? ValidationUtils.optionalString(asString(body.get("destinationContactPhone")))
                : (current != null && current.getDestinationContactPhone() != null ? current.getDestinationContactPhone() : "");

        if ("DIRECT_TO_SITE".equals(destType) && destNodeId != null && !destNodeId.isBlank()) {
            LocationNodeEntity loc = locationsService.assertValidLeafLocation(destNodeId, projectId, "Điểm lắp đặt");
            destNodeId = loc.getId();
            if (hubNote.isBlank()) {
                hubNote = loc.getName();
            }
        } else if ("COMPANY_WAREHOUSE".equals(destType)) {
            if (destNodeId != null && !destNodeId.isBlank()) {
                destNodeId = locationsService.assertValidLeafLocation(destNodeId, projectId, "Điểm lắp đặt").getId();
            }
            if (hubNote.isBlank()) {
                hubNote = DEFAULT_COMPANY_WAREHOUSE_LABEL;
            }
        } else {
            if (destNodeId != null && !destNodeId.isBlank()) {
                LocationNodeEntity loc = locationsService.assertValidLeafLocation(destNodeId, projectId, "Điểm lắp đặt");
                destNodeId = loc.getId();
                if (hubNote.isBlank()) {
                    hubNote = loc.getName();
                }
            }
        }

        Map<String, String> out = new HashMap<>();
        out.put("deliveryDestinationType", destType);
        out.put("destinationLocationNodeId", destNodeId);
        out.put("hubLocationNote", hubNote);
        out.put("destinationContactName", contactName);
        out.put("destinationContactPhone", contactPhone);
        return out;
    }

    private List<String> normalizeExpectedDocTypes(Object raw) {
        if (!(raw instanceof List<?> list)) {
            return new ArrayList<>();
        }
        List<String> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (Object item : list) {
            if (item == null) continue;
            String code = String.valueOf(item).trim().toUpperCase(Locale.ROOT);
            if (!code.isEmpty() && PROCUREMENT_DOC_TYPES.contains(code) && seen.add(code)) {
                out.add(code);
            }
        }
        return out;
    }

    private void assertProcurementDocsComplete(List<Map<String, Object>> items, String originScope, List<Map<String, Object>> docs) {
        Set<String> required = new HashSet<>();
        required.add("HD_VAO");
        String resolvedScope = (originScope != null && ORIGIN_SCOPES.contains(originScope))
                ? originScope
                : inferOriginScopeFromItems(items);
        if ("IMPORTED".equals(resolvedScope) || "MIXED".equals(resolvedScope)) {
            required.add("CO_CQ");
        }
        if ("DOMESTIC_VN".equals(resolvedScope) || "MIXED".equals(resolvedScope)) {
            required.add("GTCNXX");
        }
        Set<String> uploaded = new HashSet<>();
        for (Map<String, Object> doc : docs) {
            if (doc.get("docType") != null) uploaded.add(String.valueOf(doc.get("docType")));
        }
        required.removeAll(uploaded);
        if (!required.isEmpty()) {
            throw DomainException.badRequest(
                    ErrorCode.MISSING_ORIGIN_CERTIFICATE,
                    "Chưa đủ chứng từ bắt buộc để chốt nhập hàng (thiếu: " + String.join(", ", required) + ")."
            );
        }
    }

    private ProjectAllocationEntity resolveOrAutoCreateAllocation(
            String projectId,
            Map<?, ?> map,
            List<ProjectAllocationEntity> allocs,
            int fallbackQty
    ) {
        String rawAllocId = map.get("allocationId") != null ? asString(map.get("allocationId")).trim() : "";
        if (!rawAllocId.isEmpty()) {
            return allocs.stream()
                    .filter(a -> a.getId().equals(rawAllocId))
                    .findFirst()
                    .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy hạng mục phân bổ \"" + rawAllocId + "\"."));
        }
        String rawProdId = map.get("productId") != null ? asString(map.get("productId")).trim() : "";
        if (rawProdId.isEmpty()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Hạng mục phân bổ không được để trống.");
        }
        return allocs.stream()
                .filter(a -> rawProdId.equals(a.getProductId()))
                .findFirst()
                .orElseGet(() -> {
                    ProductEntity prod = productRepository.findById(rawProdId)
                            .orElseThrow(() -> DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy sản phẩm \"" + rawProdId + "\" trong danh mục."));
                    ProjectAllocationEntity created = new ProjectAllocationEntity();
                    created.setId("alloc-" + UUID.randomUUID().toString().substring(0, 8));
                    created.setProjectId(projectId);
                    created.setProductId(prod.getId());
                    created.setTotalQty(Math.max(1, fallbackQty));
                    created.setUnitPriceVat(prod.getUnitPriceVat() != null ? prod.getUnitPriceVat() : 0.0);
                    created.setOriginType(prod.getOriginType() != null ? prod.getOriginType() : "DOMESTIC_VN");
                    created.setRequiresInstallation(prod.getDefaultRequiresInstallation() != null ? prod.getDefaultRequiresInstallation() : true);
                    created.setFulfillmentStatus("pending_purchase");
                    ProjectAllocationEntity saved = allocationRepository.save(created);
                    allocs.add(saved);
                    return saved;
                });
    }

    private List<Map<String, Object>> validateOptionalDeliveryItems(Object raw, String projectId, String incidentNote) {
        if (raw == null) {
            return new ArrayList<>();
        }
        if (!(raw instanceof List<?> list)) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách mặt hàng giao nhận phải là mảng.");
        }
        if (list.isEmpty()) {
            return new ArrayList<>();
        }
        List<ProjectAllocationEntity> allocs = new ArrayList<>(allocationRepository.findByProjectId(projectId));
        List<Map<String, Object>> normalized = new ArrayList<>();
        for (Object entry : list) {
            if (!(entry instanceof Map<?, ?> map)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Hàng hóa giao nhận không hợp lệ.");
            }
            int totalQty = ValidationUtils.requirePositiveInt(asInt(map.get("totalDeliveredQty")), "Tổng số lượng giao");
            ProjectAllocationEntity alloc = resolveOrAutoCreateAllocation(projectId, map, allocs, totalQty);
            String allocId = alloc.getId();
            boolean hasSplit = map.containsKey("siteReceivedQty") || map.containsKey("offsiteStoredQty");
            int siteQty = hasSplit
                    ? ValidationUtils.requireNonNegativeInt(asInt(map.get("siteReceivedQty") != null ? map.get("siteReceivedQty") : 0), "SL nhận tại điểm")
                    : totalQty;
            int offsiteQty = hasSplit
                    ? ValidationUtils.requireNonNegativeInt(asInt(map.get("offsiteStoredQty") != null ? map.get("offsiteStoredQty") : 0), "SL gửi kho tạm")
                    : 0;
            if (siteQty + offsiteQty != totalQty) {
                throw DomainException.badRequest(
                        ErrorCode.INVALID_SPLIT_QTY,
                        "Số lượng tại điểm (" + siteQty + ") + gửi kho tạm (" + offsiteQty + ") phải bằng tổng giao (" + totalQty + ")."
                );
            }
            String offsiteNote = ValidationUtils.optionalString(asString(map.get("offsiteWarehouseNote")));
            String tempTransferStatus = ValidationUtils.optionalString(asString(map.get("tempTransferStatus")));
            if (offsiteQty == 0) {
                tempTransferStatus = "NONE";
            } else if (!"IN_TEMP_WAREHOUSE".equals(tempTransferStatus) && !"TRANSFERRED_TO_SITE".equals(tempTransferStatus)) {
                tempTransferStatus = "IN_TEMP_WAREHOUSE";
            }
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("allocationId", allocId);
            if (map.get("productId") != null) {
                row.put("productId", asString(map.get("productId")));
            }
            if (map.get("productName") != null) {
                row.put("productName", asString(map.get("productName")));
            }
            row.put("totalDeliveredQty", totalQty);
            row.put("siteReceivedQty", siteQty);
            row.put("offsiteStoredQty", offsiteQty);
            row.put("offsiteWarehouseNote", offsiteNote);
            row.put("tempTransferStatus", tempTransferStatus);
            normalized.add(row);
        }
        return normalized;
    }

    private int[] computeSplitPercentsFromItemsOrBody(
            List<Map<String, Object>> items,
            Integer siteRaw,
            Integer offsiteRaw,
            String offsiteNote,
            String incidentNote
    ) {
        if (items != null && !items.isEmpty() && siteRaw == null && offsiteRaw == null) {
            int total = 0;
            int atSite = 0;
            for (Map<String, Object> row : items) {
                int q = asInt(row.get("totalDeliveredQty")) != null ? asInt(row.get("totalDeliveredQty")) : 0;
                int s = asInt(row.get("siteReceivedQty")) != null ? asInt(row.get("siteReceivedQty")) : q;
                int off = asInt(row.get("offsiteStoredQty")) != null ? asInt(row.get("offsiteStoredQty")) : 0;
                String st = asString(row.get("tempTransferStatus"));
                total += q;
                atSite += "TRANSFERRED_TO_SITE".equals(st) ? (s + off) : s;
            }
            if (total > 0) {
                int sitePct = Math.round((atSite * 100f) / total);
                return new int[]{sitePct, Math.max(0, 100 - sitePct)};
            }
        }
        return validateSplitPercentages(siteRaw, offsiteRaw, offsiteNote, incidentNote, items);
    }

    private List<Map<String, Object>> validateOptionalConstructionItems(Object raw, String projectId) {
        return validateOptionalConstructionItems(raw, projectId, null);
    }

    private List<Map<String, Object>> validateOptionalConstructionItems(Object raw, String projectId, String editingTaskId) {
        if (raw == null) {
            return new ArrayList<>();
        }
        if (!(raw instanceof List<?> list)) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách hạng mục thi công phải là mảng.");
        }
        if (list.isEmpty()) {
            return new ArrayList<>();
        }
        List<ProjectAllocationEntity> allocs = new ArrayList<>(allocationRepository.findByProjectId(projectId));
        List<ConstructionTaskEntity> existingTasks = constructionRepository.findByProjectId(projectId);
        List<DeliveryBatchEntity> deliveries = deliveryRepository.findByProjectId(projectId);

        Map<String, Integer> assignedByAlloc = new HashMap<>();
        for (ConstructionTaskEntity task : existingTasks) {
            if (editingTaskId != null && editingTaskId.equals(task.getId())) continue;
            String st = task.getConstructionStatus();
            for (Map<String, Object> it : task.getItems()) {
                String aId = asString(it.get("allocationId"));
                if (aId == null || aId.isBlank()) continue;
                int q = asInt(it.get("qty")) != null ? asInt(it.get("qty")) : 0;
                Integer rawComp = asInt(it.get("completedQty"));
                int comp = rawComp != null ? Math.min(q, Math.max(0, rawComp)) : ("da_xong".equals(st) ? q : 0);
                int effectiveAssigned = "khong_lam_duoc".equals(st) ? comp : q;
                assignedByAlloc.merge(aId, effectiveAssigned, Integer::sum);
            }
        }

        Map<String, Integer> deliveredByAlloc = new HashMap<>();
        for (DeliveryBatchEntity del : deliveries) {
            if (Boolean.FALSE.equals(del.getRequiresInstallation())) continue;
            for (Map<String, Object> it : del.getItems()) {
                String aId = asString(it.get("allocationId"));
                if (aId == null || aId.isBlank()) continue;
                int q = asInt(it.get("totalDeliveredQty")) != null ? asInt(it.get("totalDeliveredQty")) : 0;
                deliveredByAlloc.merge(aId, q, Integer::sum);
            }
        }

        List<Map<String, Object>> normalized = new ArrayList<>();
        for (Object entry : list) {
            if (!(entry instanceof Map<?, ?> map)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Hạng mục thi công không hợp lệ.");
            }
            int qty = ValidationUtils.requirePositiveInt(asInt(map.get("qty")), "Số lượng thi công");
            int completedQty = map.get("completedQty") != null
                    ? ValidationUtils.requireNonNegativeInt(asInt(map.get("completedQty")), "SL đã lắp xong")
                    : 0;
            if (completedQty > qty) {
                throw DomainException.badRequest(
                        ErrorCode.INVALID_INPUT,
                        "SL đã lắp xong (" + completedQty + ") không được vượt quá SL giao (" + qty + ")."
                );
            }
            ProjectAllocationEntity alloc = resolveOrAutoCreateAllocation(projectId, map, allocs, qty);
            String allocId = alloc.getId();
            if (Boolean.FALSE.equals(alloc.getRequiresInstallation())) {
                throw DomainException.conflict(
                        ErrorCode.INSTALLATION_NOT_REQUIRED,
                        "Hạng mục \"" + allocId + "\" thuộc nhóm Không lắp đặt (Không LĐ), không được lập phiếu Bước 4 Thi công."
                );
            }
            int alreadyAssigned = assignedByAlloc.getOrDefault(allocId, 0);
            int maxCeiling = Math.max(alloc.getTotalQty() != null ? alloc.getTotalQty() : 0, deliveredByAlloc.getOrDefault(allocId, 0));
            if (maxCeiling > 0 && alreadyAssigned + qty > maxCeiling) {
                int remaining = Math.max(0, maxCeiling - alreadyAssigned);
                throw DomainException.badRequest(
                        ErrorCode.INVALID_INPUT,
                        "SL giao (" + qty + ") vượt quá SL chưa giao còn lại (" + remaining + ") của hạng mục \"" + allocId + "\"."
                );
            }
            assignedByAlloc.merge(allocId, qty, Integer::sum);

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("allocationId", allocId);
            String productId = firstNonBlank(asString(map.get("productId")), alloc.getProductId());
            if (productId != null && !productId.isBlank()) {
                row.put("productId", productId);
            }
            String productName = asString(map.get("productName"));
            if (productName != null && !productName.isBlank()) {
                row.put("productName", productName.trim());
            }
            row.put("qty", qty);
            row.put("completedQty", completedQty);
            normalized.add(row);
        }
        return normalized;
    }

    private List<Map<String, Object>> validateExternalWorkers(boolean usesExternal, Object raw) {
        if (!usesExternal) {
            return new ArrayList<>();
        }
        if (!(raw instanceof List<?> list) || list.isEmpty()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Khi dùng NCTM bắt buộc nhập ít nhất 1 thợ với Họ tên và SĐT.");
        }
        List<Map<String, Object>> workers = new ArrayList<>();
        for (Object entry : list) {
            if (!(entry instanceof Map<?, ?> map)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Thông tin thợ NCTM không hợp lệ.");
            }
            workers.add(Map.of(
                    "fullName", ValidationUtils.requireNonEmpty(asString(map.get("fullName")), "Họ tên thợ NCTM"),
                    "phone", ValidationUtils.requireNonEmpty(asString(map.get("phone")), "SĐT thợ NCTM")
            ));
        }
        return workers;
    }

    private String validateConstructionStatus(String status) {
        String normalized = ValidationUtils.requireNonEmpty(status, "Trạng thái thi công");
        if (!CONSTRUCTION_STATUSES.contains(normalized)) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_CONSTRUCTION_STATUS,
                    "Trạng thái thi công \"" + normalized + "\" không hợp lệ (chỉ chấp nhận dang_nhan_lam, da_xong, khong_lam_duoc)."
            );
        }
        return normalized;
    }

    private void assertConstructionStatusRules(
            String status,
            boolean usesExternal,
            List<Map<String, Object>> commitments,
            String completedAt,
            boolean handoverConfirmed,
            String issueReason
    ) {
        if ("khong_lam_duoc".equals(status) && (issueReason == null || issueReason.isBlank())) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Chọn Không làm được bắt buộc nhập lý do vướng mắc (issueReason).");
        }
        if (!"da_xong".equals(status)) {
            return;
        }
        if (completedAt == null || completedAt.isBlank() || !handoverConfirmed) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Chốt Đã xong bắt buộc có ngày hoàn thành (completedAt) và xác nhận bàn giao (handoverConfirmed).");
        }
    }

    private List<Map<String, Object>> validateCostItems(Object raw, String label) {
        if (raw == null) {
            return new ArrayList<>();
        }
        if (!(raw instanceof List<?> list)) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách " + label + " phải là mảng.");
        }
        List<Map<String, Object>> normalized = new ArrayList<>();
        int idx = 1;
        for (Object entry : list) {
            if (!(entry instanceof Map<?, ?> map)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Khoản " + label + " không hợp lệ.");
            }
            String name = ValidationUtils.requireNonEmpty(asString(map.get("name")), "Tên khoản " + label);
            double amount = ValidationUtils.requireNonNegative(asDouble(map.get("amount")), "Số tiền " + label);
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", map.get("id") != null && !asString(map.get("id")).isBlank()
                    ? asString(map.get("id")).trim()
                    : "cost-" + UUID.randomUUID().toString().substring(0, 6) + "-" + idx++);
            row.put("name", name);
            row.put("amount", amount);
            row.put("note", ValidationUtils.optionalString(asString(map.get("note"))));
            normalized.add(row);
        }
        return normalized;
    }

    private double sumCosts(List<Map<String, Object>> costs) {
        double sum = 0.0;
        if (costs == null) return 0.0;
        for (Map<String, Object> c : costs) {
            Double amt = asDouble(c.get("amount"));
            if (amt != null) sum += amt;
        }
        return sum;
    }

    private Map<String, Object> buildAttachment(Map<String, Object> input, List<Map<String, Object>> existing) {
        if (input == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu tài liệu đính kèm không hợp lệ.");
        }
        boolean isHardCopy = "HARD_COPY".equalsIgnoreCase(asString(input.get("fileType")))
                || "hardcopy://physical".equalsIgnoreCase(asString(input.get("storageRef")));
        String fileName = ValidationUtils.requireNonEmpty(asString(input.get("fileName")), "Tên file");
        Long sizeBytes = isHardCopy ? 0L : asLong(input.get("sizeBytes"));
        String ext = isHardCopy
                ? ""
                : ValidationUtils.validateAttachmentExtensionAndSize(fileName, sizeBytes, FULFILLMENT_EXT, "FULFILLMENT");

        String uploadedBy = null;
        if (input.get("uploadedBy") != null && !asString(input.get("uploadedBy")).isBlank()) {
            uploadedBy = usersService.assertActiveUser(asString(input.get("uploadedBy")), "Người tải file").getId();
        } else if (authService.getCurrentActor() != null) {
            uploadedBy = authService.getCurrentActor().getId();
        }
        int maxVersion = existing.stream()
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
        file.put("uploadedAt", OffsetDateTime.now(ValidationUtils.VN_ZONE_OFFSET).toString());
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

    private String firstNonBlank(String a, String b) {
        if (a != null && !a.isBlank()) return a.trim();
        return b != null ? b.trim() : "";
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

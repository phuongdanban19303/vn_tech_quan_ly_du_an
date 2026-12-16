package com.yb04.backend.module.allocations;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.ProductEntity;
import com.yb04.backend.entity.ProjectAllocationEntity;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.module.locations.LocationsService;
import com.yb04.backend.module.products.ProductsService;
import com.yb04.backend.module.projects.ProjectsService;
import com.yb04.backend.repository.ProductRepository;
import com.yb04.backend.repository.ProjectAllocationRepository;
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
public class AllocationsService {
    public static final Set<String> VALID_FULFILLMENT_STATUSES = Set.of(
            "pending_purchase",
            "purchased",
            "delivered",
            "waiting_installation",
            "installing",
            "installation_failed",
            "completed",
            "accepted"
    );

    private final ProjectAllocationRepository allocationRepository;
    private final ProjectsService projectsService;
    private final ProductRepository productRepository;
    private final ProductsService productsService;
    private final LocationsService locationsService;

    public AllocationsService(
            ProjectAllocationRepository allocationRepository,
            ProjectsService projectsService,
            ProductRepository productRepository,
            ProductsService productsService,
            LocationsService locationsService
    ) {
        this.allocationRepository = allocationRepository;
        this.projectsService = projectsService;
        this.productRepository = productRepository;
        this.productsService = productsService;
        this.locationsService = locationsService;
    }

    public List<ProjectAllocationEntity> findByProject(String projectId) {
        projectsService.getOrThrow(projectId);
        return allocationRepository.findByProjectId(projectId);
    }

    @Transactional
    public ProjectAllocationEntity create(String projectId, Map<String, Object> body) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu phân bổ thiết bị không hợp lệ.");
        }
        String productId = ValidationUtils.requireNonEmpty(asString(body.get("productId")), "Sản phẩm");
        ProductEntity product = productRepository.findById(productId)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy sản phẩm \"" + productId + "\"."
                ));
        if (Boolean.FALSE.equals(product.getActive())) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Sản phẩm \"" + product.getName() + "\" đã ngừng sử dụng.");
        }

        int totalQty = ValidationUtils.requirePositiveInt(asInt(body.get("totalQty")), "Tổng khối lượng gói thầu");
        double unitPriceVat = body.get("unitPriceVat") != null
                ? ValidationUtils.requireNonNegative(asDouble(body.get("unitPriceVat")), "Đơn giá có VAT")
                : product.getUnitPriceVat();

        List<Map<String, Object>> contractorSplits = validateContractorSplits(body.get("contractorSplits"), totalQty, project.getContractorIds());
        List<Map<String, Object>> siteAllocations = validateSiteAllocations(body.get("siteAllocations"), totalQty, project.getId());

        int receivedQty = body.get("receivedQty") != null
                ? ValidationUtils.requireNonNegativeInt(asInt(body.get("receivedQty")), "Số lượng đã nhận")
                : 0;
        int installedQty = body.get("installedQty") != null
                ? ValidationUtils.requireNonNegativeInt(asInt(body.get("installedQty")), "Số lượng đã lắp đặt")
                : 0;
        assertBounds(receivedQty, installedQty, totalQty);

        String originType = body.get("originType") != null && !asString(body.get("originType")).isBlank()
                ? productsService.validateOriginType(asString(body.get("originType")))
                : product.getOriginType();
        boolean requiresInstallation = body.get("requiresInstallation") != null
                ? Boolean.TRUE.equals(body.get("requiresInstallation"))
                : !Boolean.FALSE.equals(product.getDefaultRequiresInstallation());
        String fulfillmentStatus = body.get("fulfillmentStatus") != null && !asString(body.get("fulfillmentStatus")).isBlank()
                ? ValidationUtils.requireEnum(asString(body.get("fulfillmentStatus")), VALID_FULFILLMENT_STATUSES, "Trạng thái cấp hàng")
                : "pending_purchase";

        ProjectAllocationEntity entity = new ProjectAllocationEntity();
        entity.setId(body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "alloc-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setProjectId(project.getId());
        entity.setProductId(productId);
        entity.setTotalQty(totalQty);
        entity.setUnitPriceVat(unitPriceVat);
        entity.setOriginType(originType);
        entity.setRequiresInstallation(requiresInstallation);
        entity.setFulfillmentStatus(fulfillmentStatus);
        entity.setContractorSplits(contractorSplits);
        entity.setSiteAllocations(siteAllocations);
        entity.setReceivedQty(receivedQty);
        entity.setInspected(Boolean.TRUE.equals(body.get("inspected")));
        entity.setInstalledQty(installedQty);
        entity.setNote(ValidationUtils.optionalString(asString(body.get("note"))));
        return allocationRepository.save(entity);
    }

    @Transactional
    public ProjectAllocationEntity update(String projectId, String allocationId, Map<String, Object> body) {
        ProjectEntity project = projectsService.getOrThrow(projectId);
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu cập nhật phân bổ không hợp lệ.");
        }
        ProjectAllocationEntity current = allocationRepository.findById(allocationId)
                .filter(a -> a.getProjectId().equals(projectId))
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy phân bổ \"" + allocationId + "\"."
                ));

        int totalQty = body.containsKey("totalQty")
                ? ValidationUtils.requirePositiveInt(asInt(body.get("totalQty")), "Tổng khối lượng gói thầu")
                : current.getTotalQty();
        if (body.containsKey("contractorSplits")) {
            current.setContractorSplits(validateContractorSplits(body.get("contractorSplits"), totalQty, project.getContractorIds()));
        }
        if (body.containsKey("siteAllocations")) {
            current.setSiteAllocations(validateSiteAllocations(body.get("siteAllocations"), totalQty, projectId));
        }
        int receivedQty = body.containsKey("receivedQty")
                ? ValidationUtils.requireNonNegativeInt(asInt(body.get("receivedQty")), "Số lượng đã nhận")
                : current.getReceivedQty();
        int installedQty = body.containsKey("installedQty")
                ? ValidationUtils.requireNonNegativeInt(asInt(body.get("installedQty")), "Số lượng đã lắp đặt")
                : current.getInstalledQty();
        assertBounds(receivedQty, installedQty, totalQty);

        current.setTotalQty(totalQty);
        current.setReceivedQty(receivedQty);
        current.setInstalledQty(installedQty);
        if (body.containsKey("originType")) {
            current.setOriginType(productsService.validateOriginType(asString(body.get("originType"))));
        }
        if (body.containsKey("requiresInstallation") && body.get("requiresInstallation") != null) {
            current.setRequiresInstallation(Boolean.TRUE.equals(body.get("requiresInstallation")));
        }
        if (body.containsKey("fulfillmentStatus")) {
            current.setFulfillmentStatus(ValidationUtils.requireEnum(
                    asString(body.get("fulfillmentStatus")),
                    VALID_FULFILLMENT_STATUSES,
                    "Trạng thái cấp hàng"
            ));
        }
        if (body.containsKey("inspected") && body.get("inspected") != null) {
            current.setInspected(Boolean.TRUE.equals(body.get("inspected")));
        }
        if (body.containsKey("note")) {
            current.setNote(ValidationUtils.optionalString(asString(body.get("note"))));
        }
        return allocationRepository.save(current);
    }

    @Transactional
    public Map<String, Object> importBom(String projectId, Map<String, Object> body) {
        projectsService.getOrThrow(projectId);
        if (body == null || !(body.get("rows") instanceof List<?> rawRows) || rawRows.isEmpty()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách mặt hàng import (rows) không được trống.");
        }
        String mode = body.get("mode") != null && !asString(body.get("mode")).isBlank()
                ? asString(body.get("mode")).trim().toLowerCase(Locale.ROOT)
                : "append";
        if (!"append".equals(mode) && !"replace".equals(mode)) {
            throw DomainException.badRequest(ErrorCode.INVALID_ENUM_VALUE, "Chế độ import \"" + mode + "\" không hợp lệ (append | replace).");
        }

        List<ProjectAllocationEntity> existingAllocs = allocationRepository.findByProjectId(projectId);
        if ("replace".equals(mode) && !existingAllocs.isEmpty()) {
            allocationRepository.deleteAll(existingAllocs);
            existingAllocs = new ArrayList<>();
        }
        Map<String, ProjectAllocationEntity> allocByProduct = existingAllocs.stream()
                .collect(Collectors.toMap(ProjectAllocationEntity::getProductId, a -> a, (a, b) -> a));

        int importedCount = 0;
        int updatedCount = 0;
        int index = 0;

        for (Object entry : rawRows) {
            index++;
            if (!(entry instanceof Map<?, ?> row)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dòng bảng kê số " + index + " không hợp lệ.");
            }
            String name = ValidationUtils.requireNonEmpty(asString(row.get("name")), "Tên hàng hóa dòng " + index);
            int qty = ValidationUtils.requirePositiveInt(asInt(row.get("qty")), "Số lượng dòng " + index);
            String rawSku = asString(row.get("sku"));
            String sku = (rawSku != null && !rawSku.isBlank())
                    ? rawSku.trim().toUpperCase(Locale.ROOT)
                    : "IMP-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase(Locale.ROOT);
            String unit = (row.get("unit") != null && !asString(row.get("unit")).isBlank())
                    ? asString(row.get("unit")).trim()
                    : "Chiếc";
            String category = (row.get("category") != null && !asString(row.get("category")).isBlank())
                    ? asString(row.get("category")).trim().toUpperCase(Locale.ROOT)
                    : "KHAC";
            String originType = "IMPORTED".equalsIgnoreCase(asString(row.get("originType"))) ? "IMPORTED" : "DOMESTIC_VN";
            boolean requiresInstall = row.get("requiresInstallation") == null || Boolean.TRUE.equals(row.get("requiresInstallation"));
            String note = ValidationUtils.optionalString(asString(row.get("note")));

            ProductEntity product = productRepository.findBySkuIgnoreCase(sku).orElse(null);
            if (product == null) {
                product = new ProductEntity();
                product.setId("prod-imp-" + UUID.randomUUID().toString().substring(0, 8));
                product.setSku(sku);
                product.setName(name);
                product.setCategory(category);
                product.setUnit(unit);
                product.setUnitPriceVat(0.0);
                product.setOriginType(originType);
                product.setDefaultRequiresInstallation(requiresInstall);
                product.setNote(note);
                product.setActive(true);
                product = productRepository.save(product);
            }

            List<Map<String, Object>> siteAllocs = new ArrayList<>();
            String locId = asString(row.get("locationNodeId"));
            if (locId != null && !locId.isBlank()) {
                String validLocId = locationsService.assertValidLeafLocation(locId.trim(), projectId, "Điểm triển khai").getId();
                siteAllocs.add(Map.of("locationNodeId", validLocId, "qty", qty, "note", ""));
            }

            ProjectAllocationEntity existing = allocByProduct.get(product.getId());
            if (existing != null) {
                existing.setTotalQty(qty);
                existing.setOriginType(originType);
                existing.setRequiresInstallation(requiresInstall);
                if (!siteAllocs.isEmpty()) {
                    existing.setSiteAllocations(siteAllocs);
                }
                allocationRepository.save(existing);
                updatedCount++;
            } else {
                ProjectAllocationEntity created = new ProjectAllocationEntity();
                created.setId("alloc-imp-" + UUID.randomUUID().toString().substring(0, 8));
                created.setProjectId(projectId);
                created.setProductId(product.getId());
                created.setTotalQty(qty);
                created.setUnitPriceVat(0.0);
                created.setOriginType(originType);
                created.setRequiresInstallation(requiresInstall);
                created.setFulfillmentStatus("pending_purchase");
                created.setSiteAllocations(siteAllocs);
                created.setNote(note);
                created = allocationRepository.save(created);
                allocByProduct.put(product.getId(), created);
                importedCount++;
            }
        }

        List<ProjectAllocationEntity> finalList = allocationRepository.findByProjectId(projectId);
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("importedCount", importedCount);
        summary.put("updatedCount", updatedCount);
        summary.put("totalCount", finalList.size());
        summary.put("items", finalList);
        return summary;
    }

    private List<Map<String, Object>> validateContractorSplits(Object raw, int totalQty, List<String> contractorIds) {
        if (raw == null) {
            return new ArrayList<>();
        }
        if (!(raw instanceof List<?> list)) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Phân chia khối lượng liên danh phải là mảng.");
        }
        int sum = 0;
        List<Map<String, Object>> normalized = new ArrayList<>();
        for (Object item : list) {
            if (!(item instanceof Map<?, ?> map)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Phân chia nhà thầu không hợp lệ.");
            }
            String cId = ValidationUtils.requireNonEmpty(asString(map.get("contractorId")), "Nhà thầu");
            if (contractorIds != null && !contractorIds.isEmpty() && !contractorIds.contains(cId)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Nhà thầu \"" + cId + "\" chưa được gán vào dự án.");
            }
            int qty = ValidationUtils.requireNonNegativeInt(asInt(map.get("qty")), "Số lượng chia nhà thầu");
            sum += qty;
            normalized.add(Map.of("contractorId", cId, "qty", qty));
        }
        if (sum > totalQty) {
            throw DomainException.badRequest(
                    ErrorCode.ALLOCATION_EXCEEDED,
                    "Tổng khối lượng chia liên danh (" + sum + ") vượt quá tổng khối lượng (" + totalQty + ")."
            );
        }
        return normalized;
    }

    private List<Map<String, Object>> validateSiteAllocations(Object raw, int totalQty, String projectId) {
        if (raw == null) {
            return new ArrayList<>();
        }
        if (!(raw instanceof List<?> list)) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Phân bổ điểm triển khai phải là mảng.");
        }
        int sum = 0;
        List<Map<String, Object>> normalized = new ArrayList<>();
        for (Object item : list) {
            if (!(item instanceof Map<?, ?> map)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Phân bổ cơ sở không hợp lệ.");
            }
            String locId = locationsService.assertValidLeafLocation(asString(map.get("locationNodeId")), projectId, "Điểm triển khai").getId();
            int qty = ValidationUtils.requirePositiveInt(asInt(map.get("qty")), "Số lượng phân bổ tại điểm");
            sum += qty;
            normalized.add(Map.of(
                    "locationNodeId", locId,
                    "qty", qty,
                    "note", ValidationUtils.optionalString(asString(map.get("note")))
            ));
        }
        if (sum > totalQty) {
            throw DomainException.badRequest(
                    ErrorCode.ALLOCATION_EXCEEDED,
                    "Tổng phân bổ xuống các cơ sở (" + sum + ") vượt quá tổng khối lượng (" + totalQty + ")."
            );
        }
        return normalized;
    }

    private void assertBounds(int receivedQty, int installedQty, int totalQty) {
        if (receivedQty > totalQty) {
            throw DomainException.badRequest(ErrorCode.ALLOCATION_EXCEEDED, "Số lượng đã nhận không được vượt quá tổng khối lượng.");
        }
        if (installedQty > receivedQty) {
            throw DomainException.badRequest(ErrorCode.ALLOCATION_EXCEEDED, "Số lượng đã lắp đặt không được vượt quá số lượng đã nhận.");
        }
    }

    private String asString(Object val) {
        return val == null ? null : String.valueOf(val);
    }

    private Integer asInt(Object val) {
        if (val == null) return null;
        if (val instanceof Number num) return num.intValue();
        try {
            return Integer.parseInt(String.valueOf(val));
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private Double asDouble(Object val) {
        if (val == null) return null;
        if (val instanceof Number num) return num.doubleValue();
        try {
            return Double.parseDouble(String.valueOf(val));
        } catch (NumberFormatException ex) {
            return null;
        }
    }
}

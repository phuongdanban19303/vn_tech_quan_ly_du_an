package com.yb04.backend.module.products;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.ProductEntity;
import com.yb04.backend.module.partners.PartnersService;
import com.yb04.backend.repository.ProductRepository;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProductsService {
    public static final Set<String> VALID_CATEGORIES = Set.of(
            "TV", "AT", "G-B", "ĐL", "BEP", "SAT", "MT", "YTE",
            "DIEN_TU_CNTT", "NOI_THAT", "DIEN_LANH", "BEP_INOX", "HOC_CU", "KHAC"
    );
    public static final Set<String> VALID_ORIGIN_TYPES = Set.of("IMPORTED", "DOMESTIC_VN");

    private final ProductRepository productRepository;
    private final PartnersService partnersService;

    public ProductsService(ProductRepository productRepository, PartnersService partnersService) {
        this.productRepository = productRepository;
        this.partnersService = partnersService;
    }

    public List<ProductEntity> findAll(String category) {
        return findAll(category, null);
    }

    public List<ProductEntity> findAll(String category, String projectId) {
        List<ProductEntity> list = (category == null || category.isBlank())
                ? productRepository.findAll()
                : productRepository.findByCategory(category.trim().toUpperCase(Locale.ROOT));
        if (projectId == null || projectId.isBlank()) {
            return list;
        }
        String cleanProjectId = projectId.trim();
        return list.stream()
                .filter(p -> cleanProjectId.equals(p.getProjectId()))
                .toList();
    }

    public String validateOriginType(String raw) {
        String normalized = ValidationUtils.requireNonEmpty(raw, "Nguồn gốc hàng hóa").toUpperCase(Locale.ROOT);
        return ValidationUtils.requireEnum(normalized, VALID_ORIGIN_TYPES, "Nguồn gốc hàng hóa");
    }

    @Transactional
    public ProductEntity create(Map<String, Object> body) {
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu sản phẩm không hợp lệ.");
        }
        String sku = ValidationUtils.requireNonEmpty(asString(body.get("sku")), "Ký mã hiệu (SKU)").toUpperCase(Locale.ROOT);
        String name = ValidationUtils.requireNonEmpty(asString(body.get("name")), "Tên hàng hóa");
        String category = ValidationUtils.requireNonEmpty(asString(body.get("category")), "Nhóm hàng").toUpperCase(Locale.ROOT);
        if (!VALID_CATEGORIES.contains(category)) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Nhóm hàng \"" + category + "\" không hợp lệ.");
        }
        String unit = ValidationUtils.requireNonEmpty(asString(body.get("unit")), "Đơn vị tính");
        double unitPriceVat = ValidationUtils.requireNonNegative(asDouble(body.get("unitPriceVat")), "Đơn giá có VAT");

        String projectId = asString(body.get("projectId"));
        String normalizedProjectId = (projectId != null && !projectId.isBlank()) ? projectId.trim() : null;
        boolean dupExists = productRepository.findAll().stream()
                .anyMatch(p -> java.util.Objects.equals(normalizedProjectId, p.getProjectId())
                        && p.getSku() != null
                        && p.getSku().equalsIgnoreCase(sku));
        if (dupExists) {
            throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Ký mã hiệu \"" + sku + "\" đã tồn tại trong dự án này.");
        }

        String manufacturerId = null;
        String rawManu = asString(body.get("manufacturerId"));
        if (rawManu != null && !rawManu.isBlank()) {
            manufacturerId = partnersService.assertValidPartnerReference(rawManu, "SUPPLIER", "Hãng sản xuất / NCC").getId();
        }

        String originType = body.get("originType") != null && !asString(body.get("originType")).isBlank()
                ? validateOriginType(asString(body.get("originType")))
                : "DOMESTIC_VN";
        boolean defaultRequiresInstall = body.get("defaultRequiresInstallation") == null
                ? true
                : Boolean.TRUE.equals(body.get("defaultRequiresInstallation"));

        ProductEntity entity = new ProductEntity();
        entity.setId(body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "prd-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setSku(sku);
        entity.setProjectId(normalizedProjectId);
        entity.setName(name);
        entity.setCategory(category);
        entity.setBrand(ValidationUtils.optionalString(asString(body.get("brand"))));
        entity.setManufacturerId(manufacturerId);
        entity.setOrigin(ValidationUtils.optionalString(asString(body.get("origin"))));
        entity.setOriginType(originType);
        entity.setDefaultRequiresInstallation(defaultRequiresInstall);
        entity.setUnit(unit);
        entity.setUnitPriceVat(unitPriceVat);
        entity.setNote(ValidationUtils.optionalString(asString(body.get("note"))));
        entity.setActive(body.get("active") == null ? true : Boolean.TRUE.equals(body.get("active")));
        return productRepository.save(entity);
    }

    @Transactional
    public List<ProductEntity> bulkUpsert(List<Map<String, Object>> rows) {
        if (rows == null || rows.isEmpty()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách sản phẩm import không được rỗng.");
        }
        Map<String, ProductEntity> existingByKey = new HashMap<>();
        for (ProductEntity existing : productRepository.findAll()) {
            if (existing.getSku() != null) {
                String pKey = (existing.getProjectId() == null ? "" : existing.getProjectId().trim())
                        + "::" + existing.getSku().trim().toUpperCase(Locale.ROOT);
                existingByKey.put(pKey, existing);
            }
        }
        List<ProductEntity> results = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            if (row == null) continue;
            String sku = ValidationUtils.requireNonEmpty(asString(row.get("sku")), "Ký mã hiệu (SKU)").toUpperCase(Locale.ROOT);
            String name = ValidationUtils.requireNonEmpty(asString(row.get("name")), "Tên hàng hóa");
            String rawPid = asString(row.get("projectId"));
            String normalizedProjectId = (rawPid != null && !rawPid.isBlank()) ? rawPid.trim() : null;
            String rawCat = asString(row.get("category"));
            String category = (rawCat != null && VALID_CATEGORIES.contains(rawCat.trim().toUpperCase(Locale.ROOT)))
                    ? rawCat.trim().toUpperCase(Locale.ROOT)
                    : "KHAC";
            String unit = (row.get("unit") != null && !asString(row.get("unit")).isBlank())
                    ? asString(row.get("unit")).trim()
                    : "Chiếc";
            Double rawPrice = asDouble(row.get("unitPriceVat"));
            double unitPriceVat = rawPrice != null
                    ? ValidationUtils.requireNonNegative(rawPrice, "Đơn giá có VAT")
                    : 0.0;
            String originType = row.get("originType") != null && !asString(row.get("originType")).isBlank()
                    ? validateOriginType(asString(row.get("originType")))
                    : "DOMESTIC_VN";
            boolean defaultRequiresInstall = row.get("defaultRequiresInstallation") == null
                    ? true
                    : Boolean.TRUE.equals(row.get("defaultRequiresInstallation"));

            String key = (normalizedProjectId == null ? "" : normalizedProjectId) + "::" + sku;
            ProductEntity target = existingByKey.get(key);
            if (target == null) {
                target = new ProductEntity();
                target.setId("prd-" + UUID.randomUUID().toString().substring(0, 8));
                target.setSku(sku);
                target.setProjectId(normalizedProjectId);
                target.setActive(true);
            }
            target.setName(name);
            target.setCategory(category);
            target.setUnit(unit);
            target.setUnitPriceVat(unitPriceVat);
            target.setOriginType(originType);
            target.setDefaultRequiresInstallation(defaultRequiresInstall);
            if (row.containsKey("brand")) target.setBrand(ValidationUtils.optionalString(asString(row.get("brand"))));
            if (row.containsKey("origin")) target.setOrigin(ValidationUtils.optionalString(asString(row.get("origin"))));
            if (row.containsKey("note")) target.setNote(ValidationUtils.optionalString(asString(row.get("note"))));
            ProductEntity saved = productRepository.save(target);
            existingByKey.put(key, saved);
            results.add(saved);
        }
        return results;
    }

    @Transactional
    public ProductEntity update(String id, Map<String, Object> body) {
        String targetId = ValidationUtils.requireNonEmpty(id, "ID sản phẩm");
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu cập nhật sản phẩm không hợp lệ.");
        }
        ProductEntity current = productRepository.findById(targetId)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy sản phẩm \"" + targetId + "\"."
                ));

        if (body.containsKey("projectId")) {
            String rawPid = asString(body.get("projectId"));
            current.setProjectId(rawPid != null && !rawPid.isBlank() ? rawPid.trim() : null);
        }
        if (body.containsKey("sku")) {
            String nextSku = ValidationUtils.requireNonEmpty(asString(body.get("sku")), "Ký mã hiệu (SKU)").toUpperCase(Locale.ROOT);
            String targetPid = current.getProjectId();
            boolean dupExists = productRepository.findAll().stream()
                    .anyMatch(p -> !targetId.equals(p.getId())
                            && java.util.Objects.equals(targetPid, p.getProjectId())
                            && p.getSku() != null
                            && p.getSku().equalsIgnoreCase(nextSku));
            if (dupExists) {
                throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Ký mã hiệu \"" + nextSku + "\" đã tồn tại trong dự án này.");
            }
            current.setSku(nextSku);
        }
        if (body.containsKey("name")) {
            current.setName(ValidationUtils.requireNonEmpty(asString(body.get("name")), "Tên hàng hóa"));
        }
        if (body.containsKey("category")) {
            String cat = ValidationUtils.requireNonEmpty(asString(body.get("category")), "Nhóm hàng").toUpperCase(Locale.ROOT);
            if (!VALID_CATEGORIES.contains(cat)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Nhóm hàng \"" + cat + "\" không hợp lệ.");
            }
            current.setCategory(cat);
        }
        if (body.containsKey("manufacturerId")) {
            String rawManu = asString(body.get("manufacturerId"));
            current.setManufacturerId(rawManu == null || rawManu.isBlank()
                    ? null
                    : partnersService.assertValidPartnerReference(rawManu, "SUPPLIER", "Hãng sản xuất / NCC").getId());
        }
        if (body.containsKey("originType")) {
            current.setOriginType(validateOriginType(asString(body.get("originType"))));
        }
        if (body.containsKey("defaultRequiresInstallation") && body.get("defaultRequiresInstallation") != null) {
            current.setDefaultRequiresInstallation(Boolean.TRUE.equals(body.get("defaultRequiresInstallation")));
        }
        if (body.containsKey("unit")) {
            current.setUnit(ValidationUtils.requireNonEmpty(asString(body.get("unit")), "Đơn vị tính"));
        }
        if (body.containsKey("unitPriceVat")) {
            current.setUnitPriceVat(ValidationUtils.requireNonNegative(asDouble(body.get("unitPriceVat")), "Đơn giá có VAT"));
        }
        if (body.containsKey("brand")) {
            current.setBrand(ValidationUtils.optionalString(asString(body.get("brand"))));
        }
        if (body.containsKey("origin")) {
            current.setOrigin(ValidationUtils.optionalString(asString(body.get("origin"))));
        }
        if (body.containsKey("note")) {
            current.setNote(ValidationUtils.optionalString(asString(body.get("note"))));
        }
        if (body.containsKey("active") && body.get("active") != null) {
            current.setActive(Boolean.TRUE.equals(body.get("active")));
        }
        return productRepository.save(current);
    }

    private String asString(Object val) {
        return val == null ? null : String.valueOf(val);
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

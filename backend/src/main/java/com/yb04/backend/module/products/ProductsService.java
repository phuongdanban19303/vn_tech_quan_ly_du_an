package com.yb04.backend.module.products;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.ProductEntity;
import com.yb04.backend.module.partners.PartnersService;
import com.yb04.backend.repository.ProductRepository;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProductsService {
    public static final Set<String> VALID_CATEGORIES = Set.of("TV", "AT", "G-B", "ĐL", "BEP", "SAT", "MT", "YTE", "KHAC");
    public static final Set<String> VALID_ORIGIN_TYPES = Set.of("IMPORTED", "DOMESTIC_VN");

    private final ProductRepository productRepository;
    private final PartnersService partnersService;

    public ProductsService(ProductRepository productRepository, PartnersService partnersService) {
        this.productRepository = productRepository;
        this.partnersService = partnersService;
    }

    public List<ProductEntity> findAll(String category) {
        if (category == null || category.isBlank()) {
            return productRepository.findAll();
        }
        return productRepository.findByCategory(category.trim().toUpperCase(Locale.ROOT));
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

        if (productRepository.existsBySkuIgnoreCase(sku)) {
            throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Ký mã hiệu \"" + sku + "\" đã tồn tại.");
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

        if (body.containsKey("sku")) {
            String nextSku = ValidationUtils.requireNonEmpty(asString(body.get("sku")), "Ký mã hiệu (SKU)").toUpperCase(Locale.ROOT);
            if (productRepository.existsBySkuIgnoreCaseAndIdNot(nextSku, targetId)) {
                throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Ký mã hiệu \"" + nextSku + "\" đã tồn tại.");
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

package com.yb04.backend.module.partners;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.PartnerEntity;
import com.yb04.backend.repository.PartnerRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PartnersService {
    public static final Set<String> VALID_TYPES = Set.of("CONTRACTOR", "SUPPLIER", "INSTALLER", "CARRIER");

    private final PartnerRepository partnerRepository;

    public PartnersService(PartnerRepository partnerRepository) {
        this.partnerRepository = partnerRepository;
    }

    public List<PartnerEntity> findAll(String type) {
        if (type == null || type.isBlank()) {
            return partnerRepository.findAll();
        }
        return partnerRepository.findByType(type.trim().toUpperCase(Locale.ROOT));
    }

    public PartnerEntity assertValidPartnerReference(String partnerId, String expectedType, String fieldLabel) {
        String id = ValidationUtils.requireNonEmpty(partnerId, fieldLabel);
        PartnerEntity partner = partnerRepository.findById(id)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        fieldLabel + " \"" + id + "\" không tồn tại trong danh mục."
                ));
        if (Boolean.FALSE.equals(partner.getActive())) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    fieldLabel + " \"" + partner.getName() + "\" đang bị vô hiệu hóa."
            );
        }
        if (!expectedType.equals(partner.getType())) {
            throw DomainException.conflict(
                    ErrorCode.PARTNER_TYPE_MISMATCH,
                    fieldLabel + " \"" + partner.getName() + "\" thuộc loại " + partner.getType()
                            + ", không đúng loại " + expectedType + "."
            );
        }
        return partner;
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public PartnerEntity create(Map<String, Object> body) {
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu đối tác không hợp lệ.");
        }
        String type = ValidationUtils.requireEnum(
                asString(body.get("type")) != null ? asString(body.get("type")).trim().toUpperCase(Locale.ROOT) : null,
                VALID_TYPES,
                "Loại đối tác"
        );
        String code = ValidationUtils.requireNonEmpty(asString(body.get("code")), "Mã đối tác").toUpperCase(Locale.ROOT);
        String name = ValidationUtils.requireNonEmpty(asString(body.get("name")), "Tên đối tác");

        if (partnerRepository.existsByTypeAndCodeIgnoreCase(type, code)) {
            throw DomainException.conflict(
                    ErrorCode.DUPLICATE_CODE,
                    "Mã đối tác \"" + code + "\" đã tồn tại trong nhóm " + type + "."
            );
        }

        PartnerEntity entity = new PartnerEntity();
        entity.setId(body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "par-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setType(type);
        entity.setCode(code);
        entity.setName(name);
        entity.setTaxCode(ValidationUtils.optionalString(asString(body.get("taxCode"))));
        entity.setAddress(ValidationUtils.optionalString(asString(body.get("address"))));
        entity.setPaymentAccount(ValidationUtils.optionalString(asString(body.get("paymentAccount"))));
        entity.setNote(ValidationUtils.optionalString(asString(body.get("note"))));
        entity.setContacts(normalizeContacts(body.get("contacts")));
        entity.setActive(body.get("active") == null ? true : Boolean.TRUE.equals(body.get("active")));
        return partnerRepository.save(entity);
    }

    @Transactional
    public List<PartnerEntity> bulkCreate(List<Map<String, Object>> rows) {
        if (rows == null || rows.isEmpty()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách đối tác import không được rỗng.");
        }
        List<PartnerEntity> created = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            created.add(create(row));
        }
        return created;
    }

    @Transactional
    public PartnerEntity update(String id, Map<String, Object> body) {
        String targetId = ValidationUtils.requireNonEmpty(id, "ID đối tác");
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu cập nhật đối tác không hợp lệ.");
        }
        PartnerEntity current = partnerRepository.findById(targetId)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy đối tác \"" + targetId + "\"."
                ));

        if (body.containsKey("code")) {
            String nextCode = ValidationUtils.requireNonEmpty(asString(body.get("code")), "Mã đối tác").toUpperCase(Locale.ROOT);
            if (partnerRepository.existsByTypeAndCodeIgnoreCaseAndIdNot(current.getType(), nextCode, targetId)) {
                throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Mã đối tác \"" + nextCode + "\" đã tồn tại.");
            }
            current.setCode(nextCode);
        }
        if (body.containsKey("name")) {
            current.setName(ValidationUtils.requireNonEmpty(asString(body.get("name")), "Tên đối tác"));
        }
        if (body.containsKey("taxCode")) {
            current.setTaxCode(ValidationUtils.optionalString(asString(body.get("taxCode"))));
        }
        if (body.containsKey("address")) {
            current.setAddress(ValidationUtils.optionalString(asString(body.get("address"))));
        }
        if (body.containsKey("paymentAccount")) {
            current.setPaymentAccount(ValidationUtils.optionalString(asString(body.get("paymentAccount"))));
        }
        if (body.containsKey("note")) {
            current.setNote(ValidationUtils.optionalString(asString(body.get("note"))));
        }
        if (body.containsKey("contacts")) {
            current.setContacts(normalizeContacts(body.get("contacts")));
        }
        if (body.containsKey("active") && body.get("active") != null) {
            current.setActive(Boolean.TRUE.equals(body.get("active")));
        }
        return partnerRepository.save(current);
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> normalizeContacts(Object raw) {
        if (raw == null) {
            return new ArrayList<>();
        }
        if (!(raw instanceof List<?> list)) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách người liên hệ phải là mảng.");
        }
        List<Map<String, Object>> normalized = new ArrayList<>();
        for (Object item : list) {
            if (!(item instanceof Map<?, ?> map)) {
                throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu người liên hệ không hợp lệ.");
            }
            String contactName = ValidationUtils.requireNonEmpty(asString(map.get("contactName")), "Tên người liên hệ");
            normalized.add(Map.of(
                    "contactName", contactName,
                    "contactRole", ValidationUtils.optionalString(asString(map.get("contactRole"))),
                    "phone", ValidationUtils.optionalString(asString(map.get("phone")))
            ));
        }
        return normalized;
    }

    private String asString(Object val) {
        return val == null ? null : String.valueOf(val);
    }
}

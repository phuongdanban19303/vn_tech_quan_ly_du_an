package com.yb04.backend.module.locations;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.LocationNodeEntity;
import com.yb04.backend.repository.LocationNodeRepository;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LocationsService {
    public static final Set<String> VALID_LEVELS = Set.of("AREA", "SCHOOL", "BRANCH", "FACILITY", "ROOM");

    private final LocationNodeRepository locationRepository;

    public LocationsService(LocationNodeRepository locationRepository) {
        this.locationRepository = locationRepository;
    }

    public List<LocationNodeEntity> findAll(String projectId) {
        if (projectId == null || projectId.isBlank()) {
            return locationRepository.findAll();
        }
        return locationRepository.findByProjectId(projectId.trim());
    }

    public boolean isLeafLocation(String nodeId, List<LocationNodeEntity> projectNodes) {
        return projectNodes.stream()
                .noneMatch(n -> nodeId.equals(n.getParentId()) && !Boolean.FALSE.equals(n.getActive()));
    }

    public LocationNodeEntity assertValidLeafLocation(String locationNodeId, String projectId, String label) {
        String id = ValidationUtils.requireNonEmpty(locationNodeId, label);
        List<LocationNodeEntity> projectNodes = locationRepository.findByProjectId(projectId).stream()
                .filter(n -> !Boolean.FALSE.equals(n.getActive()))
                .toList();
        LocationNodeEntity node = projectNodes.stream()
                .filter(n -> n.getId().equals(id))
                .findFirst()
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        label + " \"" + id + "\" không tồn tại trong dự án."
                ));
        if (!isLeafLocation(id, projectNodes)) {
            throw DomainException.badRequest(
                    ErrorCode.ALLOCATION_NON_LEAF_NODE,
                    "Chỉ được chọn điểm thực tế (nút lá), \"" + node.getName() + "\" đang có điểm con."
            );
        }
        return node;
    }

    @Transactional
    public LocationNodeEntity create(Map<String, Object> body) {
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu địa điểm không hợp lệ.");
        }
        String projectId = ValidationUtils.requireNonEmpty(asString(body.get("projectId")), "Mã dự án");
        String code = ValidationUtils.requireNonEmpty(asString(body.get("code")), "Mã địa điểm").toUpperCase(Locale.ROOT);
        String name = ValidationUtils.requireNonEmpty(asString(body.get("name")), "Tên địa điểm");
        String levelType = ValidationUtils.requireNonEmpty(asString(body.get("levelType")), "Cấp địa điểm").toUpperCase(Locale.ROOT);
        if (!VALID_LEVELS.contains(levelType)) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Cấp địa điểm \"" + levelType + "\" không hợp lệ.");
        }

        if (locationRepository.existsByProjectIdAndCodeIgnoreCase(projectId, code)) {
            throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Mã địa điểm \"" + code + "\" đã tồn tại trong dự án.");
        }

        List<LocationNodeEntity> existing = locationRepository.findByProjectId(projectId);
        String parentId = body.get("parentId") != null && !asString(body.get("parentId")).isBlank()
                ? asString(body.get("parentId")).trim()
                : null;
        if (parentId != null && existing.stream().noneMatch(n -> n.getId().equals(parentId))) {
            throw DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy cấp cha \"" + parentId + "\".");
        }

        String id = body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "loc-" + UUID.randomUUID().toString().substring(0, 8);
        assertNoCycle(id, parentId, existing);

        LocationNodeEntity entity = new LocationNodeEntity();
        entity.setId(id);
        entity.setProjectId(projectId);
        entity.setParentId(parentId);
        entity.setCode(code);
        entity.setName(name);
        entity.setLevelType(levelType);
        entity.setAddress(ValidationUtils.optionalString(asString(body.get("address"))));
        entity.setContacts(normalizeContacts(body.get("contacts")));
        entity.setActive(body.get("active") == null ? true : Boolean.TRUE.equals(body.get("active")));
        return locationRepository.save(entity);
    }

    @Transactional
    public List<LocationNodeEntity> bulkCreate(String projectId, List<Map<String, Object>> rows) {
        String pId = ValidationUtils.requireNonEmpty(projectId, "Mã dự án");
        if (rows == null || rows.isEmpty()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách địa điểm import không được rỗng.");
        }
        List<LocationNodeEntity> existing = new ArrayList<>(locationRepository.findByProjectId(pId));
        Map<String, String> codeToId = new HashMap<>();
        for (LocationNodeEntity node : existing) {
            codeToId.put(node.getCode().toUpperCase(Locale.ROOT), node.getId());
        }
        List<LocationNodeEntity> created = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Map<String, Object> payload = new HashMap<>(row);
            payload.put("projectId", pId);
            if ((payload.get("parentId") == null || asString(payload.get("parentId")).isBlank())
                    && payload.get("parentCode") != null && !asString(payload.get("parentCode")).isBlank()) {
                String pCode = asString(payload.get("parentCode")).trim().toUpperCase(Locale.ROOT);
                String resolvedParentId = codeToId.get(pCode);
                if (resolvedParentId == null) {
                    throw DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy mã địa điểm cha \"" + pCode + "\".");
                }
                payload.put("parentId", resolvedParentId);
            }
            LocationNodeEntity saved = create(payload);
            codeToId.put(saved.getCode().toUpperCase(Locale.ROOT), saved.getId());
            created.add(saved);
        }
        return created;
    }

    @Transactional
    public LocationNodeEntity update(String id, Map<String, Object> body) {
        String targetId = ValidationUtils.requireNonEmpty(id, "ID địa điểm");
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu cập nhật địa điểm không hợp lệ.");
        }
        LocationNodeEntity current = locationRepository.findById(targetId)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy địa điểm \"" + targetId + "\"."
                ));

        List<LocationNodeEntity> projectNodes = locationRepository.findByProjectId(current.getProjectId());
        if (body.containsKey("parentId")) {
            String nextParentId = body.get("parentId") != null && !asString(body.get("parentId")).isBlank()
                    ? asString(body.get("parentId")).trim()
                    : null;
            if (nextParentId != null && projectNodes.stream().noneMatch(n -> n.getId().equals(nextParentId))) {
                throw DomainException.notFound(ErrorCode.ENTITY_NOT_FOUND, "Không tìm thấy cấp cha \"" + nextParentId + "\".");
            }
            assertNoCycle(targetId, nextParentId, projectNodes);
            current.setParentId(nextParentId);
        }
        if (body.containsKey("code")) {
            String nextCode = ValidationUtils.requireNonEmpty(asString(body.get("code")), "Mã địa điểm").toUpperCase(Locale.ROOT);
            boolean duplicate = projectNodes.stream()
                    .anyMatch(n -> !n.getId().equals(targetId) && n.getCode().equalsIgnoreCase(nextCode));
            if (duplicate) {
                throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Mã địa điểm \"" + nextCode + "\" đã tồn tại.");
            }
            current.setCode(nextCode);
        }
        if (body.containsKey("name")) {
            current.setName(ValidationUtils.requireNonEmpty(asString(body.get("name")), "Tên địa điểm"));
        }
        if (body.containsKey("address")) {
            current.setAddress(ValidationUtils.optionalString(asString(body.get("address"))));
        }
        if (body.containsKey("contacts")) {
            current.setContacts(normalizeContacts(body.get("contacts")));
        }
        if (body.containsKey("active") && body.get("active") != null) {
            current.setActive(Boolean.TRUE.equals(body.get("active")));
        }
        return locationRepository.save(current);
    }

    private void assertNoCycle(String nodeId, String parentId, List<LocationNodeEntity> nodes) {
        if (parentId == null) {
            return;
        }
        if (parentId.equals(nodeId)) {
            throw DomainException.conflict(ErrorCode.LOCATION_CYCLE_DETECTED, "Địa điểm không thể chọn chính nó làm cấp cha.");
        }
        Map<String, LocationNodeEntity> map = new HashMap<>();
        for (LocationNodeEntity n : nodes) {
            map.put(n.getId(), n);
        }
        Set<String> visited = new HashSet<>();
        visited.add(nodeId);
        String cursor = parentId;
        while (cursor != null) {
            if (!visited.add(cursor)) {
                throw DomainException.conflict(ErrorCode.LOCATION_CYCLE_DETECTED, "Cấu hình cấp cha tạo thành vòng lặp trên cây địa điểm.");
            }
            LocationNodeEntity parent = map.get(cursor);
            cursor = parent != null ? parent.getParentId() : null;
        }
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
            normalized.add(Map.of(
                    "contactName", ValidationUtils.requireNonEmpty(asString(map.get("contactName")), "Tên người liên hệ"),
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

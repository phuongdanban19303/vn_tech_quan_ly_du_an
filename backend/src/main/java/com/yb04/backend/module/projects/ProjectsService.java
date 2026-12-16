package com.yb04.backend.module.projects;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.module.partners.PartnersService;
import com.yb04.backend.module.users.UsersService;
import com.yb04.backend.repository.ProjectRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectsService {
    private final ProjectRepository projectRepository;
    private final UsersService usersService;
    private final PartnersService partnersService;

    public ProjectsService(
            ProjectRepository projectRepository,
            UsersService usersService,
            PartnersService partnersService
    ) {
        this.projectRepository = projectRepository;
        this.usersService = usersService;
        this.partnersService = partnersService;
    }

    public List<ProjectEntity> findAll() {
        return projectRepository.findAll();
    }

    public ProjectEntity getOrThrow(String projectId) {
        String id = ValidationUtils.requireNonEmpty(projectId, "Mã dự án");
        return projectRepository.findById(id)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy dự án \"" + id + "\"."
                ));
    }

    @Transactional
    public ProjectEntity create(Map<String, Object> body) {
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu dự án không hợp lệ.");
        }
        String code = ValidationUtils.requireNonEmpty(asString(body.get("code")), "Mã dự án").toUpperCase(Locale.ROOT);
        String name = ValidationUtils.requireNonEmpty(asString(body.get("name")), "Tên dự án");
        String leaderId = usersService.assertActiveUser(asString(body.get("leaderId")), "Leader quản lý dự án").getId();

        if (projectRepository.existsByCodeIgnoreCase(code)) {
            throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Mã dự án \"" + code + "\" đã tồn tại.");
        }

        List<String> contractorIds = new ArrayList<>();
        if (body.get("contractorIds") instanceof List<?> rawList) {
            for (Object item : rawList) {
                String cId = partnersService.assertValidPartnerReference(asString(item), "CONTRACTOR", "Nhà thầu liên danh").getId();
                contractorIds.add(cId);
            }
        }

        String startDate = ValidationUtils.optionalIsoOrDate(asString(body.get("startDate")), "Ngày bắt đầu");
        String dueDate = ValidationUtils.optionalIsoOrDate(asString(body.get("dueDate")), "Hạn hoàn thành");
        ValidationUtils.validateDateRange(startDate, dueDate, "Ngày bắt đầu", "Hạn hoàn thành");

        double totalBudget = body.get("totalBudget") != null
                ? ValidationUtils.requireNonNegative(asDouble(body.get("totalBudget")), "Tổng ngân sách")
                : 0.0;
        double externalCostBudget = body.get("externalCostBudget") != null
                ? ValidationUtils.requireNonNegative(asDouble(body.get("externalCostBudget")), "Định mức chi phí ngoài")
                : 0.0;

        String sourceBidId = body.get("sourceBidPackageId") != null && !asString(body.get("sourceBidPackageId")).isBlank()
                ? asString(body.get("sourceBidPackageId")).trim()
                : null;

        ProjectEntity entity = new ProjectEntity();
        entity.setId(body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "proj-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setCode(code);
        entity.setName(name);
        entity.setLeaderId(leaderId);
        entity.setContractorIds(contractorIds);
        entity.setStartDate(startDate);
        entity.setDueDate(dueDate);
        entity.setTotalBudget(totalBudget);
        entity.setExternalCostBudget(externalCostBudget);
        entity.setSourceBidPackageId(sourceBidId);
        entity.setStatus(body.get("status") != null && !asString(body.get("status")).isBlank()
                ? asString(body.get("status")).trim()
                : "active");
        entity.setDescription(ValidationUtils.optionalString(asString(body.get("description"))));
        return projectRepository.save(entity);
    }

    @Transactional
    public ProjectEntity update(String id, Map<String, Object> body) {
        ProjectEntity current = getOrThrow(id);
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu cập nhật dự án không hợp lệ.");
        }
        if (body.containsKey("code")) {
            String nextCode = ValidationUtils.requireNonEmpty(asString(body.get("code")), "Mã dự án").toUpperCase(Locale.ROOT);
            if (projectRepository.existsByCodeIgnoreCaseAndIdNot(nextCode, current.getId())) {
                throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Mã dự án \"" + nextCode + "\" đã tồn tại.");
            }
            current.setCode(nextCode);
        }
        if (body.containsKey("name")) {
            current.setName(ValidationUtils.requireNonEmpty(asString(body.get("name")), "Tên dự án"));
        }
        if (body.containsKey("leaderId")) {
            current.setLeaderId(usersService.assertActiveUser(asString(body.get("leaderId")), "Leader quản lý dự án").getId());
        }
        if (body.containsKey("totalBudget")) {
            current.setTotalBudget(ValidationUtils.requireNonNegative(asDouble(body.get("totalBudget")), "Tổng ngân sách"));
        }
        if (body.containsKey("externalCostBudget")) {
            current.setExternalCostBudget(ValidationUtils.requireNonNegative(asDouble(body.get("externalCostBudget")), "Định mức chi phí ngoài"));
        }
        if (body.containsKey("status")) {
            current.setStatus(ValidationUtils.requireNonEmpty(asString(body.get("status")), "Trạng thái dự án"));
        }
        if (body.containsKey("description")) {
            current.setDescription(ValidationUtils.optionalString(asString(body.get("description"))));
        }
        String nextStart = body.containsKey("startDate")
                ? ValidationUtils.optionalIsoOrDate(asString(body.get("startDate")), "Ngày bắt đầu")
                : current.getStartDate();
        String nextDue = body.containsKey("dueDate")
                ? ValidationUtils.optionalIsoOrDate(asString(body.get("dueDate")), "Hạn hoàn thành")
                : current.getDueDate();
        ValidationUtils.validateDateRange(nextStart, nextDue, "Ngày bắt đầu", "Hạn hoàn thành");
        current.setStartDate(nextStart);
        current.setDueDate(nextDue);
        return projectRepository.save(current);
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

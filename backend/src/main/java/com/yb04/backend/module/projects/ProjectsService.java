package com.yb04.backend.module.projects;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.BidPackageEntity;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.ProjectTaskEntity;
import com.yb04.backend.module.partners.PartnersService;
import com.yb04.backend.module.tasks.ProjectTasksService;
import com.yb04.backend.module.users.UsersService;
import com.yb04.backend.repository.BidPackageRepository;
import com.yb04.backend.repository.ProjectRepository;
import com.yb04.backend.repository.ProjectTaskRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectsService {
    private final ProjectRepository projectRepository;
    private final BidPackageRepository bidPackageRepository;
    private final ProjectTaskRepository projectTaskRepository;
    private final UsersService usersService;
    private final PartnersService partnersService;
    private final JdbcTemplate jdbcTemplate;

    public ProjectsService(
            ProjectRepository projectRepository,
            BidPackageRepository bidPackageRepository,
            ProjectTaskRepository projectTaskRepository,
            UsersService usersService,
            PartnersService partnersService,
            JdbcTemplate jdbcTemplate
    ) {
        this.projectRepository = projectRepository;
        this.bidPackageRepository = bidPackageRepository;
        this.projectTaskRepository = projectTaskRepository;
        this.usersService = usersService;
        this.partnersService = partnersService;
        this.jdbcTemplate = jdbcTemplate;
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

        List<String> memberIds = new ArrayList<>();
        if (body.get("memberIds") instanceof List<?> rawMembers) {
            for (Object item : rawMembers) {
                if (item != null && !asString(item).isBlank()) {
                    memberIds.add(usersService.assertActiveUser(asString(item), "Thành viên dự án").getId());
                }
            }
        }
        if (!memberIds.contains(leaderId)) {
            memberIds.add(leaderId);
        }

        ProjectEntity entity = new ProjectEntity();
        entity.setId(body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "proj-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setCode(code);
        entity.setName(name);
        entity.setLeaderId(leaderId);
        entity.setContractorIds(contractorIds);
        entity.setMemberIds(memberIds);
        entity.setStartDate(startDate);
        entity.setDueDate(dueDate);
        entity.setTotalBudget(totalBudget);
        entity.setExternalCostBudget(externalCostBudget);
        entity.setSourceBidPackageId(sourceBidId);
        String recordType = "contract".equalsIgnoreCase(asString(body.get("recordType"))) ? "contract" : "project";
        entity.setRecordType(recordType);
        if (body.get("enabledSteps") instanceof List<?> rawSteps) {
            entity.setEnabledSteps(normalizeEnabledSteps(rawSteps, recordType));
        }
        entity.setStatus(body.get("status") != null && !asString(body.get("status")).isBlank()
                ? asString(body.get("status")).trim()
                : "active");
        entity.setDescription(ValidationUtils.optionalString(asString(body.get("description"))));
        ProjectEntity saved = projectRepository.save(entity);
        if (sourceBidId != null) {
            List<ProjectTaskEntity> bidTasks = projectTaskRepository.findByBidPackageIdOrderBySortOrderAscCreatedAtAsc(sourceBidId);
            if (!bidTasks.isEmpty()) {
                for (ProjectTaskEntity bt : bidTasks) {
                    if (bt.getProjectId() == null || bt.getProjectId().isBlank()) {
                        bt.setProjectId(saved.getId());
                    }
                }
                projectTaskRepository.saveAll(bidTasks);
            }
            bidPackageRepository.findById(sourceBidId).ifPresent(pkg -> {
                if (pkg.getLinkedProjectId() == null || pkg.getLinkedProjectId().isBlank()) {
                    pkg.setLinkedProjectId(saved.getId());
                    bidPackageRepository.save(pkg);
                }
            });
        }
        if (!Boolean.FALSE.equals(body.get("autoApplyTaskTemplate"))
                && !projectTaskRepository.existsByProjectId(saved.getId())) {
            List<ProjectTaskEntity> defaults = ProjectTasksService.buildDefaultTasks(saved.getId(), leaderId);
            projectTaskRepository.saveAll(defaults);
        }
        return saved;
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
        if (body.containsKey("recordType")) {
            String nextType = "contract".equalsIgnoreCase(asString(body.get("recordType"))) ? "contract" : "project";
            current.setRecordType(nextType);
        }
        if (body.containsKey("enabledSteps") && body.get("enabledSteps") instanceof List<?> rawSteps) {
            List<String> normalized = normalizeEnabledSteps(rawSteps, current.getRecordType());
            current.setEnabledSteps(normalized);
            if (current.getSourceBidPackageId() != null && !current.getSourceBidPackageId().isBlank()) {
                bidPackageRepository.findById(current.getSourceBidPackageId()).ifPresent(pkg -> {
                    pkg.setRecordType(current.getRecordType());
                    pkg.setEnabledSteps(normalized);
                    bidPackageRepository.save(pkg);
                });
            }
        }
        if (body.containsKey("memberIds") && body.get("memberIds") instanceof List<?> rawMembers) {
            List<String> nextMembers = new ArrayList<>();
            for (Object item : rawMembers) {
                if (item != null && !asString(item).isBlank()) {
                    nextMembers.add(usersService.assertActiveUser(asString(item), "Thành viên dự án").getId());
                }
            }
            if (current.getLeaderId() != null && !nextMembers.contains(current.getLeaderId())) {
                nextMembers.add(current.getLeaderId());
            }
            current.setMemberIds(nextMembers);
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

    private static List<String> normalizeEnabledSteps(List<?> rawSteps, String recordType) {
        List<String> allowed = "contract".equalsIgnoreCase(recordType)
                ? List.of("DT_B1", "DT_B2", "DT_B4", "B1", "B2", "B3", "B4")
                : List.of("DT_B1", "DT_B2", "DT_B3", "DT_B4", "B1", "B2", "B3", "B4");
        List<String> out = new ArrayList<>();
        for (String step : allowed) {
            for (Object item : rawSteps) {
                if (item != null && step.equalsIgnoreCase(String.valueOf(item).trim())) {
                    out.add(step);
                    break;
                }
            }
        }
        return out;
    }

    @Transactional
    public Map<String, Object> delete(String projectId) {
        ProjectEntity current = getOrThrow(projectId);
        String id = current.getId();
        jdbcTemplate.update("UPDATE bid_packages SET linked_project_id = NULL WHERE linked_project_id = ?", id);
        jdbcTemplate.update("DELETE FROM project_documents WHERE project_id = ?", id);
        jdbcTemplate.update("DELETE FROM project_tasks WHERE project_id = ?", id);
        jdbcTemplate.update("DELETE FROM acceptance_dossiers WHERE project_id = ?", id);
        jdbcTemplate.update("DELETE FROM construction_tasks WHERE project_id = ?", id);
        jdbcTemplate.update("DELETE FROM delivery_batches WHERE project_id = ?", id);
        jdbcTemplate.update("DELETE FROM procurement_batches WHERE project_id = ?", id);
        jdbcTemplate.update("DELETE FROM project_allocations WHERE project_id = ?", id);
        jdbcTemplate.update("DELETE FROM location_nodes WHERE project_id = ?", id);
        projectRepository.delete(current);
        return Map.of("deletedProjectId", id);
    }

    @Transactional
    public ProjectEntity updateMembers(String projectId, List<String> rawMemberIds) {
        ProjectEntity current = getOrThrow(projectId);
        List<String> nextMembers = new ArrayList<>();
        if (rawMemberIds != null) {
            for (String memberId : rawMemberIds) {
                if (memberId != null && !memberId.isBlank()) {
                    String validId = usersService.assertActiveUser(memberId, "Thành viên dự án").getId();
                    if (!nextMembers.contains(validId)) {
                        nextMembers.add(validId);
                    }
                }
            }
        }
        if (current.getLeaderId() != null && !nextMembers.contains(current.getLeaderId())) {
            nextMembers.add(current.getLeaderId());
        }
        current.setMemberIds(nextMembers);
        return projectRepository.save(current);
    }

    @Transactional
    public void ensureProjectMember(String projectId, String userId) {
        if (projectId == null || projectId.isBlank() || userId == null || userId.isBlank()) {
            return;
        }
        ProjectEntity project = projectRepository.findById(projectId).orElse(null);
        if (project == null) {
            return;
        }
        List<String> currentMembers = project.getMemberIds() != null
                ? new ArrayList<>(project.getMemberIds())
                : new ArrayList<>();
        if (!currentMembers.contains(userId)) {
            currentMembers.add(userId);
            project.setMemberIds(currentMembers);
            projectRepository.save(project);
        }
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

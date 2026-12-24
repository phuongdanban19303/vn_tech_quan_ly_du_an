package com.yb04.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(
        name = "project_tasks",
        indexes = {
                @Index(name = "idx_project_tasks_project_step", columnList = "project_id, step_code"),
                @Index(name = "idx_project_tasks_bid_step", columnList = "bid_package_id, step_code"),
                @Index(name = "idx_project_tasks_assignee", columnList = "assignee_id")
        }
)
public class ProjectTaskEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "project_id", length = 64)
    private String projectId;

    @Column(name = "bid_package_id", length = 64)
    private String bidPackageId;

    @Column(nullable = false, length = 32)
    private String phase = "EXECUTION";

    @Column(name = "step_code", nullable = false, length = 32)
    private String stepCode = "CHUNG";

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;

    @Column(nullable = false)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description = "";

    @Column(name = "assignee_id", length = 64)
    private String assigneeId;

    @Column(name = "secondary_assignee_id", length = 64)
    private String secondaryAssigneeId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "assignee_ids_json")
    private List<String> assigneeIds = new ArrayList<>();

    @Column(name = "claimed_at", length = 64)
    private String claimedAt;

    @Column(name = "due_date", length = 64)
    private String dueDate;

    @Column(name = "completed_at", length = 64)
    private String completedAt;

    @Column(nullable = false, length = 32)
    private String status = "pending";

    @Column(name = "result_note", columnDefinition = "TEXT")
    private String resultNote = "";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "attachments_json")
    private List<Map<String, Object>> attachments = new ArrayList<>();

    @Column(name = "created_by", length = 64)
    private String createdBy;

    @Column(name = "created_at", nullable = false, length = 64)
    private String createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getBidPackageId() { return bidPackageId; }
    public void setBidPackageId(String bidPackageId) { this.bidPackageId = bidPackageId; }
    public String getPhase() { return phase; }
    public void setPhase(String phase) { this.phase = phase != null && !phase.isBlank() ? phase : "EXECUTION"; }
    public String getStepCode() { return stepCode; }
    public void setStepCode(String stepCode) { this.stepCode = stepCode != null && !stepCode.isBlank() ? stepCode : "CHUNG"; }
    public Integer getSortOrder() { return sortOrder; }
    public void setSortOrder(Integer sortOrder) { this.sortOrder = sortOrder != null ? sortOrder : 0; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description != null ? description : ""; }
    public String getAssigneeId() { return assigneeId; }
    public void setAssigneeId(String assigneeId) { this.assigneeId = assigneeId; }
    public String getSecondaryAssigneeId() { return secondaryAssigneeId; }
    public void setSecondaryAssigneeId(String secondaryAssigneeId) { this.secondaryAssigneeId = secondaryAssigneeId; }
    public List<String> getAssigneeIds() { return assigneeIds; }
    public void setAssigneeIds(List<String> assigneeIds) { this.assigneeIds = assigneeIds != null ? assigneeIds : new ArrayList<>(); }
    public String getClaimedAt() { return claimedAt; }
    public void setClaimedAt(String claimedAt) { this.claimedAt = claimedAt; }
    public String getDueDate() { return dueDate; }
    public void setDueDate(String dueDate) { this.dueDate = dueDate; }
    public String getCompletedAt() { return completedAt; }
    public void setCompletedAt(String completedAt) { this.completedAt = completedAt; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status != null && !status.isBlank() ? status : "pending"; }
    public String getResultNote() { return resultNote; }
    public void setResultNote(String resultNote) { this.resultNote = resultNote != null ? resultNote : ""; }
    public List<Map<String, Object>> getAttachments() { return attachments; }
    public void setAttachments(List<Map<String, Object>> attachments) { this.attachments = attachments != null ? attachments : new ArrayList<>(); }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}

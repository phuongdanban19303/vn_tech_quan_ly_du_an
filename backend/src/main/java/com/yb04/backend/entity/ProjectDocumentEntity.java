package com.yb04.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.util.Map;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(
        name = "project_documents",
        indexes = {
                @Index(name = "idx_project_documents_project", columnList = "project_id, phase, step_code"),
                @Index(name = "idx_project_documents_batch", columnList = "procurement_batch_id"),
                @Index(name = "idx_project_documents_assignee", columnList = "assignee_id")
        }
)
public class ProjectDocumentEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "project_id", length = 64)
    private String projectId;

    @Column(name = "bid_package_id", length = 64)
    private String bidPackageId;

    @Column(name = "procurement_batch_id", length = 64)
    private String procurementBatchId;

    @Column(nullable = false, length = 32)
    private String phase = "EXECUTION";

    @Column(name = "step_code", nullable = false, length = 16)
    private String stepCode = "B1";

    @Column(name = "doc_type", nullable = false, length = 64)
    private String docType = "KHAC";

    @Column(nullable = false, length = 255)
    private String title;

    @Column(name = "assignee_id", length = 64)
    private String assigneeId;

    @Column(name = "due_date", length = 32)
    private String dueDate;

    @Column(name = "uploaded_at", length = 64)
    private String uploadedAt;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "file_json")
    private Map<String, Object> file;

    @Column(name = "late_reason", columnDefinition = "TEXT")
    private String lateReason = "";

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
    public String getProcurementBatchId() { return procurementBatchId; }
    public void setProcurementBatchId(String procurementBatchId) { this.procurementBatchId = procurementBatchId; }
    public String getPhase() { return phase; }
    public void setPhase(String phase) { this.phase = phase != null && !phase.isBlank() ? phase.toUpperCase() : "EXECUTION"; }
    public String getStepCode() { return stepCode; }
    public void setStepCode(String stepCode) { this.stepCode = stepCode != null && !stepCode.isBlank() ? stepCode.toUpperCase() : "B1"; }
    public String getDocType() { return docType; }
    public void setDocType(String docType) { this.docType = docType != null && !docType.isBlank() ? docType.toUpperCase() : "KHAC"; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getAssigneeId() { return assigneeId; }
    public void setAssigneeId(String assigneeId) { this.assigneeId = assigneeId; }
    public String getDueDate() { return dueDate; }
    public void setDueDate(String dueDate) { this.dueDate = dueDate; }
    public String getUploadedAt() { return uploadedAt; }
    public void setUploadedAt(String uploadedAt) { this.uploadedAt = uploadedAt; }
    public Map<String, Object> getFile() { return file; }
    public void setFile(Map<String, Object> file) { this.file = file; }
    public String getLateReason() { return lateReason; }
    public void setLateReason(String lateReason) { this.lateReason = lateReason != null ? lateReason : ""; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}

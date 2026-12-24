package com.yb04.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(
        name = "construction_tasks",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_construction_tasks_project_code", columnNames = {"project_id", "code"})
        },
        indexes = {
                @Index(name = "idx_construction_tasks_project_status", columnList = "project_id, construction_status")
        }
)
public class ConstructionTaskEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "project_id", nullable = false, length = 64)
    private String projectId;

    @Column(nullable = false, length = 64)
    private String code;

    @Column(name = "delivery_batch_id", length = 64)
    private String deliveryBatchId;

    @Column(name = "procurement_batch_id", length = 64)
    private String procurementBatchId;

    @Column(name = "work_title", length = 255)
    private String workTitle = "";

    @Column(name = "assignee_id", nullable = false, length = 64)
    private String assigneeId;

    @Column(name = "location_node_id", nullable = false, length = 64)
    private String locationNodeId;

    @Column(name = "installer_id", length = 64)
    private String installerId;

    @Column(name = "uses_external_workers", nullable = false)
    private Boolean usesExternalWorkers = false;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "external_workers_json")
    private List<Map<String, Object>> externalWorkers = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "payment_commitment_files_json")
    private List<Map<String, Object>> paymentCommitmentFiles = new ArrayList<>();

    @Column(name = "promised_handover_at", length = 64)
    private String promisedHandoverAt;

    @Column(name = "completed_at", length = 64)
    private String completedAt;

    @Column(name = "handover_confirmed", nullable = false)
    private Boolean handoverConfirmed = false;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "items_json")
    private List<Map<String, Object>> items = new ArrayList<>();

    @Column(name = "construction_status", nullable = false, length = 32)
    private String constructionStatus = "dang_nhan_lam";

    @Column(name = "issue_reason", columnDefinition = "TEXT")
    private String issueReason = "";

    @Column(name = "labor_cost", nullable = false)
    private Double laborCost = 0.0;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "allowance_extra_costs_json")
    private List<Map<String, Object>> allowanceExtraCosts = new ArrayList<>();

    @Column(name = "total_construction_cost", nullable = false)
    private Double totalConstructionCost = 0.0;

    @Column(columnDefinition = "TEXT")
    private String note = "";

    @Column(name = "created_by", length = 64)
    private String createdBy;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getDeliveryBatchId() { return deliveryBatchId; }
    public void setDeliveryBatchId(String deliveryBatchId) { this.deliveryBatchId = deliveryBatchId; }
    public String getProcurementBatchId() { return procurementBatchId; }
    public void setProcurementBatchId(String procurementBatchId) { this.procurementBatchId = procurementBatchId; }
    public String getWorkTitle() { return workTitle; }
    public void setWorkTitle(String workTitle) { this.workTitle = workTitle != null ? workTitle : ""; }
    public String getAssigneeId() { return assigneeId; }
    public void setAssigneeId(String assigneeId) { this.assigneeId = assigneeId; }
    public String getLocationNodeId() { return locationNodeId; }
    public void setLocationNodeId(String locationNodeId) { this.locationNodeId = locationNodeId; }
    public String getInstallerId() { return installerId; }
    public void setInstallerId(String installerId) { this.installerId = installerId; }
    public Boolean getUsesExternalWorkers() { return usesExternalWorkers; }
    public void setUsesExternalWorkers(Boolean usesExternalWorkers) { this.usesExternalWorkers = usesExternalWorkers; }
    public List<Map<String, Object>> getExternalWorkers() { return externalWorkers; }
    public void setExternalWorkers(List<Map<String, Object>> externalWorkers) { this.externalWorkers = externalWorkers != null ? externalWorkers : new ArrayList<>(); }
    public List<Map<String, Object>> getPaymentCommitmentFiles() { return paymentCommitmentFiles; }
    public void setPaymentCommitmentFiles(List<Map<String, Object>> paymentCommitmentFiles) { this.paymentCommitmentFiles = paymentCommitmentFiles != null ? paymentCommitmentFiles : new ArrayList<>(); }
    public String getPromisedHandoverAt() { return promisedHandoverAt; }
    public void setPromisedHandoverAt(String promisedHandoverAt) { this.promisedHandoverAt = promisedHandoverAt; }
    public String getCompletedAt() { return completedAt; }
    public void setCompletedAt(String completedAt) { this.completedAt = completedAt; }
    public Boolean getHandoverConfirmed() { return handoverConfirmed; }
    public void setHandoverConfirmed(Boolean handoverConfirmed) { this.handoverConfirmed = handoverConfirmed; }
    public List<Map<String, Object>> getItems() { return items; }
    public void setItems(List<Map<String, Object>> items) { this.items = items != null ? items : new ArrayList<>(); }
    public String getConstructionStatus() { return constructionStatus; }
    public void setConstructionStatus(String constructionStatus) { this.constructionStatus = constructionStatus; }
    public String getIssueReason() { return issueReason; }
    public void setIssueReason(String issueReason) { this.issueReason = issueReason; }
    public Double getLaborCost() { return laborCost; }
    public void setLaborCost(Double laborCost) { this.laborCost = laborCost; }
    public List<Map<String, Object>> getAllowanceExtraCosts() { return allowanceExtraCosts; }
    public void setAllowanceExtraCosts(List<Map<String, Object>> allowanceExtraCosts) { this.allowanceExtraCosts = allowanceExtraCosts != null ? allowanceExtraCosts : new ArrayList<>(); }
    public Double getTotalConstructionCost() { return totalConstructionCost; }
    public void setTotalConstructionCost(Double totalConstructionCost) { this.totalConstructionCost = totalConstructionCost; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
}

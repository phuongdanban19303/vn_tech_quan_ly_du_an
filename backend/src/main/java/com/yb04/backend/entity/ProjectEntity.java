package com.yb04.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.util.ArrayList;
import java.util.List;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(
        name = "projects",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_projects_source_bid", columnNames = {"source_bid_package_id"})
        },
        indexes = {
                @Index(name = "idx_projects_status", columnList = "status"),
                @Index(name = "idx_projects_leader_id", columnList = "leader_id")
        }
)
public class ProjectEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(nullable = false)
    private String name;

    @Column(name = "leader_id", nullable = false, length = 64)
    private String leaderId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "contractor_ids_json")
    private List<String> contractorIds = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "member_ids_json")
    private List<String> memberIds = new ArrayList<>();

    @Column(name = "start_date", length = 64)
    private String startDate;

    @Column(name = "due_date", length = 64)
    private String dueDate;

    @Column(name = "total_budget", nullable = false)
    private Double totalBudget = 0.0;

    @Column(name = "external_cost_budget", nullable = false)
    private Double externalCostBudget = 0.0;

    @Column(name = "source_bid_package_id", length = 64)
    private String sourceBidPackageId;

    @Column(name = "record_type", length = 32)
    private String recordType = "project";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "enabled_steps_json")
    private List<String> enabledSteps;

    @Column(nullable = false, length = 32)
    private String status = "active";

    @Column(columnDefinition = "TEXT")
    private String description = "";

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getLeaderId() { return leaderId; }
    public void setLeaderId(String leaderId) { this.leaderId = leaderId; }
    public List<String> getContractorIds() { return contractorIds; }
    public void setContractorIds(List<String> contractorIds) { this.contractorIds = contractorIds != null ? contractorIds : new ArrayList<>(); }
    public List<String> getMemberIds() { return memberIds; }
    public void setMemberIds(List<String> memberIds) { this.memberIds = memberIds != null ? memberIds : new ArrayList<>(); }
    public String getStartDate() { return startDate; }
    public void setStartDate(String startDate) { this.startDate = startDate; }
    public String getDueDate() { return dueDate; }
    public void setDueDate(String dueDate) { this.dueDate = dueDate; }
    public Double getTotalBudget() { return totalBudget; }
    public void setTotalBudget(Double totalBudget) { this.totalBudget = totalBudget; }
    public Double getExternalCostBudget() { return externalCostBudget; }
    public void setExternalCostBudget(Double externalCostBudget) { this.externalCostBudget = externalCostBudget; }
    public String getSourceBidPackageId() { return sourceBidPackageId; }
    public void setSourceBidPackageId(String sourceBidPackageId) { this.sourceBidPackageId = sourceBidPackageId; }
    public String getRecordType() { return recordType != null && !recordType.isBlank() ? recordType : "project"; }
    public void setRecordType(String recordType) { this.recordType = "contract".equalsIgnoreCase(recordType) ? "contract" : "project"; }
    public List<String> getEnabledSteps() { return enabledSteps; }
    public void setEnabledSteps(List<String> enabledSteps) { this.enabledSteps = enabledSteps; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
}

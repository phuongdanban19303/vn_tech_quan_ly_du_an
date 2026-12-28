package com.yb04.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(
        name = "bid_packages",
        indexes = {
                @Index(name = "idx_bid_packages_period_status", columnList = "folder_period, overall_status"),
                @Index(name = "idx_bid_packages_linked_project", columnList = "linked_project_id")
        }
)
public class BidPackageEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(name = "base_name", nullable = false)
    private String baseName;

    @Column(name = "folder_period", nullable = false, length = 16)
    private String folderPeriod;

    @Column(name = "display_name", nullable = false)
    private String displayName;

    @Column(name = "created_at", nullable = false, length = 64)
    private String createdAt;

    @Column(name = "created_by", nullable = false, length = 64)
    private String createdBy;

    @Column(name = "overall_status", nullable = false, length = 32)
    private String overallStatus = "step1_quoting";

    @Column(name = "linked_project_id", length = 64)
    private String linkedProjectId;

    @Column(name = "record_type", length = 32)
    private String recordType = "project";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "enabled_steps_json")
    private List<String> enabledSteps;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "step1_json")
    private Map<String, Object> step1 = new LinkedHashMap<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "step2_json")
    private Map<String, Object> step2 = new LinkedHashMap<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "step3_json")
    private Map<String, Object> step3 = new LinkedHashMap<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "step4_json")
    private Map<String, Object> step4 = new LinkedHashMap<>();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getBaseName() { return baseName; }
    public void setBaseName(String baseName) { this.baseName = baseName; }
    public String getFolderPeriod() { return folderPeriod; }
    public void setFolderPeriod(String folderPeriod) { this.folderPeriod = folderPeriod; }
    public String getDisplayName() { return displayName; }
    public void setDisplayName(String displayName) { this.displayName = displayName; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public String getOverallStatus() { return overallStatus; }
    public void setOverallStatus(String overallStatus) { this.overallStatus = overallStatus; }
    public String getLinkedProjectId() { return linkedProjectId; }
    public void setLinkedProjectId(String linkedProjectId) { this.linkedProjectId = linkedProjectId; }
    public String getRecordType() { return recordType != null && !recordType.isBlank() ? recordType : "project"; }
    public void setRecordType(String recordType) { this.recordType = "contract".equalsIgnoreCase(recordType) ? "contract" : "project"; }
    public List<String> getEnabledSteps() { return enabledSteps; }
    public void setEnabledSteps(List<String> enabledSteps) { this.enabledSteps = enabledSteps; }
    public Map<String, Object> getStep1() { return step1; }
    public void setStep1(Map<String, Object> step1) { this.step1 = step1 != null ? step1 : new LinkedHashMap<>(); }
    public Map<String, Object> getStep2() { return step2; }
    public void setStep2(Map<String, Object> step2) { this.step2 = step2 != null ? step2 : new LinkedHashMap<>(); }
    public Map<String, Object> getStep3() { return step3; }
    public void setStep3(Map<String, Object> step3) { this.step3 = step3 != null ? step3 : new LinkedHashMap<>(); }
    public Map<String, Object> getStep4() { return step4; }
    public void setStep4(Map<String, Object> step4) { this.step4 = step4 != null ? step4 : new LinkedHashMap<>(); }
}

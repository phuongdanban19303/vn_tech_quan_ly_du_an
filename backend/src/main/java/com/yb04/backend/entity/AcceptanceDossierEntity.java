package com.yb04.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "acceptance_dossiers")
public class AcceptanceDossierEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "project_id", nullable = false, unique = true, length = 64)
    private String projectId;

    @Column(name = "assignee_id", nullable = false, length = 64)
    private String assigneeId;

    @Column(name = "assignee_role", nullable = false, length = 32)
    private String assigneeRole = "NGUOI_PHU_TRACH_DA";

    @Column(name = "stakeholder_notes", columnDefinition = "TEXT")
    private String stakeholderNotes = "";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "documents_json")
    private List<Map<String, Object>> documents = new ArrayList<>();

    @Column(name = "acceptance_status", nullable = false, length = 32)
    private String acceptanceStatus = "not_started";

    @Column(name = "completed_at", length = 64)
    private String completedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getAssigneeId() { return assigneeId; }
    public void setAssigneeId(String assigneeId) { this.assigneeId = assigneeId; }
    public String getAssigneeRole() { return assigneeRole; }
    public void setAssigneeRole(String assigneeRole) { this.assigneeRole = assigneeRole; }
    public String getStakeholderNotes() { return stakeholderNotes; }
    public void setStakeholderNotes(String stakeholderNotes) { this.stakeholderNotes = stakeholderNotes; }
    public List<Map<String, Object>> getDocuments() { return documents; }
    public void setDocuments(List<Map<String, Object>> documents) { this.documents = documents != null ? documents : new ArrayList<>(); }
    public String getAcceptanceStatus() { return acceptanceStatus; }
    public void setAcceptanceStatus(String acceptanceStatus) { this.acceptanceStatus = acceptanceStatus; }
    public String getCompletedAt() { return completedAt; }
    public void setCompletedAt(String completedAt) { this.completedAt = completedAt; }
}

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
        name = "daily_tasks",
        indexes = {
                @Index(name = "idx_daily_tasks_status", columnList = "status"),
                @Index(name = "idx_daily_tasks_assignee", columnList = "assignee_id"),
                @Index(name = "idx_daily_tasks_created_date", columnList = "created_date")
        }
)
public class DailyTaskEntity {
    @Id
    @Column(length = 64)
    private String id;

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

    @Column(nullable = false, length = 32)
    private String priority = "medium";

    @Column(nullable = false, length = 32)
    private String status = "backlog";

    @Column(name = "created_date", nullable = false, length = 32)
    private String createdDate;

    @Column(name = "due_date", length = 32)
    private String dueDate;

    @Column(name = "claimed_at", length = 64)
    private String claimedAt;

    @Column(name = "completed_at", length = 64)
    private String completedAt;

    @Column(name = "result_note", columnDefinition = "TEXT")
    private String resultNote = "";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "attachments_json")
    private List<Map<String, Object>> attachments = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "handover_docs_json")
    private List<Map<String, Object>> handoverDocs = new ArrayList<>();

    @Column(name = "source_ticket_id", length = 64)
    private String sourceTicketId;

    @Column(name = "source_ticket_code", length = 64)
    private String sourceTicketCode;

    @Column(name = "source_ticket_content", columnDefinition = "TEXT")
    private String sourceTicketContent = "";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "source_ticket_attachments_json")
    private List<Map<String, Object>> sourceTicketAttachments = new ArrayList<>();

    @Column(name = "created_by", length = 64)
    private String createdBy;

    @Column(name = "created_at", nullable = false, length = 64)
    private String createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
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
    public String getPriority() { return priority; }
    public void setPriority(String priority) { this.priority = priority != null && !priority.isBlank() ? priority : "medium"; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status != null && !status.isBlank() ? status : "backlog"; }
    public String getCreatedDate() { return createdDate; }
    public void setCreatedDate(String createdDate) { this.createdDate = createdDate; }
    public String getDueDate() { return dueDate; }
    public void setDueDate(String dueDate) { this.dueDate = dueDate; }
    public String getClaimedAt() { return claimedAt; }
    public void setClaimedAt(String claimedAt) { this.claimedAt = claimedAt; }
    public String getCompletedAt() { return completedAt; }
    public void setCompletedAt(String completedAt) { this.completedAt = completedAt; }
    public String getResultNote() { return resultNote; }
    public void setResultNote(String resultNote) { this.resultNote = resultNote != null ? resultNote : ""; }
    public List<Map<String, Object>> getAttachments() { return attachments; }
    public void setAttachments(List<Map<String, Object>> attachments) { this.attachments = attachments != null ? attachments : new ArrayList<>(); }
    public List<Map<String, Object>> getHandoverDocs() { return handoverDocs; }
    public void setHandoverDocs(List<Map<String, Object>> handoverDocs) { this.handoverDocs = handoverDocs != null ? handoverDocs : new ArrayList<>(); }
    public String getSourceTicketId() { return sourceTicketId; }
    public void setSourceTicketId(String sourceTicketId) { this.sourceTicketId = sourceTicketId; }
    public String getSourceTicketCode() { return sourceTicketCode; }
    public void setSourceTicketCode(String sourceTicketCode) { this.sourceTicketCode = sourceTicketCode; }
    public String getSourceTicketContent() { return sourceTicketContent; }
    public void setSourceTicketContent(String sourceTicketContent) { this.sourceTicketContent = sourceTicketContent != null ? sourceTicketContent : ""; }
    public List<Map<String, Object>> getSourceTicketAttachments() { return sourceTicketAttachments; }
    public void setSourceTicketAttachments(List<Map<String, Object>> sourceTicketAttachments) { this.sourceTicketAttachments = sourceTicketAttachments != null ? sourceTicketAttachments : new ArrayList<>(); }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}

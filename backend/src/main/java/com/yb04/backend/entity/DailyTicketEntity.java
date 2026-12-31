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
        name = "daily_tickets",
        indexes = {
                @Index(name = "idx_daily_tickets_created_at", columnList = "created_at"),
                @Index(name = "idx_daily_tickets_created_by", columnList = "created_by")
        }
)
public class DailyTicketEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 64)
    private String code;

    @Column(columnDefinition = "TEXT")
    private String content = "";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "attachments_json")
    private List<Map<String, Object>> attachments = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "linked_tasks_json")
    private List<Map<String, Object>> linkedTasks = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "mentioned_user_ids_json")
    private List<String> mentionedUserIds = new ArrayList<>();

    @Column(name = "created_by", length = 64)
    private String createdBy;

    @Column(name = "created_by_name", length = 160)
    private String createdByName = "";

    @Column(name = "created_at", nullable = false, length = 64)
    private String createdAt;

    @Column(name = "updated_at", length = 64)
    private String updatedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getContent() { return content; }
    public void setContent(String content) { this.content = content != null ? content : ""; }
    public List<Map<String, Object>> getAttachments() { return attachments; }
    public void setAttachments(List<Map<String, Object>> attachments) { this.attachments = attachments != null ? attachments : new ArrayList<>(); }
    public List<Map<String, Object>> getLinkedTasks() { return linkedTasks; }
    public void setLinkedTasks(List<Map<String, Object>> linkedTasks) { this.linkedTasks = linkedTasks != null ? linkedTasks : new ArrayList<>(); }
    public List<String> getMentionedUserIds() { return mentionedUserIds; }
    public void setMentionedUserIds(List<String> mentionedUserIds) { this.mentionedUserIds = mentionedUserIds != null ? mentionedUserIds : new ArrayList<>(); }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public String getCreatedByName() { return createdByName; }
    public void setCreatedByName(String createdByName) { this.createdByName = createdByName != null ? createdByName : ""; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
}

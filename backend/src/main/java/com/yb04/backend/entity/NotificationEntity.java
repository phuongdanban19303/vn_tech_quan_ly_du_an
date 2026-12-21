package com.yb04.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

@Entity
@Table(
        name = "notifications",
        indexes = {
                @Index(name = "idx_notifications_recipient_created", columnList = "recipient_user_id, created_at"),
                @Index(name = "idx_notifications_unread", columnList = "recipient_user_id, is_read")
        }
)
public class NotificationEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "recipient_user_id", nullable = false, length = 64)
    private String recipientUserId;

    @Column(name = "event_type", nullable = false, length = 48)
    private String eventType;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String message = "";

    @Column(name = "target_type", nullable = false, length = 32)
    private String targetType = "PROJECT_TASK";

    @Column(name = "target_id", length = 64)
    private String targetId;

    @Column(name = "project_id", length = 64)
    private String projectId;

    @Column(name = "is_read", nullable = false)
    private Boolean isRead = false;

    @Column(name = "dedupe_key", unique = true, length = 160)
    private String dedupeKey;

    @Column(name = "created_at", nullable = false, length = 64)
    private String createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getRecipientUserId() { return recipientUserId; }
    public void setRecipientUserId(String recipientUserId) { this.recipientUserId = recipientUserId; }
    public String getEventType() { return eventType; }
    public void setEventType(String eventType) { this.eventType = eventType; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message != null ? message : ""; }
    public String getTargetType() { return targetType; }
    public void setTargetType(String targetType) { this.targetType = targetType != null ? targetType : "PROJECT_TASK"; }
    public String getTargetId() { return targetId; }
    public void setTargetId(String targetId) { this.targetId = targetId; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public Boolean getIsRead() { return isRead; }
    public void setIsRead(Boolean isRead) { this.isRead = Boolean.TRUE.equals(isRead); }
    public String getDedupeKey() { return dedupeKey; }
    public void setDedupeKey(String dedupeKey) { this.dedupeKey = dedupeKey; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}

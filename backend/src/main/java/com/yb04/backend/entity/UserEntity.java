package com.yb04.backend.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

@Entity
@Table(
        name = "users",
        indexes = {
                @Index(name = "idx_users_active_role", columnList = "active, system_role"),
                @Index(name = "idx_users_email", columnList = "email"),
                @Index(name = "idx_users_username", columnList = "username")
        }
)
public class UserEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "full_name", nullable = false)
    private String fullName;

    private String phone = "";
    private String email = "";
    private String username = "";

    @JsonIgnore
    @Column(name = "password_hash", length = 128)
    private String passwordHash = "";

    @Column(name = "system_role", nullable = false, length = 32)
    private String systemRole = "STAFF";

    @Column(nullable = false)
    private Boolean active = true;

    @Column(name = "telegram_username", nullable = false, length = 64)
    private String telegramUsername = "";

    @Column(name = "telegram_chat_id", nullable = false, length = 64)
    private String telegramChatId = "";

    @Column(name = "must_change_password", nullable = false)
    private Boolean mustChangePassword = false;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public String getSystemRole() { return systemRole; }
    public void setSystemRole(String systemRole) { this.systemRole = systemRole != null && !systemRole.isBlank() ? systemRole.toUpperCase() : "STAFF"; }
    public Boolean getActive() { return active; }
    public void setActive(Boolean active) { this.active = active; }

    public String getTelegramUsername() { return telegramUsername; }
    public void setTelegramUsername(String telegramUsername) { this.telegramUsername = telegramUsername; }

    public String getTelegramChatId() { return telegramChatId; }
    public void setTelegramChatId(String telegramChatId) { this.telegramChatId = telegramChatId; }

    public Boolean getMustChangePassword() { return mustChangePassword; }
    public void setMustChangePassword(Boolean mustChangePassword) { this.mustChangePassword = Boolean.TRUE.equals(mustChangePassword); }
}

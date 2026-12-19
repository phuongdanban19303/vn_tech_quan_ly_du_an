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
        name = "location_nodes",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_location_nodes_project_code", columnNames = {"project_id", "code"})
        },
        indexes = {
                @Index(name = "idx_location_nodes_project_parent", columnList = "project_id, parent_id")
        }
)
public class LocationNodeEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "project_id", nullable = false, length = 64)
    private String projectId;

    @Column(name = "parent_id", length = 64)
    private String parentId;

    @Column(nullable = false, length = 64)
    private String code;

    @Column(nullable = false)
    private String name;

    @Column(name = "level_type", nullable = false, length = 32)
    private String levelType;

    @Column(columnDefinition = "TEXT")
    private String address = "";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "contacts_json")
    private List<Map<String, Object>> contacts = new ArrayList<>();

    @Column(nullable = false)
    private Boolean active = true;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getParentId() { return parentId; }
    public void setParentId(String parentId) { this.parentId = parentId; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getLevelType() { return levelType; }
    public void setLevelType(String levelType) { this.levelType = levelType; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public List<Map<String, Object>> getContacts() { return contacts; }
    public void setContacts(List<Map<String, Object>> contacts) { this.contacts = contacts != null ? contacts : new ArrayList<>(); }
    public Boolean getActive() { return active; }
    public void setActive(Boolean active) { this.active = active; }
}

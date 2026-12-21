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
        name = "procurement_batches",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_procurement_batches_project_code", columnNames = {"project_id", "code"})
        },
        indexes = {
                @Index(name = "idx_procurement_batches_project_status", columnList = "project_id, status")
        }
)
public class ProcurementBatchEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "project_id", nullable = false, length = 64)
    private String projectId;

    @Column(nullable = false, length = 64)
    private String code;

    @Column(name = "batch_name", length = 255)
    private String batchName = "";

    @Column(name = "origin_scope", nullable = false, length = 32)
    private String originScope = "DOMESTIC_VN";

    @Column(name = "requires_installation", nullable = false)
    private Boolean requiresInstallation = true;

    @Column(name = "quantity_summary", length = 255)
    private String quantitySummary = "";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "item_list_file_json")
    private Map<String, Object> itemListFile;

    @Column(name = "assignee_id", nullable = false, length = 64)
    private String assigneeId;

    @Column(name = "assignee_role", nullable = false, length = 32)
    private String assigneeRole = "NGUOI_MUA_HANG";

    @Column(name = "supplier_id", nullable = false, length = 64)
    private String supplierId;

    @Column(name = "supplier_contact_name")
    private String supplierContactName = "";

    @Column(name = "supplier_contact_phone", length = 64)
    private String supplierContactPhone = "";

    @Column(name = "route_note", columnDefinition = "TEXT")
    private String routeNote = "";

    @Column(name = "hub_location_note", columnDefinition = "TEXT")
    private String hubLocationNote = "";

    @Column(name = "delivery_destination_type", nullable = false, columnDefinition = "VARCHAR(32) DEFAULT 'OTHER_HUB' NOT NULL")
    private String deliveryDestinationType = "OTHER_HUB";

    @Column(name = "destination_location_node_id", length = 64)
    private String destinationLocationNodeId;

    @Column(name = "destination_contact_name", columnDefinition = "VARCHAR(255) DEFAULT ''")
    private String destinationContactName = "";

    @Column(name = "destination_contact_phone", columnDefinition = "VARCHAR(64) DEFAULT ''")
    private String destinationContactPhone = "";

    @Column(name = "total_amount", nullable = false, columnDefinition = "DOUBLE PRECISION DEFAULT 0 NOT NULL")
    private Double totalAmount = 0.0;

    @Column(name = "ordered_at", nullable = false, length = 64)
    private String orderedAt;

    @Column(name = "supplier_promised_at", length = 64)
    private String supplierPromisedAt;

    @Column(name = "received_at", length = 64)
    private String receivedAt;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "items_json")
    private List<Map<String, Object>> items = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "documents_json")
    private List<Map<String, Object>> documents = new ArrayList<>();

    @Column(name = "tax_type", nullable = false, columnDefinition = "VARCHAR(32) DEFAULT 'VAT' NOT NULL")
    private String taxType = "VAT";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "expected_doc_types_json")
    private List<String> expectedDocTypes = new ArrayList<>();

    @Column(name = "has_warranty", nullable = false, columnDefinition = "BOOLEAN DEFAULT FALSE NOT NULL")
    private Boolean hasWarranty = false;

    @Column(nullable = false, length = 32)
    private String status = "ordered";

    @Column(columnDefinition = "TEXT")
    private String note = "";

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getBatchName() { return batchName; }
    public void setBatchName(String batchName) { this.batchName = batchName != null ? batchName : ""; }
    public String getOriginScope() { return originScope; }
    public void setOriginScope(String originScope) { this.originScope = originScope != null ? originScope : "DOMESTIC_VN"; }
    public Boolean getRequiresInstallation() { return requiresInstallation; }
    public void setRequiresInstallation(Boolean requiresInstallation) { this.requiresInstallation = requiresInstallation != null ? requiresInstallation : true; }
    public String getQuantitySummary() { return quantitySummary; }
    public void setQuantitySummary(String quantitySummary) { this.quantitySummary = quantitySummary != null ? quantitySummary : ""; }
    public Map<String, Object> getItemListFile() { return itemListFile; }
    public void setItemListFile(Map<String, Object> itemListFile) { this.itemListFile = itemListFile; }
    public String getAssigneeId() { return assigneeId; }
    public void setAssigneeId(String assigneeId) { this.assigneeId = assigneeId; }
    public String getAssigneeRole() { return assigneeRole; }
    public void setAssigneeRole(String assigneeRole) { this.assigneeRole = assigneeRole; }
    public String getSupplierId() { return supplierId; }
    public void setSupplierId(String supplierId) { this.supplierId = supplierId; }
    public String getSupplierContactName() { return supplierContactName; }
    public void setSupplierContactName(String supplierContactName) { this.supplierContactName = supplierContactName; }
    public String getSupplierContactPhone() { return supplierContactPhone; }
    public void setSupplierContactPhone(String supplierContactPhone) { this.supplierContactPhone = supplierContactPhone; }
    public String getRouteNote() { return routeNote; }
    public void setRouteNote(String routeNote) { this.routeNote = routeNote; }
    public String getHubLocationNote() { return hubLocationNote; }
    public void setHubLocationNote(String hubLocationNote) { this.hubLocationNote = hubLocationNote != null ? hubLocationNote : ""; }
    public String getDeliveryDestinationType() { return deliveryDestinationType; }
    public void setDeliveryDestinationType(String deliveryDestinationType) { this.deliveryDestinationType = deliveryDestinationType != null && !deliveryDestinationType.isBlank() ? deliveryDestinationType : "OTHER_HUB"; }
    public String getDestinationLocationNodeId() { return destinationLocationNodeId; }
    public void setDestinationLocationNodeId(String destinationLocationNodeId) { this.destinationLocationNodeId = destinationLocationNodeId; }
    public String getDestinationContactName() { return destinationContactName; }
    public void setDestinationContactName(String destinationContactName) { this.destinationContactName = destinationContactName != null ? destinationContactName : ""; }
    public String getDestinationContactPhone() { return destinationContactPhone; }
    public void setDestinationContactPhone(String destinationContactPhone) { this.destinationContactPhone = destinationContactPhone != null ? destinationContactPhone : ""; }
    public Double getTotalAmount() { return totalAmount; }
    public void setTotalAmount(Double totalAmount) { this.totalAmount = totalAmount != null ? totalAmount : 0.0; }
    public String getOrderedAt() { return orderedAt; }
    public void setOrderedAt(String orderedAt) { this.orderedAt = orderedAt; }
    public String getSupplierPromisedAt() { return supplierPromisedAt; }
    public void setSupplierPromisedAt(String supplierPromisedAt) { this.supplierPromisedAt = supplierPromisedAt; }
    public String getReceivedAt() { return receivedAt; }
    public void setReceivedAt(String receivedAt) { this.receivedAt = receivedAt; }
    public List<Map<String, Object>> getItems() { return items; }
    public void setItems(List<Map<String, Object>> items) { this.items = items != null ? items : new ArrayList<>(); }
    public List<Map<String, Object>> getDocuments() { return documents; }
    public void setDocuments(List<Map<String, Object>> documents) { this.documents = documents != null ? documents : new ArrayList<>(); }
    public String getTaxType() { return taxType; }
    public void setTaxType(String taxType) { this.taxType = taxType != null && !taxType.isBlank() ? taxType.toUpperCase() : "VAT"; }
    public List<String> getExpectedDocTypes() { return expectedDocTypes; }
    public void setExpectedDocTypes(List<String> expectedDocTypes) { this.expectedDocTypes = expectedDocTypes != null ? expectedDocTypes : new ArrayList<>(); }
    public Boolean getHasWarranty() { return hasWarranty; }
    public void setHasWarranty(Boolean hasWarranty) { this.hasWarranty = Boolean.TRUE.equals(hasWarranty); }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
}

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
        name = "delivery_batches",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_delivery_batches_project_code", columnNames = {"project_id", "code"})
        },
        indexes = {
                @Index(name = "idx_delivery_batches_project_status", columnList = "project_id, status"),
                @Index(name = "idx_delivery_batches_procurement_id", columnList = "procurement_batch_id")
        }
)
public class DeliveryBatchEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "project_id", nullable = false, length = 64)
    private String projectId;

    @Column(nullable = false, length = 64)
    private String code;

    @Column(name = "procurement_batch_id", length = 64)
    private String procurementBatchId;

    @Column(name = "batch_name", length = 255)
    private String batchName = "";

    @Column(name = "requires_installation", nullable = false)
    private Boolean requiresInstallation = true;

    @Column(name = "site_received_percent", nullable = false)
    private Integer siteReceivedPercent = 100;

    @Column(name = "offsite_stored_percent", nullable = false)
    private Integer offsiteStoredPercent = 0;

    @Column(name = "offsite_warehouse_note", columnDefinition = "TEXT")
    private String offsiteWarehouseNote = "";

    @Column(name = "assignee_id", nullable = false, length = 64)
    private String assigneeId;

    @Column(name = "delivery_destination_type", length = 32)
    private String deliveryDestinationType = "DIRECT_TO_SITE";

    @Column(name = "hub_location_note", length = 255)
    private String hubLocationNote = "";

    @Column(name = "location_node_id", length = 64)
    private String locationNodeId;

    @Column(name = "receiver_contact_name")
    private String receiverContactName = "";

    @Column(name = "receiver_contact_phone", length = 64)
    private String receiverContactPhone = "";

    @Column(name = "sender_contact_name")
    private String senderContactName = "";

    @Column(name = "sender_contact_phone", length = 64)
    private String senderContactPhone = "";

    @Column(name = "forward_carrier_id", length = 64)
    private String forwardCarrierId;

    @Column(name = "forward_carrier_name")
    private String forwardCarrierName = "";

    @Column(name = "forward_carrier_phone", length = 64)
    private String forwardCarrierPhone = "";

    @Column(name = "forward_assignee_id", length = 64)
    private String forwardAssigneeId;

    @Column(name = "forward_location_node_id", length = 64)
    private String forwardLocationNodeId;

    @Column(name = "forward_shipping_cost")
    private Double forwardShippingCost = 0.0;

    @Column(name = "forward_planned_at", length = 64)
    private String forwardPlannedAt;

    @Column(name = "forward_status", length = 32)
    private String forwardStatus = "pending";

    @Column(name = "forward_note", columnDefinition = "TEXT")
    private String forwardNote = "";

    @Column(name = "planned_delivery_at", length = 64)
    private String plannedDeliveryAt;

    @Column(name = "delivered_at", length = 64)
    private String deliveredAt;

    @Column(name = "delivery_terms_note", columnDefinition = "TEXT")
    private String deliveryTermsNote = "";

    @Column(name = "incident_note", columnDefinition = "TEXT")
    private String incidentNote = "";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "items_json")
    private List<Map<String, Object>> items = new ArrayList<>();

    @Column(name = "shipping_cost", nullable = false)
    private Double shippingCost = 0.0;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "extra_costs_json")
    private List<Map<String, Object>> extraCosts = new ArrayList<>();

    @Column(name = "total_delivery_cost", nullable = false)
    private Double totalDeliveryCost = 0.0;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "handover_receipt_files_json")
    private List<Map<String, Object>> handoverReceiptFiles = new ArrayList<>();

    @Column(nullable = false, length = 32)
    private String status = "scheduled";

    @Column(name = "created_by", length = 64)
    private String createdBy;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getProcurementBatchId() { return procurementBatchId; }
    public void setProcurementBatchId(String procurementBatchId) { this.procurementBatchId = procurementBatchId; }
    public String getBatchName() { return batchName; }
    public void setBatchName(String batchName) { this.batchName = batchName != null ? batchName : ""; }
    public Boolean getRequiresInstallation() { return requiresInstallation; }
    public void setRequiresInstallation(Boolean requiresInstallation) { this.requiresInstallation = requiresInstallation != null ? requiresInstallation : true; }
    public Integer getSiteReceivedPercent() { return siteReceivedPercent; }
    public void setSiteReceivedPercent(Integer siteReceivedPercent) { this.siteReceivedPercent = siteReceivedPercent != null ? siteReceivedPercent : 100; }
    public Integer getOffsiteStoredPercent() { return offsiteStoredPercent; }
    public void setOffsiteStoredPercent(Integer offsiteStoredPercent) { this.offsiteStoredPercent = offsiteStoredPercent != null ? offsiteStoredPercent : 0; }
    public String getOffsiteWarehouseNote() { return offsiteWarehouseNote; }
    public void setOffsiteWarehouseNote(String offsiteWarehouseNote) { this.offsiteWarehouseNote = offsiteWarehouseNote != null ? offsiteWarehouseNote : ""; }
    public String getAssigneeId() { return assigneeId; }
    public void setAssigneeId(String assigneeId) { this.assigneeId = assigneeId; }
    public String getDeliveryDestinationType() { return deliveryDestinationType; }
    public void setDeliveryDestinationType(String deliveryDestinationType) { this.deliveryDestinationType = deliveryDestinationType; }
    public String getHubLocationNote() { return hubLocationNote; }
    public void setHubLocationNote(String hubLocationNote) { this.hubLocationNote = hubLocationNote; }
    public String getLocationNodeId() { return locationNodeId; }
    public void setLocationNodeId(String locationNodeId) { this.locationNodeId = locationNodeId; }
    public String getReceiverContactName() { return receiverContactName; }
    public void setReceiverContactName(String receiverContactName) { this.receiverContactName = receiverContactName; }
    public String getReceiverContactPhone() { return receiverContactPhone; }
    public void setReceiverContactPhone(String receiverContactPhone) { this.receiverContactPhone = receiverContactPhone; }
    public String getSenderContactName() { return senderContactName; }
    public void setSenderContactName(String senderContactName) { this.senderContactName = senderContactName != null ? senderContactName : ""; }
    public String getSenderContactPhone() { return senderContactPhone; }
    public void setSenderContactPhone(String senderContactPhone) { this.senderContactPhone = senderContactPhone != null ? senderContactPhone : ""; }
    public String getForwardCarrierId() { return forwardCarrierId; }
    public void setForwardCarrierId(String forwardCarrierId) { this.forwardCarrierId = forwardCarrierId; }
    public String getForwardCarrierName() { return forwardCarrierName; }
    public void setForwardCarrierName(String forwardCarrierName) { this.forwardCarrierName = forwardCarrierName != null ? forwardCarrierName : ""; }
    public String getForwardCarrierPhone() { return forwardCarrierPhone; }
    public void setForwardCarrierPhone(String forwardCarrierPhone) { this.forwardCarrierPhone = forwardCarrierPhone != null ? forwardCarrierPhone : ""; }
    public String getForwardAssigneeId() { return forwardAssigneeId; }
    public void setForwardAssigneeId(String forwardAssigneeId) { this.forwardAssigneeId = forwardAssigneeId; }
    public String getForwardLocationNodeId() { return forwardLocationNodeId; }
    public void setForwardLocationNodeId(String forwardLocationNodeId) { this.forwardLocationNodeId = forwardLocationNodeId; }
    public Double getForwardShippingCost() { return forwardShippingCost; }
    public void setForwardShippingCost(Double forwardShippingCost) { this.forwardShippingCost = forwardShippingCost != null ? forwardShippingCost : 0.0; }
    public String getForwardPlannedAt() { return forwardPlannedAt; }
    public void setForwardPlannedAt(String forwardPlannedAt) { this.forwardPlannedAt = forwardPlannedAt; }
    public String getForwardStatus() { return forwardStatus; }
    public void setForwardStatus(String forwardStatus) { this.forwardStatus = forwardStatus != null ? forwardStatus : "pending"; }
    public String getForwardNote() { return forwardNote; }
    public void setForwardNote(String forwardNote) { this.forwardNote = forwardNote != null ? forwardNote : ""; }
    public String getPlannedDeliveryAt() { return plannedDeliveryAt; }
    public void setPlannedDeliveryAt(String plannedDeliveryAt) { this.plannedDeliveryAt = plannedDeliveryAt; }
    public String getDeliveredAt() { return deliveredAt; }
    public void setDeliveredAt(String deliveredAt) { this.deliveredAt = deliveredAt; }
    public String getDeliveryTermsNote() { return deliveryTermsNote; }
    public void setDeliveryTermsNote(String deliveryTermsNote) { this.deliveryTermsNote = deliveryTermsNote; }
    public String getIncidentNote() { return incidentNote; }
    public void setIncidentNote(String incidentNote) { this.incidentNote = incidentNote; }
    public List<Map<String, Object>> getItems() { return items; }
    public void setItems(List<Map<String, Object>> items) { this.items = items != null ? items : new ArrayList<>(); }
    public Double getShippingCost() { return shippingCost; }
    public void setShippingCost(Double shippingCost) { this.shippingCost = shippingCost; }
    public List<Map<String, Object>> getExtraCosts() { return extraCosts; }
    public void setExtraCosts(List<Map<String, Object>> extraCosts) { this.extraCosts = extraCosts != null ? extraCosts : new ArrayList<>(); }
    public Double getTotalDeliveryCost() { return totalDeliveryCost; }
    public void setTotalDeliveryCost(Double totalDeliveryCost) { this.totalDeliveryCost = totalDeliveryCost; }
    public List<Map<String, Object>> getHandoverReceiptFiles() { return handoverReceiptFiles; }
    public void setHandoverReceiptFiles(List<Map<String, Object>> handoverReceiptFiles) { this.handoverReceiptFiles = handoverReceiptFiles != null ? handoverReceiptFiles : new ArrayList<>(); }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
}

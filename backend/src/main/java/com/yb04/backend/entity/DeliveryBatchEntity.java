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
@Table(name = "delivery_batches")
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

    @Column(name = "assignee_id", nullable = false, length = 64)
    private String assigneeId;

    @Column(name = "location_node_id", nullable = false, length = 64)
    private String locationNodeId;

    @Column(name = "receiver_contact_name")
    private String receiverContactName = "";

    @Column(name = "receiver_contact_phone", length = 64)
    private String receiverContactPhone = "";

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

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getProcurementBatchId() { return procurementBatchId; }
    public void setProcurementBatchId(String procurementBatchId) { this.procurementBatchId = procurementBatchId; }
    public String getAssigneeId() { return assigneeId; }
    public void setAssigneeId(String assigneeId) { this.assigneeId = assigneeId; }
    public String getLocationNodeId() { return locationNodeId; }
    public void setLocationNodeId(String locationNodeId) { this.locationNodeId = locationNodeId; }
    public String getReceiverContactName() { return receiverContactName; }
    public void setReceiverContactName(String receiverContactName) { this.receiverContactName = receiverContactName; }
    public String getReceiverContactPhone() { return receiverContactPhone; }
    public void setReceiverContactPhone(String receiverContactPhone) { this.receiverContactPhone = receiverContactPhone; }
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
}

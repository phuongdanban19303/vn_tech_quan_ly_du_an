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
        name = "project_allocations",
        indexes = {
                @Index(name = "idx_project_allocations_project_id", columnList = "project_id"),
                @Index(name = "idx_project_allocations_product_id", columnList = "product_id")
        }
)
public class ProjectAllocationEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "project_id", nullable = false, length = 64)
    private String projectId;

    @Column(name = "product_id", nullable = false, length = 64)
    private String productId;

    @Column(name = "total_qty", nullable = false)
    private Integer totalQty = 0;

    @Column(name = "unit_price_vat", nullable = false)
    private Double unitPriceVat = 0.0;

    @Column(name = "origin_type", nullable = false, length = 32)
    private String originType = "DOMESTIC_VN";

    @Column(name = "requires_installation", nullable = false)
    private Boolean requiresInstallation = true;

    @Column(name = "fulfillment_status", nullable = false, length = 32)
    private String fulfillmentStatus = "pending_purchase";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "contractor_splits_json")
    private List<Map<String, Object>> contractorSplits = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "site_allocations_json")
    private List<Map<String, Object>> siteAllocations = new ArrayList<>();

    @Column(name = "received_qty", nullable = false)
    private Integer receivedQty = 0;

    @Column(nullable = false)
    private Boolean inspected = false;

    @Column(name = "installed_qty", nullable = false)
    private Integer installedQty = 0;

    @Column(columnDefinition = "TEXT")
    private String note = "";

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public Integer getTotalQty() { return totalQty; }
    public void setTotalQty(Integer totalQty) { this.totalQty = totalQty; }
    public Double getUnitPriceVat() { return unitPriceVat; }
    public void setUnitPriceVat(Double unitPriceVat) { this.unitPriceVat = unitPriceVat; }
    public String getOriginType() { return originType; }
    public void setOriginType(String originType) { this.originType = originType; }
    public Boolean getRequiresInstallation() { return requiresInstallation; }
    public void setRequiresInstallation(Boolean requiresInstallation) { this.requiresInstallation = requiresInstallation; }
    public String getFulfillmentStatus() { return fulfillmentStatus; }
    public void setFulfillmentStatus(String fulfillmentStatus) { this.fulfillmentStatus = fulfillmentStatus; }
    public List<Map<String, Object>> getContractorSplits() { return contractorSplits; }
    public void setContractorSplits(List<Map<String, Object>> contractorSplits) { this.contractorSplits = contractorSplits != null ? contractorSplits : new ArrayList<>(); }
    public List<Map<String, Object>> getSiteAllocations() { return siteAllocations; }
    public void setSiteAllocations(List<Map<String, Object>> siteAllocations) { this.siteAllocations = siteAllocations != null ? siteAllocations : new ArrayList<>(); }
    public Integer getReceivedQty() { return receivedQty; }
    public void setReceivedQty(Integer receivedQty) { this.receivedQty = receivedQty; }
    public Boolean getInspected() { return inspected; }
    public void setInspected(Boolean inspected) { this.inspected = inspected; }
    public Integer getInstalledQty() { return installedQty; }
    public void setInstalledQty(Integer installedQty) { this.installedQty = installedQty; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
}

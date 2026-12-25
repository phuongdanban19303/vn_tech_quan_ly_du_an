package com.yb04.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "products")
public class ProductEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 64)
    private String sku;

    @Column(name = "project_id", length = 64)
    private String projectId;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, length = 32)
    private String category;

    private String brand = "";

    @Column(name = "manufacturer_id", length = 64)
    private String manufacturerId;

    private String origin = "";

    @Column(name = "origin_type", nullable = false, length = 32)
    private String originType = "DOMESTIC_VN";

    @Column(name = "default_requires_installation", nullable = false)
    private Boolean defaultRequiresInstallation = true;

    @Column(nullable = false, length = 64)
    private String unit;

    @Column(name = "unit_price_vat", nullable = false)
    private Double unitPriceVat = 0.0;

    @Column(columnDefinition = "TEXT")
    private String note = "";

    @Column(nullable = false)
    private Boolean active = true;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }
    public String getManufacturerId() { return manufacturerId; }
    public void setManufacturerId(String manufacturerId) { this.manufacturerId = manufacturerId; }
    public String getOrigin() { return origin; }
    public void setOrigin(String origin) { this.origin = origin; }
    public String getOriginType() { return originType; }
    public void setOriginType(String originType) { this.originType = originType; }
    public Boolean getDefaultRequiresInstallation() { return defaultRequiresInstallation; }
    public void setDefaultRequiresInstallation(Boolean defaultRequiresInstallation) { this.defaultRequiresInstallation = defaultRequiresInstallation; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public Double getUnitPriceVat() { return unitPriceVat; }
    public void setUnitPriceVat(Double unitPriceVat) { this.unitPriceVat = unitPriceVat; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public Boolean getActive() { return active; }
    public void setActive(Boolean active) { this.active = active; }
}

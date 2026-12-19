package com.yb04.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(
        name = "partners",
        uniqueConstraints = @UniqueConstraint(columnNames = {"type", "code"})
)
public class PartnerEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 64)
    private String code;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, length = 32)
    private String type;

    @Column(name = "tax_code", length = 64)
    private String taxCode = "";

    @Column(columnDefinition = "TEXT")
    private String address = "";

    @Column(name = "payment_account")
    private String paymentAccount = "";

    @Column(columnDefinition = "TEXT")
    private String note = "";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "contacts_json")
    private List<Map<String, Object>> contacts = new ArrayList<>();

    @Column(nullable = false)
    private Boolean active = true;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getTaxCode() { return taxCode; }
    public void setTaxCode(String taxCode) { this.taxCode = taxCode; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getPaymentAccount() { return paymentAccount; }
    public void setPaymentAccount(String paymentAccount) { this.paymentAccount = paymentAccount != null ? paymentAccount : ""; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note != null ? note : ""; }
    public List<Map<String, Object>> getContacts() { return contacts; }
    public void setContacts(List<Map<String, Object>> contacts) { this.contacts = contacts != null ? contacts : new ArrayList<>(); }
    public Boolean getActive() { return active; }
    public void setActive(Boolean active) { this.active = active; }
}

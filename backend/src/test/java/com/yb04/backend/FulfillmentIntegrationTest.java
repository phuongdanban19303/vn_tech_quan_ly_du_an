package com.yb04.backend;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class FulfillmentIntegrationTest {

    @Autowired private MockMvc mockMvc;

    @Test
    void runsFull5StepFulfillmentWithOriginCertificatesWarehouseSplitInstallGateNctmAndAcceptance() throws Exception {
        // Seed users, partners, products, project, leaf location, allocations (1 IMPORTED Có LĐ + 1 DOMESTIC_VN Không LĐ)
        mockMvc.perform(post("/api/users").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"u-f1\",\"fullName\":\"Nguyễn Văn Minh\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/users").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"u-f2\",\"fullName\":\"Trần Thị Hương\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/partners").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"sup-f1\",\"code\":\"SS\",\"name\":\"Samsung\",\"type\":\"SUPPLIER\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/partners").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"ins-f1\",\"code\":\"THO1\",\"name\":\"Đội thợ Minh Đức\",\"type\":\"INSTALLER\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/products").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"p-f-tv\",\"sku\":\"TV-F65\",\"name\":\"TV 65\",\"category\":\"TV\",\"unit\":\"Chiếc\",\"unitPriceVat\":15000000,\"originType\":\"IMPORTED\",\"defaultRequiresInstallation\":true}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/products").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"p-f-cm\",\"sku\":\"CM-F01\",\"name\":\"Chăn màn\",\"category\":\"KHAC\",\"unit\":\"Bộ\",\"unitPriceVat\":450000,\"originType\":\"DOMESTIC_VN\",\"defaultRequiresInstallation\":false}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/projects").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proj-f1\",\"code\":\"F01\",\"name\":\"Dự án 5 Bước\",\"leaderId\":\"u-f1\",\"totalBudget\":1000000000,\"externalCostBudget\":25000000}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/locations").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"loc-f1\",\"projectId\":\"proj-f1\",\"code\":\"DA\",\"name\":\"Điểm A\",\"levelType\":\"FACILITY\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/projects/proj-f1/allocations").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"al-f-tv\",\"productId\":\"p-f-tv\",\"totalQty\":10,\"siteAllocations\":[{\"locationNodeId\":\"loc-f1\",\"qty\":10}]}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/projects/proj-f1/allocations").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"al-f-cm\",\"productId\":\"p-f-cm\",\"totalQty\":50,\"siteAllocations\":[{\"locationNodeId\":\"loc-f1\",\"qty\":50}]}")).andExpect(status().isOk());

        // Step 1: Procurement mixed batch -> blocks received without HD_VAO + CO_CQ + GTCNXX
        mockMvc.perform(post("/api/projects/proj-f1/procurements").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proc-f1\",\"code\":\"NM-01\",\"assigneeId\":\"u-f2\",\"assigneeRole\":\"KE_TOAN_MUA_HANG\",\"supplierId\":\"sup-f1\",\"orderedAt\":\"2026-12-01\",\"supplierPromisedAt\":\"2026-12-08\",\"items\":[{\"allocationId\":\"al-f-tv\",\"qty\":10},{\"allocationId\":\"al-f-cm\",\"qty\":50}]}"))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/projects/proj-f1/procurements/proc-f1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"received\",\"receivedAt\":\"2026-12-07\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MISSING_ORIGIN_CERTIFICATE"));

        for (String docType : new String[]{"HD_VAO", "CO_CQ", "GTCNXX"}) {
            mockMvc.perform(post("/api/projects/proj-f1/procurements/proc-f1/files").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"docType\":\"" + docType + "\",\"fileName\":\"" + docType + ".pdf\",\"sizeBytes\":2048,\"uploadedBy\":\"u-f2\"}"))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(patch("/api/projects/proj-f1/procurements/proc-f1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"received\",\"receivedAt\":\"2026-12-07\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("received"));

        // Step 2: Invalid split -> 400 INVALID_SPLIT_QTY; valid 50/50 split + auto totalDeliveryCost + require receipt
        mockMvc.perform(post("/api/projects/proj-f1/deliveries").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"GN-BAD\",\"assigneeId\":\"u-f1\",\"locationNodeId\":\"loc-f1\",\"items\":[{\"allocationId\":\"al-f-cm\",\"totalDeliveredQty\":50,\"siteReceivedQty\":20,\"offsiteStoredQty\":10}]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SPLIT_QTY"));

        mockMvc.perform(post("/api/projects/proj-f1/deliveries").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"del-f1\",\"code\":\"GN-01\",\"assigneeId\":\"u-f1\",\"locationNodeId\":\"loc-f1\",\"incidentNote\":\"Điểm A chứa 50%, gửi 50% kho phụ\",\"shippingCost\":3000000,\"extraCosts\":[{\"name\":\"Phí kho phụ\",\"amount\":1200000}],\"items\":[{\"allocationId\":\"al-f-cm\",\"totalDeliveredQty\":50,\"siteReceivedQty\":25,\"offsiteStoredQty\":25,\"offsiteWarehouseNote\":\"Kho Ba Vì\"},{\"allocationId\":\"al-f-tv\",\"totalDeliveredQty\":10,\"siteReceivedQty\":10,\"offsiteStoredQty\":0}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalDeliveryCost").value(4200000.0));

        mockMvc.perform(patch("/api/projects/proj-f1/deliveries/del-f1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"delivered\",\"deliveredAt\":\"2026-12-10\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MISSING_REQUIRED_FILE"));

        mockMvc.perform(post("/api/projects/proj-f1/deliveries/del-f1/files").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"BB-GN.pdf\",\"sizeBytes\":2048,\"uploadedBy\":\"u-f1\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/projects/proj-f1/deliveries/del-f1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"delivered\",\"deliveredAt\":\"2026-12-10\"}"))
                .andExpect(status().isOk());

        // Step 3 Gate verified: Không LĐ (al-f-cm) -> completed, Có LĐ (al-f-tv) -> waiting_installation
        mockMvc.perform(get("/api/projects/proj-f1/allocations"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id=='al-f-cm')].fulfillmentStatus").value("completed"))
                .andExpect(jsonPath("$[?(@.id=='al-f-tv')].fulfillmentStatus").value("waiting_installation"));

        // Step 4: Block Không LĐ (409 INSTALLATION_NOT_REQUIRED), enforce NCTM commitment & 3 statuses
        mockMvc.perform(post("/api/projects/proj-f1/constructions").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"TC-BAD\",\"assigneeId\":\"u-f1\",\"locationNodeId\":\"loc-f1\",\"items\":[{\"allocationId\":\"al-f-cm\",\"qty\":50}]}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INSTALLATION_NOT_REQUIRED"));

        mockMvc.perform(post("/api/projects/proj-f1/constructions").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"con-f1\",\"code\":\"TC-01\",\"assigneeId\":\"u-f1\",\"locationNodeId\":\"loc-f1\",\"installerId\":\"ins-f1\",\"usesExternalWorkers\":true,\"externalWorkers\":[{\"fullName\":\"Thợ A\",\"phone\":\"0988777666\"}],\"laborCost\":10000000,\"allowanceExtraCosts\":[{\"name\":\"Phụ cấp đi lại\",\"amount\":1500000}],\"items\":[{\"allocationId\":\"al-f-tv\",\"qty\":10}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalConstructionCost").value(11500000.0));

        mockMvc.perform(patch("/api/projects/proj-f1/constructions/con-f1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"constructionStatus\":\"tam_dung\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CONSTRUCTION_STATUS"));

        mockMvc.perform(patch("/api/projects/proj-f1/constructions/con-f1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"constructionStatus\":\"da_xong\",\"completedAt\":\"2026-12-14\",\"handoverConfirmed\":true}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MISSING_NCTM_COMMITMENT"));

        mockMvc.perform(post("/api/projects/proj-f1/constructions/con-f1/commitment-files").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"Cam-ket-NCTM.pdf\",\"sizeBytes\":2048,\"uploadedBy\":\"u-f1\"}"))
                .andExpect(status().isOk());

        // Step 5: Block complete while Step 4 still dang_nhan_lam, approve 3 docs, finish Step 4 -> complete Step 5
        mockMvc.perform(get("/api/projects/proj-f1/acceptance"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.documents.length()").value(3));

        for (String suffix : new String[]{"hd", "bbbg", "cocq"}) {
            String docId = "accdoc-proj-f1-" + suffix;
            mockMvc.perform(post("/api/projects/proj-f1/acceptance/documents/" + docId + "/files").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"fileName\":\"" + suffix + ".pdf\",\"sizeBytes\":1500,\"uploadedBy\":\"u-f2\"}"))
                    .andExpect(status().isOk());
            mockMvc.perform(patch("/api/projects/proj-f1/acceptance/documents/" + docId).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"approvalStatus\":\"da_duoc_duyet\",\"reviewerId\":\"u-f1\"}"))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(patch("/api/projects/proj-f1/acceptance").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"complete\":true}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONSTRUCTION_NOT_COMPLETED"));

        mockMvc.perform(patch("/api/projects/proj-f1/constructions/con-f1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"constructionStatus\":\"da_xong\",\"completedAt\":\"2026-12-14\",\"handoverConfirmed\":true}"))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/projects/proj-f1/acceptance").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assigneeId\":\"u-f2\",\"assigneeRole\":\"KE_TOAN\",\"complete\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.acceptanceStatus").value("completed"));
    }

    @Test
    void runsBatchFirst5StepsWithoutIndividualProductsAndValidatesBatchFunnel() throws Exception {
        mockMvc.perform(post("/api/users").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"u-bf1\",\"fullName\":\"Nguyễn Văn Minh\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/partners").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"sup-bf1\",\"code\":\"SSBF\",\"name\":\"Samsung VN\",\"type\":\"SUPPLIER\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/projects").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proj-bf1\",\"code\":\"BF01\",\"name\":\"Dự án Quản lý Theo Lô\",\"leaderId\":\"u-bf1\",\"totalBudget\":800000000,\"externalCostBudget\":30000000}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/locations").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"loc-bf1\",\"projectId\":\"proj-bf1\",\"code\":\"DA\",\"name\":\"Điểm A\",\"levelType\":\"FACILITY\"}")).andExpect(status().isOk());

        // Step 1: 1 Lô Không LĐ (SX VN) + 1 Lô Có LĐ (Nhập khẩu) - không cần sản phẩm lẻ
        mockMvc.perform(post("/api/projects/proj-bf1/procurements").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proc-bf-cm\",\"code\":\"NM-CM\",\"batchName\":\"Lô Chăn màn bán trú\",\"originScope\":\"DOMESTIC_VN\",\"requiresInstallation\":false,\"quantitySummary\":\"379 bộ\",\"assigneeId\":\"u-bf1\",\"supplierId\":\"sup-bf1\",\"orderedAt\":\"2026-12-01\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.batchName").value("Lô Chăn màn bán trú"))
                .andExpect(jsonPath("$.originScope").value("DOMESTIC_VN"))
                .andExpect(jsonPath("$.requiresInstallation").value(false));

        mockMvc.perform(post("/api/projects/proj-bf1/procurements").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proc-bf-tv\",\"code\":\"NM-TV\",\"batchName\":\"Lô Smart TV 65 inch\",\"originScope\":\"IMPORTED\",\"requiresInstallation\":true,\"quantitySummary\":\"77 chiếc\",\"assigneeId\":\"u-bf1\",\"supplierId\":\"sup-bf1\",\"orderedAt\":\"2026-12-01\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.originScope").value("IMPORTED"));

        // Chốt Lô TV thiếu CO_CQ -> 400 MISSING_ORIGIN_CERTIFICATE
        mockMvc.perform(post("/api/projects/proj-bf1/procurements/proc-bf-tv/files").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"docType\":\"HD_VAO\",\"fileName\":\"HD-TV.pdf\",\"sizeBytes\":1024,\"uploadedBy\":\"u-bf1\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/projects/proj-bf1/procurements/proc-bf-tv").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"received\",\"receivedAt\":\"2026-12-05\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MISSING_ORIGIN_CERTIFICATE"));

        mockMvc.perform(post("/api/projects/proj-bf1/procurements/proc-bf-tv/files").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"docType\":\"CO_CQ\",\"fileName\":\"COCQ-TV.pdf\",\"sizeBytes\":2048,\"uploadedBy\":\"u-bf1\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/projects/proj-bf1/procurements/proc-bf-tv").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"received\",\"receivedAt\":\"2026-12-05\"}"))
                .andExpect(status().isOk());

        // Step 2: Chia kho tạm 50% / 50% theo % cho Lô Chăn màn (tự kế thừa batchName & Không LĐ)
        mockMvc.perform(post("/api/projects/proj-bf1/deliveries").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"GN-BAD\",\"procurementBatchId\":\"proc-bf-cm\",\"assigneeId\":\"u-bf1\",\"locationNodeId\":\"loc-bf1\",\"siteReceivedPercent\":60,\"offsiteStoredPercent\":20}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SPLIT_QTY"));

        mockMvc.perform(post("/api/projects/proj-bf1/deliveries").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"del-bf-cm\",\"code\":\"GN-CM\",\"procurementBatchId\":\"proc-bf-cm\",\"assigneeId\":\"u-bf1\",\"locationNodeId\":\"loc-bf1\",\"siteReceivedPercent\":50,\"offsiteStoredPercent\":50,\"offsiteWarehouseNote\":\"50% gửi kho Ba Vì\",\"shippingCost\":2000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.batchName").value("Lô Chăn màn bán trú"))
                .andExpect(jsonPath("$.requiresInstallation").value(false))
                .andExpect(jsonPath("$.offsiteStoredPercent").value(50));

        mockMvc.perform(post("/api/projects/proj-bf1/deliveries/del-bf-cm/files").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"BB-CM.pdf\",\"sizeBytes\":1024,\"uploadedBy\":\"u-bf1\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/projects/proj-bf1/deliveries/del-bf-cm").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"delivered\",\"deliveredAt\":\"2026-12-08\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/projects/proj-bf1/deliveries").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"del-bf-tv\",\"code\":\"GN-TV\",\"procurementBatchId\":\"proc-bf-tv\",\"assigneeId\":\"u-bf1\",\"locationNodeId\":\"loc-bf1\",\"shippingCost\":1500000}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/projects/proj-bf1/deliveries/del-bf-tv/files").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"BB-TV.pdf\",\"sizeBytes\":1024,\"uploadedBy\":\"u-bf1\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/projects/proj-bf1/deliveries/del-bf-tv").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"delivered\",\"deliveredAt\":\"2026-12-08\"}"))
                .andExpect(status().isOk());

        // Step 4: Chặn tạo phiếu thi công cho Lô Không LĐ (409 INSTALLATION_NOT_REQUIRED)
        mockMvc.perform(post("/api/projects/proj-bf1/constructions").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"TC-BAD\",\"deliveryBatchId\":\"del-bf-cm\",\"assigneeId\":\"u-bf1\",\"locationNodeId\":\"loc-bf1\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INSTALLATION_NOT_REQUIRED"));

        // Tạo phiếu thi công cho Lô TV Có LĐ (tự kế thừa workTitle)
        mockMvc.perform(post("/api/projects/proj-bf1/constructions").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"con-bf-tv\",\"code\":\"TC-TV\",\"deliveryBatchId\":\"del-bf-tv\",\"assigneeId\":\"u-bf1\",\"locationNodeId\":\"loc-bf1\",\"laborCost\":6000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workTitle").value("Lô Smart TV 65 inch"));

        mockMvc.perform(patch("/api/projects/proj-bf1/constructions/con-bf-tv").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"constructionStatus\":\"da_xong\",\"completedAt\":\"2026-12-12\",\"handoverConfirmed\":true}"))
                .andExpect(status().isOk());

        // Verify Overview Report Batch Funnel
        mockMvc.perform(get("/api/projects/proj-bf1/overview-report").param("now", "2026-12-16T10:00:00+07:00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.goodsFunnel.unitMode").value("BATCH"))
                .andExpect(jsonPath("$.goodsFunnel.totalBatches").value(2))
                .andExpect(jsonPath("$.goodsFunnel.deliveredBatches").value(2))
                .andExpect(jsonPath("$.goodsFunnel.offsiteStoredBatches").value(1))
                .andExpect(jsonPath("$.goodsFunnel.nonInstallDoneBatches").value(1))
                .andExpect(jsonPath("$.goodsFunnel.installDoneBatches").value(1));
    }
}

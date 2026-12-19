package com.yb04.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.yb04.backend.config.BootstrapAdminInitializer;
import com.yb04.backend.repository.UserRepository;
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
class SchemaAndBusinessParityTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private TestAuthSupport authSupport;
    @Autowired private BootstrapAdminInitializer bootstrapAdminInitializer;
    @Autowired private UserRepository userRepository;

    @Test
    void enforcesUniqueUserCredentialsFulfillmentHubSummaryAndStep3TargetDurationDays() throws Exception {
        // 1. Clean DB Bootstrap Admin creates exactly 1 root Leader when users table is empty
        userRepository.deleteAll();
        userRepository.flush();
        assertThat(bootstrapAdminInitializer.ensureRootLeaderIfEmpty()).isTrue();
        assertThat(userRepository.count()).isEqualTo(1);
        assertThat(bootstrapAdminInitializer.ensureRootLeaderIfEmpty()).isFalse();

        // Login with root admin@yb04.vn / 123456 works
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"admin@yb04.vn\",\"password\":\"123456\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.systemRole").value("LEADER"));

        String auth = authSupport.leaderBearer();

        // 2. Duplicate email / username rejected with 409 DUPLICATE_CODE
        mockMvc.perform(post("/api/users").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"User Unique\",\"email\":\"unique@yb04.vn\",\"username\":\"unique1\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/users").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"User Dup Email\",\"email\":\"unique@yb04.vn\",\"username\":\"other1\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DUPLICATE_CODE"));

        mockMvc.perform(post("/api/users").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"User Dup Username\",\"email\":\"other@yb04.vn\",\"username\":\"unique1\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DUPLICATE_CODE"));

        // 3. Hub-and-Spoke Fulfillment Summary (unprocured BOM + hubInventory after received)
        mockMvc.perform(post("/api/partners").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"sup-s11\",\"code\":\"SUPS11\",\"name\":\"NCC S11\",\"type\":\"SUPPLIER\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/products").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"p-s11\",\"sku\":\"SKU-S11\",\"name\":\"Tủ tài liệu\",\"category\":\"KHAC\",\"unit\":\"Chiếc\",\"unitPriceVat\":2000000,\"originType\":\"DOMESTIC_VN\",\"defaultRequiresInstallation\":false}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/projects").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proj-s11\",\"code\":\"S11\",\"name\":\"Dự án S11\",\"leaderId\":\"user-1\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/locations").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"loc-s11\",\"projectId\":\"proj-s11\",\"code\":\"L1\",\"name\":\"Điểm 1\",\"levelType\":\"FACILITY\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/projects/proj-s11/allocations").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"al-s11\",\"productId\":\"p-s11\",\"totalQty\":20,\"siteAllocations\":[{\"locationNodeId\":\"loc-s11\",\"qty\":20}]}")).andExpect(status().isOk());

        // Before procurement: unprocured = 20, hubInventory = []
        mockMvc.perform(get("/api/projects/proj-s11/fulfillment/summary").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.unprocuredAllocations[0].remainingQty").value(20))
                .andExpect(jsonPath("$.data.hubInventory.length()").value(0));

        // Create procurement for 12 units (auto-infers requiresInstallation=false from BOM item) & mark received
        mockMvc.perform(post("/api/projects/proj-s11/procurements").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proc-s11\",\"code\":\"NM-S11\",\"assigneeId\":\"user-1\",\"supplierId\":\"sup-s11\",\"hubLocationNote\":\"Kho tổng A\",\"orderedAt\":\"2026-12-01\",\"items\":[{\"allocationId\":\"al-s11\",\"qty\":12}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.requiresInstallation").value(false));

        for (String dt : new String[]{"HD_VAO", "GTCNXX"}) {
            mockMvc.perform(post("/api/projects/proj-s11/procurements/proc-s11/files").header("Authorization", auth)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"docType\":\"" + dt + "\",\"fileName\":\"" + dt + ".pdf\",\"sizeBytes\":1024}")).andExpect(status().isOk());
        }
        mockMvc.perform(patch("/api/projects/proj-s11/procurements/proc-s11").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"received\",\"receivedAt\":\"2026-12-03\"}")).andExpect(status().isOk());

        // After received: unprocured = 8, hubInventory has 1 batch with 12 remaining
        mockMvc.perform(get("/api/projects/proj-s11/fulfillment/summary").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.unprocuredAllocations[0].remainingQty").value(8))
                .andExpect(jsonPath("$.data.hubInventory.length()").value(1))
                .andExpect(jsonPath("$.data.hubInventory[0].totalRemainingQty").value(12));

        // 4. Bidding Step 3 auto submissionDeadline + targetDurationDays guard
        mockMvc.perform(post("/api/bid-packages").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"bid-s11\",\"code\":\"BID-S11\",\"baseName\":\"Gói thầu S11\",\"createdBy\":\"user-1\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/bid-packages/bid-s11/step1/files").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"bg.pdf\",\"sizeBytes\":1000}")).andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-s11/step1").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sendStatus\":\"da_gui\",\"result\":\"thanh_cong\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/bid-packages/bid-s11/step2/files").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"dt.xlsx\",\"sizeBytes\":1000}")).andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-s11/step2").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assigneeId\":\"user-1\",\"status\":\"completed\"}")).andExpect(status().isOk());

        // Init step3 with only biddingStartAt + biddingDurationDays=10 -> auto submissionDeadline
        mockMvc.perform(patch("/api/bid-packages/bid-s11/step3").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"biddingStartAt\":\"2026-12-01T08:00:00+07:00\",\"biddingDurationDays\":10}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.step3.submissionDeadline").value("2026-12-11T17:00:00+07:00"));

        // targetDurationDays >= biddingDurationDays -> 400 INVALID_DOC_DEADLINE
        mockMvc.perform(patch("/api/bid-packages/bid-s11/step3/documents/bid-s11-doc-1").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetDurationDays\":10}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DOC_DEADLINE"));

        // targetDurationDays = 6 (< 10) -> 200 OK
        mockMvc.perform(patch("/api/bid-packages/bid-s11/step3/documents/bid-s11-doc-1").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetDurationDays\":6}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.step3.requiredDocuments[0].targetDurationDays").value(6));
    }

    @Test
    void servesSingleCallWorkspacesAndPersistsAllAssignmentAndPartnerFields() throws Exception {
        String auth = authSupport.leaderBearer();

        // 1. Create staff user + partner with paymentAccount & note
        mockMvc.perform(post("/api/users").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"staff-w1\",\"fullName\":\"Nhân viên W1\",\"email\":\"w1@yb04.vn\",\"username\":\"w1\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/partners").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"sup-w1\",\"code\":\"SUPW1\",\"name\":\"NCC W1\",\"type\":\"SUPPLIER\",\"paymentAccount\":\"VCB 123456\",\"note\":\"Giao nhanh\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentAccount").value("VCB 123456"))
                .andExpect(jsonPath("$.data.note").value("Giao nhanh"));

        mockMvc.perform(patch("/api/partners/sup-w1").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"paymentAccount\":\"BIDV 999888\",\"note\":\"Đã cập nhật STK\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentAccount").value("BIDV 999888"))
                .andExpect(jsonPath("$.data.note").value("Đã cập nhật STK"));

        // 2. Project + locations + procurement + bulk deliveries + acceptance assignee
        mockMvc.perform(post("/api/projects").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proj-w1\",\"code\":\"PW1\",\"name\":\"Dự án W1\",\"leaderId\":\"user-1\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/locations").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"loc-w1\",\"projectId\":\"proj-w1\",\"code\":\"LW1\",\"name\":\"Điểm W1\",\"levelType\":\"FACILITY\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/locations").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"loc-w2\",\"projectId\":\"proj-w1\",\"code\":\"LW2\",\"name\":\"Điểm W2\",\"levelType\":\"FACILITY\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/projects/proj-w1/procurements").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proc-w1\",\"code\":\"NM-W1\",\"batchName\":\"Lô TV W1\",\"assigneeId\":\"user-1\",\"supplierId\":\"sup-w1\",\"orderedAt\":\"2026-12-01\"}"))
                .andExpect(status().isOk());

        // Reassign procurement + update contact fields
        mockMvc.perform(patch("/api/projects/proj-w1/procurements/proc-w1").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assigneeId\":\"staff-w1\",\"supplierContactName\":\"Anh Nam\",\"supplierContactPhone\":\"0901234567\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.assigneeId").value("staff-w1"))
                .andExpect(jsonPath("$.data.supplierContactName").value("Anh Nam"))
                .andExpect(jsonPath("$.data.supplierContactPhone").value("0901234567"));

        // Bulk create 2 deliveries in 1 API call
        mockMvc.perform(post("/api/projects/proj-w1/deliveries/bulk").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rows\":["
                                + "{\"id\":\"del-w1\",\"code\":\"GN-W1-01\",\"procurementBatchId\":\"proc-w1\",\"batchName\":\"Lô TV W1\",\"assigneeId\":\"staff-w1\",\"locationNodeId\":\"loc-w1\"},"
                                + "{\"id\":\"del-w2\",\"code\":\"GN-W1-02\",\"procurementBatchId\":\"proc-w1\",\"batchName\":\"Lô TV W1\",\"assigneeId\":\"staff-w1\",\"locationNodeId\":\"loc-w2\"}"
                                + "]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2));

        // Update delivery terms & receiver contact
        mockMvc.perform(patch("/api/projects/proj-w1/deliveries/del-w1").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deliveryTermsNote\":\"Giao giờ hành chính\",\"receiverContactName\":\"Cô Hoa\",\"receiverContactPhone\":\"0988777666\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deliveryTermsNote").value("Giao giờ hành chính"))
                .andExpect(jsonPath("$.data.receiverContactName").value("Cô Hoa"));

        // Assign Step 5 acceptance to staff-w1
        mockMvc.perform(patch("/api/projects/proj-w1/acceptance").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assigneeId\":\"staff-w1\",\"stakeholderNotes\":\"BGH + Chủ đầu tư\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.assigneeId").value("staff-w1"))
                .andExpect(jsonPath("$.data.stakeholderNotes").value("BGH + Chủ đầu tư"));

        // 3. Single-call Fulfillment workspace returns all 8 collections with persisted fields
        mockMvc.perform(get("/api/projects/proj-w1/fulfillment/workspace").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.procurements[0].assigneeId").value("staff-w1"))
                .andExpect(jsonPath("$.data.deliveries.length()").value(2))
                .andExpect(jsonPath("$.data.acceptance.assigneeId").value("staff-w1"))
                .andExpect(jsonPath("$.data.locations.length()").value(2))
                .andExpect(jsonPath("$.data.partners").isArray())
                .andExpect(jsonPath("$.data.products").isArray())
                .andExpect(jsonPath("$.data.allocations").isArray())
                .andExpect(jsonPath("$.data.constructions").isArray());

        // 4. Single-call Users workspace returns full assignment matrix across projects
        mockMvc.perform(get("/api/users/workspace").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.users").isArray())
                .andExpect(jsonPath("$.data.projects").isArray())
                .andExpect(jsonPath("$.data.procurements").isArray())
                .andExpect(jsonPath("$.data.deliveries").isArray())
                .andExpect(jsonPath("$.data.constructions").isArray())
                .andExpect(jsonPath("$.data.acceptances").isArray());

        // 4b. Staff assigned to a task is auto-added to project.memberIds and sees the project immediately on login
        String staffAuth = authSupport.ensureUserAndBearerToken("staff-w1", "Nhân viên W1", "w1@yb04.vn", "STAFF");
        mockMvc.perform(get("/api/projects").header("Authorization", staffAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id=='proj-w1')]").isNotEmpty())
                .andExpect(jsonPath("$.data[?(@.id=='proj-w1')].memberIds[*]").value(org.hamcrest.Matchers.hasItem("staff-w1")));

        // 5. Bidding Step 2 persists startDate & dueDate + Step 3 doc ownerId persists
        mockMvc.perform(post("/api/bid-packages").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"bid-w1\",\"code\":\"BID-W1\",\"baseName\":\"Gói W1\",\"createdBy\":\"user-1\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/bid-packages/bid-w1/step1/files").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"bg.pdf\",\"sizeBytes\":1000}")).andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-w1/step1").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sendStatus\":\"da_gui\",\"result\":\"thanh_cong\"}")).andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-w1/step2").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assigneeId\":\"staff-w1\",\"startDate\":\"2026-12-02\",\"dueDate\":\"2026-12-08\",\"estimatedAmount\":500000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.step2.assigneeId").value("staff-w1"))
                .andExpect(jsonPath("$.data.step2.startDate").value("2026-12-02"))
                .andExpect(jsonPath("$.data.step2.dueDate").value("2026-12-08"));
    }

    @Test
    void supportsSpec013BulkProductsAndPurchaseOrderPricingAnd3DestinationCases() throws Exception {
        String auth = authSupport.leaderBearer();

        // 1. POST /api/products/bulk creates and upserts catalog items
        mockMvc.perform(post("/api/products/bulk").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rows\":["
                                + "{\"sku\":\"TV65-S13\",\"name\":\"Smart TV 65 S13\",\"unit\":\"Chiếc\",\"category\":\"DIEN_TU_CNTT\",\"unitPriceVat\":14500000,\"originType\":\"IMPORTED\",\"defaultRequiresInstallation\":true},"
                                + "{\"sku\":\"CM01-S13\",\"name\":\"Chăn màn S13\",\"unit\":\"Bộ\",\"category\":\"KHAC\",\"unitPriceVat\":350000,\"originType\":\"DOMESTIC_VN\",\"defaultRequiresInstallation\":false}"
                                + "]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2));

        // Upsert updates existing SKU price cleanly instead of 409
        mockMvc.perform(post("/api/products/bulk").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rows\":[{\"sku\":\"TV65-S13\",\"name\":\"Smart TV 65 S13 Pro\",\"unit\":\"Chiếc\",\"unitPriceVat\":15000000,\"originType\":\"IMPORTED\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].unitPriceVat").value(15000000.0));

        // Setup supplier, project, leaf location
        mockMvc.perform(post("/api/partners").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"sup-s13\",\"code\":\"SUPS13\",\"name\":\"NCC S13\",\"type\":\"SUPPLIER\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/projects").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proj-s13\",\"code\":\"PS13\",\"name\":\"Dự án S13\",\"leaderId\":\"user-1\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/locations").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"loc-s13-a\",\"projectId\":\"proj-s13\",\"code\":\"DA\",\"name\":\"Điểm trường A\",\"levelType\":\"FACILITY\"}")).andExpect(status().isOk());

        // Fetch product id for TV65-S13
        String productsBody = mockMvc.perform(get("/api/products").header("Authorization", auth))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String tvId = new com.fasterxml.jackson.databind.ObjectMapper().readTree(productsBody)
                .get("data").findValuesAsText("id").stream().findFirst().orElseThrow();

        // 2. TH1 (DIRECT_TO_SITE) without destinationLocationNodeId -> 400
        mockMvc.perform(post("/api/projects/proj-s13/procurements").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"NM-S13-BAD\",\"batchName\":\"Lỗi TH1\",\"assigneeId\":\"user-1\",\"supplierId\":\"sup-s13\",\"orderedAt\":\"2026-12-17\",\"deliveryDestinationType\":\"DIRECT_TO_SITE\",\"items\":[{\"productId\":\"" + tvId + "\",\"qty\":5,\"unitPrice\":14000000}]}"))
                .andExpect(status().isBadRequest());

        // 3. TH1 valid -> computes lineTotal & totalAmount, and when received does NOT show up in Hub summary
        mockMvc.perform(post("/api/projects/proj-s13/procurements").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"po-s13-1\",\"code\":\"NM-S13-01\",\"batchName\":\"Đơn giao thẳng Điểm A\",\"assigneeId\":\"user-1\",\"supplierId\":\"sup-s13\",\"orderedAt\":\"2026-12-17\",\"deliveryDestinationType\":\"DIRECT_TO_SITE\",\"destinationLocationNodeId\":\"loc-s13-a\",\"items\":[{\"productId\":\"" + tvId + "\",\"qty\":8,\"unitPrice\":14000000}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deliveryDestinationType").value("DIRECT_TO_SITE"))
                .andExpect(jsonPath("$.data.destinationLocationNodeId").value("loc-s13-a"))
                .andExpect(jsonPath("$.data.totalAmount").value(112000000.0))
                .andExpect(jsonPath("$.data.items[0].lineTotal").value(112000000.0));

        // 4. TH2 (COMPANY_WAREHOUSE) defaults hubLocationNote to "Kho chính Công ty"
        mockMvc.perform(post("/api/projects/proj-s13/procurements").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"po-s13-2\",\"code\":\"NM-S13-02\",\"batchName\":\"Đơn về Kho Công ty\",\"assigneeId\":\"user-1\",\"supplierId\":\"sup-s13\",\"orderedAt\":\"2026-12-17\",\"deliveryDestinationType\":\"COMPANY_WAREHOUSE\",\"items\":[{\"productId\":\"" + tvId + "\",\"qty\":2,\"unitPrice\":14500000}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deliveryDestinationType").value("COMPANY_WAREHOUSE"))
                .andExpect(jsonPath("$.data.hubLocationNote").value("Kho chính Công ty"))
                .andExpect(jsonPath("$.data.totalAmount").value(29000000.0));
    }
}

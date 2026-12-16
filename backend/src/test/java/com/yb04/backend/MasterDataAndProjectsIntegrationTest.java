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
class MasterDataAndProjectsIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private TestAuthSupport authSupport;

    @Test
    void enforcesAllMasterDataLocationsProjectsAndAllocationsConstraints() throws Exception {
        String auth = authSupport.leaderBearer();

        // 1. User
        mockMvc.perform(post("/api/users").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"u-md-1\",\"fullName\":\"Nguyễn Văn Minh\",\"phone\":\"0901234567\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.fullName").value("Nguyễn Văn Minh"));

        // 2. Partner + duplicate code 409
        mockMvc.perform(post("/api/partners").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"sup-md-1\",\"code\":\"SS\",\"name\":\"Samsung\",\"type\":\"SUPPLIER\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/partners").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"SS\",\"name\":\"Samsung Dup\",\"type\":\"SUPPLIER\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DUPLICATE_CODE"));

        mockMvc.perform(post("/api/partners").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"con-md-1\",\"code\":\"VNT\",\"name\":\"VN Tech\",\"type\":\"CONTRACTOR\"}"))
                .andExpect(status().isOk());

        // 3. Product + originType & partner type mismatch 409
        mockMvc.perform(post("/api/products").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"p-md-1\",\"sku\":\"TV-65\",\"name\":\"TV 65\",\"category\":\"TV\",\"unit\":\"Chiếc\",\"unitPriceVat\":15000000,\"manufacturerId\":\"con-md-1\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PARTNER_TYPE_MISMATCH"));

        mockMvc.perform(post("/api/products").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"p-md-1\",\"sku\":\"TV-65\",\"name\":\"TV 65\",\"category\":\"TV\",\"unit\":\"Chiếc\",\"unitPriceVat\":15000000,\"manufacturerId\":\"sup-md-1\",\"originType\":\"IMPORTED\",\"defaultRequiresInstallation\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.originType").value("IMPORTED"));

        // 4. Project
        mockMvc.perform(post("/api/projects").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proj-md-1\",\"code\":\"MD01\",\"name\":\"Dự án Test\",\"leaderId\":\"u-md-1\",\"contractorIds\":[\"con-md-1\"],\"totalBudget\":500000000,\"externalCostBudget\":30000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.externalCostBudget").value(30000000.0));

        // 5. Locations 4-level + cycle detection
        mockMvc.perform(post("/api/locations").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"loc-root\",\"projectId\":\"proj-md-1\",\"code\":\"XA-1\",\"name\":\"Xã Vân Hòa\",\"levelType\":\"AREA\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/locations").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"loc-leaf\",\"projectId\":\"proj-md-1\",\"parentId\":\"loc-root\",\"code\":\"DIEM-A\",\"name\":\"Điểm A\",\"levelType\":\"FACILITY\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/locations/loc-root").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"parentId\":\"loc-leaf\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LOCATION_CYCLE_DETECTED"));

        // 6. Allocations: block non-leaf node (400), block exceeded qty (400), inherit originType & requiresInstallation
        mockMvc.perform(post("/api/projects/proj-md-1/allocations").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"productId\":\"p-md-1\",\"totalQty\":10,\"siteAllocations\":[{\"locationNodeId\":\"loc-root\",\"qty\":5}]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("ALLOCATION_NON_LEAF_NODE"));

        mockMvc.perform(post("/api/projects/proj-md-1/allocations").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"productId\":\"p-md-1\",\"totalQty\":10,\"siteAllocations\":[{\"locationNodeId\":\"loc-leaf\",\"qty\":12}]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("ALLOCATION_EXCEEDED"));

        mockMvc.perform(post("/api/projects/proj-md-1/allocations").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"al-md-1\",\"productId\":\"p-md-1\",\"totalQty\":10,\"siteAllocations\":[{\"locationNodeId\":\"loc-leaf\",\"qty\":10}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.originType").value("IMPORTED"))
                .andExpect(jsonPath("$.data.requiresInstallation").value(true))
                .andExpect(jsonPath("$.data.fulfillmentStatus").value("pending_purchase"));

        mockMvc.perform(get("/api/projects/proj-md-1/allocations").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1));

        // 7. SPEC-006 F5: Bulk import BOM rows (progress-only, no pricing needed)
        mockMvc.perform(post("/api/projects/proj-md-1/allocations/import").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mode\":\"append\",\"rows\":[{\"name\":\"Chăn bông bán trú\",\"sku\":\"CM-IMP-01\",\"unit\":\"Bộ\",\"qty\":40,\"originType\":\"DOMESTIC_VN\",\"requiresInstallation\":false,\"locationNodeId\":\"loc-leaf\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.importedCount").value(1))
                .andExpect(jsonPath("$.data.totalCount").value(2));
    }
}

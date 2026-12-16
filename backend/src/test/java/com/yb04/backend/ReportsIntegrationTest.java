package com.yb04.backend;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.yb04.backend.config.SeedDataInitializer;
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
class ReportsIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private SeedDataInitializer seedDataInitializer;

    @Test
    void returnsCompleteOverviewAndPortfolioReportsWithSeededYenBai04Data() throws Exception {
        seedDataInitializer.seedIfEmpty();

        // Single Project Overview Report (YB04 has linked bid bid-yb04 -> Phase 1 & Phase 2 both populated)
        mockMvc.perform(get("/api/projects/proj-yb04/overview-report?now=2026-12-16T10:00:00+07:00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.projectCode").value("YB04"))
                .andExpect(jsonPath("$.twoPhaseProgress.preProject.hasLinkedBid").value(true))
                .andExpect(jsonPath("$.twoPhaseProgress.preProject.completionPercent").value(100))
                .andExpect(jsonPath("$.twoPhaseProgress.execution.byStep.length()").value(5))
                .andExpect(jsonPath("$.externalCosts.grandTotal").value(175200000.0))
                .andExpect(jsonPath("$.goodsFunnel.offsiteStoredQty").value(112))
                .andExpect(jsonPath("$.exceptionItems.length()").isNotEmpty())
                .andExpect(jsonPath("$.personnelProgress.length()").isNotEmpty());

        // Project without linked bid (BV26) -> Phase 1 separated cleanly (hasLinkedBid: false, total: 0)
        mockMvc.perform(get("/api/projects/proj-bv26/overview-report?now=2026-12-16T10:00:00+07:00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.twoPhaseProgress.preProject.hasLinkedBid").value(false))
                .andExpect(jsonPath("$.twoPhaseProgress.preProject.total").value(0))
                .andExpect(jsonPath("$.riskAlerts.length()").isNotEmpty());

        // Company-wide Portfolio Report
        mockMvc.perform(get("/api/reports/portfolio?period=all&status=all&now=2026-12-16T10:00:00+07:00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.projectHealthMatrix.length()").value(2))
                .andExpect(jsonPath("$.businessFunnel.totalBids").value(4))
                .andExpect(jsonPath("$.businessFunnel.wonBids").value(2))
                .andExpect(jsonPath("$.businessFunnel.winRatePercent").value(50.0))
                .andExpect(jsonPath("$.externalCosts.byProject.length()").value(2));
    }

    @Test
    void handlesEmptyProjectZeroDivisionAndNotFoundGracefully() throws Exception {
        mockMvc.perform(post("/api/users").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"u-r0\",\"fullName\":\"Minh\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/projects").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proj-r0\",\"code\":\"EMPTY0\",\"name\":\"Dự án rỗng\",\"leaderId\":\"u-r0\",\"totalBudget\":0}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/projects/proj-r0/overview-report"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.externalCosts.costRatioPercent").value(0.0))
                .andExpect(jsonPath("$.twoPhaseProgress.preProject.completionPercent").value(0))
                .andExpect(jsonPath("$.twoPhaseProgress.execution.completionPercent").value(0))
                .andExpect(jsonPath("$.workloadPie.length()").value(0));

        mockMvc.perform(get("/api/projects/khong-ton-tai/overview-report"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ENTITY_NOT_FOUND"));
    }
}

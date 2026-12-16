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
    @Autowired private TestAuthSupport authSupport;

    @Test
    void returnsCompleteOverviewAndPortfolioReportsWithSeededYenBai04Data() throws Exception {
        seedDataInitializer.seedIfEmpty();
        String auth = authSupport.leaderBearer();

        // Single Project Overview Report (YB04 has linked bid bid-yb04 -> Phase 1 & Phase 2 both populated)
        mockMvc.perform(get("/api/projects/proj-yb04/overview-report?now=2026-12-16T10:00:00+07:00").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.projectCode").value("YB04"))
                .andExpect(jsonPath("$.data.twoPhaseProgress.preProject.hasLinkedBid").value(true))
                .andExpect(jsonPath("$.data.twoPhaseProgress.preProject.completionPercent").value(100))
                .andExpect(jsonPath("$.data.twoPhaseProgress.execution.byStep.length()").value(5))
                .andExpect(jsonPath("$.data.externalCosts.grandTotal").value(175200000.0))
                .andExpect(jsonPath("$.data.goodsFunnel.offsiteStoredQty").value(112))
                .andExpect(jsonPath("$.data.exceptionItems.length()").isNotEmpty())
                .andExpect(jsonPath("$.data.personnelProgress.length()").isNotEmpty());

        // Project without linked bid (BV26) -> Phase 1 separated cleanly (hasLinkedBid: false, total: 0)
        mockMvc.perform(get("/api/projects/proj-bv26/overview-report?now=2026-12-16T10:00:00+07:00").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.twoPhaseProgress.preProject.hasLinkedBid").value(false))
                .andExpect(jsonPath("$.data.twoPhaseProgress.preProject.total").value(0))
                .andExpect(jsonPath("$.data.riskAlerts.length()").isNotEmpty());

        // Company-wide Portfolio Report
        mockMvc.perform(get("/api/reports/portfolio?period=all&status=all&now=2026-12-16T10:00:00+07:00").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.projectHealthMatrix.length()").value(2))
                .andExpect(jsonPath("$.data.businessFunnel.totalBids").value(4))
                .andExpect(jsonPath("$.data.businessFunnel.wonBids").value(2))
                .andExpect(jsonPath("$.data.businessFunnel.winRatePercent").value(50.0))
                .andExpect(jsonPath("$.data.externalCosts.byProject.length()").value(2));
    }

    @Test
    void handlesEmptyProjectZeroDivisionAndNotFoundGracefully() throws Exception {
        String auth = authSupport.leaderBearer();

        mockMvc.perform(post("/api/users").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"u-r0\",\"fullName\":\"Minh\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/api/projects").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proj-r0\",\"code\":\"EMPTY0\",\"name\":\"Dự án rỗng\",\"leaderId\":\"u-r0\",\"totalBudget\":0}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/projects/proj-r0/overview-report").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.externalCosts.costRatioPercent").value(0.0))
                .andExpect(jsonPath("$.data.twoPhaseProgress.preProject.completionPercent").value(0))
                .andExpect(jsonPath("$.data.twoPhaseProgress.execution.completionPercent").value(0))
                .andExpect(jsonPath("$.data.workloadPie.length()").value(0));

        mockMvc.perform(get("/api/projects/khong-ton-tai/overview-report").header("Authorization", auth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ENTITY_NOT_FOUND"));
    }
}

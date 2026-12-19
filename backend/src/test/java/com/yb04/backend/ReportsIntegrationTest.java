package com.yb04.backend;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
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

    @Test
    void includesPreProjectAndExecutionTasksInOverviewAndPortfolioReports() throws Exception {
        String leaderBearer = authSupport.ensureUserAndBearerToken("u-rep-lead", "Leader Report", "lead.rep@yb04.vn", "LEADER");
        String staffBearer = authSupport.ensureUserAndBearerToken("u-rep-staff", "Nam Staff", "staff.rep@yb04.vn", "STAFF");

        mockMvc.perform(post("/api/bid-packages").header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"bid-rep-1\",\"code\":\"BID-REP-1\",\"baseName\":\"Gói Thầu BC\",\"createdBy\":\"u-rep-lead\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/bid-packages/bid-rep-1/tasks").header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"pt-rep-pre\",\"stepCode\":\"DT_B1\",\"title\":\"Việc ĐT riêng\",\"assigneeId\":\"u-rep-staff\",\"status\":\"completed\"}"))
                .andExpect(status().isOk());

        // Portfolio report includes standalone bid pre-project task before project conversion
        mockMvc.perform(get("/api/reports/portfolio?period=all&status=all").header("Authorization", leaderBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.personnelProgress[?(@.userId=='u-rep-staff')].tasks[?(@.id=='pre-ptask-pt-rep-pre')].phase")
                        .value(org.hamcrest.Matchers.hasItem("PRE_PROJECT")));

        mockMvc.perform(post("/api/bid-packages/bid-rep-1/step1/files").header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"baogia.pdf\",\"sizeBytes\":1024,\"uploadedBy\":\"u-rep-lead\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-rep-1/step1").header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sendStatus\":\"da_gui\",\"result\":\"thanh_cong\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/bid-packages/bid-rep-1/step2/files").header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"dutoan.xlsx\",\"sizeBytes\":1024,\"uploadedBy\":\"u-rep-lead\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-rep-1/step2").header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assigneeId\":\"u-rep-lead\",\"estimatedAmount\":650000000,\"status\":\"completed\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-rep-1/step3").header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assigneeId\":\"u-rep-lead\",\"biddingStartAt\":\"2026-12-01T08:00:00+07:00\",\"biddingDurationDays\":10,\"submissionDeadline\":\"2026-12-20T17:00:00+07:00\"}"))
                .andExpect(status().isOk());
        for (int i = 1; i <= 6; i++) {
            mockMvc.perform(post("/api/bid-packages/bid-rep-1/step3/documents/bid-rep-1-doc-" + i + "/files").header("Authorization", leaderBearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"fileName\":\"doc-" + i + ".pdf\",\"sizeBytes\":1024,\"uploadedBy\":\"u-rep-lead\",\"uploadedAt\":\"2026-12-10T10:00:00+07:00\"}"))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(post("/api/bid-packages/bid-rep-1/step3/finalize").header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"result\":\"duyet\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/bid-packages/bid-rep-1/step4/files").header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"hopdong.pdf\",\"sizeBytes\":1024,\"uploadedBy\":\"u-rep-lead\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-rep-1/step4").header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"signerId\":\"u-rep-lead\",\"signedAt\":\"2026-12-22T10:00:00+07:00\",\"signStatus\":\"da_ky\",\"contractValue\":600000000}"))
                .andExpect(status().isOk());

        String convertResp = mockMvc.perform(post("/api/bid-packages/bid-rep-1/convert-to-project").header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"projectCode\":\"PRJ-REP-1\",\"leaderId\":\"u-rep-lead\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String projId = new com.fasterxml.jackson.databind.ObjectMapper().readTree(convertResp).path("data").path("project").path("id").asText();

        mockMvc.perform(post("/api/projects/" + projId + "/tasks").header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"pt-rep-exec\",\"stepCode\":\"B1\",\"title\":\"Việc Triển khai riêng\",\"assigneeId\":\"u-rep-staff\",\"status\":\"in_progress\"}"))
                .andExpect(status().isOk());

        // Project overview includes BOTH PRE_PROJECT (pre-ptask-pt-rep-pre) and EXECUTION (exec-ptask-pt-rep-exec) without duplication
        mockMvc.perform(get("/api/projects/" + projId + "/overview-report").header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.personnelProgress[?(@.userId=='u-rep-staff')].tasks[?(@.id=='pre-ptask-pt-rep-pre')].phase")
                        .value(org.hamcrest.Matchers.hasItem("PRE_PROJECT")))
                .andExpect(jsonPath("$.data.personnelProgress[?(@.userId=='u-rep-staff')].tasks[?(@.id=='exec-ptask-pt-rep-exec')].phase")
                        .value(org.hamcrest.Matchers.hasItem("EXECUTION")))
                .andExpect(jsonPath("$.data.personnelProgress[?(@.userId=='u-rep-staff')].tasks[?(@.id=='exec-ptask-pt-rep-pre')]").isEmpty());
    }
}

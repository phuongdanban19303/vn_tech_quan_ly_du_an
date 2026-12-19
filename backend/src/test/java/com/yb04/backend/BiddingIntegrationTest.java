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
class BiddingIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private TestAuthSupport authSupport;

    @Test
    void runsFull4StepBiddingWith6DocsApprovedLockLeaderUnlockSlaAndConvertToProject() throws Exception {
        String auth = authSupport.leaderBearer();

        mockMvc.perform(post("/api/users").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"u-bid-1\",\"fullName\":\"Nguyễn Văn Minh\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/users").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"u-bid-2\",\"fullName\":\"Trần Thị Hương\"}"))
                .andExpect(status().isOk());

        // Create bid package -> auto MM/YYYY displayName & 6 required docs
        mockMvc.perform(post("/api/bid-packages").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"bid-j1\",\"code\":\"BID-202612-001\",\"baseName\":\"Gói thầu Phúc Lộc\",\"createdAt\":\"2026-12-01T08:00:00+07:00\",\"createdBy\":\"u-bid-1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.displayName").value("Gói thầu Phúc Lộc – 12/2026"))
                .andExpect(jsonPath("$.data.step3.requiredDocuments.length()").value(6));

        // Step 1
        mockMvc.perform(post("/api/bid-packages/bid-j1/step1/files").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"Bao-gia.docx\",\"sizeBytes\":1500,\"uploadedBy\":\"u-bid-1\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-j1/step1").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sendStatus\":\"da_gui\",\"result\":\"thanh_cong\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.overallStatus").value("step2_estimating"));

        // Step 2
        mockMvc.perform(post("/api/bid-packages/bid-j1/step2/files").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"Du-toan.xlsx\",\"sizeBytes\":2500,\"uploadedBy\":\"u-bid-1\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-j1/step2").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assigneeId\":\"u-bid-1\",\"estimatedAmount\":4200000000,\"status\":\"completed\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.overallStatus").value("step3_bidding"));

        // Step 3 init + reject targetDueAt >= submissionDeadline
        mockMvc.perform(patch("/api/bid-packages/bid-j1/step3").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assigneeId\":\"u-bid-1\",\"biddingStartAt\":\"2026-12-10T08:00:00+07:00\",\"biddingDurationDays\":10,\"submissionDeadline\":\"2026-12-20T17:00:00+07:00\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/bid-packages/bid-j1/step3/documents/bid-j1-doc-1").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetDueAt\":\"2026-12-20T17:00:00+07:00\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DOC_DEADLINE"));

        // Upload all 6 required docs >= 48h before deadline -> SLA HOAN_THANH_TOT
        for (int i = 1; i <= 6; i++) {
            mockMvc.perform(post("/api/bid-packages/bid-j1/step3/documents/bid-j1-doc-" + i + "/files").header("Authorization", auth)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"fileName\":\"doc-" + i + ".pdf\",\"sizeBytes\":1024,\"uploadedBy\":\"u-bid-1\",\"uploadedAt\":\"2026-12-18T10:00:00+07:00\"}"))
                    .andExpect(status().isOk());
        }

        // Approve doc-1 -> locked (409 DOCUMENT_LOCKED_APPROVED) -> Leader unlocks -> revision_needed
        mockMvc.perform(patch("/api/bid-packages/bid-j1/step3/documents/bid-j1-doc-1/review").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"approved\",\"reviewNote\":\"Đạt\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/bid-packages/bid-j1/step3/documents/bid-j1-doc-1/files").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"doc-1-v2.pdf\",\"sizeBytes\":1024,\"uploadedBy\":\"u-bid-2\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DOCUMENT_LOCKED_APPROVED"));

        mockMvc.perform(post("/api/bid-packages/bid-j1/step3/documents/bid-j1-doc-1/unlock").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"leaderId\":\"u-bid-1\",\"reason\":\"Cho cập nhật phụ lục\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.step3.requiredDocuments[0].status").value("revision_needed"));

        // Evaluate SLA -> HOAN_THANH_TOT
        mockMvc.perform(get("/api/bid-packages/bid-j1/step3/evaluation?now=2026-12-19T10:00:00+07:00").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.slaRating").value("HOAN_THANH_TOT"));

        // Finalize Step 3 -> Step 4 signing -> Convert to Project -> Block duplicate convert
        mockMvc.perform(post("/api/bid-packages/bid-j1/step3/finalize").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"result\":\"duyet\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.overallStatus").value("step4_contracting"));

        mockMvc.perform(post("/api/bid-packages/bid-j1/step4/files").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"Hop-dong.pdf\",\"sizeBytes\":5000,\"uploadedBy\":\"u-bid-1\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/bid-packages/bid-j1/step4").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"signerId\":\"u-bid-1\",\"signedAt\":\"2026-12-22T10:00:00+07:00\",\"contractValue\":4150000000,\"signStatus\":\"da_ky\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.overallStatus").value("won_contract_signed"));

        mockMvc.perform(post("/api/bid-packages/bid-j1/convert-to-project").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.project.code").value("BID-202612-001"))
                .andExpect(jsonPath("$.data.project.sourceBidPackageId").value("bid-j1"));

        mockMvc.perform(post("/api/bid-packages/bid-j1/convert-to-project").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ALREADY_CONVERTED_TO_PROJECT"));
    }
}

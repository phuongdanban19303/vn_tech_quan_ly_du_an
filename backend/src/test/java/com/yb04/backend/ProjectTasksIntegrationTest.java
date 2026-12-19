package com.yb04.backend;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ProjectTasksIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private TestAuthSupport authSupport;
    @Autowired private ObjectMapper objectMapper;

    @Test
    void supportsProjectTaskTemplateClaimRbacAndOverviewSync() throws Exception {
        String leaderBearer = authSupport.ensureUserAndBearerToken("u-pt-lead", "Minh Leader", "lead.pt@yb04.vn", "LEADER");
        String staffKtBearer = authSupport.ensureUserAndBearerToken("u-pt-kt", "Hương Kế Toán", "kt.pt@yb04.vn", "STAFF");
        String staffKhoBearer = authSupport.ensureUserAndBearerToken("u-pt-kho", "Nam Kho Vận", "kho.pt@yb04.vn", "STAFF");

        // 1. Leader creates a new project -> automatically generates 9 default 5-step template tasks
        mockMvc.perform(post("/api/projects")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"proj-pt-1\",\"code\":\"PT01\",\"name\":\"Dự án Kế hoạch Đầu việc\",\"leaderId\":\"u-pt-lead\"}"))
                .andExpect(status().isOk());

        MvcResult listRes = mockMvc.perform(get("/api/projects/proj-pt-1/tasks")
                        .header("Authorization", leaderBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(9)))
                .andReturn();

        JsonNode tasks = objectMapper.readTree(listRes.getResponse().getContentAsString()).path("data");
        String firstTaskId = tasks.get(0).path("id").asText();

        // 2. Staff NOT pre-added to memberIds can STILL see proj-pt-1 because it has unclaimed tasks
        mockMvc.perform(get("/api/projects")
                        .header("Authorization", staffKtBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id=='proj-pt-1')]").isNotEmpty());

        // 3. Staff KT self-claims task 1 -> 200 OK & assigneeId set
        mockMvc.perform(post("/api/projects/proj-pt-1/tasks/" + firstTaskId + "/claim")
                        .header("Authorization", staffKtBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.assigneeId", is("u-pt-kt")))
                .andExpect(jsonPath("$.data.status", is("in_progress")));

        // 4. Staff Kho tries to claim same task -> 409 TASK_ALREADY_CLAIMED
        mockMvc.perform(post("/api/projects/proj-pt-1/tasks/" + firstTaskId + "/claim")
                        .header("Authorization", staffKhoBearer))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code", is("TASK_ALREADY_CLAIMED")));

        // 5. Staff Kho tries to edit Staff KT's task -> 403 FORBIDDEN
        mockMvc.perform(patch("/api/projects/proj-pt-1/tasks/" + firstTaskId)
                        .header("Authorization", staffKhoBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resultNote\":\"Ghi ké\"}"))
                .andExpect(status().isForbidden());

        // 6. Staff KT fills result & marks completed -> 200 OK
        mockMvc.perform(patch("/api/projects/proj-pt-1/tasks/" + firstTaskId)
                        .header("Authorization", staffKtBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"completed\",\"resultNote\":\"Đã rà soát xong 159 dòng SP\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status", is("completed")))
                .andExpect(jsonPath("$.data.resultNote", is("Đã rà soát xong 159 dòng SP")));

        // 7. Staff cannot create or delete tasks -> 403 FORBIDDEN
        mockMvc.perform(post("/api/projects/proj-pt-1/tasks")
                        .header("Authorization", staffKtBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"stepCode\":\"B1\",\"title\":\"Staff tạo\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/projects/proj-pt-1/tasks/" + firstTaskId)
                        .header("Authorization", staffKtBearer))
                .andExpect(status().isForbidden());

        // 8. Leader creates & deletes a custom task, plus /fulfillment/workspace returns projectTasks, and Overview Report counts KT's task
        MvcResult customRes = mockMvc.perform(post("/api/projects/proj-pt-1/tasks")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"stepCode\":\"CHUNG\",\"title\":\"Họp triển khai đầu dự án\",\"assigneeId\":\"u-pt-kho\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String customId = objectMapper.readTree(customRes.getResponse().getContentAsString()).path("data").path("id").asText();

        mockMvc.perform(get("/api/projects/proj-pt-1/fulfillment/workspace")
                        .header("Authorization", leaderBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.projectTasks", hasSize(10)));

        mockMvc.perform(get("/api/projects/proj-pt-1/overview-report")
                        .header("Authorization", leaderBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.personnelProgress[?(@.userId=='u-pt-kt')].totalTasks").value(org.hamcrest.Matchers.hasItem(1)))
                .andExpect(jsonPath("$.data.personnelProgress[?(@.userId=='u-pt-kho')].totalTasks").value(org.hamcrest.Matchers.hasItem(1)));

        mockMvc.perform(delete("/api/projects/proj-pt-1/tasks/" + customId)
                        .header("Authorization", leaderBearer))
                .andExpect(status().isOk());
    }

    @Test
    void autoGenerates13LifecycleTasksOnBidCreationSupportsWorkspaceAndCarriesOverToProjectWithoutDuplication() throws Exception {
        String leaderBearer = authSupport.ensureUserAndBearerToken("u-lc-lead", "Minh Leader", "lead.lc@yb04.vn", "LEADER");
        String staffBearer = authSupport.ensureUserAndBearerToken("u-lc-staff", "Lan Kỹ Thuật", "staff.lc@yb04.vn", "STAFF");

        // 1. Create Bid Package -> auto generates 13 tasks (4 PRE_PROJECT + 9 EXECUTION)
        mockMvc.perform(post("/api/bid-packages")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"bid-lc-1\",\"code\":\"DT-LC-01\",\"baseName\":\"Gói thầu Toàn Trình\",\"createdBy\":\"u-lc-lead\"}"))
                .andExpect(status().isOk());

        MvcResult bidTasksRes = mockMvc.perform(get("/api/bid-packages/bid-lc-1/tasks")
                        .header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(13)))
                .andExpect(jsonPath("$.data[?(@.phase=='PRE_PROJECT')]", hasSize(4)))
                .andExpect(jsonPath("$.data[?(@.phase=='EXECUTION')]", hasSize(9)))
                .andReturn();

        JsonNode bidTasks = objectMapper.readTree(bidTasksRes.getResponse().getContentAsString()).path("data");
        String firstPreTaskId = bidTasks.get(0).path("id").asText();

        // 2. Staff sees bid package & workspace tasks, self-claims DT_B1 task
        mockMvc.perform(get("/api/bid-packages").header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id=='bid-lc-1')]").isNotEmpty());

        mockMvc.perform(get("/api/tasks/workspace?phase=PRE_PROJECT&scope=unclaimed").header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tasks[?(@.bidPackageId=='bid-lc-1')]").isNotEmpty());

        mockMvc.perform(post("/api/bid-packages/bid-lc-1/tasks/" + firstPreTaskId + "/claim")
                        .header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.assigneeId", is("u-lc-staff")));

        mockMvc.perform(patch("/api/bid-packages/bid-lc-1/tasks/" + firstPreTaskId)
                        .header("Authorization", staffBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"completed\",\"resultNote\":\"Đã gửi báo giá\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status", is("completed")));

        // 3. Complete Step 1 -> Step 2 -> Step 3 -> Step 4 signing & convert Bid -> Project; verifies all 13 tasks carry projectId without duplicating to 22
        mockMvc.perform(post("/api/bid-packages/bid-lc-1/step1/files")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"baogia.pdf\",\"sizeBytes\":1024,\"uploadedBy\":\"u-lc-lead\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-lc-1/step1")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sendStatus\":\"da_gui\",\"result\":\"thanh_cong\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/bid-packages/bid-lc-1/step2/files")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"dutoan.xlsx\",\"sizeBytes\":1024,\"uploadedBy\":\"u-lc-lead\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-lc-1/step2")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assigneeId\":\"u-lc-lead\",\"estimatedAmount\":950000000,\"status\":\"completed\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-lc-1/step3")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assigneeId\":\"u-lc-lead\",\"biddingStartAt\":\"2026-12-01T08:00:00+07:00\",\"biddingDurationDays\":10,\"submissionDeadline\":\"2026-12-20T17:00:00+07:00\"}"))
                .andExpect(status().isOk());
        for (int i = 1; i <= 6; i++) {
            mockMvc.perform(post("/api/bid-packages/bid-lc-1/step3/documents/bid-lc-1-doc-" + i + "/files")
                            .header("Authorization", leaderBearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"fileName\":\"doc-" + i + ".pdf\",\"sizeBytes\":1024,\"uploadedBy\":\"u-lc-lead\",\"uploadedAt\":\"2026-12-10T10:00:00+07:00\"}"))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(post("/api/bid-packages/bid-lc-1/step3/finalize")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"result\":\"duyet\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/bid-packages/bid-lc-1/step4/files")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"hopdong.pdf\",\"sizeBytes\":1024,\"uploadedBy\":\"u-lc-lead\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/bid-packages/bid-lc-1/step4")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"signerId\":\"u-lc-lead\",\"signedAt\":\"2026-12-22T10:00:00+07:00\",\"signStatus\":\"da_ky\",\"contractValue\":900000000}"))
                .andExpect(status().isOk());

        MvcResult convertRes = mockMvc.perform(post("/api/bid-packages/bid-lc-1/convert-to-project")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"projectCode\":\"PRJ-LC-01\",\"leaderId\":\"u-lc-lead\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String newProjId = objectMapper.readTree(convertRes.getResponse().getContentAsString()).path("data").path("project").path("id").asText();

        mockMvc.perform(get("/api/projects/" + newProjId + "/tasks").header("Authorization", leaderBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(13)))
                .andExpect(jsonPath("$.data[0].id", is(firstPreTaskId)))
                .andExpect(jsonPath("$.data[0].projectId", is(newProjId)))
                .andExpect(jsonPath("$.data[0].assigneeId", is("u-lc-staff")))
                .andExpect(jsonPath("$.data[0].status", is("completed")));
    }

    @Test
    void supportsCustomInitialTasksOnBidCreationAndWorkspaceScopeFiltering() throws Exception {
        String leaderBearer = authSupport.ensureUserAndBearerToken("u-s16-lead", "Minh Leader", "lead.s16@yb04.vn", "LEADER");
        String staffBearer = authSupport.ensureUserAndBearerToken("u-s16-staff", "Hương NV", "staff.s16@yb04.vn", "STAFF");

        // 1. Reject invalid non-array initialTasks -> 400
        mockMvc.perform(post("/api/bid-packages")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"bid-s16-bad\",\"code\":\"DT-BAD-16\",\"baseName\":\"Gói Lỗi\",\"initialTasks\":\"invalid\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_INPUT")));

        // 2. Create Bid Package with 2 custom initialTasks immediately (assigned + unclaimed)
        mockMvc.perform(post("/api/bid-packages")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "id": "bid-s16-custom",
                                  "code": "DT-S16-01",
                                  "baseName": "Gói Thầu Giao Việc Ngay",
                                  "createdBy": "u-s16-lead",
                                  "initialTasks": [
                                    {"stepCode": "DT_B1", "title": "Chào giá NCC sớm", "assigneeId": "u-s16-staff", "dueDate": "2026-12-23"},
                                    {"stepCode": "B2", "title": "Chuẩn bị xe giao hàng"}
                                  ]
                                }
                                """))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/bid-packages/bid-s16-custom/tasks").header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.data[0].phase", is("PRE_PROJECT")))
                .andExpect(jsonPath("$.data[0].assigneeId", is("u-s16-staff")))
                .andExpect(jsonPath("$.data[1].phase", is("EXECUTION")));

        // 3. /api/tasks/workspace filters by bidPackageId and returns scopes
        mockMvc.perform(get("/api/tasks/workspace?bidPackageId=bid-s16-custom").header("Authorization", staffBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tasks", hasSize(2)))
                .andExpect(jsonPath("$.data.scopes.bidPackages[?(@.id=='bid-s16-custom')]").isNotEmpty());
    }

    @Test
    void supportsSelectedItemsAndFillMissingInApplyTemplate() throws Exception {
        String leaderBearer = authSupport.ensureUserAndBearerToken("u-s17-lead", "Minh Leader", "lead.s17@yb04.vn", "LEADER");
        String staffBearer = authSupport.ensureUserAndBearerToken("u-s17-staff", "Nam KT", "staff.s17@yb04.vn", "STAFF");

        mockMvc.perform(post("/api/bid-packages")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"bid-s17-empty\",\"code\":\"DT-S17-01\",\"baseName\":\"Gói Thầu Khung Mẫu\",\"autoApplyTaskTemplate\":false,\"createdBy\":\"u-s17-lead\"}"))
                .andExpect(status().isOk());

        // Reject empty items array -> 400 INVALID_INPUT
        mockMvc.perform(post("/api/bid-packages/bid-s17-empty/tasks/apply-template")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mode\":\"fill_missing\",\"items\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_INPUT")));

        // Apply 2 selected template items with assignee + dueDate -> returns 2 tasks
        mockMvc.perform(post("/api/bid-packages/bid-s17-empty/tasks/apply-template")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "mode": "fill_missing",
                                  "items": [
                                    {"stepCode": "DT_B1", "title": "Thu thập bảng kê hàng hóa & gửi báo giá Chủ đầu tư", "assigneeId": "u-s17-staff", "dueDate": "2026-12-26"},
                                    {"stepCode": "B1", "title": "Lập Đơn nhập mua & đặt hàng Nhà cung cấp"}
                                  ]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.data[0].assigneeId", is("u-s17-staff")))
                .andExpect(jsonPath("$.data[0].dueDate", is("2026-12-26")));

        // Calling fill_missing with 1 existing + 1 new adds only the missing 1 -> total 3
        mockMvc.perform(post("/api/bid-packages/bid-s17-empty/tasks/apply-template")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "mode": "fill_missing",
                                  "items": [
                                    {"stepCode": "DT_B1", "title": "Thu thập bảng kê hàng hóa & gửi báo giá Chủ đầu tư"},
                                    {"stepCode": "DT_B2", "title": "Lập bảng dự toán chi tiết & kiểm soát giá vốn"}
                                  ]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(3)));

        // Regression test: /api/tasks/workspace with ?phase=ALL&status=ALL&scope=all MUST return all tasks (not 0)
        mockMvc.perform(get("/api/tasks/workspace?phase=ALL&status=ALL&scope=all&bidPackageId=bid-s17-empty")
                        .header("Authorization", leaderBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.summary.total", is(3)))
                .andExpect(jsonPath("$.data.tasks", hasSize(3)));
    }
}

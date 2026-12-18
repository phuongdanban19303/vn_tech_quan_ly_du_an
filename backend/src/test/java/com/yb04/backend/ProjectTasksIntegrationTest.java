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
}

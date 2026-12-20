package com.yb04.backend;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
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
class DailyTasksIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private TestAuthSupport authSupport;

    @Test
    void supportsDailyTaskCrudClaimRbacAndOverviewPeriodFilters() throws Exception {
        String leaderBearer = authSupport.ensureUserAndBearerToken("u-dt-lead", "Minh Leader", "lead.dt@yb04.vn", "LEADER");
        String staffABearer = authSupport.ensureUserAndBearerToken("u-dt-a", "Hương NV", "a.dt@yb04.vn", "STAFF");
        String staffBBearer = authSupport.ensureUserAndBearerToken("u-dt-b", "Nam NV", "b.dt@yb04.vn", "STAFF");

        // 1. Validate invalid priority & date order -> 400
        mockMvc.perform(post("/api/daily-tasks")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Lỗi\",\"priority\":\"invalid\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_INPUT")));

        mockMvc.perform(post("/api/daily-tasks")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Lỗi ngày\",\"createdDate\":\"2026-12-20\",\"dueDate\":\"2026-12-18\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_INPUT")));

        // 2. Create open urgent task (backlog) + assigned medium task (in_progress)
        mockMvc.perform(post("/api/daily-tasks")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "id": "dt-int-1",
                                  "title": "Gọi xác nhận công nợ NCC",
                                  "priority": "urgent",
                                  "status": "backlog",
                                  "createdDate": "2026-12-20",
                                  "dueDate": "2026-12-22"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.priority", is("urgent")))
                .andExpect(jsonPath("$.data.status", is("backlog")));

        mockMvc.perform(post("/api/daily-tasks")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "id": "dt-int-2",
                                  "title": "Tổng hợp hóa đơn đầu tháng",
                                  "priority": "medium",
                                  "status": "completed",
                                  "assigneeId": "u-dt-b",
                                  "createdDate": "2026-12-02",
                                  "dueDate": "2026-12-05"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status", is("completed")));

        // 3. Staff A self-claims dt-int-1 -> 200; Staff B tries duplicate claim -> 409
        mockMvc.perform(post("/api/daily-tasks/dt-int-1/claim")
                        .header("Authorization", staffABearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.assigneeId", is("u-dt-a")))
                .andExpect(jsonPath("$.data.status", is("in_progress")));

        mockMvc.perform(post("/api/daily-tasks/dt-int-1/claim")
                        .header("Authorization", staffBBearer))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code", is("TASK_ALREADY_CLAIMED")));

        // 4. Staff B cannot edit Staff A's task -> 403
        mockMvc.perform(patch("/api/daily-tasks/dt-int-1")
                        .header("Authorization", staffBBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"completed\"}"))
                .andExpect(status().isForbidden());

        // 5. Overview filters by day/week/month
        mockMvc.perform(get("/api/daily-tasks/overview?period=day&date=2026-12-20")
                        .header("Authorization", leaderBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.statusSummary.total", is(2)))
                .andExpect(jsonPath("$.data.statusSummary.counts.in_progress", is(1)))
                .andExpect(jsonPath("$.data.statusSummary.counts.completed", is(1)))
                .andExpect(jsonPath("$.data.workloadPie.totalTasks", is(1)))
                .andExpect(jsonPath("$.data.personnelProgress", hasSize(2)));

        mockMvc.perform(get("/api/daily-tasks/overview?period=month&date=2026-12-20")
                        .header("Authorization", leaderBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.workloadPie.totalTasks", is(2)));

        // 6. Leader deletes dt-int-2
        mockMvc.perform(delete("/api/daily-tasks/dt-int-2")
                        .header("Authorization", leaderBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deletedTaskId", is("dt-int-2")));
    }
}

package com.yb04.backend;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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
class DailyTicketsIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private TestAuthSupport authSupport;
    @Autowired private ObjectMapper objectMapper;

    @Test
    void supportsInstantTicketCreationMultipleTasksFromSameTicketAndEvidenceTraceability() throws Exception {
        String leaderBearer = authSupport.ensureUserAndBearerToken("u-tk-lead", "Minh Sếp", "lead.tk@yb04.vn", "LEADER");
        String staffABearer = authSupport.ensureUserAndBearerToken("u-tk-a", "Ngọc Điệp", "a.tk@yb04.vn", "STAFF");
        String staffBBearer = authSupport.ensureUserAndBearerToken("u-tk-b", "Việt Phương", "b.tk@yb04.vn", "STAFF");

        // 1. Reject completely empty ticket -> 400
        mockMvc.perform(post("/api/daily-tickets")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"   \",\"attachments\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_INPUT")));

        // 2. Create image-only ticket (no text required — instant drag/drop)
        MvcResult imgRes = mockMvc.perform(post("/api/daily-tickets")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "content": "",
                                  "attachments": [
                                    {"fileName": "zalo-anh-B.png", "mimeType": "image/png", "storageRef": "/uploads/zalo-anh-B.png"}
                                  ]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.code", startsWith("TK-")))
                .andExpect(jsonPath("$.data.attachments", hasSize(1)))
                .andReturn();
        String imgTicketId = objectMapper.readTree(imgRes.getResponse().getContentAsString()).path("data").path("id").asText();

        // 3. Create text + file + @mention ticket
        MvcResult noteRes = mockMvc.perform(post("/api/daily-tickets")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "content": "@Ngọc Điệp Anh B yêu cầu gửi hợp đồng + xuất hóa đơn VAT",
                                  "mentionedUserIds": ["u-tk-a"],
                                  "attachments": [
                                    {"fileName": "Hop_dong_anh_B.docx", "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "storageRef": "/uploads/hd.docx"}
                                  ]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.createdByName", is("Minh Sếp")))
                .andExpect(jsonPath("$.data.mentionedUserIds[0]", is("u-tk-a")))
                .andReturn();
        String noteTicketId = objectMapper.readTree(noteRes.getResponse().getContentAsString()).path("data").path("id").asText();
        String noteTicketCode = objectMapper.readTree(noteRes.getResponse().getContentAsString()).path("data").path("code").asText();

        // 4. Staff A creates a task from the ticket -> carries source ticket evidence
        mockMvc.perform(post("/api/daily-tickets/" + noteTicketId + "/create-task")
                        .header("Authorization", staffABearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Gửi bản mềm hợp đồng cho anh B",
                                  "assigneeId": "u-tk-a",
                                  "priority": "urgent"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.task.sourceTicketId", is(noteTicketId)))
                .andExpect(jsonPath("$.data.task.sourceTicketCode", is(noteTicketCode)))
                .andExpect(jsonPath("$.data.task.sourceTicketContent", is("@Ngọc Điệp Anh B yêu cầu gửi hợp đồng + xuất hóa đơn VAT")))
                .andExpect(jsonPath("$.data.task.attachments", hasSize(1)))
                .andExpect(jsonPath("$.data.ticket.linkedTasks", hasSize(1)))
                .andExpect(jsonPath("$.data.ticket.linkedTasks[0].createdByName", is("Ngọc Điệp")));

        // 5. Staff B ALSO creates a second task from the SAME ticket -> allowed!
        mockMvc.perform(post("/api/daily-tickets/" + noteTicketId + "/create-task")
                        .header("Authorization", staffBBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Xuất hóa đơn VAT cho đối tác Hải Sơn",
                                  "assigneeId": "u-tk-b",
                                  "priority": "medium"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.ticket.linkedTasks", hasSize(2)))
                .andExpect(jsonPath("$.data.ticket.linkedTasks[1].createdByName", is("Việt Phương")));

        // 6. Non-author STAFF cannot delete Leader's ticket -> 403; Leader can delete -> 200
        mockMvc.perform(delete("/api/daily-tickets/" + imgTicketId)
                        .header("Authorization", staffABearer))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/daily-tickets/" + imgTicketId)
                        .header("Authorization", leaderBearer))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/daily-tickets")
                        .header("Authorization", staffABearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id", is(noteTicketId)));
    }
}

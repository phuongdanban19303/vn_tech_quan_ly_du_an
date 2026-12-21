package com.yb04.backend;

import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.telegram.TelegramBotClient;
import com.yb04.backend.module.telegram.TelegramBotService;
import com.yb04.backend.repository.UserRepository;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = {
        "app.telegram.enabled=true",
        "app.telegram.bot-token=test-bot-token-secret",
        "app.telegram.group-chat-id=-100123456"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class TelegramBotIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private TestAuthSupport authSupport;
    @Autowired private UserRepository userRepository;
    @Autowired private TelegramBotService telegramBotService;

    @MockitoBean
    private TelegramBotClient telegramBotClient;

    @BeforeEach
    void setUp() {
        when(telegramBotClient.sendMessage(anyString(), anyString(), anyString())).thenReturn(true);
    }

    @Test
    void handlesWhitelistStartCommandsPushNotificationsAndAdminEndpoints() throws Exception {
        String leaderBearer = authSupport.ensureUserAndBearerToken("u-tg-lead", "Minh Leader", "lead.tg@yb04.vn", "LEADER");
        String staffBearer = authSupport.ensureUserAndBearerToken("u-tg-staff", "Hương NV", "staff.tg@yb04.vn", "STAFF");

        UserEntity staff = userRepository.findById("u-tg-staff").orElseThrow();
        staff.setTelegramUsername("huong_yb04");
        userRepository.save(staff);

        // 1. Unknown private user is rejected politely
        telegramBotService.handleIncomingUpdate(Map.of(
                "update_id", 1001,
                "message", Map.of(
                        "chat", Map.of("id", 999888L, "type", "private"),
                        "from", Map.of("username", "stranger_user"),
                        "text", "/tondong"
                )
        ));
        ArgumentCaptor<String> strangerMsg = ArgumentCaptor.forClass(String.class);
        verify(telegramBotClient).sendMessage(eq("test-bot-token-secret"), eq("999888"), strangerMsg.capture());
        assertTrue(strangerMsg.getValue().contains("chưa được liên kết"));

        // 2. Known user sends /start -> chatId saved automatically
        telegramBotService.handleIncomingUpdate(Map.of(
                "update_id", 1002,
                "message", Map.of(
                        "chat", Map.of("id", 777666L, "type", "private"),
                        "from", Map.of("username", "Huong_YB04"),
                        "text", "/start"
                )
        ));
        UserEntity updatedStaff = userRepository.findById("u-tg-staff").orElseThrow();
        assertEquals("777666", updatedStaff.getTelegramChatId());

        // 3. Create overdue daily task assigned to staff -> triggers push to Group & Staff DM
        mockMvc.perform(post("/api/daily-tasks")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Gửi hồ sơ nghiệm thu Yên Bài",
                                  "priority": "urgent",
                                  "status": "backlog",
                                  "assigneeId": "u-tg-staff",
                                  "createdDate": "2020-01-01",
                                  "dueDate": "2020-01-02"
                                }
                                """))
                .andExpect(status().isOk());

        ArgumentCaptor<String> groupPush = ArgumentCaptor.forClass(String.class);
        verify(telegramBotClient, atLeastOnce()).sendMessage(eq("test-bot-token-secret"), eq("-100123456"), groupPush.capture());
        assertTrue(groupPush.getAllValues().stream().anyMatch(msg -> msg.contains("Gửi hồ sơ nghiệm thu Yên Bài")));

        ArgumentCaptor<String> dmPush = ArgumentCaptor.forClass(String.class);
        verify(telegramBotClient, atLeastOnce()).sendMessage(eq("test-bot-token-secret"), eq("777666"), dmPush.capture());
        assertTrue(dmPush.getAllValues().stream().anyMatch(msg -> msg.contains("Gửi hồ sơ nghiệm thu Yên Bài")));

        // 4. Commands /tondong, /viectoi, /quahan
        telegramBotService.handleIncomingUpdate(Map.of(
                "update_id", 1003,
                "message", Map.of(
                        "chat", Map.of("id", -100123456L, "type", "supergroup"),
                        "from", Map.of("username", "any_group_member"),
                        "text", "/tondong@yb04_bot"
                )
        ));
        telegramBotService.handleIncomingUpdate(Map.of(
                "update_id", 1004,
                "message", Map.of(
                        "chat", Map.of("id", 777666L, "type", "private"),
                        "from", Map.of("username", "huong_yb04"),
                        "text", "/viectoi"
                )
        ));
        telegramBotService.handleIncomingUpdate(Map.of(
                "update_id", 1005,
                "message", Map.of(
                        "chat", Map.of("id", -100123456L, "type", "supergroup"),
                        "from", Map.of("username", "any_group_member"),
                        "text", "/quahan"
                )
        ));

        ArgumentCaptor<String> allGroupReplies = ArgumentCaptor.forClass(String.class);
        verify(telegramBotClient, atLeastOnce()).sendMessage(eq("test-bot-token-secret"), eq("-100123456"), allGroupReplies.capture());
        List<String> groupMessages = allGroupReplies.getAllValues();
        assertTrue(groupMessages.stream().anyMatch(m -> m.contains("TỒN ĐỌNG HỆ THỐNG YB04")));
        assertTrue(groupMessages.stream().anyMatch(m -> m.contains("CÔNG VIỆC QUÁ HẠN")));

        // 5. Admin endpoints: Staff -> 403, Leader -> 200 without exposing botToken
        mockMvc.perform(get("/api/telegram/status")
                        .header("Authorization", staffBearer))
                .andExpect(status().isForbidden());

        String statusResponse = mockMvc.perform(get("/api/telegram/status")
                        .header("Authorization", leaderBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled", is(true)))
                .andExpect(jsonPath("$.data.tokenConfigured", is(true)))
                .andExpect(jsonPath("$.data.groupConfigured", is(true)))
                .andReturn()
                .getResponse()
                .getContentAsString();
        assertFalse(statusResponse.contains("test-bot-token-secret"));

        mockMvc.perform(post("/api/telegram/test-message")
                        .header("Authorization", leaderBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Test kết nối YB04\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.sent", is(true)));
    }
}

package com.yb04.backend;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthRbacIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @BeforeEach
    void ensureDemoUsers() {
        if (userRepository.findById("user-1").isEmpty()) {
            UserEntity leader = new UserEntity();
            leader.setId("user-1");
            leader.setFullName("Nguyễn Văn Minh");
            leader.setEmail("minh.nv@vntech.vn");
            leader.setUsername("minh.nv");
            leader.setSystemRole(AuthService.ROLE_LEADER);
            leader.setPasswordHash(AuthService.hashPassword("123456"));
            leader.setActive(true);
            userRepository.save(leader);
        }
        if (userRepository.findById("user-2").isEmpty()) {
            UserEntity staff = new UserEntity();
            staff.setId("user-2");
            staff.setFullName("Trần Thị Hương");
            staff.setEmail("huong.tt@vntech.vn");
            staff.setUsername("huong.tt");
            staff.setSystemRole(AuthService.ROLE_STAFF);
            staff.setPasswordHash(AuthService.hashPassword("123456"));
            staff.setActive(true);
            userRepository.save(staff);
        }
    }

    @Test
    void loginMeAndRoleGuardWorkForLeaderAndStaff() throws Exception {
        // 1. Sai mật khẩu -> 401
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"minh.nv@vntech.vn\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized());

        // 2. Thiếu token khi gọi /api/auth/me -> 401
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized());

        // 3. Leader đăng nhập thành công -> 200
        MvcResult leaderLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"minh.nv@vntech.vn\",\"password\":\"123456\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.user.systemRole", is("LEADER")))
                .andReturn();
        String leaderToken = objectMapper.readTree(leaderLogin.getResponse().getContentAsString()).path("data").path("token").asText();

        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + leaderToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id", is("user-1")));

        // 4. Staff đăng nhập thành công -> 200
        MvcResult staffLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"huong.tt@vntech.vn\",\"password\":\"123456\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.systemRole", is("STAFF")))
                .andReturn();
        String staffToken = objectMapper.readTree(staffLogin.getResponse().getContentAsString()).path("data").path("token").asText();

        // 5. Staff không được tạo dự án -> 403 Forbidden
        mockMvc.perform(post("/api/projects")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"STAFF-FAIL\",\"name\":\"Dự án Staff\",\"leaderId\":\"user-1\"}"))
                .andExpect(status().isForbidden());

        // 6. Leader tạo dự án thành công -> 200
        mockMvc.perform(post("/api/projects")
                        .header("Authorization", "Bearer " + leaderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"AUTH-TEST-01\",\"name\":\"Dự án Kiểm thử Auth\",\"leaderId\":\"user-1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.code", is("AUTH-TEST-01")));

        // 7. Leader xem được toàn bộ dự án
        MvcResult leaderProjects = mockMvc.perform(get("/api/projects")
                        .header("Authorization", "Bearer " + leaderToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode leaderArr = objectMapper.readTree(leaderProjects.getResponse().getContentAsString()).path("data");
        org.junit.jupiter.api.Assertions.assertTrue(leaderArr.size() >= 1);
    }

    @Test
    void firstTimeChangePasswordSkipsCurrentPasswordAndUnlocksUser() throws Exception {
        MvcResult leaderLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"minh.nv@vntech.vn\",\"password\":\"123456\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String leaderToken = objectMapper.readTree(leaderLogin.getResponse().getContentAsString()).path("data").path("token").asText();

        mockMvc.perform(post("/api/users")
                        .header("Authorization", "Bearer " + leaderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Nhân viên Mới\",\"email\":\"newbie@vntech.vn\",\"username\":\"newbie\",\"password\":\"123456\",\"mustChangePassword\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mustChangePassword", is(true)));

        MvcResult newbieLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"newbie\",\"password\":\"123456\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.mustChangePassword", is(true)))
                .andReturn();
        String newbieToken = objectMapper.readTree(newbieLogin.getResponse().getContentAsString()).path("data").path("token").asText();

        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + newbieToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newPassword\":\"matkhaumoi123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mustChangePassword", is(false)));

        // Sau khi đã đổi lần đầu, đổi tiếp bắt buộc phải có mật khẩu hiện tại đúng
        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + newbieToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newPassword\":\"matkhaumoi456\"}"))
                .andExpect(status().isBadRequest());
    }
}

package com.yb04.backend.module.auth;

import com.yb04.backend.common.ApiResponse;
import com.yb04.backend.entity.UserEntity;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService authService;
    private final String telegramBotToken;

    public AuthController(
            AuthService authService,
            @Value("${app.telegram.bot-token:}") String telegramBotToken
    ) {
        this.authService = authService;
        this.telegramBotToken = telegramBotToken;
    }

    @PostMapping("/login")
    public ApiResponse<Map<String, Object>> login(@RequestBody Map<String, Object> body) {
        String identifier = body != null && body.get("identifier") != null
                ? String.valueOf(body.get("identifier"))
                : (body != null && body.get("email") != null ? String.valueOf(body.get("email")) : "");
        String password = body != null && body.get("password") != null ? String.valueOf(body.get("password")) : "";
        return ApiResponse.ok(authService.login(identifier, password), "Đăng nhập thành công.");
    }

    @PostMapping("/telegram-webapp")
    public ApiResponse<Map<String, Object>> loginTelegramWebApp(@RequestBody Map<String, Object> body) {
        String initData = body != null && body.get("initData") != null ? String.valueOf(body.get("initData")) : "";
        return ApiResponse.ok(
                authService.loginWithTelegramWebApp(initData, telegramBotToken),
                "Đăng nhập Telegram Mini App thành công."
        );
    }

    @GetMapping("/me")
    public ApiResponse<Map<String, Object>> me(
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        UserEntity user = authService.requireAuthenticated(authHeader);
        return ApiResponse.ok(authService.toUserDto(user));
    }

    @GetMapping("/demo-accounts")
    public ApiResponse<List<Map<String, Object>>> demoAccounts() {
        return ApiResponse.ok(authService.listDemoAccounts());
    }

    @PostMapping("/logout")
    public ApiResponse<Map<String, Object>> logout() {
        return ApiResponse.ok(Map.of("loggedOut", true), "Đã đăng xuất.");
    }

    @PostMapping("/change-password")
    public ApiResponse<Map<String, Object>> changePassword(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> body
    ) {
        UserEntity user = authService.requireAuthenticated(authHeader);
        String currentPassword = body != null && body.get("currentPassword") != null ? String.valueOf(body.get("currentPassword")) : "";
        String newPassword = body != null && body.get("newPassword") != null ? String.valueOf(body.get("newPassword")) : "";
        return ApiResponse.ok(authService.changePassword(user, currentPassword, newPassword), "Đã đổi mật khẩu thành công.");
    }
}

package com.yb04.backend.module.telegram;

import com.yb04.backend.common.ApiResponse;
import com.yb04.backend.module.auth.AuthService;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/telegram")
public class TelegramAdminController {
    private final TelegramBotService telegramBotService;
    private final AuthService authService;

    public TelegramAdminController(TelegramBotService telegramBotService, AuthService authService) {
        this.telegramBotService = telegramBotService;
        this.authService = authService;
    }

    @GetMapping("/status")
    public ApiResponse<Map<String, Object>> status() {
        authService.assertLeader();
        return ApiResponse.ok(telegramBotService.getStatus(), "Trạng thái Telegram Bot");
    }

    @PostMapping("/test-message")
    public ApiResponse<Map<String, Object>> testMessage(@RequestBody(required = false) Map<String, Object> body) {
        authService.assertLeader();
        String message = body != null && body.get("message") != null ? String.valueOf(body.get("message")) : null;
        return ApiResponse.ok(telegramBotService.sendTestMessage(message), "Đã gửi tin nhắn thử nghiệm tới Group Telegram");
    }
}

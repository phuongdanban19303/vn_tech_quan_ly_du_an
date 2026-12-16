package com.yb04.backend.module.auth;

import com.yb04.backend.entity.UserEntity;
import java.util.Map;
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

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public Map<String, Object> login(@RequestBody Map<String, Object> body) {
        String identifier = body != null && body.get("identifier") != null
                ? String.valueOf(body.get("identifier"))
                : (body != null && body.get("email") != null ? String.valueOf(body.get("email")) : "");
        String password = body != null && body.get("password") != null ? String.valueOf(body.get("password")) : "";
        return authService.login(identifier, password);
    }

    @GetMapping("/me")
    public Map<String, Object> me(
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        UserEntity user = authService.requireAuthenticated(authHeader);
        return authService.toUserDto(user);
    }

    @PostMapping("/logout")
    public Map<String, Object> logout() {
        return Map.of("loggedOut", true);
    }
}

package com.yb04.backend.module.auth;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.config.AuditPayloadLogFilter;
import com.yb04.backend.entity.UserEntity;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Set;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class JwtAuthInterceptor implements HandlerInterceptor {
    private static final Set<String> PUBLIC_PATHS = Set.of(
            "/api/health",
            "/api/auth/login",
            "/api/auth/telegram-webapp",
            "/api/auth/logout",
            "/api/auth/demo-accounts"
    );

    private final AuthService authService;

    public JwtAuthInterceptor(AuthService authService) {
        this.authService = authService;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String path = request.getRequestURI();
        if (path == null || !path.startsWith("/api/") || PUBLIC_PATHS.contains(path)) {
            return true;
        }

        String authHeader = request.getHeader("Authorization");
        if ((authHeader == null || authHeader.isBlank())
                && (path.matches("^/api/files/[^/]+/content$") || "/api/notifications/stream".equals(path))) {
            String queryToken = request.getParameter("token");
            if (queryToken != null && !queryToken.isBlank()) {
                authHeader = "Bearer " + queryToken;
            }
        }

        UserEntity user = authService.resolveOptionalUser(authHeader);
        if (user == null) {
            throw new DomainException(
                    ErrorCode.UNAUTHORIZED,
                    HttpStatus.UNAUTHORIZED,
                    "Vui lòng đăng nhập (thiếu Authorization Bearer JWT)."
            );
        }
        AuthContextHolder.setCurrentUser(user);
        request.setAttribute(AuditPayloadLogFilter.ATTR_USER_ID, user.getId() != null ? user.getId() : "unknown");
        request.setAttribute(AuditPayloadLogFilter.ATTR_USER_EMAIL, user.getEmail() != null ? user.getEmail() : "-");
        request.setAttribute(AuditPayloadLogFilter.ATTR_USER_ROLE, user.getSystemRole() != null ? user.getSystemRole() : "-");
        MDC.put("userId", user.getId() != null ? user.getId() : "unknown");
        return true;
    }

    @Override
    public void afterCompletion(
            HttpServletRequest request,
            HttpServletResponse response,
            Object handler,
            Exception ex
    ) {
        MDC.remove("userId");
        AuthContextHolder.clear();
    }
}

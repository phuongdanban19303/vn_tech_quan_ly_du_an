package com.yb04.backend.module.auth;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.entity.UserEntity;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class JwtAuthInterceptor implements HandlerInterceptor {
    private static final Logger AUDIT_LOGGER = LoggerFactory.getLogger("AUDIT");
    private static final String ATTR_START_TIME_MS = "yb04.audit.startTimeMs";
    private static final Set<String> PUBLIC_PATHS = Set.of(
            "/api/health",
            "/api/auth/login",
            "/api/auth/logout",
            "/api/auth/demo-accounts"
    );
    private static final Set<String> IGNORED_AUDIT_PATHS = Set.of(
            "/api/health",
            "/api/notifications/stream"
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
        request.setAttribute(ATTR_START_TIME_MS, System.currentTimeMillis());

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
        try {
            logAuditEvent(request, response, AuthContextHolder.getCurrentUser(), ex);
        } finally {
            MDC.remove("userId");
            AuthContextHolder.clear();
        }
    }

    private void logAuditEvent(
            HttpServletRequest request,
            HttpServletResponse response,
            UserEntity user,
            Exception ex
    ) {
        String method = request.getMethod();
        String path = request.getRequestURI();
        if ("OPTIONS".equalsIgnoreCase(method) || path == null || !path.startsWith("/api/") || IGNORED_AUDIT_PATHS.contains(path)) {
            return;
        }

        Object startObj = request.getAttribute(ATTR_START_TIME_MS);
        long durationMs = (startObj instanceof Long start) ? Math.max(0L, System.currentTimeMillis() - start) : 0L;
        String userId = user != null && user.getId() != null ? user.getId() : "anonymous";
        String userEmail = user != null && user.getEmail() != null ? user.getEmail() : "-";
        String role = user != null && user.getSystemRole() != null ? user.getSystemRole() : "-";
        String clientIp = resolveClientIp(request);
        int status = response != null ? response.getStatus() : 0;

        if (ex != null || status >= 500) {
            AUDIT_LOGGER.warn(
                    "AUDIT method={} path={} status={} durationMs={} userId={} email={} role={} ip={} error={}",
                    method,
                    path,
                    status,
                    durationMs,
                    userId,
                    userEmail,
                    role,
                    clientIp,
                    ex != null ? ex.getClass().getSimpleName() : "HTTP_" + status
            );
            return;
        }

        AUDIT_LOGGER.info(
                "AUDIT method={} path={} status={} durationMs={} userId={} email={} role={} ip={}",
                method,
                path,
                status,
                durationMs,
                userId,
                userEmail,
                role,
                clientIp
        );
    }

    private static String resolveClientIp(HttpServletRequest request) {
        String cfIp = request.getHeader("CF-Connecting-IP");
        if (cfIp != null && !cfIp.isBlank()) {
            return cfIp.trim();
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            int commaIdx = forwarded.indexOf(',');
            return (commaIdx > 0 ? forwarded.substring(0, commaIdx) : forwarded).trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "-";
    }
}

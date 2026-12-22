package com.yb04.backend.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingRequestWrapper;
import org.springframework.web.util.ContentCachingResponseWrapper;

/**
 * Logs one structured AUDIT line per API request to stdout (ingested by Loki).
 * - Includes userId, email, role, client IP, HTTP method, path, status, durationMs.
 * - Includes masked, truncated request/response body for write operations (POST/PUT/PATCH/DELETE)
 *   and for failed requests (status >= 400).
 * - Skips SSE streams, binary file downloads/uploads, and health checks.
 */
@Component
@Order(Ordered.LOWEST_PRECEDENCE)
public class AuditPayloadLogFilter extends OncePerRequestFilter {
    public static final String ATTR_USER_ID = "yb04.audit.userId";
    public static final String ATTR_USER_EMAIL = "yb04.audit.email";
    public static final String ATTR_USER_ROLE = "yb04.audit.role";

    private static final Logger AUDIT_LOGGER = LoggerFactory.getLogger("AUDIT");
    private static final int MAX_BODY_CHARS = 1500;
    private static final Set<String> WRITE_METHODS = Set.of("POST", "PUT", "PATCH", "DELETE");
    private static final Pattern SENSITIVE_JSON_FIELD = Pattern.compile(
            "(\"(?:password|oldPassword|newPassword|confirmPassword|token|accessToken|refreshToken|secret|botToken|apiKey)\"\\s*:\\s*)\"[^\"]*\"",
            Pattern.CASE_INSENSITIVE
    );

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        String method = request.getMethod();
        if (path == null || !path.startsWith("/api/")) {
            return true;
        }
        if ("OPTIONS".equalsIgnoreCase(method)) {
            return true;
        }
        if ("/api/health".equals(path) || "/api/notifications/stream".equals(path)) {
            return true;
        }
        return path.matches("^/api/files/[^/]+/content$");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        ContentCachingRequestWrapper wrappedRequest = new ContentCachingRequestWrapper(request);
        ContentCachingResponseWrapper wrappedResponse = new ContentCachingResponseWrapper(response);
        long startMs = System.currentTimeMillis();
        Throwable failure = null;

        try {
            filterChain.doFilter(wrappedRequest, wrappedResponse);
        } catch (IOException | ServletException | RuntimeException ex) {
            failure = ex;
            throw ex;
        } finally {
            try {
                writeAuditLog(wrappedRequest, wrappedResponse, System.currentTimeMillis() - startMs, failure);
            } finally {
                wrappedResponse.copyBodyToResponse();
            }
        }
    }

    private void writeAuditLog(
            ContentCachingRequestWrapper request,
            ContentCachingResponseWrapper response,
            long durationMs,
            Throwable failure
    ) {
        String method = request.getMethod();
        String path = request.getRequestURI();
        int status = response.getStatus();
        String userId = readAttr(request, ATTR_USER_ID, "anonymous");
        String email = readAttr(request, ATTR_USER_EMAIL, "-");
        String role = readAttr(request, ATTR_USER_ROLE, "-");
        String clientIp = resolveClientIp(request);

        boolean includePayloads = WRITE_METHODS.contains(method.toUpperCase()) || status >= 400 || failure != null;
        String reqBody = includePayloads ? extractRequestBody(request) : "-";
        String resBody = includePayloads ? extractResponseBody(response) : "-";

        if (failure != null || status >= 500) {
            AUDIT_LOGGER.warn(
                    "AUDIT method={} path={} status={} durationMs={} userId={} email={} role={} ip={} error={} req={} res={}",
                    method,
                    path,
                    status,
                    Math.max(0L, durationMs),
                    userId,
                    email,
                    role,
                    clientIp,
                    failure != null ? failure.getClass().getSimpleName() : "HTTP_" + status,
                    reqBody,
                    resBody
            );
            return;
        }

        if (includePayloads) {
            AUDIT_LOGGER.info(
                    "AUDIT method={} path={} status={} durationMs={} userId={} email={} role={} ip={} req={} res={}",
                    method,
                    path,
                    status,
                    Math.max(0L, durationMs),
                    userId,
                    email,
                    role,
                    clientIp,
                    reqBody,
                    resBody
            );
            return;
        }

        AUDIT_LOGGER.info(
                "AUDIT method={} path={} status={} durationMs={} userId={} email={} role={} ip={}",
                method,
                path,
                status,
                Math.max(0L, durationMs),
                userId,
                email,
                role,
                clientIp
        );
    }

    private static String extractRequestBody(ContentCachingRequestWrapper request) {
        String contentType = request.getContentType();
        if (contentType != null && contentType.toLowerCase().contains("multipart/form-data")) {
            return "[multipart]";
        }
        byte[] bytes = request.getContentAsByteArray();
        if (bytes == null || bytes.length == 0) {
            return "-";
        }
        return sanitizeAndTruncate(new String(bytes, StandardCharsets.UTF_8));
    }

    private static String extractResponseBody(ContentCachingResponseWrapper response) {
        String contentType = response.getContentType();
        if (contentType != null && !contentType.toLowerCase().contains("json") && !contentType.toLowerCase().contains("text")) {
            return "[binary:" + contentType + "]";
        }
        byte[] bytes = response.getContentAsByteArray();
        if (bytes == null || bytes.length == 0) {
            return "-";
        }
        return sanitizeAndTruncate(new String(bytes, StandardCharsets.UTF_8));
    }

    static String sanitizeAndTruncate(String raw) {
        if (raw == null || raw.isBlank()) {
            return "-";
        }
        String singleLine = raw.replace('\r', ' ').replace('\n', ' ').trim();
        String masked = SENSITIVE_JSON_FIELD.matcher(singleLine).replaceAll("$1\"***\"");
        if (masked.length() <= MAX_BODY_CHARS) {
            return masked;
        }
        return masked.substring(0, MAX_BODY_CHARS) + "...(truncated)";
    }

    private static String readAttr(HttpServletRequest request, String name, String fallback) {
        Object value = request.getAttribute(name);
        if (value == null) {
            return fallback;
        }
        String str = String.valueOf(value);
        return str.isBlank() ? fallback : str;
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

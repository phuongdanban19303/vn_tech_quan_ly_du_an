package com.yb04.backend.module.auth;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.entity.UserEntity;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Zero-dependency RFC 7519 JWT (HS256) provider.
 * Generates and verifies standard 3-part tokens: Base64Url(header).Base64Url(payload).Base64Url(signature).
 */
@Component
public class JwtTokenProvider {
    private static final String HMAC_ALG = "HmacSHA256";
    private static final Base64.Encoder URL_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder URL_DECODER = Base64.getUrlDecoder();

    private final String secret;
    private final long expirationSeconds;
    private final ObjectMapper objectMapper;

    public JwtTokenProvider(
            @Value("${app.auth.secret:yb04-jwt-hmac-sha256-secret-key-2026-production-grade}") String secret,
            @Value("${app.auth.jwt-expiration-seconds:2592000}") long expirationSeconds,
            ObjectMapper objectMapper
    ) {
        this.secret = secret;
        this.expirationSeconds = expirationSeconds;
        this.objectMapper = objectMapper;
    }

    public long getExpirationSeconds() {
        return expirationSeconds;
    }

    public String generateToken(UserEntity user, String resolvedRole, String resolvedUsername) {
        return generateTokenWithExpiry(user, resolvedRole, resolvedUsername, expirationSeconds);
    }

    public String generateTokenWithExpiry(
            UserEntity user,
            String resolvedRole,
            String resolvedUsername,
            long ttlSeconds
    ) {
        try {
            long nowSec = Instant.now().getEpochSecond();
            Map<String, Object> header = new LinkedHashMap<>();
            header.put("alg", "HS256");
            header.put("typ", "JWT");

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("sub", user.getId());
            payload.put("email", user.getEmail() != null ? user.getEmail() : "");
            payload.put("username", resolvedUsername);
            payload.put("role", resolvedRole);
            payload.put("iat", nowSec);
            payload.put("exp", nowSec + ttlSeconds);

            String headerB64 = URL_ENCODER.encodeToString(objectMapper.writeValueAsBytes(header));
            String payloadB64 = URL_ENCODER.encodeToString(objectMapper.writeValueAsBytes(payload));
            String signingInput = headerB64 + "." + payloadB64;
            String signatureB64 = sign(signingInput);
            return signingInput + "." + signatureB64;
        } catch (Exception e) {
            throw new IllegalStateException("Không thể tạo JWT token.", e);
        }
    }

    public Map<String, Object> parseAndVerify(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Thiếu JWT token xác thực.");
        }
        String[] parts = rawToken.trim().split("\\.");
        if (parts.length != 3) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Định dạng JWT không hợp lệ.");
        }
        String signingInput = parts[0] + "." + parts[1];
        String expectedSig = sign(signingInput);
        boolean sigValid = MessageDigest.isEqual(
                expectedSig.getBytes(StandardCharsets.UTF_8),
                parts[2].getBytes(StandardCharsets.UTF_8)
        );
        if (!sigValid) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Chữ ký JWT không hợp lệ.");
        }

        try {
            Map<String, Object> header = objectMapper.readValue(
                    URL_DECODER.decode(parts[0]),
                    new TypeReference<Map<String, Object>>() {}
            );
            if (!"HS256".equals(header.get("alg"))) {
                throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Thuật toán JWT không được hỗ trợ.");
            }
            Map<String, Object> payload = objectMapper.readValue(
                    URL_DECODER.decode(parts[1]),
                    new TypeReference<Map<String, Object>>() {}
            );
            Object expRaw = payload.get("exp");
            if (!(expRaw instanceof Number expNum)) {
                throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "JWT thiếu thời hạn (exp).");
            }
            if (Instant.now().getEpochSecond() >= expNum.longValue()) {
                throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Phiên đăng nhập (JWT) đã hết hạn. Vui lòng đăng nhập lại.");
            }
            return payload;
        } catch (DomainException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Không thể giải mã JWT token.");
        }
    }

    private String sign(String signingInput) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALG);
            SecretKeySpec keySpec = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), HMAC_ALG);
            mac.init(keySpec);
            byte[] sigBytes = mac.doFinal(signingInput.getBytes(StandardCharsets.UTF_8));
            return URL_ENCODER.encodeToString(sigBytes);
        } catch (Exception e) {
            throw new IllegalStateException("Cannot sign JWT with HS256", e);
        }
    }
}

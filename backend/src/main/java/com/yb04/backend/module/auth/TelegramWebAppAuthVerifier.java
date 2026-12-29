package com.yb04.backend.module.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.http.HttpStatus;

public final class TelegramWebAppAuthVerifier {
    private static final long MAX_AGE_SECONDS = 86400L;
    private static final ObjectMapper MAPPER = new ObjectMapper();

    public record TelegramUserInfo(String chatId, String username) {}

    private TelegramWebAppAuthVerifier() {
    }

    public static TelegramUserInfo verifyAndExtractUser(String initData, String botToken) {
        if (initData == null || initData.isBlank()) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Thiếu dữ liệu xác thực Telegram WebApp.");
        }
        if (botToken == null || botToken.isBlank()) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Chưa cấu hình Telegram Bot Token.");
        }

        Map<String, String> params = new TreeMap<>();
        String providedHash = "";
        for (String pair : initData.split("&")) {
            int idx = pair.indexOf('=');
            if (idx <= 0) continue;
            String key = URLDecoder.decode(pair.substring(0, idx), StandardCharsets.UTF_8);
            String val = URLDecoder.decode(pair.substring(idx + 1), StandardCharsets.UTF_8);
            if ("hash".equals(key)) {
                providedHash = val;
            } else {
                params.put(key, val);
            }
        }
        if (providedHash.isBlank()) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Chữ ký Telegram WebApp không hợp lệ.");
        }

        StringBuilder checkString = new StringBuilder();
        for (Map.Entry<String, String> entry : params.entrySet()) {
            if (!checkString.isEmpty()) {
                checkString.append('\n');
            }
            checkString.append(entry.getKey()).append('=').append(entry.getValue());
        }

        String computedHash = computeTelegramHash(checkString.toString(), botToken.trim());
        if (!MessageDigest.isEqual(
                computedHash.getBytes(StandardCharsets.UTF_8),
                providedHash.toLowerCase().getBytes(StandardCharsets.UTF_8))) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Xác thực Telegram WebApp thất bại.");
        }

        String authDateStr = params.get("auth_date");
        if (authDateStr != null && !authDateStr.isBlank()) {
            try {
                long authDate = Long.parseLong(authDateStr.trim());
                long nowSec = Instant.now().getEpochSecond();
                if (nowSec - authDate > MAX_AGE_SECONDS) {
                    throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Phiên Telegram WebApp đã hết hạn.");
                }
            } catch (NumberFormatException ignored) {
                throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Thời gian xác thực Telegram không hợp lệ.");
            }
        }

        String userJson = params.get("user");
        if (userJson == null || userJson.isBlank()) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Không tìm thấy thông tin người dùng Telegram.");
        }
        try {
            JsonNode node = MAPPER.readTree(userJson);
            String chatId = node.hasNonNull("id") ? node.get("id").asText() : "";
            String username = node.hasNonNull("username") ? node.get("username").asText() : "";
            if (chatId.isBlank() && username.isBlank()) {
                throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Thông tin tài khoản Telegram trống.");
            }
            return new TelegramUserInfo(chatId, username);
        } catch (DomainException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Dữ liệu người dùng Telegram không hợp lệ.");
        }
    }

    static String computeTelegramHash(String dataCheckString, String botToken) {
        try {
            Mac secretMac = Mac.getInstance("HmacSHA256");
            secretMac.init(new SecretKeySpec("WebAppData".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] secretKey = secretMac.doFinal(botToken.getBytes(StandardCharsets.UTF_8));

            Mac dataMac = Mac.getInstance("HmacSHA256");
            dataMac.init(new SecretKeySpec(secretKey, "HmacSHA256"));
            byte[] hashBytes = dataMac.doFinal(dataCheckString.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashBytes).toLowerCase();
        } catch (Exception ex) {
            throw new IllegalStateException("HMAC-SHA256 unavailable", ex);
        }
    }
}

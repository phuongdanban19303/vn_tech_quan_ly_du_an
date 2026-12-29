package com.yb04.backend.module.auth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.yb04.backend.common.DomainException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class TelegramWebAppAuthVerifierTest {

    @Test
    void verifiesValidInitDataAndExtractsUser() {
        String botToken = "123456:ABC-DEF-test-token";
        long now = Instant.now().getEpochSecond();
        String userJson = "{\"id\":987654321,\"username\":\"duyphuong\"}";
        String checkString = "auth_date=" + now + "\nuser=" + userJson;
        String hash = TelegramWebAppAuthVerifier.computeTelegramHash(checkString, botToken);

        String initData = "auth_date=" + now
                + "&user=" + URLEncoder.encode(userJson, StandardCharsets.UTF_8)
                + "&hash=" + hash;

        TelegramWebAppAuthVerifier.TelegramUserInfo info =
                TelegramWebAppAuthVerifier.verifyAndExtractUser(initData, botToken);
        assertEquals("987654321", info.chatId());
        assertEquals("duyphuong", info.username());
    }

    @Test
    void rejectsTamperedHash() {
        String botToken = "123456:ABC-DEF-test-token";
        long now = Instant.now().getEpochSecond();
        String userJson = "{\"id\":987654321,\"username\":\"duyphuong\"}";
        String initData = "auth_date=" + now
                + "&user=" + URLEncoder.encode(userJson, StandardCharsets.UTF_8)
                + "&hash=000000deadbeef";

        assertThrows(DomainException.class,
                () -> TelegramWebAppAuthVerifier.verifyAndExtractUser(initData, botToken));
    }
}

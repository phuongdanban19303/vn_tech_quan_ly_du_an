package com.yb04.backend.module.users;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.repository.UserRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UsersService {
    private static final Set<String> SYSTEM_ROLES = Set.of(AuthService.ROLE_LEADER, AuthService.ROLE_STAFF);
    private static final Pattern TELEGRAM_USERNAME_PATTERN = Pattern.compile("^[a-z0-9_]{5,32}$");
    private static final Pattern TELEGRAM_CHAT_ID_PATTERN = Pattern.compile("^-?\\d{5,20}$");
    private final UserRepository userRepository;

    public UsersService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public List<UserEntity> findAll() {
        return userRepository.findAll();
    }

    public UserEntity assertActiveUser(String userId, String fieldLabel) {
        String id = ValidationUtils.requireNonEmpty(userId, fieldLabel);
        UserEntity user = userRepository.findById(id)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        fieldLabel + " \"" + id + "\" không tồn tại."
                ));
        if (Boolean.FALSE.equals(user.getActive())) {
            throw DomainException.conflict(
                    ErrorCode.USER_INACTIVE,
                    fieldLabel + " \"" + user.getFullName() + "\" đã ngừng hoạt động."
            );
        }
        return user;
    }

    @Transactional
    public UserEntity create(Map<String, Object> body) {
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu nhân sự không hợp lệ.");
        }
        String fullName = ValidationUtils.requireNonEmpty(asString(body.get("fullName")), "Họ tên nhân sự");
        String id = body.get("id") != null && !asString(body.get("id")).isBlank()
                ? asString(body.get("id")).trim()
                : "user-" + UUID.randomUUID().toString().substring(0, 8);
        String email = ValidationUtils.optionalString(asString(body.get("email")));
        String username = body.get("username") != null && !asString(body.get("username")).isBlank()
                ? asString(body.get("username")).trim()
                : (email.contains("@") ? email.substring(0, email.indexOf('@')) : id);
        assertUniqueCredentials(null, email, username);
        String systemRole = body.get("systemRole") != null && !asString(body.get("systemRole")).isBlank()
                ? ValidationUtils.requireEnum(asString(body.get("systemRole")).trim().toUpperCase(Locale.ROOT), SYSTEM_ROLES, "Vai trò hệ thống")
                : AuthService.ROLE_STAFF;
        String rawPassword = body.get("password") != null && !asString(body.get("password")).isBlank()
                ? asString(body.get("password")).trim()
                : AuthService.DEFAULT_DEMO_PASSWORD;

        UserEntity entity = new UserEntity();
        entity.setId(id);
        entity.setFullName(fullName);
        entity.setPhone(ValidationUtils.optionalString(asString(body.get("phone"))));
        entity.setEmail(email);
        entity.setUsername(username);
        entity.setSystemRole(systemRole);
        entity.setPasswordHash(AuthService.hashPassword(rawPassword));
        entity.setActive(body.get("active") == null ? true : Boolean.TRUE.equals(body.get("active")));
        entity.setTelegramUsername(normalizeTelegramUsername(asString(body.get("telegramUsername"))));
        entity.setTelegramChatId(normalizeTelegramChatId(asString(body.get("telegramChatId"))));
        entity.setMustChangePassword(body.get("mustChangePassword") == null ? true : Boolean.TRUE.equals(body.get("mustChangePassword")));
        return userRepository.save(entity);
    }

    @Transactional
    public List<UserEntity> bulkCreate(List<Map<String, Object>> rows) {
        if (rows == null || rows.isEmpty()) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Danh sách nhân sự import không được rỗng.");
        }
        List<UserEntity> created = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            created.add(create(row));
        }
        return created;
    }

    @Transactional
    public UserEntity update(String id, Map<String, Object> body) {
        String targetId = ValidationUtils.requireNonEmpty(id, "ID nhân sự");
        if (body == null) {
            throw DomainException.badRequest(ErrorCode.INVALID_INPUT, "Dữ liệu cập nhật nhân sự không hợp lệ.");
        }
        UserEntity current = userRepository.findById(targetId)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy nhân sự \"" + targetId + "\"."
                ));

        if (body.containsKey("fullName")) {
            current.setFullName(ValidationUtils.requireNonEmpty(asString(body.get("fullName")), "Họ tên nhân sự"));
        }
        if (body.containsKey("phone")) {
            current.setPhone(ValidationUtils.optionalString(asString(body.get("phone"))));
        }
        if (body.containsKey("email")) {
            String nextEmail = ValidationUtils.optionalString(asString(body.get("email")));
            assertUniqueCredentials(targetId, nextEmail, null);
            current.setEmail(nextEmail);
        }
        if (body.containsKey("username") && body.get("username") != null && !asString(body.get("username")).isBlank()) {
            String nextUsername = asString(body.get("username")).trim();
            assertUniqueCredentials(targetId, null, nextUsername);
            current.setUsername(nextUsername);
        }
        if (body.containsKey("systemRole") && body.get("systemRole") != null) {
            current.setSystemRole(ValidationUtils.requireEnum(
                    asString(body.get("systemRole")).trim().toUpperCase(Locale.ROOT),
                    SYSTEM_ROLES,
                    "Vai trò hệ thống"
            ));
        }
        if (body.containsKey("password") && body.get("password") != null && !asString(body.get("password")).isBlank()) {
            current.setPasswordHash(AuthService.hashPassword(asString(body.get("password")).trim()));
            current.setMustChangePassword(body.get("mustChangePassword") == null ? true : Boolean.TRUE.equals(body.get("mustChangePassword")));
        } else if (body.containsKey("mustChangePassword") && body.get("mustChangePassword") != null) {
            current.setMustChangePassword(Boolean.TRUE.equals(body.get("mustChangePassword")));
        }
        if (body.containsKey("active") && body.get("active") != null) {
            current.setActive(Boolean.TRUE.equals(body.get("active")));
        }
        boolean hasExplicitChatId = body.containsKey("telegramChatId");
        if (body.containsKey("telegramUsername")) {
            String normalizedTg = normalizeTelegramUsername(asString(body.get("telegramUsername")));
            if (!hasExplicitChatId && !normalizedTg.equals(current.getTelegramUsername())) {
                current.setTelegramChatId("");
            }
            current.setTelegramUsername(normalizedTg);
        }
        if (hasExplicitChatId) {
            current.setTelegramChatId(normalizeTelegramChatId(asString(body.get("telegramChatId"))));
        }
        return userRepository.save(current);
    }

    public static String normalizeTelegramChatId(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String cleaned = raw.trim();
        if (!TELEGRAM_CHAT_ID_PATTERN.matcher(cleaned).matches()) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    "Telegram Chat ID không hợp lệ (chỉ gồm chữ số, ví dụ: 123456789)."
            );
        }
        return cleaned;
    }

    public static String normalizeTelegramUsername(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String cleaned = raw.trim();
        while (cleaned.startsWith("@")) {
            cleaned = cleaned.substring(1).trim();
        }
        if (cleaned.isEmpty()) {
            return "";
        }
        String lower = cleaned.toLowerCase(Locale.ROOT);
        if (!TELEGRAM_USERNAME_PATTERN.matcher(lower).matches()) {
            throw DomainException.badRequest(
                    ErrorCode.INVALID_INPUT,
                    "Username Telegram không hợp lệ (cần 5–32 ký tự chữ thường, số hoặc dấu gạch dưới)."
            );
        }
        return lower;
    }

    @Transactional
    public UserEntity updateRole(String id, String systemRole) {
        String targetId = ValidationUtils.requireNonEmpty(id, "ID nhân sự");
        String normalizedRole = ValidationUtils.requireEnum(
                systemRole != null ? systemRole.trim().toUpperCase(Locale.ROOT) : null,
                SYSTEM_ROLES,
                "Vai trò hệ thống"
        );
        UserEntity current = userRepository.findById(targetId)
                .orElseThrow(() -> DomainException.notFound(
                        ErrorCode.ENTITY_NOT_FOUND,
                        "Không tìm thấy nhân sự \"" + targetId + "\"."
                ));
        current.setSystemRole(normalizedRole);
        return userRepository.save(current);
    }

    private void assertUniqueCredentials(String excludeUserId, String email, String username) {
        String normEmail = email != null ? email.trim().toLowerCase(Locale.ROOT) : "";
        String normUsername = username != null ? username.trim().toLowerCase(Locale.ROOT) : "";
        if (normEmail.isEmpty() && normUsername.isEmpty()) {
            return;
        }
        for (UserEntity existing : userRepository.findAll()) {
            if (excludeUserId != null && excludeUserId.equals(existing.getId())) {
                continue;
            }
            if (!normEmail.isEmpty() && existing.getEmail() != null
                    && normEmail.equals(existing.getEmail().trim().toLowerCase(Locale.ROOT))) {
                throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Email \"" + email + "\" đã được sử dụng bởi tài khoản khác.");
            }
            if (!normUsername.isEmpty() && existing.getUsername() != null
                    && normUsername.equals(existing.getUsername().trim().toLowerCase(Locale.ROOT))) {
                throw DomainException.conflict(ErrorCode.DUPLICATE_CODE, "Tên đăng nhập \"" + username + "\" đã tồn tại.");
            }
        }
    }

    private String asString(Object val) {
        return val == null ? null : String.valueOf(val);
    }
}

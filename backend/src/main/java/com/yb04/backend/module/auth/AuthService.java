package com.yb04.backend.module.auth;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.repository.AcceptanceDossierRepository;
import com.yb04.backend.repository.ConstructionTaskRepository;
import com.yb04.backend.repository.DeliveryBatchRepository;
import com.yb04.backend.repository.ProcurementBatchRepository;
import com.yb04.backend.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class AuthService {
    public static final String ROLE_LEADER = "LEADER";
    public static final String ROLE_STAFF = "STAFF";
    public static final String DEFAULT_DEMO_PASSWORD = "123456";

    private final String tokenSecret;
    private final UserRepository userRepository;
    private final ProcurementBatchRepository procurementRepository;
    private final DeliveryBatchRepository deliveryRepository;
    private final ConstructionTaskRepository constructionRepository;
    private final AcceptanceDossierRepository acceptanceRepository;

    public AuthService(
            @Value("${app.auth.secret:yb04-default-hmac-secret-key-2026}") String tokenSecret,
            UserRepository userRepository,
            ProcurementBatchRepository procurementRepository,
            DeliveryBatchRepository deliveryRepository,
            ConstructionTaskRepository constructionRepository,
            AcceptanceDossierRepository acceptanceRepository
    ) {
        this.tokenSecret = tokenSecret;
        this.userRepository = userRepository;
        this.procurementRepository = procurementRepository;
        this.deliveryRepository = deliveryRepository;
        this.constructionRepository = constructionRepository;
        this.acceptanceRepository = acceptanceRepository;
    }

    public static String hashPassword(String raw) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] encoded = digest.digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(encoded);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", e);
        }
    }

    private static String requireNonBlank(String value, String label) {
        if (value == null || value.isBlank()) {
            throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, label + " không được để trống.");
        }
        return value.trim();
    }

    public Map<String, Object> login(String identifier, String password) {
        String normalizedId = requireNonBlank(identifier, "Tài khoản / Email").toLowerCase();
        String rawPassword = requireNonBlank(password, "Mật khẩu");

        UserEntity matched = userRepository.findAll().stream()
                .filter(u -> matchesIdentifier(u, normalizedId))
                .findFirst()
                .orElseThrow(() -> new DomainException(
                        ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Tài khoản hoặc mật khẩu không chính xác."));

        if (Boolean.FALSE.equals(matched.getActive())) {
            throw new DomainException(
                    ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ Leader dự án.");
        }

        String storedHash = (matched.getPasswordHash() != null && !matched.getPasswordHash().isBlank())
                ? matched.getPasswordHash()
                : hashPassword(DEFAULT_DEMO_PASSWORD);
        if (!storedHash.equals(hashPassword(rawPassword))) {
            throw new DomainException(
                    ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Tài khoản hoặc mật khẩu không chính xác.");
        }

        String token = issueToken(matched);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("token", token);
        result.put("user", toUserDto(matched));
        return result;
    }

    public UserEntity requireAuthenticated(String authHeader) {
        UserEntity user = resolveOptionalUser(authHeader);
        if (user == null) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập để tiếp tục.");
        }
        return user;
    }

    public UserEntity resolveOptionalUser(String authHeader) {
        if (authHeader == null || authHeader.isBlank()) {
            return null;
        }
        String token = authHeader.startsWith("Bearer ") ? authHeader.substring(7).trim() : authHeader.trim();
        String[] parts = token.split("\\.");
        if (parts.length != 2) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Token đăng nhập không hợp lệ.");
        }
        String payloadB64 = parts[0];
        String signatureB64 = parts[1];
        if (!signPayload(payloadB64).equals(signatureB64)) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Chữ ký token không hợp lệ.");
        }
        String payload = new String(Base64.getUrlDecoder().decode(payloadB64), StandardCharsets.UTF_8);
        String[] fields = payload.split(":");
        if (fields.length < 2) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Nội dung token không hợp lệ.");
        }
        String userId = fields[0];
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Người dùng không tồn tại."));
        if (Boolean.FALSE.equals(user.getActive())) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Tài khoản đã bị khóa.");
        }
        return user;
    }

    public boolean isLeader(UserEntity user) {
        return user != null
                && !Boolean.FALSE.equals(user.getActive())
                && ROLE_LEADER.equalsIgnoreCase(resolveSystemRole(user));
    }

    public void assertLeaderIfPresent(String authHeader) {
        UserEntity actor = resolveOptionalUser(authHeader);
        if (actor != null && !isLeader(actor)) {
            throw new DomainException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, "Thao tác này chỉ dành cho Leader dự án.");
        }
    }

    public List<ProjectEntity> filterAccessibleProjects(String authHeader, List<ProjectEntity> projects) {
        UserEntity actor = resolveOptionalUser(authHeader);
        if (actor == null || isLeader(actor)) {
            return projects;
        }
        String userId = actor.getId();
        return projects.stream()
                .filter(p -> canAccessProject(userId, p))
                .toList();
    }

    private boolean canAccessProject(String userId, ProjectEntity project) {
        if (userId.equals(project.getLeaderId())) {
            return true;
        }
        if (project.getMemberIds() != null && project.getMemberIds().contains(userId)) {
            return true;
        }
        String projectId = project.getId();
        boolean inProc = procurementRepository.findByProjectId(projectId).stream()
                .anyMatch(b -> userId.equals(b.getAssigneeId()));
        if (inProc) return true;

        boolean inDel = deliveryRepository.findByProjectId(projectId).stream()
                .anyMatch(d -> userId.equals(d.getAssigneeId()));
        if (inDel) return true;

        boolean inCon = constructionRepository.findByProjectId(projectId).stream()
                .anyMatch(c -> userId.equals(c.getAssigneeId()));
        if (inCon) return true;

        return acceptanceRepository.findByProjectId(projectId)
                .map(a -> userId.equals(a.getAssigneeId()))
                .orElse(false);
    }

    public Map<String, Object> toUserDto(UserEntity user) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", user.getId());
        dto.put("fullName", user.getFullName());
        dto.put("email", user.getEmail());
        dto.put("username", resolveUsername(user));
        dto.put("systemRole", resolveSystemRole(user));
        dto.put("department", user.getDepartment());
        dto.put("active", user.getActive());
        return dto;
    }

    private String resolveSystemRole(UserEntity user) {
        if (user.getSystemRole() != null && !user.getSystemRole().isBlank()) {
            return user.getSystemRole().toUpperCase();
        }
        return "user-1".equals(user.getId()) ? ROLE_LEADER : ROLE_STAFF;
    }

    private String resolveUsername(UserEntity user) {
        if (user.getUsername() != null && !user.getUsername().isBlank()) {
            return user.getUsername();
        }
        if (user.getEmail() != null && user.getEmail().contains("@")) {
            return user.getEmail().substring(0, user.getEmail().indexOf('@'));
        }
        return user.getId();
    }

    private boolean matchesIdentifier(UserEntity user, String normalizedId) {
        String email = user.getEmail() != null ? user.getEmail().trim().toLowerCase() : "";
        String username = resolveUsername(user).trim().toLowerCase();
        return (!email.isEmpty() && email.equals(normalizedId))
                || (!username.isEmpty() && username.equals(normalizedId));
    }

    private String issueToken(UserEntity user) {
        String rawPayload = user.getId() + ":" + resolveSystemRole(user) + ":" + Instant.now().getEpochSecond();
        String payloadB64 = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(rawPayload.getBytes(StandardCharsets.UTF_8));
        return payloadB64 + "." + signPayload(payloadB64);
    }

    private String signPayload(String payloadB64) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            SecretKeySpec keySpec = new SecretKeySpec(tokenSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(keySpec);
            byte[] sig = mac.doFinal(payloadB64.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(sig);
        } catch (Exception e) {
            throw new IllegalStateException("Cannot sign auth token", e);
        }
    }
}

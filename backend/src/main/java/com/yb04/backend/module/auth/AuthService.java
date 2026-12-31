package com.yb04.backend.module.auth;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.entity.BidPackageEntity;
import com.yb04.backend.entity.ProjectEntity;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.repository.AcceptanceDossierRepository;
import com.yb04.backend.repository.ConstructionTaskRepository;
import com.yb04.backend.repository.DeliveryBatchRepository;
import com.yb04.backend.repository.ProcurementBatchRepository;
import com.yb04.backend.repository.ProjectTaskRepository;
import com.yb04.backend.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class AuthService {
    public static final String ROLE_LEADER = "LEADER";
    public static final String ROLE_STAFF = "STAFF";
    public static final String DEFAULT_DEMO_PASSWORD = "123456";

    private final JwtTokenProvider jwtTokenProvider;
    private final UserRepository userRepository;
    private final ProcurementBatchRepository procurementRepository;
    private final DeliveryBatchRepository deliveryRepository;
    private final ConstructionTaskRepository constructionRepository;
    private final AcceptanceDossierRepository acceptanceRepository;
    private final ProjectTaskRepository projectTaskRepository;

    public AuthService(
            JwtTokenProvider jwtTokenProvider,
            UserRepository userRepository,
            ProcurementBatchRepository procurementRepository,
            DeliveryBatchRepository deliveryRepository,
            ConstructionTaskRepository constructionRepository,
            AcceptanceDossierRepository acceptanceRepository,
            ProjectTaskRepository projectTaskRepository
    ) {
        this.jwtTokenProvider = jwtTokenProvider;
        this.userRepository = userRepository;
        this.procurementRepository = procurementRepository;
        this.deliveryRepository = deliveryRepository;
        this.constructionRepository = constructionRepository;
        this.acceptanceRepository = acceptanceRepository;
        this.projectTaskRepository = projectTaskRepository;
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

        String role = resolveSystemRole(matched);
        String username = resolveUsername(matched);
        String accessToken = jwtTokenProvider.generateToken(matched, role, username);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("accessToken", accessToken);
        result.put("token", accessToken);
        result.put("tokenType", "Bearer");
        result.put("expiresIn", jwtTokenProvider.getExpirationSeconds());
        result.put("user", toUserDto(matched));
        return result;
    }

    public Map<String, Object> loginWithTelegramWebApp(String initData, String botToken) {
        TelegramWebAppAuthVerifier.TelegramUserInfo tgUser =
                TelegramWebAppAuthVerifier.verifyAndExtractUser(initData, botToken);

        String chatId = tgUser.chatId() != null ? tgUser.chatId().trim() : "";
        String tgUsername = tgUser.username() != null ? tgUser.username().trim().toLowerCase() : "";

        UserEntity matched = userRepository.findAll().stream()
                .filter(u -> !Boolean.FALSE.equals(u.getActive()))
                .filter(u -> (!chatId.isEmpty() && chatId.equals(u.getTelegramChatId()))
                        || (!tgUsername.isEmpty() && u.getTelegramUsername() != null
                        && tgUsername.equalsIgnoreCase(u.getTelegramUsername().trim())))
                .findFirst()
                .orElseThrow(() -> new DomainException(
                        ErrorCode.UNAUTHORIZED,
                        HttpStatus.UNAUTHORIZED,
                        "Tài khoản Telegram chưa được liên kết với nhân sự trên hệ thống."
                ));

        String role = resolveSystemRole(matched);
        String username = resolveUsername(matched);
        String accessToken = jwtTokenProvider.generateToken(matched, role, username);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("accessToken", accessToken);
        result.put("token", accessToken);
        result.put("tokenType", "Bearer");
        result.put("expiresIn", jwtTokenProvider.getExpirationSeconds());
        result.put("user", toUserDto(matched));
        return result;
    }

    public List<Map<String, Object>> listDemoAccounts() {
        return userRepository.findAll().stream()
                .filter(u -> !Boolean.FALSE.equals(u.getActive()))
                .map(this::toUserDto)
                .toList();
    }

    public UserEntity requireAuthenticated(String authHeader) {
        UserEntity fromContext = AuthContextHolder.getCurrentUser();
        if (fromContext != null) {
            return fromContext;
        }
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
        Map<String, Object> claims = jwtTokenProvider.parseAndVerify(token);
        String userId = claims.get("sub") != null ? String.valueOf(claims.get("sub")) : "";
        if (userId.isBlank()) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "JWT thiếu định danh người dùng.");
        }
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Người dùng không tồn tại."));
        if (Boolean.FALSE.equals(user.getActive())) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Tài khoản đã bị khóa.");
        }
        return user;
    }

    public UserEntity getCurrentActor() {
        return AuthContextHolder.getCurrentUser();
    }

    public boolean isLeader(UserEntity user) {
        return user != null
                && !Boolean.FALSE.equals(user.getActive())
                && ROLE_LEADER.equalsIgnoreCase(resolveSystemRole(user));
    }

    public void assertLeader() {
        UserEntity actor = AuthContextHolder.getCurrentUser();
        if (actor != null && !isLeader(actor)) {
            throw new DomainException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, "Thao tác này chỉ dành cho Leader dự án.");
        }
    }

    public void assertLeaderIfPresent(String authHeader) {
        UserEntity actor = AuthContextHolder.getCurrentUser();
        if (actor == null) {
            actor = resolveOptionalUser(authHeader);
        }
        if (actor != null && !isLeader(actor)) {
            throw new DomainException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, "Thao tác này chỉ dành cho Leader dự án.");
        }
    }

    public void assertTaskOwnerOrLeader(String taskAssigneeId) {
        UserEntity actor = AuthContextHolder.getCurrentUser();
        if (actor == null || isLeader(actor)) {
            return;
        }
        if (taskAssigneeId == null || !taskAssigneeId.equals(actor.getId())) {
            throw new DomainException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "Bạn chỉ có quyền thao tác trên các đầu việc được giao cho mình."
            );
        }
    }

    public void assertProjectAccess(ProjectEntity project) {
        UserEntity actor = AuthContextHolder.getCurrentUser();
        if (actor == null || isLeader(actor)) {
            return;
        }
        if (!canAccessProject(actor.getId(), project)) {
            throw new DomainException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "Bạn không được phân quyền truy cập dự án này."
            );
        }
    }

    public List<ProjectEntity> filterAccessibleProjects(String authHeader, List<ProjectEntity> projects) {
        UserEntity actor = AuthContextHolder.getCurrentUser();
        if (actor == null) {
            actor = resolveOptionalUser(authHeader);
        }
        if (actor == null || isLeader(actor)) {
            return projects;
        }
        String userId = actor.getId();
        return projects.stream()
                .filter(p -> canAccessProject(userId, p))
                .toList();
    }

    @SuppressWarnings("unchecked")
    public List<BidPackageEntity> filterAccessibleBidPackages(List<BidPackageEntity> packages) {
        UserEntity actor = AuthContextHolder.getCurrentUser();
        if (actor == null || isLeader(actor)) {
            return packages;
        }
        String userId = actor.getId();
        return packages.stream()
                .filter(pkg -> isUserInBidPackage(userId, pkg))
                .toList();
    }

    public void assertBidPackageAccess(BidPackageEntity pkg) {
        UserEntity actor = AuthContextHolder.getCurrentUser();
        if (actor == null || isLeader(actor)) {
            return;
        }
        if (!isUserInBidPackage(actor.getId(), pkg)) {
            throw new DomainException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "Bạn không được phân quyền truy cập gói thầu này."
            );
        }
    }

    @SuppressWarnings("unchecked")
    private boolean isUserInBidPackage(String userId, BidPackageEntity pkg) {
        if (pkg == null) return false;
        if (userId.equals(pkg.getCreatedBy())) return true;
        if (pkg.getStep1() != null && (userId.equals(pkg.getStep1().get("assigneeId")) || userId.equals(pkg.getStep1().get("secondaryAssigneeId")))) return true;
        if (pkg.getStep2() != null && (userId.equals(pkg.getStep2().get("assigneeId")) || userId.equals(pkg.getStep2().get("secondaryAssigneeId")))) return true;
        if (pkg.getStep4() != null && (userId.equals(pkg.getStep4().get("signerId")) || userId.equals(pkg.getStep4().get("assigneeId")) || userId.equals(pkg.getStep4().get("secondaryAssigneeId")))) return true;
        if (pkg.getStep3() != null) {
            if (userId.equals(pkg.getStep3().get("assigneeId")) || userId.equals(pkg.getStep3().get("secondaryAssigneeId"))) return true;
            Object rawDocs = pkg.getStep3().get("requiredDocuments");
            if (rawDocs == null) rawDocs = pkg.getStep3().get("documents");
            if (rawDocs instanceof List<?> docs) {
                for (Object item : docs) {
                    if (item instanceof Map<?, ?> docMap) {
                        if (userId.equals(docMap.get("ownerId")) || userId.equals(docMap.get("assigneeId"))) {
                            return true;
                        }
                    }
                }
            }
        }
        return projectTaskRepository.existsByBidPackageIdAndAssigneeIdIsNull(pkg.getId())
                || projectTaskRepository.existsByBidPackageIdAndAssigneeId(pkg.getId(), userId);
    }

    public boolean canAccessProject(String userId, ProjectEntity project) {
        if (project == null || userId == null) return false;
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

        if (projectTaskRepository.existsByProjectIdAndAssigneeIdIsNull(projectId)
                || projectTaskRepository.existsByProjectIdAndAssigneeId(projectId, userId)) {
            return true;
        }
        if (project.getSourceBidPackageId() != null && !project.getSourceBidPackageId().isBlank()
                && (projectTaskRepository.existsByBidPackageIdAndAssigneeIdIsNull(project.getSourceBidPackageId())
                        || projectTaskRepository.existsByBidPackageIdAndAssigneeId(project.getSourceBidPackageId(), userId))) {
            return true;
        }

        return acceptanceRepository.findByProjectId(projectId)
                .map(a -> userId.equals(a.getAssigneeId()))
                .orElse(false);
    }

    public Map<String, Object> toUserDto(UserEntity user) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", user.getId());
        dto.put("fullName", user.getFullName());
        dto.put("phone", user.getPhone() != null ? user.getPhone() : "");
        dto.put("email", user.getEmail() != null ? user.getEmail() : "");
        dto.put("username", resolveUsername(user));
        dto.put("systemRole", resolveSystemRole(user));
        dto.put("active", user.getActive());
        dto.put("telegramUsername", user.getTelegramUsername() != null ? user.getTelegramUsername() : "");
        dto.put("telegramChatId", user.getTelegramChatId() != null ? user.getTelegramChatId() : "");
        dto.put("mustChangePassword", Boolean.TRUE.equals(user.getMustChangePassword()));
        return dto;
    }

    public Map<String, Object> changePassword(UserEntity actor, String currentPassword, String newPassword) {
        if (actor == null) {
            throw new DomainException(ErrorCode.UNAUTHORIZED, HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập để đổi mật khẩu.");
        }
        String rawNew = requireNonBlank(newPassword, "Mật khẩu mới");

        if (!Boolean.TRUE.equals(actor.getMustChangePassword())) {
            String rawCurrent = requireNonBlank(currentPassword, "Mật khẩu hiện tại");
            String storedHash = (actor.getPasswordHash() != null && !actor.getPasswordHash().isBlank())
                    ? actor.getPasswordHash()
                    : hashPassword(DEFAULT_DEMO_PASSWORD);
            if (!storedHash.equals(hashPassword(rawCurrent))) {
                throw new DomainException(ErrorCode.INVALID_INPUT, HttpStatus.BAD_REQUEST, "Mật khẩu hiện tại không chính xác.");
            }
        }

        actor.setPasswordHash(hashPassword(rawNew));
        actor.setMustChangePassword(false);
        UserEntity saved = userRepository.save(actor);
        return toUserDto(saved);
    }

    public String resolveSystemRole(UserEntity user) {
        if (user.getSystemRole() != null && !user.getSystemRole().isBlank()) {
            return user.getSystemRole().toUpperCase();
        }
        return "user-1".equals(user.getId()) ? ROLE_LEADER : ROLE_STAFF;
    }

    public String resolveUsername(UserEntity user) {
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
}

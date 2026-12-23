package com.yb04.backend.config;

import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Ensures a clean PostgreSQL database (without mock seed data) still has
 * exactly one root Leader account so the user can sign in and enter real data.
 */
@Component
@Order(20)
public class BootstrapAdminInitializer implements ApplicationRunner {
    private static final Logger LOGGER = LoggerFactory.getLogger(BootstrapAdminInitializer.class);

    private final boolean enabled;
    private final String adminEmail;
    private final String adminUsername;
    private final String adminFullName;
    private final String adminPassword;
    private final UserRepository userRepository;

    public BootstrapAdminInitializer(
            @Value("${app.bootstrap-admin.enabled:true}") boolean enabled,
            @Value("${app.bootstrap-admin.email:admin@yb04.vn}") String adminEmail,
            @Value("${app.bootstrap-admin.username:admin}") String adminUsername,
            @Value("${app.bootstrap-admin.full-name:Admin}") String adminFullName,
            @Value("${app.bootstrap-admin.password:123456}") String adminPassword,
            UserRepository userRepository
    ) {
        this.enabled = enabled;
        this.adminEmail = adminEmail;
        this.adminUsername = adminUsername;
        this.adminFullName = adminFullName;
        this.adminPassword = adminPassword;
        this.userRepository = userRepository;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!enabled) {
            return;
        }
        ensureRootLeaderIfEmpty();
    }

    @Transactional
    public boolean ensureRootLeaderIfEmpty() {
        if (userRepository.count() > 0) {
            userRepository.findById("user-admin").ifPresent(existing -> {
                if ("Leader Quản trị Hệ thống".equals(existing.getFullName())) {
                    existing.setFullName("Admin");
                    userRepository.save(existing);
                    LOGGER.info("Renamed legacy default admin display name to Admin.");
                }
            });
            return false;
        }
        UserEntity admin = new UserEntity();
        admin.setId("user-admin");
        admin.setFullName(adminFullName);
        admin.setEmail(adminEmail);
        admin.setUsername(adminUsername);
        admin.setPhone("");
        admin.setSystemRole(AuthService.ROLE_LEADER);
        admin.setPasswordHash(AuthService.hashPassword(adminPassword));
        admin.setActive(true);
        userRepository.save(admin);
        LOGGER.info("Initialized clean database with root Leader account: {} (username: {})", adminEmail, adminUsername);
        return true;
    }
}

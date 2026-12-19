package com.yb04.backend;

import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.module.auth.AuthService;
import com.yb04.backend.module.auth.JwtTokenProvider;
import com.yb04.backend.repository.UserRepository;
import org.springframework.stereotype.Component;

@Component
public class TestAuthSupport {
    private final UserRepository userRepository;
    private final JwtTokenProvider jwtTokenProvider;

    public TestAuthSupport(UserRepository userRepository, JwtTokenProvider jwtTokenProvider) {
        this.userRepository = userRepository;
        this.jwtTokenProvider = jwtTokenProvider;
    }

    public String ensureUserAndBearerToken(String id, String fullName, String email, String systemRole) {
        UserEntity user = userRepository.findById(id).orElseGet(() -> {
            UserEntity u = new UserEntity();
            u.setId(id);
            u.setFullName(fullName);
            u.setEmail(email);
            u.setUsername(email.contains("@") ? email.substring(0, email.indexOf('@')) : id);
            u.setSystemRole(systemRole);
            u.setPasswordHash(AuthService.hashPassword(AuthService.DEFAULT_DEMO_PASSWORD));
            u.setActive(true);
            return userRepository.save(u);
        });
        String token = jwtTokenProvider.generateToken(user, systemRole, user.getUsername());
        return "Bearer " + token;
    }

    public String leaderBearer() {
        return ensureUserAndBearerToken("user-1", "Nguyễn Văn Minh", "minh.nv@vntech.vn", AuthService.ROLE_LEADER);
    }

    public String staffBearer() {
        return ensureUserAndBearerToken("user-2", "Trần Thị Hương", "huong.tt@vntech.vn", AuthService.ROLE_STAFF);
    }
}

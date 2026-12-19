package com.yb04.backend.module.auth;

import com.yb04.backend.entity.UserEntity;

public final class AuthContextHolder {
    private static final ThreadLocal<UserEntity> CURRENT_USER = new ThreadLocal<>();

    private AuthContextHolder() {}

    public static void setCurrentUser(UserEntity user) {
        CURRENT_USER.set(user);
    }

    public static UserEntity getCurrentUser() {
        return CURRENT_USER.get();
    }

    public static void clear() {
        CURRENT_USER.remove();
    }
}

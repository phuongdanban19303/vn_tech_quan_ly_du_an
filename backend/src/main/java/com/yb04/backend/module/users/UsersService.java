package com.yb04.backend.module.users;

import com.yb04.backend.common.DomainException;
import com.yb04.backend.common.ErrorCode;
import com.yb04.backend.common.ValidationUtils;
import com.yb04.backend.entity.UserEntity;
import com.yb04.backend.repository.UserRepository;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UsersService {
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

        UserEntity entity = new UserEntity();
        entity.setId(id);
        entity.setFullName(fullName);
        entity.setPhone(ValidationUtils.optionalString(asString(body.get("phone"))));
        entity.setEmail(ValidationUtils.optionalString(asString(body.get("email"))));
        entity.setDepartment(ValidationUtils.optionalString(asString(body.get("department"))));
        entity.setActive(body.get("active") == null ? true : Boolean.TRUE.equals(body.get("active")));
        return userRepository.save(entity);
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
            current.setEmail(ValidationUtils.optionalString(asString(body.get("email"))));
        }
        if (body.containsKey("department")) {
            current.setDepartment(ValidationUtils.optionalString(asString(body.get("department"))));
        }
        if (body.containsKey("active") && body.get("active") != null) {
            current.setActive(Boolean.TRUE.equals(body.get("active")));
        }
        return userRepository.save(current);
    }

    private String asString(Object val) {
        return val == null ? null : String.valueOf(val);
    }
}

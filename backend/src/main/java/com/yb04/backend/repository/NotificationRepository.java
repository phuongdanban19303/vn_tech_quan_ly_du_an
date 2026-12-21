package com.yb04.backend.repository;

import com.yb04.backend.entity.NotificationEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationRepository extends JpaRepository<NotificationEntity, String> {
    List<NotificationEntity> findTop50ByRecipientUserIdOrderByCreatedAtDesc(String recipientUserId);
    List<NotificationEntity> findByRecipientUserIdAndIsReadFalse(String recipientUserId);
    boolean existsByDedupeKey(String dedupeKey);
}

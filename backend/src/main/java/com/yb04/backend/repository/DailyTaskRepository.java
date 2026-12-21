package com.yb04.backend.repository;

import com.yb04.backend.entity.DailyTaskEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DailyTaskRepository extends JpaRepository<DailyTaskEntity, String> {
    List<DailyTaskEntity> findAllByOrderByCreatedAtDesc();
}

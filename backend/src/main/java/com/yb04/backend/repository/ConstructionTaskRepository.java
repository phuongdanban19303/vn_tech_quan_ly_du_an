package com.yb04.backend.repository;

import com.yb04.backend.entity.ConstructionTaskEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ConstructionTaskRepository extends JpaRepository<ConstructionTaskEntity, String> {
    List<ConstructionTaskEntity> findByProjectId(String projectId);
    boolean existsByProjectIdAndCodeIgnoreCase(String projectId, String code);
}

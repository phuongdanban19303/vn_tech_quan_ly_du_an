package com.yb04.backend.repository;

import com.yb04.backend.entity.ProjectTaskEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProjectTaskRepository extends JpaRepository<ProjectTaskEntity, String> {
    List<ProjectTaskEntity> findByProjectIdOrderBySortOrderAscCreatedAtAsc(String projectId);

    Optional<ProjectTaskEntity> findByProjectIdAndId(String projectId, String id);

    boolean existsByProjectId(String projectId);

    boolean existsByProjectIdAndAssigneeIdIsNull(String projectId);

    boolean existsByProjectIdAndAssigneeId(String projectId, String assigneeId);
}

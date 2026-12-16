package com.yb04.backend.repository;

import com.yb04.backend.entity.ProjectAllocationEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProjectAllocationRepository extends JpaRepository<ProjectAllocationEntity, String> {
    List<ProjectAllocationEntity> findByProjectId(String projectId);
}

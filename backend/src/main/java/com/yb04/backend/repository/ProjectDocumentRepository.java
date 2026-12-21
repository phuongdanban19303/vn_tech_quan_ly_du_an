package com.yb04.backend.repository;

import com.yb04.backend.entity.ProjectDocumentEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProjectDocumentRepository extends JpaRepository<ProjectDocumentEntity, String> {
    List<ProjectDocumentEntity> findByProjectIdOrderByCreatedAtAsc(String projectId);
    List<ProjectDocumentEntity> findByProcurementBatchId(String procurementBatchId);
}

package com.yb04.backend.repository;

import com.yb04.backend.entity.ProcurementBatchEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProcurementBatchRepository extends JpaRepository<ProcurementBatchEntity, String> {
    List<ProcurementBatchEntity> findByProjectId(String projectId);
    boolean existsByProjectIdAndCodeIgnoreCase(String projectId, String code);
}

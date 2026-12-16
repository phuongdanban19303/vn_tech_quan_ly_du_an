package com.yb04.backend.repository;

import com.yb04.backend.entity.DeliveryBatchEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DeliveryBatchRepository extends JpaRepository<DeliveryBatchEntity, String> {
    List<DeliveryBatchEntity> findByProjectId(String projectId);
    boolean existsByProjectIdAndCodeIgnoreCase(String projectId, String code);
}

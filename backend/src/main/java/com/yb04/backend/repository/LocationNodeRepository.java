package com.yb04.backend.repository;

import com.yb04.backend.entity.LocationNodeEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LocationNodeRepository extends JpaRepository<LocationNodeEntity, String> {
    List<LocationNodeEntity> findByProjectId(String projectId);
    boolean existsByProjectIdAndCodeIgnoreCase(String projectId, String code);
}

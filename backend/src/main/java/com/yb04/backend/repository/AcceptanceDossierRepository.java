package com.yb04.backend.repository;

import com.yb04.backend.entity.AcceptanceDossierEntity;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AcceptanceDossierRepository extends JpaRepository<AcceptanceDossierEntity, String> {
    Optional<AcceptanceDossierEntity> findByProjectId(String projectId);
}

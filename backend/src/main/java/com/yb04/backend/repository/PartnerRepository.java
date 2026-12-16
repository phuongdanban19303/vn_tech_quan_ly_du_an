package com.yb04.backend.repository;

import com.yb04.backend.entity.PartnerEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PartnerRepository extends JpaRepository<PartnerEntity, String> {
    List<PartnerEntity> findByType(String type);
    boolean existsByTypeAndCodeIgnoreCase(String type, String code);
    boolean existsByTypeAndCodeIgnoreCaseAndIdNot(String type, String code, String id);
}

package com.yb04.backend.repository;

import com.yb04.backend.entity.BidPackageEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BidPackageRepository extends JpaRepository<BidPackageEntity, String> {
    boolean existsByCodeIgnoreCase(String code);
    boolean existsByCodeIgnoreCaseAndIdNot(String code, String id);
}

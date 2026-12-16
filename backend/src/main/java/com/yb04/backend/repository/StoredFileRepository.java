package com.yb04.backend.repository;

import com.yb04.backend.entity.StoredFileEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StoredFileRepository extends JpaRepository<StoredFileEntity, String> {}

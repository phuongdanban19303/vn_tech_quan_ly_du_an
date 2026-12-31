package com.yb04.backend.repository;

import com.yb04.backend.entity.DailyTicketEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DailyTicketRepository extends JpaRepository<DailyTicketEntity, String> {
    List<DailyTicketEntity> findAllByOrderByCreatedAtDesc();
}

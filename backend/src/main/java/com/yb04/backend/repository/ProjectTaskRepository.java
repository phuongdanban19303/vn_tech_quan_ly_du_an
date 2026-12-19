package com.yb04.backend.repository;

import com.yb04.backend.entity.ProjectTaskEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectTaskRepository extends JpaRepository<ProjectTaskEntity, String> {
    List<ProjectTaskEntity> findByProjectIdOrderBySortOrderAscCreatedAtAsc(String projectId);

    List<ProjectTaskEntity> findByBidPackageIdOrderBySortOrderAscCreatedAtAsc(String bidPackageId);

    @Query("""
            select t from ProjectTaskEntity t
            where t.projectId = :projectId
               or (:bidPackageId is not null and t.bidPackageId = :bidPackageId)
            order by t.sortOrder asc, t.createdAt asc
            """)
    List<ProjectTaskEntity> findAllForProjectOrBid(
            @Param("projectId") String projectId,
            @Param("bidPackageId") String bidPackageId
    );

    Optional<ProjectTaskEntity> findByProjectIdAndId(String projectId, String id);

    Optional<ProjectTaskEntity> findByBidPackageIdAndId(String bidPackageId, String id);

    boolean existsByProjectId(String projectId);

    boolean existsByBidPackageId(String bidPackageId);

    boolean existsByProjectIdAndAssigneeIdIsNull(String projectId);

    boolean existsByProjectIdAndAssigneeId(String projectId, String assigneeId);

    boolean existsByBidPackageIdAndAssigneeIdIsNull(String bidPackageId);

    boolean existsByBidPackageIdAndAssigneeId(String bidPackageId, String assigneeId);
}

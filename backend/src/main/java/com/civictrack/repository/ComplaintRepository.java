package com.civictrack.repository;

import com.civictrack.entity.*;
import org.springframework.data.jpa.repository.*;
import java.time.*;
import java.util.*;

import com.civictrack.dto.ComplaintSummary;
import org.springframework.data.domain.Pageable;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;

public interface ComplaintRepository extends JpaRepository<Complaint, UUID> {
    List<Complaint> findByCitizenIdOrderByCreatedAtDesc(UUID id);

    List<Complaint> findByDepartmentIdOrderByCreatedAtDesc(UUID id);

    List<Complaint> findBySlaDeadlineBeforeAndStatusNotIn(Instant at, Collection<ComplaintStatus> statuses);

    @Query("""
            select new com.civictrack.dto.ComplaintSummary(c.id, c.title, c.category, c.priority, c.location,
                   c.ward, c.status, c.slaDeadline, c.overdue, c.createdAt)
            from Complaint c where c.citizen.id = :id order by c.createdAt desc""")
    List<ComplaintSummary> summariesByCitizen(@Param("id") UUID id, Pageable page);

    @Query("""
            select new com.civictrack.dto.ComplaintSummary(c.id, c.title, c.category, c.priority, c.location,
                   c.ward, c.status, c.slaDeadline, c.overdue, c.createdAt)
            from Complaint c where c.department.id in :ids order by c.createdAt desc""")
    List<ComplaintSummary> summariesByDepartments(@Param("ids") Collection<UUID> ids, Pageable page);
}

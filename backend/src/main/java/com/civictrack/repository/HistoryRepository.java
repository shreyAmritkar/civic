package com.civictrack.repository;

import com.civictrack.entity.*;
import org.springframework.data.jpa.repository.*;
import java.util.*;

import com.civictrack.dto.HistoryView;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
public interface HistoryRepository extends JpaRepository<StatusHistory, UUID> {
    List<StatusHistory> findByComplaintIdOrderByCreatedAtAsc(UUID id);

    @Query("""
            select new com.civictrack.dto.HistoryView(h.id, h.fromStatus, h.toStatus, h.note, a.name, h.createdAt)
            from StatusHistory h left join h.actor a where h.complaint.id = :id order by h.createdAt asc""")
    List<HistoryView> viewsByComplaint(@Param("id") UUID id);
}

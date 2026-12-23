package com.civictrack.repository;

import com.civictrack.entity.*;
import org.springframework.data.jpa.repository.*;
import java.util.*;
import org.springframework.data.domain.Pageable;
import com.civictrack.dto.NotificationView;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {
    List<Notification> findByUserIdOrderByCreatedAtDesc(UUID id);

    @Query("""
            select new com.civictrack.dto.NotificationView(n.id, n.message, n.read, n.createdAt)
            from Notification n where n.user.id = :uid order by n.createdAt desc""")
    List<NotificationView> recent(@Param("uid") UUID uid, Pageable page);
}

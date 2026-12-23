package com.civictrack.dto;

import com.civictrack.entity.ComplaintStatus;
import java.time.Instant;
import java.util.UUID;

public record HistoryView(UUID id, ComplaintStatus fromStatus, ComplaintStatus toStatus, String note,
        String actorName, Instant createdAt) {
}
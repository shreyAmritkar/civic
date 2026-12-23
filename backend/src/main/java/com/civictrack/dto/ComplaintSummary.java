package com.civictrack.dto;

import com.civictrack.entity.*;
import java.time.Instant;
import java.util.UUID;

public record ComplaintSummary(UUID id, String title, String category, Priority priority, String location,
        String ward, ComplaintStatus status, Instant slaDeadline, boolean overdue, Instant createdAt) {
}
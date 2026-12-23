package com.civictrack.dto;

import java.time.Instant;
import java.util.UUID;

public record NotificationView(UUID id, String message, boolean read, Instant createdAt) {
}
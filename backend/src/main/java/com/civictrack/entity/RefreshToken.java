package com.civictrack.entity;

import jakarta.persistence.*;
import java.time.*;
import java.util.*;

@Entity
@Table(name = "refresh_tokens")
public class RefreshToken {
    @Id
    public UUID id = UUID.randomUUID();
    @Column(name = "user_id", nullable = false)
    public UUID userId;
    @Column(name = "family_id", nullable = false)
    public UUID familyId;
    @Column(name = "token_hash", nullable = false, unique = true)
    public String tokenHash;
    @Column(name = "expires_at", nullable = false)
    public Instant expiresAt;
    @Column(name = "revoked_at")
    public Instant revokedAt;
    @Column(name = "created_at", nullable = false)
    public Instant createdAt = Instant.now();
}
package com.civictrack.entity;

import jakarta.persistence.*;
import java.time.*;
import java.util.*;
import com.fasterxml.jackson.annotation.*;
@Entity
@Table(name = "users")
public class User {
    @Id
    public UUID id = UUID.randomUUID();
    @Column(nullable = false)
    public String name;
    @Column(nullable = false, unique = true)
    public String email;
    @JsonIgnore
    @Column(name = "password_hash")          // null for Google-only accounts
    public String passwordHash;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    public Role role;

    
    @Column(nullable = false)
    public String provider = "LOCAL";        // LOCAL or GOOGLE

    @JsonIgnore
    @Column(name = "provider_id")
    public String providerId;                // Google "sub"
    @Column(name = "created_at", nullable = false)
    public Instant createdAt = Instant.now();
}
package com.civictrack.service;

import com.civictrack.entity.*;
import com.civictrack.exception.InvalidRefreshException;
import com.civictrack.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;

@Service
public class RefreshTokenService {
    private static final SecureRandom RNG = new SecureRandom();
    private static final Duration GRACE = Duration.ofSeconds(10);

    private final RefreshTokenRepository repo;
    private final Duration ttl;

    public RefreshTokenService(RefreshTokenRepository repo, @Value("${app.refresh.days:7}") long days) {
        this.repo = repo;
        this.ttl = Duration.ofDays(days);
    }

    public record Rotated(UUID userId, String raw) {
    }

    @Transactional
    public String start(UUID userId) {
        return issue(userId, UUID.randomUUID());
    }

    @Transactional(noRollbackFor = InvalidRefreshException.class)
    public Rotated rotate(String raw) {
        if (raw == null || raw.isBlank())
            throw new InvalidRefreshException();
        RefreshToken t = repo.findForUpdate(hash(raw)).orElseThrow(InvalidRefreshException::new);
        Instant now = Instant.now();
        if (t.revokedAt != null) {
            if (t.revokedAt.plus(GRACE).isBefore(now))
                repo.revokeFamily(t.familyId, now);   // reuse of an old token: end this login everywhere
            throw new InvalidRefreshException();
        }
        if (t.expiresAt.isBefore(now))
            throw new InvalidRefreshException();
        t.revokedAt = now;
        return new Rotated(t.userId, issue(t.userId, t.familyId));
    }

    @Transactional
    public void revoke(String raw) {
        if (raw == null || raw.isBlank())
            return;
        repo.findForUpdate(hash(raw)).ifPresent(t -> repo.revokeFamily(t.familyId, Instant.now()));
    }

    @Transactional
    public int purgeExpired() {
        return repo.deleteExpired(Instant.now().minus(Duration.ofDays(1)));
    }

    private String issue(UUID userId, UUID familyId) {
        byte[] bytes = new byte[32];
        RNG.nextBytes(bytes);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        RefreshToken t = new RefreshToken();
        t.userId = userId;
        t.familyId = familyId;
        t.tokenHash = hash(raw);
        t.expiresAt = Instant.now().plus(ttl);
        repo.save(t);
        return raw;
    }

    private static String hash(String raw) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
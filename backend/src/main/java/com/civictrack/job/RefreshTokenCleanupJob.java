package com.civictrack.job;

import com.civictrack.service.RefreshTokenService;
import org.jobrunr.jobs.annotations.Job;
import org.springframework.stereotype.Component;

@Component
public class RefreshTokenCleanupJob {
    private final RefreshTokenService tokens;

    public RefreshTokenCleanupJob(RefreshTokenService tokens) {
        this.tokens = tokens;
    }

    @Job(name = "Purge expired refresh tokens")
    public void purge() {
        tokens.purgeExpired();
    }
}
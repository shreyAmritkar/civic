package com.civictrack.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import java.time.Duration;

@Component
public class RefreshCookies {
    public static final String NAME = "rt";
    private final boolean secure;
    private final String sameSite;
    private final Duration ttl;

    public RefreshCookies(@Value("${app.cookie.secure:false}") boolean secure,
            @Value("${app.cookie.same-site:Lax}") String sameSite, @Value("${app.refresh.days:7}") long days) {
        this.secure = secure;
        this.sameSite = sameSite;
        this.ttl = Duration.ofDays(days);
    }

    public ResponseCookie create(String raw) {
        return build(raw, ttl);
    }

    public ResponseCookie clear() {
        return build("", Duration.ZERO);
    }

    private ResponseCookie build(String value, Duration maxAge) {
        return ResponseCookie.from(NAME, value).httpOnly(true).secure(secure).sameSite(sameSite)
                .path("/api/auth").maxAge(maxAge).build();
    }
}
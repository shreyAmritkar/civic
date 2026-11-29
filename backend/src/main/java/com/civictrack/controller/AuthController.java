package com.civictrack.controller;

import com.civictrack.dto.AuthDtos.*;
import com.civictrack.exception.InvalidRefreshException;
import com.civictrack.service.*;
import jakarta.validation.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import java.time.Duration;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private static final String COOKIE = "rt";
    private final AuthService service;
    private final boolean secure;
    private final String sameSite;
    private final Duration ttl;

    public AuthController(AuthService s, @Value("${app.cookie.secure:false}") boolean secure,
            @Value("${app.cookie.same-site:Lax}") String sameSite, @Value("${app.refresh.days:7}") long days) {
        service = s;
        this.secure = secure;
        this.sameSite = sameSite;
        this.ttl = Duration.ofDays(days);
    }

    @PostMapping("/register")
    public ResponseEntity<Token> register(@Valid @RequestBody Register r) {
        return withCookie(service.register(r));
    }

    @PostMapping("/login")
    public ResponseEntity<Token> login(@Valid @RequestBody Login l) {
        return withCookie(service.login(l));
    }

    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(@CookieValue(name = COOKIE, required = false) String rt,
            @RequestHeader(value = "X-Requested-With", required = false) String xrw) {
        if (!"fetch".equals(xrw))
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Forbidden"));
        try {
            return withCookie(service.refresh(rt));
        } catch (InvalidRefreshException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString())
                    .body(Map.of("error", "Session expired"));
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@CookieValue(name = COOKIE, required = false) String rt,
            @RequestHeader(value = "X-Requested-With", required = false) String xrw) {
        if (!"fetch".equals(xrw))
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        service.logout(rt);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString()).build();
    }

    private ResponseEntity<Token> withCookie(AuthService.Session s) {
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie(s.refresh(), ttl).toString()).body(s.token());
    }

    private ResponseCookie cookie(String value, Duration maxAge) {
        return ResponseCookie.from(COOKIE, value).httpOnly(true).secure(secure).sameSite(sameSite).path("/api/auth")
                .maxAge(maxAge).build();
    }
}
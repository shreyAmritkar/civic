package com.civictrack.controller;

import com.civictrack.dto.AuthDtos.*;
import com.civictrack.exception.InvalidRefreshException;
import com.civictrack.security.RefreshCookies;
import com.civictrack.service.*;
import jakarta.validation.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService service;
    private final RefreshCookies cookies;

    public AuthController(AuthService s, RefreshCookies cookies) {
        service = s;
        this.cookies = cookies;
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
    public ResponseEntity<?> refresh(@CookieValue(name = RefreshCookies.NAME, required = false) String rt,
            @RequestHeader(value = "X-Requested-With", required = false) String xrw) {
        if (!"fetch".equals(xrw))
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Forbidden"));
        try {
            return withCookie(service.refresh(rt));
        } catch (InvalidRefreshException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .header(HttpHeaders.SET_COOKIE, cookies.clear().toString())
                    .body(Map.of("error", "Session expired"));
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@CookieValue(name = RefreshCookies.NAME, required = false) String rt,
            @RequestHeader(value = "X-Requested-With", required = false) String xrw) {
        if (!"fetch".equals(xrw))
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        service.logout(rt);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookies.clear().toString()).build();
    }

    private ResponseEntity<Token> withCookie(AuthService.Session s) {
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookies.create(s.refresh()).toString())
                .body(s.token());
    }
}
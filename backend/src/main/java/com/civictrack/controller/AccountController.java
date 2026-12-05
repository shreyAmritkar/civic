package com.civictrack.controller;

import com.civictrack.dto.AccountDtos.*;
import com.civictrack.entity.User;
import com.civictrack.service.AccountService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/account")
public class AccountController {
    private final AccountService service;

    public AccountController(AccountService service) {
        this.service = service;
    }

    @GetMapping
    public AccountInfo info(@AuthenticationPrincipal User u) {
        return service.info(u);
    }

    @PostMapping("/password")
    public Map<String, String> password(@AuthenticationPrincipal User u, @Valid @RequestBody PasswordChange c) {
        service.setPassword(u, c);
        return Map.of("status", "ok");
    }
}
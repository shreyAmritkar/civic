package com.civictrack.service;

import com.civictrack.dto.AccountDtos.*;
import com.civictrack.entity.User;
import com.civictrack.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountService {
    private final UserRepository users;
    private final PasswordEncoder encoder;

    public AccountService(UserRepository users, PasswordEncoder encoder) {
        this.users = users;
        this.encoder = encoder;
    }

    public AccountInfo info(User principal) {
        User u = users.findById(principal.id).orElseThrow();
        return new AccountInfo(u.email, u.provider, u.passwordHash != null);
    }

    @Transactional
    public void setPassword(User principal, PasswordChange c) {
        User u = users.findById(principal.id).orElseThrow();
        if (u.passwordHash != null) {
            // changing an existing password: prove you know the old one
            if (c.currentPassword() == null || !encoder.matches(c.currentPassword(), u.passwordHash))
                throw new IllegalArgumentException("Current password is incorrect");
        }
        // Google-only account (no password yet): the signed-in session is the proof
        u.passwordHash = encoder.encode(c.newPassword());
    }
}
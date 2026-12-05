package com.civictrack.service;

import com.civictrack.dto.AuthDtos.*;
import com.civictrack.entity.*;
import com.civictrack.exception.InvalidRefreshException;
import com.civictrack.repository.*;
import com.civictrack.security.*;
import org.springframework.security.crypto.password.*;
import org.springframework.stereotype.*;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    public record Session(Token token, String refresh) {
    }

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final RefreshTokenService refreshTokens;

    public AuthService(UserRepository u, PasswordEncoder e, JwtService j, RefreshTokenService r) {
        users = u;
        encoder = e;
        jwt = j;
        refreshTokens = r;
    }

    public Session register(Register r) {
        if (users.findByEmail(r.email().toLowerCase()).isPresent())
            throw new IllegalArgumentException("Email is already registered");
        User u = new User();
        u.name = r.name();
        u.email = r.email().toLowerCase();
        u.passwordHash = encoder.encode(r.password());
        u.role = Role.CITIZEN;
        users.save(u);
        return session(u);
    }

    public Session login(Login l) {
        User u = users.findByEmail(l.email().toLowerCase())
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or password"));
        if (u.passwordHash == null)
            throw new IllegalArgumentException("This account uses Google sign-in. Choose 'Continue with Google'.");
        if (!encoder.matches(l.password(), u.passwordHash))
            throw new IllegalArgumentException("Invalid email or password");
        return session(u);
    }

    /**
     * Called by the OAuth success handler after Google has verified the user.
     * Returns the raw refresh token for the cookie.
     */
    @Transactional
    public String oauthLogin(String sub, String email, String name, boolean emailVerified) {
        if (sub == null || email == null || !emailVerified)
            throw new IllegalArgumentException("Google account email is not verified");
        String mail = email.toLowerCase();

        User u = users.findByProviderAndProviderId("GOOGLE", sub).orElse(null);
        if (u == null) {
            u = users.findByEmail(mail).orElse(null);
            if (u != null) {
                // Link to the existing account. Clear the password: the app never verified that email,
                // so a password set by someone else must not survive the link.
                u.provider = "GOOGLE";
                u.providerId = sub;
                u.passwordHash = null;
            } else {
                u = new User();
                u.name = (name == null || name.isBlank()) ? mail.substring(0, mail.indexOf('@')) : name;
                u.email = mail;
                u.passwordHash = null;
                u.role = Role.CITIZEN;                 // OAuth never creates officials or admins
                u.provider = "GOOGLE";
                u.providerId = sub;
            }
            users.save(u);
        }
        return refreshTokens.start(u.id);
    }

    public Session refresh(String rawRefresh) {
        var rotated = refreshTokens.rotate(rawRefresh);
        User u = users.findById(rotated.userId()).orElseThrow(InvalidRefreshException::new);
        return new Session(accessToken(u), rotated.raw());
    }

    public void logout(String rawRefresh) {
        refreshTokens.revoke(rawRefresh);
    }

    private Session session(User u) {
        return new Session(accessToken(u), refreshTokens.start(u.id));
    }

    private Token accessToken(User u) {
        return new Token(jwt.create(u), u.name, u.role.name());
    }
}
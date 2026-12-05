package com.civictrack.security;

import com.civictrack.service.AuthService;
import jakarta.servlet.http.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;
import java.io.IOException;

@Component
public class OAuth2SuccessHandler implements AuthenticationSuccessHandler {
    private final AuthService auth;
    private final RefreshCookies cookies;
    private final String frontend;

    public OAuth2SuccessHandler(AuthService auth, RefreshCookies cookies,
            @Value("${app.frontend-url}") String frontend) {
        this.auth = auth;
        this.cookies = cookies;
        this.frontend = frontend;
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest req, HttpServletResponse res, Authentication authentication)
            throws IOException {
        OAuth2User p = (OAuth2User) authentication.getPrincipal();
        String target = frontend + "/oauth/callback";
        try {
            String raw = auth.oauthLogin(p.getAttribute("sub"), p.getAttribute("email"), p.getAttribute("name"),
                    Boolean.TRUE.equals(p.getAttribute("email_verified")));
            res.addHeader(HttpHeaders.SET_COOKIE, cookies.create(raw).toString());
        } catch (IllegalArgumentException e) {
            target = frontend + "/login?reason=oauth";
        }
        // The temporary session only existed to carry `state` across the redirects. Our own tokens take over now.
        HttpSession s = req.getSession(false);
        if (s != null)
            s.invalidate();
        SecurityContextHolder.clearContext();
        res.sendRedirect(target);     // no token in the URL
    }
}
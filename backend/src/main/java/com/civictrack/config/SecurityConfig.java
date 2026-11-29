package com.civictrack.config;

import com.civictrack.security.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.security.config.annotation.web.builders.*;
import org.springframework.security.config.http.*;
import org.springframework.security.crypto.bcrypt.*;
import org.springframework.security.crypto.password.*;
import org.springframework.security.web.*;
import org.springframework.security.web.authentication.*;
import java.util.List;
import org.springframework.web.cors.*;
import org.springframework.security.config.Customizer;

@Configuration
public class SecurityConfig {
    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(@Value("${app.cors.allowed-origins}") List<String> origins) {
        var c = new CorsConfiguration();
        c.setAllowedOrigins(origins);
        c.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        c.setMaxAge(3600L);
        var s = new UrlBasedCorsConfigurationSource();
        s.registerCorsConfiguration("/api/**", c);
        return s;
    }

    @Bean
    SecurityFilterChain security(HttpSecurity h, JwtFilter f,
            @Value("${app.rate-limit.enabled:true}") boolean rateLimitEnabled) throws Exception {
        h.cors(Customizer.withDefaults()) // <- new, uses the bean above
                .csrf(c -> c.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/api/auth/**").permitAll() // static matchers removed
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        .requestMatchers("/api/official/**").hasAnyRole("OFFICIAL", "ADMIN")
                        .anyRequest().authenticated())
                .addFilterBefore(f, UsernamePasswordAuthenticationFilter.class);
        if (rateLimitEnabled)
            h.addFilterAfter(new RateLimitFilter(), JwtFilter.class);
        return h.build();
    }

}
package com.syncforge.auth;

import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class JwtServiceTest {

    @Test
    void generatesAndParsesValidToken() {
        JwtService jwtService = new JwtService(
                "test-syncforge-super-secret-jwt-key-32-bytes-minimum!!",
                900_000L
        );
        UUID userId = UUID.randomUUID();
        String token = jwtService.generateAccessToken(userId, "alice@syncforge.dev", "Alice");

        AuthUserPrincipal parsed = jwtService.parseAccessToken(token);
        assertThat(parsed.userId()).isEqualTo(userId);
        assertThat(parsed.email()).isEqualTo("alice@syncforge.dev");
        assertThat(parsed.name()).isEqualTo("Alice");
    }
}

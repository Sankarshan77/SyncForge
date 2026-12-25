package com.syncforge.auth;

import java.util.UUID;

public record AuthUserPrincipal(UUID userId, String email, String name) {}

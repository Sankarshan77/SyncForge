# Security Architecture

- **Password Hashing:** BCrypt (cost factor 12).
- **JWT Authentication:** Stateless HMAC-SHA256 access tokens with short TTL (`JWT_ACCESS_EXPIRATION_MS`, default 15 min).
- **Refresh Token Rotation:** Refresh tokens are stored as SHA-256 hashes in `refresh_tokens`, rotated on every `/auth/refresh` call, and reuse of a revoked token invalidates all tokens for that user.
- **Workspace Authorization:** Every document, sync, and conflict endpoint verifies `workspace_members` membership and role (`OWNER`/`EDITOR` required for writes, `VIEWER` read-only).
- **Rate Limiting:** `RateLimitFilter` limits `/api/v1/auth/login` and `/api/v1/auth/register` per IP.
- **No Hardcoded Production Secrets:** All secrets and database URLs are externalized via environment variables (see `.env.example`).

# Testing Guide

## Backend Unit & Testcontainers Integration Tests
Requires Java 21 and Docker (for PostgreSQL Testcontainers).

```powershell
# Windows PowerShell (ensure JAVA_HOME points to JDK 21)
$env:JAVA_HOME="C:\Program Files\Java\jdk-21"
cd backend
.\mvnw.cmd test
```

Test suites:
- `JwtServiceTest`: Access token generation and parsing.
- `AuthAndWorkspaceIntegrationTest`: Registration, refresh token rotation, workspace RBAC, document CRUD against PostgreSQL 16 + Flyway.
- `SyncEngineIntegrationTest`: Non-conflicting auto-merge, duplicate operation idempotency, same-field conflict detection, manual resolution convergence, unauthorized sync rejection.
- `SyncforgeBackendApplicationTests`: Full Spring context + Flyway validation.

## Frontend Unit & Persistence Tests
```powershell
cd frontend
npx vitest run
```

Test suites:
- `src/sync-engine/__tests__/syncEngine.test.ts`: Offline IndexedDB persistence, crash/refresh recovery of `SYNCING` operations, network failure retry retention.

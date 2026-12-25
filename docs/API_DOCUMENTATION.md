# SyncForge API Documentation

Interactive OpenAPI/Swagger UI is available at `http://localhost:8080/swagger-ui.html` when running the backend.

## Authentication (`/api/v1/auth`)
- `POST /api/v1/auth/register` — Register a new user account, returns access + refresh tokens.
- `POST /api/v1/auth/login` — Authenticate with email/password.
- `POST /api/v1/auth/refresh` — Rotate refresh token and issue new access token.
- `POST /api/v1/auth/logout` — Revoke all refresh tokens for the current user.
- `GET /api/v1/auth/me` — Get current user profile.

## Workspaces (`/api/v1/workspaces`)
- `GET /api/v1/workspaces` — List workspaces for the authenticated user.
- `POST /api/v1/workspaces` — Create a workspace.
- `GET /api/v1/workspaces/{workspaceId}` — Get workspace details and member list.
- `POST /api/v1/workspaces/{workspaceId}/members` — Add a member (`OWNER`, `EDITOR`, `VIEWER`).

## Documents (`/api/v1`)
- `GET /api/v1/workspaces/{workspaceId}/documents` — List active documents.
- `POST /api/v1/workspaces/{workspaceId}/documents` — Create a document.
- `GET /api/v1/documents/{documentId}` — Get document details and field revisions.
- `PATCH /api/v1/documents/{documentId}` — Direct REST update.
- `DELETE /api/v1/documents/{documentId}` — Soft-delete document.

## Synchronization (`/api/v1/sync`)
- `POST /api/v1/sync/push` — Idempotently push a batch of local operations.
- `GET /api/v1/sync/pull?workspaceId=...&clientId=...&sinceSequence=...` — Pull new operations, documents, and open conflicts.
- `GET /api/v1/sync/status?workspaceId=...` — Aggregated workspace sync metrics and recent activity.
- `GET /api/v1/sync/history?workspaceId=...&status=...&page=0&size=20` — Paginated operation history.
- `GET /api/v1/sync/conflicts?workspaceId=...&status=...` — List conflicts.
- `POST /api/v1/sync/conflicts/{conflictId}/resolve` — Resolve a conflict (`KEEP_LOCAL`, `KEEP_SERVER`, `MANUAL_MERGE`).

## Devices (`/api/v1/devices`)
- `GET /api/v1/devices` — List registered devices.
- `POST /api/v1/devices/register` — Register or heartbeat a client device.
- `DELETE /api/v1/devices/{deviceId}` — Remove a device.

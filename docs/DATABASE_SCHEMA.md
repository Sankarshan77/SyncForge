# Database Schema

```mermaid
erDiagram
    USERS ||--o{ WORKSPACE_MEMBERS : "belongs to"
    WORKSPACES ||--o{ WORKSPACE_MEMBERS : "has"
    USERS ||--o{ DEVICES : "owns"
    WORKSPACES ||--o{ DOCUMENTS : "contains"
    DOCUMENTS ||--o{ FIELD_VERSIONS : "tracks"
    WORKSPACES ||--o{ OPERATIONS : "logs"
    DOCUMENTS ||--o{ CONFLICTS : "has"
    WORKSPACES ||--o{ SYNC_SESSIONS : "tracks"
```

All tables are managed by Flyway (`backend/src/main/resources/db/migration/V1__init_schema.sql`) with `spring.jpa.hibernate.ddl-auto: validate`.
- `operations.operation_id` has a `UNIQUE` constraint for idempotency.
- `server_sequence_seq` provides strictly monotonic server ordering.
- `field_versions` enforces `UNIQUE (document_id, field_name)`.
- `sync_sessions` enforces `UNIQUE (client_id, workspace_id)`.

# Requirements Document

## Introduction

### Multitenant Isolation and Data Security

NSIKU is a SaaS legal platform serving multiple law firms (tenants) in Angola. This specification defines complete tenant isolation requirements to guarantee data confidentiality, integrity, and access control.

**Security Objective:** No user, administrator, or automated process can access another law firm's private data without explicit, valid authorization, verified at application and database layers.

**Scope:** 51 database tables (20 Tenant-Owned + 16 Inherited requiring RLS; 15 Global/User-Owned/Platform requiring app-layer authorization), all API endpoints, all server actions, all background jobs, all caching mechanisms, and all document/file access.

## Glossary

| Term | Definition |
|------|-----------|
| **Tenant** | A law firm registered as a customer of NSIKU. Identified by `lawFirms.id` (UUID). |
| **User** | A person with authentication credentials. Can be member of one or more tenants. |
| **Session** | Authenticated user connection. Linked to Better Auth tables (`user`, `session`, `account`). |
| **Workspace** | The active tenant context for an authenticated session. User operates within one workspace at a time. |
| **Membership** | Active enrollment of a user in a tenant, stored in `law_firm_memberships`. Includes role assignment. |
| **Member Status** | Activation state of a user within a tenant (`active`, `inactive`, `suspended`). Stored in `law_firm_member_profiles.status`. |
| **Tenant-Owned Resource** | Data that belongs to a specific tenant. Must be isolated from all other tenants. |
| **Global Resource** | Data that belongs to the platform, not a specific tenant (e.g., plans, promotions, knowledge articles). |
| **Inherited Ownership** | A child table's ownership is determined by a parent table's `tenantId` or relationship. |
| **IDOR/BOLA** | Insecure Direct Object Reference / Broken Object Level Authorization. Attacker modifies resource identifiers to access unowned resources. |
| **RLS** | PostgreSQL Row Level Security. Database-enforced access control policies. |
| **Composite Key** | A foreign key constraint that includes multiple columns (e.g., `tenantId` + `resourceId`). |

---

## Requirements

### Requirement 1: Tenant Context Resolution and Validation

**User Story:** As a system, I need to establish and validate tenant context before every protected operation to prevent tenant switching and unauthorized cross-tenant access.

#### Acceptance Criteria

**1.1** THE system SHALL resolve the user's current workspace tenant from `law_firm_memberships` WHEN a user authenticates.

**1.2** THE system SHALL allow explicit workspace selection via URL path parameter, cookie, or session state WHEN a user is a member of multiple tenants.

**1.3** THE system SHALL verify the user's membership in the target tenant before allowing access WHEN a user attempts to switch tenants through request manipulation (URL, headers, cookies).

**1.4** THE system SHALL deny access and return 401 Unauthorized or 403 Forbidden WHEN tenant context resolution fails (user not found, membership inactive, tenant inactive).

**1.5** THE system SHALL validate tenant context is both resolved and non-null, resulting in immediate access denial IF missing WHEN a protected operation executes.

**1.6** THE system SHALL set transaction-local tenant context using `set_config('app.tenant_id', <tenantId>, true)` for RLS enforcement WHEN PostgreSQL connection is established.

---

### Requirement 2: Database Ownership Classification

**User Story:** As a database administrator, I need to classify all 51 tables by ownership model so that RLS and application-level controls can be correctly configured.

#### Acceptance Criteria

**2.1** EVERY table in the database schema (51 total from schema.ts) SHALL be classified as Tenant-Owned, Global, Inherited, User-Owned, Firm-Scoped, or Platform-Admin WHEN the database schema is audited:
   - 20 Tenant-Owned (TT): Direct tenantId column; require RLS
   - 16 Inherited (IN): FK relationship to TT parent; require RLS
   - 8 Global (GL): Platform-level tables; no tenantId; app-layer authorization
   - 4 User-Owned (UO): Better Auth tables; no tenantId; session-scoped
   - 2 Platform-Admin (PA): Admin-only tables; no tenantId; app-layer authorization
   - 1 Firm-Scoped (FS): Via firmId (not tenantId); app-layer authorization
   
   **RLS Applies To:** 36 tables (20 TT + 16 IN). **App-Layer Only:** 15 tables (8 GL + 4 UO + 2 PA + 1 FS)

**2.2** EVERY table classified as Tenant-Owned SHALL have a `tenantId` column (UUID type), foreign key constraint to `law_firms(id)`, composite primary key or unique constraint including `tenantId` where appropriate, and RLS policy enforcing tenant isolation WHEN it is examined.

**2.3** EVERY table classified as Inherited SHALL have the parent table with explicit `tenantId` reference, child table's queries validating parent ownership before accessing child records, and RLS policies that MAY apply IF the relationship cannot be reliably traced through JOINs WHEN it is examined.

**2.4** EVERY table classified as Global (platform-wide) SHALL have no `tenantId` column and access SHALL be granted to all authenticated users, examples being `nsiku_plans`, `nsiku_knowledge_articles`, `nsiku_promotions` WHEN it is examined.

**2.5** WHEN Better Auth tables are audited (`user`, `session`, `account`, `verification`), THEY are User-Owned (not tenant-scoped), cross-tenant session access SHALL be prevented via workspace context validation, and password recovery and account verification SHALL be scoped by authenticated identity, not tenant.

---

### Requirement 3: Row Level Security (RLS) for PostgreSQL

**User Story:** As a security engineer, I need database-level access controls so that even direct SQL queries or connection-pool leakage cannot bypass tenant isolation.

#### Acceptance Criteria

**3.1** WHEN database role analysis is performed, THEN the application SHALL use a restricted, non-superuser database role (`app_role`) with:
   - SELECT, INSERT, UPDATE, DELETE on application-owned tables only
   - No BYPASSRLS privilege (cannot bypass RLS policies)
   - No CREATE, ALTER, DROP, TRUNCATE, or DDL permissions
   - No direct access to other databases or sensitive system tables

**3.2** WHEN RLS is enabled on a table, THEN:
   - `ALTER TABLE table_name ENABLE ROW LEVEL SECURITY` activates RLS for that table (tenant-owned and inherited tables only)
   - Superuser connections can still bypass RLS UNLESS `ALTER TABLE table_name FORCE ROW LEVEL SECURITY` is applied
   - `FORCE ROW LEVEL SECURITY` requires tables to enforce RLS even for superuser; disabled for `app_role` anyway (non-superuser)
   - **Note:** Neon's managed PostgreSQL does not support `ALTER DATABASE SET force_row_security` (deprecated in PostgreSQL); use table-level `FORCE` instead if enforcing against potential superuser leakage
   - For application isolation: `app_role` has no BYPASSRLS, so RLS policies are always active regardless of table FORCE setting

**3.3** WHEN RLS policies are created for tenant-owned tables, THEN:
   - Every INSERT SHALL verify tenant ownership via policy: `CREATE POLICY ... WITH CHECK (tenantId = current_setting('app.tenant_id')::uuid)`
   - Every SELECT SHALL filter by authenticated user's tenant via policy: `USING (tenantId = current_setting('app.tenant_id')::uuid)`
   - Every UPDATE SHALL verify record belongs to user's tenant (both USING and WITH CHECK)
   - Every DELETE SHALL verify record belongs to user's tenant via USING clause
   - Missing or NULL `app.tenant_id` context SHALL result in zero rows returned (access denied)

**3.4** WHEN a RLS policy is tested under `app_role` (non-superuser), THEN direct SQL queries SHALL be blocked if tenant context is missing or mismatched:
   ```sql
   -- app_role executing without tenant context set
   SELECT * FROM law_firm_clients;
   -- Result: 0 rows (RLS policy blocks access; app.tenant_id is NULL)

   -- Superuser can bypass RLS (if no FORCE on table), but app_role cannot
   -- Therefore, only test isolation using app_role, not superuser connection
   ```

**3.5** WHEN inherited-ownership tables (e.g., `law_firm_case_members` → parent `law_firm_cases`) are accessed, THEN:
   - RLS policies SHALL validate both child ownership (tenantId) AND parent ownership (parent's tenantId)
   - Child policy example:
     ```sql
     CREATE POLICY ... ON law_firm_case_members USING (
       tenantId = current_setting('app.tenant_id')::uuid
       AND caseId IN (SELECT id FROM law_firm_cases WHERE tenantId = current_setting('app.tenant_id')::uuid)
     )
     ```
   - If parent belongs to different tenant, child access is denied by subquery

**3.6** WHEN administrative operations execute (platform admin creating plans), THEN:
   - RLS SHALL allow bypass only for tables marked as Global (no tenantId column)
   - Global tables: app_role can SELECT/INSERT/UPDATE/DELETE without tenant filtering
   - Platform-admin-only tables SHALL have explicit role-based app-layer authorization (no RLS policy needed)

---

### Requirement 4: Repository and Query-Level Tenant Isolation

**User Story:** As a developer, I need centralized, tenant-scoped data access mechanisms so that every query enforces ownership without manual tenant_id checks in every function.

#### Acceptance Criteria

4.1 WHEN a repository or query-builder is used for tenant-owned tables, THEN it SHALL automatically include `tenantId` in WHERE clause.

4.2 WHEN a cross-tenant resource reference is attempted (e.g., SELECT from table A where tenantId=X joins table B where tenantId=Y), THEN the query SHALL be rejected or fail.

4.3 WHEN a repository receives a request to fetch a resource by ID, THEN it SHALL:
   - Verify resource belongs to authenticated user's tenant
   - Return null/error if ownership mismatch (never reveal existence)
   - Include audit log entry for access attempts

4.4 WHEN inserting a new record, THEN:
   - `tenantId` SHALL be set from workspace context (never from user input)
   - Application SHALL enforce NOT NULL constraint
   - Database constraint SHALL prevent orphaned or cross-tenant references

4.5 WHEN updating or deleting a record, THEN:
   - WHERE clause SHALL include both resource ID and tenant ID
   - If record does not exist in tenant, UPDATE/DELETE SHALL be silent (0 rows affected)
   - Audit log SHALL record the operation attempt

4.6 WHEN a query involves multiple tables, THEN all tables in the JOIN SHALL have consistent tenant filtering:
   ```sql
   -- CORRECT: All tables filtered by tenant
   SELECT * FROM law_firm_cases c
   JOIN law_firm_clients cl ON c.clientId = cl.id
   WHERE c.tenantId = $1 AND cl.tenantId = $1;

   -- INCORRECT: Missing tenant filter on join table
   SELECT * FROM law_firm_cases c
   JOIN law_firm_clients cl ON c.clientId = cl.id
   WHERE c.tenantId = $1;  -- cl.tenantId not checked
   ```

---

### Requirement 5: API Endpoint Authorization and IDOR Prevention

**User Story:** As an API consumer, I expect every resource endpoint to verify my membership and resource ownership before returning or modifying data.

#### Acceptance Criteria

5.1 WHEN an API endpoint receives a request for a resource (GET, POST, PUT, DELETE), THEN it SHALL:
   - Verify user authentication (session/token valid)
   - Verify user is active member of workspace tenant
   - Verify resource ownership (resource belongs to workspace tenant)
   - Verify user has required permission for the operation
   - Return 403 Forbidden if any check fails (not 404 to prevent enumeration)

5.2 WHEN an endpoint parameter contains a resource ID (e.g., `/api/workspace/tasks/[taskId]`), THEN:
   - The system SHALL NOT trust the ID alone
   - The system SHALL query resource with both ID AND tenant verification
   - If resource does not exist in tenant, return 404 (not 403, to prevent enumeration)

5.3 WHEN a request body contains references to resources (e.g., `{ clientId, caseId, departmentId }`), THEN:
   - System SHALL verify each referenced resource belongs to the workspace tenant
   - System SHALL reject cross-tenant references with 400 Bad Request

5.4 WHEN an endpoint filters results (e.g., GET `/api/workspace/cases`), THEN:
   - System SHALL filter by workspace tenant automatically
   - User input (query parameters, filters) SHALL NOT override tenant isolation
   - Pagination SHALL respect tenant boundaries

5.5 WHEN an endpoint creates a resource, THEN:
   - System SHALL set `tenantId` from workspace context (never from request body)
   - System SHALL set `createdBy` from authenticated user
   - System SHALL reject any user-supplied `tenantId` or `createdBy` values

5.6 WHEN multiple users attempt concurrent access to the same resource, THEN:
   - System SHALL use row-level locking (`FOR UPDATE`) in transactions
   - System SHALL prevent race conditions or data corruption
   - Each operation SHALL be audited with timestamp and actor

---

### Requirement 6: Server Actions and Backend Authorization

**User Story:** As a backend developer, I need server actions to enforce tenant isolation before database mutations.

#### Acceptance Criteria

6.1 WHEN a server action executes, THEN it SHALL:
   - Receive workspace context from the calling component (never derive from input)
   - Validate workspace context (tenant ID, user membership, tenant status)
   - Establish database transaction with tenant-local context
   - Execute all data operations within the transaction

6.2 WHEN a server action references a related resource, THEN:
   - It SHALL verify resource belongs to workspace tenant
   - It SHALL pass tenant context explicitly to helper functions
   - It SHALL NOT make assumptions about resource ownership

6.3 WHEN a server action encounters a cross-tenant reference, THEN:
   - It SHALL log the unauthorized access attempt to audit logs
   - It SHALL throw an error with generic message (not revealing tenant existence)
   - It SHALL return error to client without exposing implementation details

---

### Requirement 7: Document and File Storage Isolation

**User Story:** As a data steward, I need file uploads, document storage, and archives to be isolated per tenant so that one tenant cannot read another's documents.

#### Acceptance Criteria

7.1 WHEN a document is uploaded or created, THEN:
   - System SHALL store `tenantId` in `law_firm_documents.tenantId`
   - System SHALL store document blob/file with key including tenant namespace: `{tenantId}/{documentId}/{filename}`
   - System SHALL prevent access to blob keys belonging to other tenants

7.2 WHEN a document is retrieved (GET), THEN:
   - System SHALL verify document belongs to workspace tenant
   - System SHALL check user has access permission (owner, case member, etc.)
   - System SHALL prevent direct URL/blob access without tenant verification

7.3 WHEN a document is shared (portal sharing), THEN:
   - System SHALL verify shared user is authenticated and authorized
   - System SHALL require explicit sharing record (`law_firm_client_portal_access`)
   - System SHALL log all share and access events

7.4 WHEN archival files or attachments are stored, THEN:
   - System SHALL include `tenantId` in storage path
   - System SHALL enforce tenant isolation in list, retrieve, and delete operations
   - System SHALL validate ownership before allowing download

---

### Requirement 8: AI and Vector Search Isolation

**User Story:** As an AI feature developer, I need vector embeddings and AI-generated content to be isolated per tenant so that one tenant's private documents do not influence another tenant's AI results.

#### Acceptance Criteria

8.1 WHEN documents are indexed for AI retrieval/semantic search, THEN:
   - Embeddings SHALL be stored with explicit tenant association
   - Retrieval queries SHALL filter by workspace tenant
   - Cross-tenant similarity results SHALL be prevented

8.2 WHEN AI generates content (summaries, suggestions, case law recommendations), THEN:
   - System SHALL only use documents belonging to workspace tenant as input
   - System SHALL mark generated content with tenant ID
   - System SHALL prevent AI models from accessing other tenants' training data

8.3 WHEN caching AI responses, THEN:
   - Cache keys SHALL include tenant ID: `{tenantId}:ai:{documentId}:{prompt_hash}`
   - System SHALL verify cache hit is valid for current tenant before returning
   - Stale cache entries SHALL not leak across tenant boundaries

---

### Requirement 9: Cache and Session Isolation

**User Story:** As a performance engineer, I need caching to work correctly without leaking data across tenants.

#### Acceptance Criteria

9.1 WHEN in-memory or Redis caching is used, THEN:
   - Cache keys SHALL include tenant ID: `{tenantId}:{resourceType}:{resourceId}`
   - Shared cache (Redis) SHALL validate tenant context before returning cached data
   - Cache invalidation SHALL be scoped to tenant

9.2 WHEN server-side fetch caching (Next.js `unstable_cache`) is used, THEN:
   - Cache keys SHALL include tenant context
   - Cache revalidation SHALL be scoped by tenant boundaries
   - Cross-tenant requests SHALL not share cached responses

9.3 WHEN session state is cached, THEN:
   - Session token SHALL be tied to specific tenant (workspace)
   - Switching workspace SHALL invalidate workspace-specific cache entries
   - User profile/permissions cache SHALL include tenant scope

---

### Requirement 10: Background Jobs and Scheduled Tasks Isolation

**User Story:** As an infrastructure engineer, I need background jobs to maintain tenant isolation even when processing long-running or queued operations.

#### Acceptance Criteria

10.1 WHEN a background job is enqueued, THEN:
   - Job payload SHALL include explicit tenant ID
   - Job processor SHALL validate tenant context before accessing data
   - Job SHALL not access resources outside its assigned tenant

10.2 WHEN a scheduled task (cron job) executes, THEN:
   - Task SHALL iterate over tenants explicitly (never fetch all data globally)
   - Each tenant iteration SHALL establish isolated database transaction
   - Task SHALL log which tenant is being processed

10.3 WHEN job processing fails, THEN:
   - Failure SHALL not leak another tenant's data in logs or error messages
   - Job retry SHALL include original tenant context
   - Dead letter queue entries SHALL be scoped by tenant

---

### Requirement 11: Administrative Access and Global Operations

**User Story:** As a platform administrator, I need to perform system-wide operations (create plans, review audit logs) while maintaining data isolation for tenant-owned resources.

#### Acceptance Criteria

11.1 WHEN a platform admin is identified (`nsiku_platform_admins`), THEN:
   - Admin SHALL have access to global tables: `nsiku_plans`, `nsiku_promotions`, `nsiku_knowledge_articles`
   - Admin access to tenant-owned data SHALL still be scoped (admin cannot see other tenants' cases unless querying all tenants explicitly)
   - Admin actions SHALL be logged separately in `nsiku_platform_audit_logs`

11.2 WHEN a tenant admin performs firm-wide operations (manage members, roles, permissions), THEN:
   - Operations SHALL be scoped to their own tenant
   - Tenant admin CANNOT access other tenants' resources
   - Tenant admin permissions SHALL be verified against `law_firm_role_permissions`

11.3 WHEN support or compliance teams need to access a tenant's data, THEN:
   - Access SHALL require explicit authorization (not implicit admin privilege)
   - Access SHALL be logged to audit trail
   - Access window SHALL be time-limited

---

### Requirement 12: Audit Logging and Compliance

**User Story:** As a compliance officer, I need comprehensive audit logs to track all data access and mutations for security investigation and regulatory compliance.

#### Acceptance Criteria

12.1 WHEN a user accesses a resource, THEN system SHALL log:
   - Timestamp
   - Actor user ID
   - Action type (read, create, update, delete)
   - Resource type and ID
   - Tenant ID
   - IP address (if available)
   - Outcome (success, denied reason)

12.2 WHEN a data mutation occurs (INSERT, UPDATE, DELETE), THEN system SHALL:
   - Record before/after state (if sensitive, record change summary only)
   - Include reason or approval chain if applicable
   - Log to `law_firm_audit_logs` or `nsiku_platform_audit_logs`
   - Timestamp with timezone precision

12.3 WHEN authorization is denied, THEN system SHALL log:
   - Denied access attempt (failed IDOR, missing permission, tenant mismatch)
   - Actor, resource, and expected vs. actual ownership
   - Treat as security event (enable alerting)

12.4 WHEN audit logs are queried, THEN:
   - Tenant users SHALL only see logs for their own tenant
   - Platform admins SHALL see all logs (or filtered by tenant)
   - Logs SHALL not be deleted or truncated by application (immutable record)

---

### Requirement 13: Data Integrity and Migration Safety

**User Story:** As a database administrator, I need safe mechanisms to add tenant isolation to tables and migrate existing data without corruption or data loss.

#### Acceptance Criteria

13.1 WHEN a table is migrated to add `tenantId`, THEN:
   - Existing records SHALL be safely backfilled with correct tenant association
   - Migration SHALL create foreign key constraints to `law_firms(id)`
   - Migration SHALL add indexes on `(tenantId, id)` for query performance
   - Rollback plan SHALL be tested before production execution

13.2 WHEN records lack a valid tenant association (orphaned), THEN:
   - Migration SHALL identify and quarantine orphaned records
   - Orphaned records SHALL be manually reviewed and assigned or deleted
   - System SHALL prevent similar orphans going forward (constraints + RLS)

13.3 WHEN composite keys are added (e.g., unique constraint on `tenantId + email`), THEN:
   - Migration SHALL detect conflicts (duplicates across tenants)
   - Conflicts SHALL be resolved before constraint is applied
   - Testing SHALL verify no data loss or corruption

13.4 WHEN foreign key relationships are added for tenant isolation, THEN:
   - Referential integrity SHALL be enforced
   - Cascade delete policies SHALL be explicitly defined and tested
   - Orphaned child records SHALL be identified and handled

---

### Requirement 14: Verification and Security Testing

**User Story:** As a security tester, I need measurable criteria to verify that multitenant isolation is working correctly.

#### Acceptance Criteria

14.1 WHEN integration tests execute, THEN system SHALL verify:
   - Tenant A cannot SELECT data from Tenant B
   - Tenant A cannot UPDATE data in Tenant B
   - Tenant A cannot DELETE data in Tenant B
   - Tenant A cannot INSERT records referencing Tenant B resources
   - Tenant A cannot perform JOIN across tenants

14.2 WHEN session manipulation is tested, THEN system SHALL verify:
   - User switching workspace tenant-ID in URL is rejected
   - User cookie/token cannot be used for different tenant
   - Missing workspace context denies access
   - Invalid membership in target tenant denies access

14.3 WHEN database queries are tested under application role, THEN:
   - Direct SQL without tenant context returns 0 rows
   - Cross-tenant SELECT is blocked by RLS policy
   - INSERT/UPDATE/DELETE without tenant context fails
   - Superuser bypass is prevented (FORCE ROW LEVEL SECURITY)

14.4 WHEN cache isolation is tested, THEN:
   - Cache hit for Tenant A is not served to Tenant B
   - Cache keys include tenant namespace
   - Cache invalidation does not affect other tenants

14.5 WHEN background job isolation is tested, THEN:
   - Job processing respects assigned tenant
   - Job failure does not leak other tenants' data
   - Retry logic maintains tenant isolation

---

## Summary

**Total Requirements:** 14 (57+ acceptance criteria)

**Tables Covered:** 51 unique database tables
- **20 Tenant-Owned (TT):** Direct RLS required
- **16 Inherited (IN):** RLS with parent validation required
- **8 Global (GL):** App-layer authorization (no RLS)
- **4 User-Owned (UO):** Better Auth; session-scoped (no RLS)
- **2 Platform-Admin (PA):** Admin-only; app-layer authorization (no RLS)
- **1 Firm-Scoped (FS):** Via firmId; app-layer authorization (no RLS)

**RLS Policies Required:** 36 tables (20 TT + 16 IN) × 4 policies per table = 144+ policies

**Testability:** All criteria are measurable and verifiable through:
- SQL queries against database with RLS enabled using restricted application role (`app_role`, non-superuser)
- Integration tests with multiple isolated test tenants
- API endpoint tests with cross-tenant requests
- Audit log inspection and audit trail validation
- Cache and session validation tests
- Session ownership and token manipulation tests
- Better Auth integration tests

**Risk Assessment:** 
- **HIGH:** Failure to implement would result in complete tenant isolation bypass
- **DEPENDENCY:** Requires audit of all 51 tables, design of 144+ RLS policies, modification of repositories and APIs


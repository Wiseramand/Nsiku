# Complete Traceability: 57 Acceptance Criteria to Implementation

## Overview

This document maps every acceptance criterion from requirements.md to:
1. **Affected Tables** (which tables implement the criterion)
2. **Components** (which code modules/files implement it)
3. **Automated Tests** (which tests verify it)
4. **Implementation Tasks** (which design.md and tasks.md sections cover it)

**Total:** 57 criteria across 14 requirements

---

## Requirement 1: Tenant Context Resolution and Validation (6 Criteria)

### 1.1: Resolve tenant context from law_firm_memberships

**Criterion:** THE system SHALL resolve the user's current workspace tenant from `law_firm_memberships` WHEN a user authenticates.

**Affected Tables:**
- `user` (Better Auth)
- `session` (Better Auth)
- `law_firm_memberships` (Inherited)
- `law_firm_member_profiles` (Tenant-Owned)

**Components:**
- `lib/auth/session.ts` — Session initialization
- `lib/auth/workspace.ts` — Workspace context resolution
- `middleware.ts` — Request-level tenant validation

**Tests:**
- `__tests__/auth/workspace.test.ts` → "resolves workspace on successful login"
- `__tests__/auth/workspace.test.ts` → "handles multi-firm membership"
- `__tests__/auth/session.test.ts` → "session membership validation"

**Implementation Tasks:**
- Design.md § Tenant Context Service
- Design.md § API Authorization Layer
- Tasks.md § 1.1 Implement workspace context resolution service
- Tasks.md § 1.2 Add middleware for tenant context validation

---

### 1.2: Allow explicit workspace selection

**Criterion:** THE system SHALL allow explicit workspace selection via URL path parameter, cookie, or session state WHEN a user is a member of multiple tenants.

**Affected Tables:**
- `law_firm_memberships` (Inherited)

**Components:**
- `lib/auth/workspace.ts` — Workspace selection logic
- `components/WorkspaceSwitcher.tsx` — UI for switching
- `middleware.ts` — Request parameter parsing

**Tests:**
- `__tests__/auth/workspace.test.ts` → "switches workspace via URL parameter"
- `__tests__/auth/workspace.test.ts` → "switches workspace via cookie"
- `__tests__/auth/workspace.test.ts` → "persists workspace selection"

**Implementation Tasks:**
- Design.md § Workspace Switching
- Tasks.md § 1.3 Implement workspace switcher component
- Tasks.md § 1.4 Add workspace parameter validation

---

### 1.3: Verify membership in target tenant

**Criterion:** THE system SHALL verify the user's membership in the target tenant before allowing access WHEN a user attempts to switch tenants through request manipulation (URL, headers, cookies).

**Affected Tables:**
- `law_firm_memberships` (Inherited)
- `law_firm_member_profiles` (Tenant-Owned)

**Components:**
- `lib/auth/workspace.ts` — Membership verification
- `middleware.ts` — Request validation

**Tests:**
- `__tests__/auth/workspace.test.ts` → "rejects workspace if user not member"
- `__tests__/auth/workspace.test.ts` → "detects forged tenant ID in URL"
- `__tests__/auth/workspace.test.ts` → "detects forged tenant ID in cookie"
- Security Test → "Session fixation attack prevention"

**Implementation Tasks:**
- Design.md § Tenant Context Validation
- Tasks.md § 2.1 Add membership verification checks
- Tasks.md § 2.2 Implement request parameter tampering detection

---

### 1.4: Deny access if tenant context resolution fails

**Criterion:** THE system SHALL deny access and return 401 Unauthorized or 403 Forbidden WHEN tenant context resolution fails (user not found, membership inactive, tenant inactive).

**Affected Tables:**
- `user` (Better Auth)
- `law_firm_memberships` (Inherited)
- `law_firm_member_profiles` (Tenant-Owned)
- `law_firms` (Global)

**Components:**
- `middleware.ts` — Error handling
- `lib/auth/workspace.ts` — Tenant validation
- `lib/errors/index.ts` — Error constants

**Tests:**
- `__tests__/auth/workspace.test.ts` → "returns 401 for unauthenticated requests"
- `__tests__/auth/workspace.test.ts` → "returns 403 for inactive membership"
- `__tests__/auth/workspace.test.ts` → "returns 403 for suspended tenant"
- Integration Test → "Missing workspace context"

**Implementation Tasks:**
- Design.md § Error Handling Strategy
- Tasks.md § 2.3 Implement access denial for failed context resolution

---

### 1.5: Deny access if tenant context is null/missing

**Criterion:** THE system SHALL validate tenant context is both resolved and non-null, resulting in immediate access denial IF missing WHEN a protected operation executes.

**Affected Tables:**
- All 55 tables (implicit requirement)

**Components:**
- `middleware.ts` — Null check validation
- `lib/auth/workspace.ts` — Context resolution
- `lib/repository/base.ts` — Repository-level guard

**Tests:**
- `__tests__/middleware.test.ts` → "returns 403 when tenantId is null"
- `__tests__/repository/base.test.ts` → "repository throws error when tenantId missing"
- Security Test → "Direct database query without tenant context"

**Implementation Tasks:**
- Design.md § Repository Pattern
- Tasks.md § 2.4 Add null check on tenant context
- Tasks.md § 7.1 Verify tenant context in repository base class

---

### 1.6: Set app.tenant_id for RLS enforcement

**Criterion:** THE system SHALL set transaction-local tenant context using `set_config('app.tenant_id', <tenantId>, true)` for RLS enforcement WHEN PostgreSQL connection is established.

**Affected Tables:**
- All 40 tables with RLS (law_firm_cases, law_firm_clients, law_firm_tasks, etc.)

**Components:**
- `lib/db/connect.ts` — PostgreSQL connection
- `lib/db/transaction.ts` — Transaction initialization
- `lib/repository/base.ts` — Query context setup

**Tests:**
- `__tests__/db/rls.test.ts` → "sets app.tenant_id on connection"
- `__tests__/db/rls.test.ts` → "RLS policy blocks cross-tenant SELECT"
- `__tests__/db/rls.test.ts` → "RLS policy blocks cross-tenant INSERT"
- Database Test → "Direct SQL query returns 0 rows without tenant context"

**Implementation Tasks:**
- Design.md § RLS Enforcement Strategy
- Design.md § Database Connection Configuration
- RLS_SPECIFICATION.md § Global RLS Configuration
- Tasks.md § 3.1 Configure PostgreSQL RLS globally
- Tasks.md § 3.2 Implement connection-level tenant context setup

---

## Requirement 2: Database Ownership Classification (5 Criteria)

### 2.1: Classify all 55 tables by ownership model

**Criterion:** EVERY table in the database schema SHALL be classified as Tenant-Owned, Global, Inherited, User-Owned, or Platform-Admin WHEN the database schema is audited.

**Affected Tables:**
- All 55 tables (audit criterion)

**Components:**
- `lib/db/schema.ts` — Schema definitions
- `scripts/audit-schema.ts` — Audit script

**Tests:**
- `__tests__/schema/audit.test.ts` → "all 55 tables have classification metadata"
- `__tests__/schema/audit.test.ts` → "no unclassified tables exist"

**Implementation Tasks:**
- TABLE_OWNERSHIP_MATRIX.md (complete artifact)
- Tasks.md § 4.1 Execute schema audit
- Tasks.md § 4.2 Generate table classification report

---

### 2.2: Tenant-Owned tables have required attributes

**Criterion:** EVERY table classified as Tenant-Owned SHALL have a `tenantId` column (UUID type), foreign key constraint to `law_firms(id)`, composite primary key or unique constraint including `tenantId` where appropriate, and RLS policy enforcing tenant isolation WHEN it is examined.

**Affected Tables:**
- 24 Tenant-Owned tables (law_firm_cases, law_firm_clients, law_firm_tasks, law_firm_documents, law_firm_audit_logs, etc.)

**Components:**
- `lib/db/schema.ts` — Schema definitions
- `scripts/validate-tt-tables.ts` — Validation script

**Tests:**
- `__tests__/schema/tenant-owned.test.ts` → "all TT tables have tenantId UUID column"
- `__tests__/schema/tenant-owned.test.ts` → "all TT tables have FK to law_firms(id)"
- `__tests__/schema/tenant-owned.test.ts` → "all TT tables have composite key with tenantId"
- `__tests__/schema/tenant-owned.test.ts` → "all TT tables have RLS policy"
- Database Audit → "Missing foreign key constraints"

**Implementation Tasks:**
- Design.md § Schema Verification
- RLS_SPECIFICATION.md § Table 1-24 (TT tables with policies)
- Tasks.md § 4.3 Verify TT table structure
- Tasks.md § 5.1 Apply RLS policies to TT tables

---

### 2.3: Inherited tables have correct ownership derivation

**Criterion:** EVERY table classified as Inherited SHALL have the parent table with explicit `tenantId` reference, child table's queries validating parent ownership before accessing child records, and RLS policies that MAY apply IF the relationship cannot be reliably traced through JOINs WHEN it is examined.

**Affected Tables:**
- 16 Inherited tables (law_firm_case_members, law_firm_task_attachments, law_firm_notifications, etc.)

**Components:**
- `lib/db/schema.ts` — Schema definitions
- `lib/repository/base.ts` — Repository parent validation
- `scripts/validate-in-tables.ts` — Validation script

**Tests:**
- `__tests__/schema/inherited.test.ts` → "all IN tables have parent table FK"
- `__tests__/schema/inherited.test.ts` → "all IN tables inherit tenantId from parent"
- `__tests__/schema/inherited.test.ts` → "repository validates parent ownership before child access"
- `__tests__/repository/inherited.test.ts` → "child record access denied if parent not in tenant"

**Implementation Tasks:**
- Design.md § Inherited Ownership Model
- RLS_SPECIFICATION.md § Table 20-35 (IN tables with policies)
- Tasks.md § 5.2 Add parent ownership validation to repositories
- Tasks.md § 5.3 Apply RLS policies to IN tables

---

### 2.4: Global tables have no tenantId and correct access

**Criterion:** EVERY table classified as Global (platform-wide) SHALL have no `tenantId` column and access SHALL be granted to all authenticated users, examples being `nsiku_plans`, `nsiku_knowledge_articles`, `nsiku_promotions` WHEN it is examined.

**Affected Tables:**
- 7 Global tables (law_firms, nsiku_plans, nsiku_promotions, nsiku_firm_subscriptions, nsiku_payment_transactions, nsiku_service_contracts, nsiku_knowledge_articles)

**Components:**
- `lib/db/schema.ts` — Schema definitions
- `scripts/validate-gl-tables.ts` — Validation script

**Tests:**
- `__tests__/schema/global.test.ts` → "all GL tables have no tenantId column"
- `__tests__/schema/global.test.ts` → "all GL tables are accessible to authenticated users"
- `__tests__/api/global.test.ts` → "plans endpoint returns all plans"
- `__tests__/api/global.test.ts` → "knowledge articles endpoint returns all articles"

**Implementation Tasks:**
- GLOBAL_TABLES_PERMISSIONS.md (complete artifact)
- Tasks.md § 6.1 Verify GL table schema
- Tasks.md § 6.2 Implement application-layer access control for GL tables

---

### 2.5: Better Auth tables and cross-tenant isolation

**Criterion:** WHEN Better Auth tables are audited (`user`, `session`, `account`, `verification`), THEY are User-Owned (not tenant-scoped), cross-tenant session access SHALL be prevented via workspace context validation, and password recovery and account verification SHALL be scoped by authenticated identity, not tenant.

**Affected Tables:**
- 4 Better Auth tables (user, session, account, verification)

**Components:**
- `lib/auth/session.ts` — Session validation
- `lib/auth/password-recovery.ts` — Password recovery
- `lib/auth/verification.ts` — Email verification

**Tests:**
- `__tests__/auth/better-auth.test.ts` → "Better Auth tables have no tenantId"
- `__tests__/auth/session.test.ts` → "session cannot be reused across tenants"
- `__tests__/auth/password-recovery.test.ts` → "password recovery scoped by user identity"
- `__tests__/auth/verification.test.ts` → "email verification scoped by email"
- Security Test → "Session token reuse across firms blocked"

**Implementation Tasks:**
- BETTER_AUTH_SECURITY.md (complete artifact)
- Design.md § Better Auth Integration
- Tasks.md § 7.2 Verify Better Auth isolation
- Tasks.md § 7.3 Implement workspace context validation for Better Auth

---

## Requirement 3: Row Level Security (RLS) for PostgreSQL (6 Criteria)

### 3.1: Database role analysis and application role setup

**Criterion:** WHEN database role analysis is performed, THEN the application SHALL use a restricted, non-superuser database role with limited permissions: SELECT, INSERT, UPDATE, DELETE on application-owned tables only; No direct access to other databases or sensitive system tables; No ALTER TABLE, DROP TABLE, or DDL permissions.

**Affected Tables:**
- All application tables (implicit)

**Components:**
- `lib/db/connect.ts` — Connection configuration
- `scripts/setup-roles.sql` — Role creation script

**Tests:**
- `__tests__/db/roles.test.ts` → "app_role cannot access other databases"
- `__tests__/db/roles.test.ts` → "app_role cannot execute DDL"
- `__tests__/db/roles.test.ts` → "app_role can SELECT/INSERT/UPDATE/DELETE only"
- Database Audit → "superuser is not used in application"

**Implementation Tasks:**
- RLS_SPECIFICATION.md § Global RLS Configuration
- Tasks.md § 3.3 Create restricted app_role
- Tasks.md § 3.4 Verify role permissions

---

### 3.2: Force RLS and prevent superuser bypass

**Criterion:** WHEN RLS is enabled, THEN FORCE ROW LEVEL SECURITY SHALL be applied to prevent superuser bypass: `ALTER DATABASE <name> SET force_row_security = on`; Ensures RLS policies cannot be bypassed even by connection privilege escalation.

**Affected Tables:**
- All 40 RLS-protected tables

**Components:**
- `scripts/setup-rls.sql` — RLS initialization
- `lib/db/connect.ts` — Connection verification

**Tests:**
- `__tests__/db/rls.test.ts` → "FORCE ROW LEVEL SECURITY is enabled"
- `__tests__/db/rls.test.ts` → "superuser cannot bypass RLS"
- Security Test → "Privilege escalation attempt is blocked"

**Implementation Tasks:**
- RLS_SPECIFICATION.md § Global RLS Configuration
- Tasks.md § 3.5 Enable FORCE ROW LEVEL SECURITY
- Tasks.md § 3.6 Test superuser bypass prevention

---

### 3.3: RLS policies enforce SELECT/INSERT/UPDATE/DELETE

**Criterion:** WHEN RLS policies are created for tenant-owned tables, THEN:
   - Every INSERT SHALL verify tenant ownership
   - Every SELECT SHALL filter by authenticated user's tenant
   - Every UPDATE SHALL verify record belongs to user's tenant
   - Every DELETE SHALL verify record belongs to user's tenant
   - Missing `app.tenant_id` context SHALL result in zero rows returned (access denied)

**Affected Tables:**
- 24 Tenant-Owned tables
- 16 Inherited tables

**Components:**
- `lib/db/connect.ts` — Tenant context setup
- `scripts/setup-rls.sql` — RLS policy creation

**Tests:**
- `__tests__/db/rls.test.ts` → "RLS blocks SELECT without tenant context"
- `__tests__/db/rls.test.ts` → "RLS blocks INSERT with wrong tenant"
- `__tests__/db/rls.test.ts` → "RLS blocks UPDATE outside tenant"
- `__tests__/db/rls.test.ts` → "RLS blocks DELETE outside tenant"
- Property Test → "No rows returned when app.tenant_id missing"

**Implementation Tasks:**
- RLS_SPECIFICATION.md § Part 1 (40 RLS policies)
- Tasks.md § 4.1 Create RLS policies for all 40 tables
- Tasks.md § 4.2 Test RLS enforcement

---

### 3.4: RLS policy verification via direct SQL

**Criterion:** WHEN a RLS policy is tested, THEN direct SQL queries under the application role SHALL be blocked if tenant context is missing or mismatched:
```sql
-- This query should return 0 rows if app.tenant_id is not set
SELECT * FROM law_firm_clients WHERE tenantId = 'other-tenant-uuid';
```

**Affected Tables:**
- 40 RLS-protected tables (sample with law_firm_clients)

**Components:**
- `__tests__/db/rls.test.ts` — RLS verification tests
- `scripts/test-rls.sql` — SQL test script

**Tests:**
- `__tests__/db/rls.test.ts` → "direct cross-tenant SELECT returns 0 rows"
- `__tests__/db/rls.test.ts` → "RLS policy is applied on table"
- Property Test → "RLS enforces tenant boundary"

**Implementation Tasks:**
- RLS_SPECIFICATION.md § Verification Checklist
- Tasks.md § 4.3 Run direct SQL RLS verification
- Tasks.md § 4.4 Document RLS test results

---

### 3.5: Inherited-ownership table access validation

**Criterion:** WHEN inherited-ownership tables (e.g., `law_firm_clients` → `law_firm_cases`) are accessed, THEN:
   - RLS MAY apply if relationship is single-parent or consistently traversable
   - Application-level ownership validation SHALL enforce access if RLS cannot reliably trace relationship

**Affected Tables:**
- 16 Inherited tables (law_firm_case_members, law_firm_task_attachments, law_firm_notifications, etc.)

**Components:**
- `lib/repository/base.ts` — Repository parent validation
- `lib/repository/case-repository.ts` — Case-specific repository
- `lib/repository/task-repository.ts` — Task-specific repository

**Tests:**
- `__tests__/repository/inherited.test.ts` → "child record access denied if parent not in tenant"
- `__tests__/api/cases.test.ts` → "case members cannot be accessed from other tenant"
- `__tests__/api/tasks.test.ts` → "task attachments cannot be accessed from other tenant"

**Implementation Tasks:**
- Design.md § Repository Pattern with Inheritance
- Tasks.md § 5.4 Add parent validation to inherited table repositories
- Tasks.md § 5.5 Test inherited table cross-tenant prevention

---

### 3.6: Admin operations and RLS bypass for global tables

**Criterion:** WHEN administrative operations (e.g., platform admin creating plans) execute, THEN:
   - RLS SHALL allow bypass only for tables marked as Global
   - Platform-admin-only tables SHALL have explicit role-based RLS policies

**Affected Tables:**
- 7 Global tables
- 2 Platform-Admin tables

**Components:**
- `lib/auth/admin.ts` — Admin context
- `lib/repository/admin-repository.ts` — Admin-specific repository
- `scripts/setup-admin-rls.sql` — Admin RLS policies

**Tests:**
- `__tests__/auth/admin.test.ts` → "platform admin can create plans"
- `__tests__/auth/admin.test.ts` → "platform admin can access admin tables"
- `__tests__/auth/admin.test.ts` → "non-admin cannot access admin tables"
- Security Test → "Privilege escalation to admin blocked"

**Implementation Tasks:**
- Design.md § Admin Authorization
- GLOBAL_TABLES_PERMISSIONS.md § Platform Admin access
- Tasks.md § 6.3 Implement admin context
- Tasks.md § 6.4 Add admin-specific RLS policies

---

## Requirement 4: Repository and Query-Level Tenant Isolation (6 Criteria)

### 4.1: Repository auto-includes tenantId in WHERE

**Criterion:** WHEN a repository or query-builder is used for tenant-owned tables, THEN it SHALL automatically include `tenantId` in WHERE clause.

**Affected Tables:**
- 24 Tenant-Owned tables

**Components:**
- `lib/repository/base.ts` — Base repository class
- `lib/repository/case-repository.ts` → example TT repo
- `lib/db/query-builder.ts` — Query builder

**Tests:**
- `__tests__/repository/base.test.ts` → "repository.find() auto-includes tenant filter"
- `__tests__/repository/base.test.ts` → "query without tenant throws error"
- Property Test → "Every query includes tenantId filter"

**Implementation Tasks:**
- Design.md § Repository Pattern
- Tasks.md § 7.1 Create base repository with auto-tenant filtering
- Tasks.md § 7.2 Implement query builder with tenant context

---

### 4.2: Cross-tenant reference rejection

**Criterion:** WHEN a cross-tenant resource reference is attempted (e.g., SELECT from table A where tenantId=X joins table B where tenantId=Y), THEN the query SHALL be rejected or fail.

**Affected Tables:**
- All tenant-owned tables (implicit multi-table test)

**Components:**
- `lib/repository/base.ts` — Query validation
- `lib/db/query-builder.ts` — JOIN validation

**Tests:**
- `__tests__/repository/base.test.ts` → "join with mismatched tenants throws error"
- `__tests__/repository/base.test.ts` → "query validates all table filters match tenant"
- Property Test → "No cross-tenant JOINs possible"

**Implementation Tasks:**
- Design.md § Repository Pattern with JOIN validation
- Tasks.md § 7.3 Add cross-tenant JOIN detection
- Tasks.md § 7.4 Implement query validation

---

### 4.3: Repository fetch by ID with ownership verification

**Criterion:** WHEN a repository receives a request to fetch a resource by ID, THEN it SHALL:
   - Verify resource belongs to authenticated user's tenant
   - Return null/error if ownership mismatch (never reveal existence)
   - Include audit log entry for access attempts

**Affected Tables:**
- All tenant-owned tables

**Components:**
- `lib/repository/base.ts` — Repository.findById()
- `lib/db/audit.ts` — Audit logging

**Tests:**
- `__tests__/repository/base.test.ts` → "findById() verifies tenant ownership"
- `__tests__/repository/base.test.ts` → "findById() returns null for cross-tenant ID"
- `__tests__/repository/base.test.ts` → "findById() audits access attempt"
- Security Test → "IDOR attack using cross-tenant ID"

**Implementation Tasks:**
- Design.md § Repository Pattern
- Design.md § Audit Logging
- Tasks.md § 8.1 Implement findById() with tenant verification
- Tasks.md § 8.2 Add audit logging to repository

---

### 4.4: Repository insert with automatic tenantId

**Criterion:** WHEN inserting a new record, THEN:
   - `tenantId` SHALL be set from workspace context (never from user input)
   - Application SHALL enforce NOT NULL constraint
   - Database constraint SHALL prevent orphaned or cross-tenant references

**Affected Tables:**
- 24 Tenant-Owned tables

**Components:**
- `lib/repository/base.ts` — Repository.create()
- `lib/db/schema.ts` — NOT NULL constraints
- `lib/db/connect.ts` — Tenant context

**Tests:**
- `__tests__/repository/base.test.ts` → "create() auto-sets tenantId from context"
- `__tests__/repository/base.test.ts` → "create() throws error if tenantId provided in payload"
- `__tests__/repository/base.test.ts` → "create() throws error if tenantId missing"
- Database Test → "NOT NULL constraint on tenantId"

**Implementation Tasks:**
- Design.md § Repository Create Pattern
- Tasks.md § 9.1 Implement auto-tenant-set on create
- Tasks.md § 9.2 Add NOT NULL constraints and test

---

### 4.5: Repository update/delete with owner verification

**Criterion:** WHEN updating or deleting a record, THEN:
   - WHERE clause SHALL include both resource ID and tenant ID
   - If record does not exist in tenant, UPDATE/DELETE SHALL be silent (0 rows affected)
   - Audit log SHALL record the operation attempt

**Affected Tables:**
- 24 Tenant-Owned tables

**Components:**
- `lib/repository/base.ts` — Repository.update() and .delete()
- `lib/db/audit.ts` — Audit logging

**Tests:**
- `__tests__/repository/base.test.ts` → "update() includes tenant filter in WHERE"
- `__tests__/repository/base.test.ts` → "update() returns 0 rows for cross-tenant ID"
- `__tests__/repository/base.test.ts` → "delete() audits deletion attempt"
- `__tests__/repository/base.test.ts` → "update() audits change"

**Implementation Tasks:**
- Design.md § Repository Update/Delete Pattern
- Design.md § Audit Logging
- Tasks.md § 9.3 Implement update() with tenant+ID WHERE
- Tasks.md § 9.4 Implement delete() with tenant+ID WHERE
- Tasks.md § 9.5 Add audit logging to update/delete

---

### 4.6: Multi-table JOIN consistency

**Criterion:** WHEN a query involves multiple tables, THEN all tables in the JOIN SHALL have consistent tenant filtering:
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

**Affected Tables:**
- Multiple table combinations (cases + clients, tasks + collaborators, etc.)

**Components:**
- `lib/repository/case-repository.ts` — Multi-table repositories
- `lib/db/query-builder.ts` — JOIN validation

**Tests:**
- `__tests__/repository/case-repository.test.ts` → "getCaseWithClients() filters client by tenant"
- `__tests__/repository/case-repository.test.ts` → "getCaseMembers() filters members by tenant"
- Property Test → "All JOINs include consistent tenant filter"
- SQL Query Test → "Missing tenant filter detected"

**Implementation Tasks:**
- Design.md § Repository Pattern with JOINs
- Tasks.md § 10.1 Implement multi-table JOIN validation
- Tasks.md § 10.2 Audit all repository JOINs for consistency

---

## Requirement 5: API Endpoint Authorization and IDOR Prevention (6 Criteria)

### 5.1: Endpoint authorization checks (auth, membership, ownership, permissions)

**Criterion:** WHEN an API endpoint receives a request for a resource (GET, POST, PUT, DELETE), THEN it SHALL:
   - Verify user authentication (session/token valid)
   - Verify user is active member of workspace tenant
   - Verify resource ownership (resource belongs to workspace tenant)
   - Verify user has required permission for the operation
   - Return 403 Forbidden if any check fails (not 404 to prevent enumeration)

**Affected Tables:**
- All tenant-owned tables (implicit in every endpoint)

**Components:**
- `middleware.ts` — Request-level auth
- `lib/auth/authorization.ts` — Permission checking
- `app/api/workspace/*/route.ts` — Endpoint handlers

**Tests:**
- `__tests__/api/authorization.test.ts` → "unauthenticated request returns 401"
- `__tests__/api/authorization.test.ts` → "inactive member returns 403"
- `__tests__/api/authorization.test.ts` → "cross-tenant access returns 403"
- `__tests__/api/authorization.test.ts` → "insufficient permissions returns 403"
- Security Test → "IDOR attack using cross-tenant ID returns 403"

**Implementation Tasks:**
- Design.md § API Authorization Layer
- Tasks.md § 11.1 Add authentication middleware
- Tasks.md § 11.2 Add membership verification middleware
- Tasks.md § 11.3 Add permission checking to endpoints

---

### 5.2: Resource ID with tenant verification (not trusting ID alone)

**Criterion:** WHEN an endpoint parameter contains a resource ID (e.g., `/api/workspace/tasks/[taskId]`), THEN:
   - The system SHALL NOT trust the ID alone
   - The system SHALL query resource with both ID AND tenant verification
   - If resource does not exist in tenant, return 404 (not 403, to prevent enumeration)

**Affected Tables:**
- All tenant-owned tables

**Components:**
- `lib/repository/base.ts` — Query with tenant verification
- `app/api/workspace/tasks/[taskId]/route.ts` — Example endpoint

**Tests:**
- `__tests__/api/tasks.test.ts` → "GET /tasks/[taskId] with cross-tenant ID returns 404"
- `__tests__/api/tasks.test.ts` → "PUT /tasks/[taskId] with cross-tenant ID returns 404"
- `__tests__/api/tasks.test.ts` → "DELETE /tasks/[taskId] with cross-tenant ID returns 404"
- Security Test → "IDOR attack does not reveal resource existence"

**Implementation Tasks:**
- Design.md § Resource Lookup with Ownership
- Tasks.md § 11.4 Update all /api/workspace/* endpoints to verify ownership

---

### 5.3: Request body cross-tenant reference rejection

**Criterion:** WHEN a request body contains references to resources (e.g., `{ clientId, caseId, departmentId }`), THEN:
   - System SHALL verify each referenced resource belongs to the workspace tenant
   - System SHALL reject cross-tenant references with 400 Bad Request

**Affected Tables:**
- Multiple reference patterns (cases.clientId, tasks.caseId, etc.)

**Components:**
- `lib/validation/resource-refs.ts` — Reference validation
- `app/api/workspace/tasks/route.ts` — Example POST endpoint

**Tests:**
- `__tests__/api/tasks.test.ts` → "POST with cross-tenant caseId returns 400"
- `__tests__/api/cases.test.ts` → "POST with cross-tenant clientId returns 400"
- Property Test → "No cross-tenant references allowed in request body"

**Implementation Tasks:**
- Design.md § Input Validation
- Tasks.md § 12.1 Implement resource reference validation
- Tasks.md § 12.2 Add validation to all endpoints accepting references

---

### 5.4: Endpoint filtering respects tenant boundaries

**Criterion:** WHEN an endpoint filters results (e.g., GET `/api/workspace/cases`), THEN:
   - System SHALL filter by workspace tenant automatically
   - User input (query parameters, filters) SHALL NOT override tenant isolation
   - Pagination SHALL respect tenant boundaries

**Affected Tables:**
- 24 Tenant-Owned tables

**Components:**
- `lib/repository/base.ts` — Automatic tenant filtering
- `app/api/workspace/*/route.ts` — List endpoints
- `lib/pagination/index.ts` — Pagination

**Tests:**
- `__tests__/api/cases.test.ts` → "GET /cases filters by tenant automatically"
- `__tests__/api/cases.test.ts` → "GET /cases?filter=... does not expose other tenants"
- `__tests__/api/cases.test.ts` → "GET /cases pagination respects tenant boundary"
- Property Test → "No cross-tenant results in filtered list"

**Implementation Tasks:**
- Design.md § List Endpoint Pattern
- Tasks.md § 13.1 Implement auto-tenant filtering on all list endpoints
- Tasks.md § 13.2 Verify pagination respects tenant

---

### 5.5: Create endpoint sets tenantId from context

**Criterion:** WHEN an endpoint creates a resource, THEN:
   - System SHALL set `tenantId` from workspace context (never from request body)
   - System SHALL set `createdBy` from authenticated user
   - System SHALL reject any user-supplied `tenantId` or `createdBy` values

**Affected Tables:**
- 24 Tenant-Owned tables

**Components:**
- `lib/repository/base.ts` — Create with auto-tenant
- `app/api/workspace/*/route.ts` — POST endpoints

**Tests:**
- `__tests__/api/cases.test.ts` → "POST /cases auto-sets tenantId from context"
- `__tests__/api/cases.test.ts` → "POST /cases rejects user-supplied tenantId"
- `__tests__/api/cases.test.ts` → "POST /cases auto-sets createdBy from user"
- Security Test → "User cannot supply different tenantId"

**Implementation Tasks:**
- Design.md § Create Pattern
- Tasks.md § 14.1 Update all POST endpoints to auto-set tenantId

---

### 5.6: Concurrent access with row-level locking

**Criterion:** WHEN multiple users attempt concurrent access to the same resource, THEN:
   - System SHALL use row-level locking (`FOR UPDATE`) in transactions
   - System SHALL prevent race conditions or data corruption
   - Each operation SHALL be audited with timestamp and actor

**Affected Tables:**
- 24 Tenant-Owned tables (especially approval_workflows, financial_records)

**Components:**
- `lib/repository/base.ts` — Transaction with locking
- `lib/db/transaction.ts` — FOR UPDATE handling
- `lib/db/audit.ts` — Operation audit

**Tests:**
- `__tests__/db/concurrency.test.ts` → "FOR UPDATE prevents race condition"
- `__tests__/db/concurrency.test.ts` → "concurrent updates serialize correctly"
- `__tests__/db/concurrency.test.ts` → "concurrent approvals log correctly"
- Stress Test → "1000 concurrent requests to same task"

**Implementation Tasks:**
- Design.md § Concurrency Control
- Tasks.md § 14.2 Add row locking to critical operations
- Tasks.md § 14.3 Test concurrent access scenarios

---

## Requirement 6: Server Actions and Backend Authorization (3 Criteria)

### 6.1: Server action establishes tenant context

**Criterion:** WHEN a server action executes, THEN it SHALL:
   - Receive workspace context from the calling component (never derive from input)
   - Validate workspace context (tenant ID, user membership, tenant status)
   - Establish database transaction with tenant-local context
   - Execute all data operations within the transaction

**Affected Tables:**
- All tenant-owned tables

**Components:**
- `lib/actions/base.ts` — Base server action
- `app/workspace/*/actions.ts` — Server action files
- `lib/db/transaction.ts` — Transaction setup

**Tests:**
- `__tests__/actions/base.test.ts` → "server action receives workspace context"
- `__tests__/actions/base.test.ts` → "server action validates context"
- `__tests__/actions/base.test.ts` → "server action establishes transaction"

**Implementation Tasks:**
- Design.md § Server Actions Authorization
- Tasks.md § 15.1 Create base server action with context
- Tasks.md § 15.2 Implement context validation in all actions

---

### 6.2: Server action references related resources

**Criterion:** WHEN a server action references a related resource, THEN:
   - It SHALL verify resource belongs to workspace tenant
   - It SHALL pass tenant context explicitly to helper functions
   - It SHALL NOT make assumptions about resource ownership

**Affected Tables:**
- Multiple table combinations

**Components:**
- `app/workspace/*/actions.ts` — Action files
- `lib/actions/helpers.ts` — Shared action helpers

**Tests:**
- `__tests__/actions/case-actions.test.ts` → "updateCase verifies case ownership"
- `__tests__/actions/task-actions.test.ts` → "assignTaskCollaborator verifies task ownership"
- Property Test → "No action references cross-tenant resources"

**Implementation Tasks:**
- Design.md § Server Action Pattern
- Tasks.md § 15.3 Add ownership verification to all actions

---

### 6.3: Server action handles cross-tenant references

**Criterion:** WHEN a server action encounters a cross-tenant reference, THEN:
   - It SHALL log the unauthorized access attempt to audit logs
   - It SHALL throw an error with generic message (not revealing tenant existence)
   - It SHALL return error to client without exposing implementation details

**Affected Tables:**
- audit_logs (implicit for recording attempts)

**Components:**
- `lib/actions/base.ts` — Error handling
- `lib/db/audit.ts` — Audit logging
- `lib/errors/index.ts` — Error messages

**Tests:**
- `__tests__/actions/base.test.ts` → "cross-tenant reference is logged to audit"
- `__tests__/actions/base.test.ts` → "error message is generic"
- Security Test → "Cross-tenant attempt does not reveal tenant info"

**Implementation Tasks:**
- Design.md § Error Handling and Audit
- Tasks.md § 15.4 Add audit logging to all error paths
- Tasks.md § 15.5 Implement generic error messages

---

## Requirement 7: Document and File Storage Isolation (4 Criteria)

### 7.1: Document upload with tenantId namespace

**Criterion:** WHEN a document is uploaded or created, THEN:
   - System SHALL store `tenantId` in `law_firm_documents.tenantId`
   - System SHALL store document blob/file with key including tenant namespace: `{tenantId}/{documentId}/{filename}`
   - System SHALL prevent access to blob keys belonging to other tenants

**Affected Tables:**
- `law_firm_documents` (Tenant-Owned)
- `law_firm_document_versions` (Inherited)
- `law_firm_task_attachments` (Inherited)

**Components:**
- `lib/storage/index.ts` — Storage abstraction
- `lib/storage/s3-adapter.ts` — S3 integration
- `app/api/workspace/documents/route.ts` — Upload endpoint

**Tests:**
- `__tests__/storage/index.test.ts` → "document path includes tenantId namespace"
- `__tests__/storage/index.test.ts` → "cross-tenant blob access is blocked"
- `__tests__/api/documents.test.ts` → "upload auto-sets tenantId"

**Implementation Tasks:**
- Design.md § File Storage Architecture
- Tasks.md § 16.1 Implement tenant-namespaced storage paths
- Tasks.md § 16.2 Add storage access validation

---

### 7.2: Document retrieval with ownership verification

**Criterion:** WHEN a document is retrieved (GET), THEN:
   - System SHALL verify document belongs to workspace tenant
   - System SHALL check user has access permission (owner, case member, etc.)
   - System SHALL prevent direct URL/blob access without tenant verification

**Affected Tables:**
- `law_firm_documents` (Tenant-Owned)
- `law_firm_cases` (Tenant-Owned)
- `law_firm_case_members` (Inherited)

**Components:**
- `app/api/workspace/documents/[documentId]/route.ts` — Document fetch
- `lib/storage/index.ts` — Storage access control
- `lib/authorization/document.ts` — Document-specific auth

**Tests:**
- `__tests__/api/documents.test.ts` → "GET /documents/[id] verifies ownership"
- `__tests__/api/documents.test.ts` → "cross-tenant document fetch returns 404"
- `__tests__/api/documents.test.ts` → "direct blob URL without tenant context denied"

**Implementation Tasks:**
- Design.md § Document Access Control
- Tasks.md § 16.3 Add ownership verification to document fetch
- Tasks.md § 16.4 Implement access control middleware for blob URLs

---

### 7.3: Document portal sharing with sharing record

**Criterion:** WHEN a document is shared (portal sharing), THEN:
   - System SHALL verify shared user is authenticated and authorized
   - System SHALL require explicit sharing record (`law_firm_client_portal_access`)
   - System SHALL log all share and access events

**Affected Tables:**
- `law_firm_documents` (Tenant-Owned)
- `law_firm_document_versions` (Inherited)
- `law_firm_client_portal_access` (Inherited)
- `law_firm_audit_logs` (Tenant-Owned)

**Components:**
- `app/api/workspace/documents/[id]/share/route.ts` — Share endpoint
- `lib/authorization/portal.ts` — Portal access control
- `lib/db/audit.ts` — Audit logging

**Tests:**
- `__tests__/api/documents.test.ts` → "share creates law_firm_client_portal_access record"
- `__tests__/api/documents.test.ts` → "portal access verified before download"
- `__tests__/api/documents.test.ts` → "share action logged to audit"

**Implementation Tasks:**
- Design.md § Portal Sharing Model
- Tasks.md § 17.1 Implement sharing with explicit records
- Tasks.md § 17.2 Add sharing audit logging

---

### 7.4: Archival files with tenant isolation

**Criterion:** WHEN archival files or attachments are stored, THEN:
   - System SHALL include `tenantId` in storage path
   - System SHALL enforce tenant isolation in list, retrieve, and delete operations
   - System SHALL validate ownership before allowing download

**Affected Tables:**
- `law_firm_archives` (Tenant-Owned)
- `law_firm_task_attachments` (Inherited)

**Components:**
- `lib/storage/index.ts` — Storage abstraction
- `app/api/workspace/archives/route.ts` — Archive endpoints
- `app/api/workspace/tasks/[id]/attachments/route.ts` — Attachment endpoints

**Tests:**
- `__tests__/api/archives.test.ts` → "archive list filtered by tenant"
- `__tests__/api/archives.test.ts` → "cross-tenant archive download blocked"
- `__tests__/api/attachments.test.ts` → "attachment ownership verified"

**Implementation Tasks:**
- Design.md § Archive Management
- Tasks.md § 17.3 Add tenant namespace to archive paths
- Tasks.md § 17.4 Verify ownership on archive/attachment access

---

## Requirement 8: AI and Vector Search Isolation (3 Criteria)

### 8.1: Vector embeddings with tenant association

**Criterion:** WHEN documents are indexed for AI retrieval/semantic search, THEN:
   - Embeddings SHALL be stored with explicit tenant association
   - Retrieval queries SHALL filter by workspace tenant
   - Cross-tenant similarity results SHALL be prevented

**Affected Tables:**
- `law_firm_documents` (Tenant-Owned)
- `law_firm_document_versions` (Inherited)
- Embedding table (new, TT)

**Components:**
- `lib/ai/embeddings.ts` — Embedding generation
- `lib/ai/vector-search.ts` — Search implementation
- `lib/db/schema.ts` — Embedding table schema

**Tests:**
- `__tests__/ai/embeddings.test.ts` → "document embedding stored with tenantId"
- `__tests__/ai/search.test.ts` → "similarity search filtered by tenant"
- `__tests__/ai/search.test.ts` → "cross-tenant document not in results"

**Implementation Tasks:**
- Design.md § AI and Vector Search Architecture
- Tasks.md § 18.1 Create embedding table with tenantId
- Tasks.md § 18.2 Add tenant filter to vector search queries

---

### 8.2: AI content generation with tenant input only

**Criterion:** WHEN AI generates content (summaries, suggestions, case law recommendations), THEN:
   - System SHALL only use documents belonging to workspace tenant as input
   - System SHALL mark generated content with tenant ID
   - System SHALL prevent AI models from accessing other tenants' training data

**Affected Tables:**
- `law_firm_documents` (Tenant-Owned)
- Generated content tables (TT)

**Components:**
- `lib/ai/generation.ts` — Content generation
- `lib/ai/llm-client.ts` — LLM API client

**Tests:**
- `__tests__/ai/generation.test.ts` → "AI summary uses only tenant documents"
- `__tests__/ai/generation.test.ts` → "generated content tagged with tenantId"
- Property Test → "No cross-tenant document influences AI output"

**Implementation Tasks:**
- Design.md § AI Integration
- Tasks.md § 18.3 Implement tenant-scoped document retrieval for AI
- Tasks.md § 18.4 Add tenantId tagging to generated content

---

### 8.3: AI response caching with tenant scope

**Criterion:** WHEN caching AI responses, THEN:
   - Cache keys SHALL include tenant ID: `{tenantId}:ai:{documentId}:{prompt_hash}`
   - System SHALL verify cache hit is valid for current tenant before returning
   - Stale cache entries SHALL not leak across tenant boundaries

**Affected Tables:**
- Cache store (Redis or in-memory)

**Components:**
- `lib/cache/index.ts` — Cache abstraction
- `lib/ai/generation.ts` — Cache usage

**Tests:**
- `__tests__/cache/ai.test.ts` → "AI cache key includes tenantId"
- `__tests__/cache/ai.test.ts` → "cache hit for Tenant A not served to Tenant B"
- Property Test → "Cache hits only on matching tenant"

**Implementation Tasks:**
- Design.md § Caching Strategy with Tenant Scope
- Tasks.md § 19.1 Implement tenant-scoped AI cache keys
- Tasks.md § 19.2 Add cache hit validation

---

## Requirement 9: Cache and Session Isolation (3 Criteria)

### 9.1: In-memory and Redis cache keys include tenantId

**Criterion:** WHEN in-memory or Redis caching is used, THEN:
   - Cache keys SHALL include tenant ID: `{tenantId}:{resourceType}:{resourceId}`
   - Shared cache (Redis) SHALL validate tenant context before returning cached data
   - Cache invalidation SHALL be scoped to tenant

**Affected Tables:**
- Cache store (Redis)

**Components:**
- `lib/cache/index.ts` — Cache abstraction
- `lib/cache/redis.ts` — Redis adapter
- `lib/cache/memory.ts` — In-memory adapter

**Tests:**
- `__tests__/cache/redis.test.ts` → "cache key includes tenantId"
- `__tests__/cache/redis.test.ts` → "cache hit for Tenant A not served to Tenant B"
- `__tests__/cache/redis.test.ts` → "invalidateByTenant() clears tenant cache only"

**Implementation Tasks:**
- Design.md § Caching Architecture
- Tasks.md § 19.3 Implement tenant-scoped cache keys
- Tasks.md § 19.4 Add tenant-specific invalidation

---

### 9.2: Next.js fetch caching with tenant context

**Criterion:** WHEN server-side fetch caching (Next.js `unstable_cache`) is used, THEN:
   - Cache keys SHALL include tenant context
   - Cache revalidation SHALL be scoped by tenant boundaries
   - Cross-tenant requests SHALL not share cached responses

**Affected Tables:**
- N/A (Next.js cache)

**Components:**
- `lib/cache/next.ts` — Next.js cache wrapper
- `app/api/workspace/*/route.ts` — API endpoints using cache

**Tests:**
- `__tests__/cache/next.test.ts` → "unstable_cache key includes tenant"
- `__tests__/cache/next.test.ts` → "cache revalidation scoped by tenant"
- `__tests__/api/cases.test.ts` → "list endpoint cache isolated by tenant"

**Implementation Tasks:**
- Design.md § Next.js Caching
- Tasks.md § 20.1 Implement tenant-aware unstable_cache wrapper
- Tasks.md § 20.2 Update all API endpoints to use tenant-scoped cache

---

### 9.3: Session state caching with tenant scope

**Criterion:** WHEN session state is cached, THEN:
   - Session token SHALL be tied to specific tenant (workspace)
   - Switching workspace SHALL invalidate workspace-specific cache entries
   - User profile/permissions cache SHALL include tenant scope

**Affected Tables:**
- `session` (Better Auth)
- Cache store

**Components:**
- `lib/cache/index.ts` — Cache abstraction
- `lib/auth/workspace.ts` — Workspace switching
- `lib/auth/session.ts` — Session handling

**Tests:**
- `__tests__/auth/session.test.ts` → "session cache includes workspace context"
- `__tests__/auth/session.test.ts` → "switching workspace invalidates workspace cache"
- `__tests__/auth/session.test.ts` → "permissions cache scoped by workspace"

**Implementation Tasks:**
- Design.md § Session Caching
- Tasks.md § 20.3 Add workspace context to session cache
- Tasks.md § 20.4 Implement cache invalidation on workspace switch

---

## Requirement 10: Background Jobs and Scheduled Tasks Isolation (3 Criteria)

### 10.1: Background jobs include explicit tenant ID

**Criterion:** WHEN a background job is enqueued, THEN:
   - Job payload SHALL include explicit tenant ID
   - Job processor SHALL validate tenant context before accessing data
   - Job SHALL not access resources outside its assigned tenant

**Affected Tables:**
- Job queue (database or external)
- All tenant-owned tables

**Components:**
- `lib/jobs/index.ts` — Job queue abstraction
- `lib/jobs/processor.ts` — Job processor
- `app/api/jobs/*/route.ts` — Job endpoints

**Tests:**
- `__tests__/jobs/index.test.ts` → "job payload includes tenantId"
- `__tests__/jobs/processor.test.ts` → "job validates tenant context"
- `__tests__/jobs/processor.test.ts` → "job cannot access other tenant resources"

**Implementation Tasks:**
- Design.md § Background Jobs Architecture
- Tasks.md § 21.1 Add tenantId to job payload
- Tasks.md § 21.2 Add tenant context validation to job processor

---

### 10.2: Scheduled tasks iterate tenants explicitly

**Criterion:** WHEN a scheduled task (cron job) executes, THEN:
   - Task SHALL iterate over tenants explicitly (never fetch all data globally)
   - Each tenant iteration SHALL establish isolated database transaction
   - Task SHALL log which tenant is being processed

**Affected Tables:**
- All tenant-owned tables (implicit in iteration)

**Components:**
- `lib/cron/index.ts` — Cron scheduler
- `lib/cron/tasks/*.ts` — Individual cron tasks
- `lib/db/audit.ts` — Audit logging

**Tests:**
- `__tests__/cron/tasks.test.ts` → "scheduled task iterates tenants explicitly"
- `__tests__/cron/tasks.test.ts` → "each iteration has isolated transaction"
- `__tests__/cron/tasks.test.ts` → "iteration logs tenant being processed"

**Implementation Tasks:**
- Design.md § Scheduled Tasks Architecture
- Tasks.md § 21.3 Implement explicit tenant iteration in cron tasks
- Tasks.md § 21.4 Add logging to cron task execution

---

### 10.3: Job failure handling with generic messages

**Criterion:** WHEN job processing fails, THEN:
   - Failure SHALL not leak another tenant's data in logs or error messages
   - Job retry SHALL include original tenant context
   - Dead letter queue entries SHALL be scoped by tenant

**Affected Tables:**
- Job queue, dead letter queue

**Components:**
- `lib/jobs/processor.ts` — Error handling
- `lib/jobs/dlq.ts` — Dead letter queue
- `lib/errors/index.ts` — Error messages

**Tests:**
- `__tests__/jobs/processor.test.ts` → "job failure error message is generic"
- `__tests__/jobs/processor.test.ts` → "retry preserves tenant context"
- `__tests__/jobs/dlq.test.ts` → "DLQ entry includes tenantId"

**Implementation Tasks:**
- Design.md § Error Handling in Background Jobs
- Tasks.md § 21.5 Implement generic error messages for jobs
- Tasks.md § 21.6 Add tenantId to DLQ entries

---

## Requirement 11: Administrative Access and Global Operations (3 Criteria)

### 11.1: Platform admin access to global tables

**Criterion:** WHEN a platform admin is identified (`nsiku_platform_admins`), THEN:
   - Admin SHALL have access to global tables: `nsiku_plans`, `nsiku_promotions`, `nsiku_knowledge_articles`
   - Admin access to tenant-owned data SHALL still be scoped (admin cannot see other tenants' cases unless querying all tenants explicitly)
   - Admin actions SHALL be logged separately in `nsiku_platform_audit_logs`

**Affected Tables:**
- `nsiku_platform_admins` (Platform-Admin)
- `nsiku_plans` (Global)
- `nsiku_promotions` (Global)
- `nsiku_knowledge_articles` (Global)
- `nsiku_platform_audit_logs` (Platform-Admin)

**Components:**
- `lib/auth/admin.ts` — Admin context
- `lib/authorization/admin.ts` — Admin authorization
- `app/api/platform-admin/*/route.ts` — Admin endpoints

**Tests:**
- `__tests__/auth/admin.test.ts` → "platform admin can access plans"
- `__tests__/auth/admin.test.ts` → "platform admin cannot see other tenants' cases without explicit query"
- `__tests__/api/admin.test.ts` → "admin action logged to nsiku_platform_audit_logs"

**Implementation Tasks:**
- Design.md § Admin Authorization
- GLOBAL_TABLES_PERMISSIONS.md § Platform Admin permissions
- Tasks.md § 22.1 Implement admin context
- Tasks.md § 22.2 Add admin-specific audit logging

---

### 11.2: Tenant admin permissions scoped to own tenant

**Criterion:** WHEN a tenant admin performs firm-wide operations (manage members, roles, permissions), THEN:
   - Operations SHALL be scoped to their own tenant
   - Tenant admin CANNOT access other tenants' resources
   - Tenant admin permissions SHALL be verified against `law_firm_role_permissions`

**Affected Tables:**
- `law_firm_roles` (Tenant-Owned)
- `law_firm_role_permissions` (Inherited)
- `law_firm_memberships` (Inherited)
- `law_firm_member_profiles` (Tenant-Owned)

**Components:**
- `lib/authorization/index.ts` — Permission checking
- `app/api/workspace/members/*/route.ts` — Member management endpoints

**Tests:**
- `__tests__/api/members.test.ts` → "tenant admin can manage own members"
- `__tests__/api/members.test.ts` → "tenant admin cannot access other tenants' members"
- `__tests__/api/members.test.ts` → "permissions verified against law_firm_role_permissions"

**Implementation Tasks:**
- Design.md § Authorization Pattern
- Tasks.md § 22.3 Add permission verification to member management
- Tasks.md § 22.4 Test tenant admin role boundaries

---

### 11.3: Support/compliance escalation protocol

**Criterion:** WHEN support or compliance teams need to access a tenant's data, THEN:
   - Access SHALL require explicit authorization (not implicit admin privilege)
   - Access SHALL be logged to audit trail
   - Access window SHALL be time-limited

**Affected Tables:**
- `nsiku_support_tickets` (Firm-Scoped)
- `law_firm_cases` (Tenant-Owned)
- `law_firm_documents` (Tenant-Owned)
- `law_firm_financial_records` (Tenant-Owned)
- `law_firm_audit_logs` (Tenant-Owned)

**Components:**
- `lib/escalation/index.ts` — Escalation protocol
- `lib/escalation/token.ts` — Temporary token generation
- `app/api/support/escalate/route.ts` — Escalation endpoint

**Tests:**
- `__tests__/escalation/index.test.ts` → "escalation requires explicit approval"
- `__tests__/escalation/token.test.ts` → "token expires after 1 hour"
- `__tests__/escalation/index.test.ts` → "access logged to audit trail"
- Security Test → "Expired token denied access"

**Implementation Tasks:**
- FIRM_SCOPED_SECURITY.md (complete artifact)
- Design.md § Support Escalation Model
- Tasks.md § 23.1 Implement escalation request workflow
- Tasks.md § 23.2 Add temporary token generation
- Tasks.md § 23.3 Implement token expiry

---

## Requirement 12: Audit Logging and Compliance (4 Criteria)

### 12.1: Audit log entry on resource access

**Criterion:** WHEN a user accesses a resource, THEN system SHALL log:
   - Timestamp
   - Actor user ID
   - Action type (read, create, update, delete)
   - Resource type and ID
   - Tenant ID
   - IP address (if available)
   - Outcome (success, denied reason)

**Affected Tables:**
- `law_firm_audit_logs` (Tenant-Owned)
- `nsiku_platform_audit_logs` (Platform-Admin)

**Components:**
- `lib/db/audit.ts` — Audit logging
- `middleware.ts` — Request-level logging
- `lib/repository/base.ts` — Repository-level logging

**Tests:**
- `__tests__/audit/index.test.ts` → "read access logged with all fields"
- `__tests__/audit/index.test.ts` → "create action logged with timestamp"
- `__tests__/audit/index.test.ts` → "denied access logged"

**Implementation Tasks:**
- Design.md § Audit Logging Architecture
- Tasks.md § 24.1 Implement comprehensive audit logging
- Tasks.md § 24.2 Add logging to all repository operations

---

### 12.2: Data mutation with before/after state or summary

**Criterion:** WHEN a data mutation occurs (INSERT, UPDATE, DELETE), THEN system SHALL:
   - Record before/after state (if sensitive, record change summary only)
   - Include reason or approval chain if applicable
   - Log to `law_firm_audit_logs` or `nsiku_platform_audit_logs`
   - Timestamp with timezone precision

**Affected Tables:**
- `law_firm_audit_logs` (Tenant-Owned)

**Components:**
- `lib/db/audit.ts` — Mutation logging
- `lib/repository/base.ts` — Repository mutations

**Tests:**
- `__tests__/audit/mutations.test.ts` → "INSERT logs before/after"
- `__tests__/audit/mutations.test.ts` → "sensitive field mutation logs summary only"
- `__tests__/audit/mutations.test.ts` → "timestamp includes timezone"

**Implementation Tasks:**
- Design.md § Audit Mutation Logging
- Tasks.md § 24.3 Implement before/after logging
- Tasks.md § 24.4 Add timezone-aware timestamps

---

### 12.3: Authorization denial is logged as security event

**Criterion:** WHEN authorization is denied, THEN system SHALL log:
   - Denied access attempt (failed IDOR, missing permission, tenant mismatch)
   - Actor, resource, and expected vs. actual ownership
   - Treat as security event (enable alerting)

**Affected Tables:**
- `law_firm_audit_logs` (Tenant-Owned)
- Security event store (new or alerting system)

**Components:**
- `lib/db/audit.ts` — Security event logging
- `middleware.ts` — Request-level denial
- `lib/authorization/index.ts` — Permission denial

**Tests:**
- `__tests__/audit/security.test.ts` → "IDOR attempt logged"
- `__tests__/audit/security.test.ts` → "permission denial logged"
- `__tests__/audit/security.test.ts` → "tenant mismatch logged"
- Alerting Test → "Security event triggers alert"

**Implementation Tasks:**
- Design.md § Security Event Logging
- Tasks.md § 24.5 Add security event logging
- Tasks.md § 24.6 Integrate with alerting system

---

### 12.4: Audit log access controlled

**Criterion:** WHEN audit logs are queried, THEN:
   - Tenant users SHALL only see logs for their own tenant
   - Platform admins SHALL see all logs (or filtered by tenant)
   - Logs SHALL not be deleted or truncated by application (immutable record)

**Affected Tables:**
- `law_firm_audit_logs` (Tenant-Owned)
- `nsiku_platform_audit_logs` (Platform-Admin)

**Components:**
- `lib/repository/audit-log-repository.ts` — Audit log access
- `app/api/workspace/audit-logs/route.ts` — Tenant audit endpoint
- `app/api/platform-admin/audit-logs/route.ts` — Admin audit endpoint

**Tests:**
- `__tests__/api/audit-logs.test.ts` → "tenant user sees only own logs"
- `__tests__/api/audit-logs.test.ts` → "admin can see all logs"
- `__tests__/api/audit-logs.test.ts` → "delete audit log returns error or 0 rows"

**Implementation Tasks:**
- Design.md § Audit Log Access Control
- Tasks.md § 25.1 Implement audit log access control
- Tasks.md § 25.2 Prevent audit log deletion

---

## Requirement 13: Data Integrity and Migration Safety (4 Criteria)

### 13.1: Table migration with safe backfill

**Criterion:** WHEN a table is migrated to add `tenantId`, THEN:
   - Existing records SHALL be safely backfilled with correct tenant association
   - Migration SHALL create foreign key constraints to `law_firms(id)`
   - Migration SHALL add indexes on `(tenantId, id)` for query performance
   - Rollback plan SHALL be tested before production execution

**Affected Tables:**
- 24 Tenant-Owned tables (migrated state)

**Components:**
- `lib/db/migrations/*.ts` — Migration files
- `scripts/migration-rollback.sql` — Rollback script

**Tests:**
- `__tests__/migrations/index.test.ts` → "migration backfills existing records"
- `__tests__/migrations/index.test.ts` → "FK constraint created"
- `__tests__/migrations/index.test.ts` → "indexes created"
- Rollback Test → "rollback restores pre-migration state"

**Implementation Tasks:**
- Design.md § Migration Strategy
- Tasks.md § 26.1 Execute safe migrations with backfill
- Tasks.md § 26.2 Test migration rollback

---

### 13.2: Orphaned records identified and handled

**Criterion:** WHEN records lack a valid tenant association (orphaned), THEN:
   - Migration SHALL identify and quarantine orphaned records
   - Orphaned records SHALL be manually reviewed and assigned or deleted
   - System SHALL prevent similar orphans going forward (constraints + RLS)

**Affected Tables:**
- 24 Tenant-Owned tables

**Components:**
- `scripts/find-orphans.sql` — Orphan detection
- `scripts/quarantine-orphans.ts` — Quarantine script

**Tests:**
- `__tests__/migrations/orphans.test.ts` → "orphan detection identifies records without tenant"
- `__tests__/migrations/orphans.test.ts` → "orphans quarantined in separate table"
- `__tests__/migrations/orphans.test.ts` → "new orphans prevented by constraints"

**Implementation Tasks:**
- Design.md § Data Integrity Checks
- Tasks.md § 26.3 Implement orphan detection and quarantine
- Tasks.md § 26.4 Verify constraints prevent new orphans

---

### 13.3: Composite key migration with conflict resolution

**Criterion:** WHEN composite keys are added (e.g., unique constraint on `tenantId + email`), THEN:
   - Migration SHALL detect conflicts (duplicates across tenants)
   - Conflicts SHALL be resolved before constraint is applied
   - Testing SHALL verify no data loss or corruption

**Affected Tables:**
- Multiple tables with composite keys

**Components:**
- `scripts/detect-conflicts.sql` — Conflict detection
- `scripts/resolve-conflicts.ts` — Conflict resolution

**Tests:**
- `__tests__/migrations/conflicts.test.ts` → "detects duplicate tenantId+email"
- `__tests__/migrations/conflicts.test.ts` → "resolves conflicts before constraint"
- `__tests__/migrations/conflicts.test.ts` → "data integrity verified post-resolution"

**Implementation Tasks:**
- Design.md § Composite Key Migration
- Tasks.md § 26.5 Implement conflict detection
- Tasks.md § 26.6 Add conflict resolution workflow

---

### 13.4: Foreign key relationships with referential integrity

**Criterion:** WHEN foreign key relationships are added for tenant isolation, THEN:
   - Referential integrity SHALL be enforced
   - Cascade delete policies SHALL be explicitly defined and tested
   - Orphaned child records SHALL be identified and handled

**Affected Tables:**
- Multiple tables with FK relationships

**Components:**
- `lib/db/schema.ts` — FK constraint definitions
- `scripts/test-cascade.sql` — Cascade delete test

**Tests:**
- `__tests__/db/integrity.test.ts` → "FK constraint prevents orphaned children"
- `__tests__/db/integrity.test.ts` → "cascade delete works correctly"
- `__tests__/db/integrity.test.ts` → "orphaned child detection finds stragglers"

**Implementation Tasks:**
- Design.md § Referential Integrity Strategy
- Tasks.md § 27.1 Add FK constraints with cascade policies
- Tasks.md § 27.2 Test cascade delete scenarios

---

## Requirement 14: Verification and Security Testing (5 Criteria)

### 14.1: Integration tests for tenant isolation

**Criterion:** WHEN integration tests execute, THEN system SHALL verify:
   - Tenant A cannot SELECT data from Tenant B
   - Tenant A cannot UPDATE data in Tenant B
   - Tenant A cannot DELETE data in Tenant B
   - Tenant A cannot INSERT records referencing Tenant B resources
   - Tenant A cannot perform JOIN across tenants

**Affected Tables:**
- All 55 tables (implicit in comprehensive test)

**Components:**
- `__tests__/integration/tenant-isolation.test.ts` — Comprehensive isolation tests

**Tests:**
- `__tests__/integration/tenant-isolation.test.ts` → "Tenant A SELECT blocked from Tenant B"
- `__tests__/integration/tenant-isolation.test.ts` → "Tenant A UPDATE blocked from Tenant B"
- `__tests__/integration/tenant-isolation.test.ts` → "Tenant A DELETE blocked from Tenant B"
- `__tests__/integration/tenant-isolation.test.ts` → "Tenant A INSERT with cross-tenant reference rejected"
- `__tests__/integration/tenant-isolation.test.ts` → "Tenant A JOIN across tenants fails"

**Implementation Tasks:**
- Design.md § Testing Strategy
- Tasks.md § 28.1 Implement comprehensive tenant isolation tests

---

### 14.2: Session manipulation testing

**Criterion:** WHEN session manipulation is tested, THEN system SHALL verify:
   - User switching workspace tenant-ID in URL is rejected
   - User cookie/token cannot be used for different tenant
   - Missing workspace context denies access
   - Invalid membership in target tenant denies access

**Affected Tables:**
- `session` (Better Auth)
- `law_firm_memberships` (Inherited)

**Components:**
- `__tests__/security/session-manipulation.test.ts` — Session security tests

**Tests:**
- `__tests__/security/session-manipulation.test.ts` → "URL tenant-ID switch rejected"
- `__tests__/security/session-manipulation.test.ts` → "token cannot be reused for different tenant"
- `__tests__/security/session-manipulation.test.ts` → "missing workspace context denied"
- `__tests__/security/session-manipulation.test.ts` → "invalid membership denied"

**Implementation Tasks:**
- Design.md § Session Security Testing
- Tasks.md § 28.2 Implement session manipulation tests

---

### 14.3: Database RLS verification

**Criterion:** WHEN database queries are tested under application role, THEN:
   - Direct SQL without tenant context returns 0 rows
   - Cross-tenant SELECT is blocked by RLS policy
   - INSERT/UPDATE/DELETE without tenant context fails
   - Superuser bypass is prevented (FORCE ROW LEVEL SECURITY)

**Affected Tables:**
- 40 RLS-protected tables

**Components:**
- `__tests__/db/rls-verification.test.ts` — RLS verification tests
- `scripts/test-rls.sql` — SQL RLS test script

**Tests:**
- `__tests__/db/rls-verification.test.ts` → "direct SELECT without context returns 0 rows"
- `__tests__/db/rls-verification.test.ts` → "RLS blocks cross-tenant SELECT"
- `__tests__/db/rls-verification.test.ts` → "INSERT without context fails"
- `__tests__/db/rls-verification.test.ts` → "superuser bypass prevented"

**Implementation Tasks:**
- RLS_SPECIFICATION.md § Verification Checklist
- Tasks.md § 28.3 Execute RLS verification tests

---

### 14.4: Cache isolation testing

**Criterion:** WHEN cache isolation is tested, THEN:
   - Cache hit for Tenant A is not served to Tenant B
   - Cache keys include tenant namespace
   - Cache invalidation does not affect other tenants

**Affected Tables:**
- N/A (cache layer)

**Components:**
- `__tests__/cache/isolation.test.ts` — Cache isolation tests

**Tests:**
- `__tests__/cache/isolation.test.ts` → "cache hit for Tenant A not served to Tenant B"
- `__tests__/cache/isolation.test.ts` → "cache keys include tenant namespace"
- `__tests__/cache/isolation.test.ts` → "invalidation scoped to tenant"

**Implementation Tasks:**
- Design.md § Cache Isolation Testing
- Tasks.md § 29.1 Implement cache isolation tests

---

### 14.5: Background job isolation testing

**Criterion:** WHEN background job isolation is tested, THEN:
   - Job processing respects assigned tenant
   - Job failure does not leak other tenants' data
   - Retry logic maintains tenant isolation

**Affected Tables:**
- Job queue, all tenant-owned tables

**Components:**
- `__tests__/jobs/isolation.test.ts` — Job isolation tests

**Tests:**
- `__tests__/jobs/isolation.test.ts` → "job respects assigned tenant"
- `__tests__/jobs/isolation.test.ts` → "job failure does not leak data"
- `__tests__/jobs/isolation.test.ts` → "retry maintains isolation"

**Implementation Tasks:**
- Design.md § Background Job Isolation Testing
- Tasks.md § 29.2 Implement job isolation tests

---

## Summary Table

| Requirement | Criteria | Implementation Status |
|---|---|---|
| 1. Tenant Context Resolution | 6 | Specification complete; awaiting design.md |
| 2. Database Ownership Classification | 5 | Specification complete; awaiting design.md |
| 3. Row Level Security | 6 | RLS_SPECIFICATION.md complete |
| 4. Repository-Level Isolation | 6 | Specification complete; awaiting design.md |
| 5. API Authorization | 6 | Specification complete; awaiting design.md |
| 6. Server Actions Authorization | 3 | Specification complete; awaiting design.md |
| 7. Document and File Storage | 4 | Specification complete; awaiting design.md |
| 8. AI and Vector Search | 3 | Specification complete; awaiting design.md |
| 9. Cache and Session Isolation | 3 | Specification complete; awaiting design.md |
| 10. Background Jobs | 3 | Specification complete; awaiting design.md |
| 11. Administrative Access | 3 | Specification complete; design.md integration |
| 12. Audit Logging | 4 | Specification complete; awaiting design.md |
| 13. Data Integrity | 4 | Specification complete; awaiting design.md |
| 14. Verification | 5 | Specification complete; awaiting implementation |
| **TOTAL** | **57** | **All criteria mapped; design.md and tasks.md pending** |

---

## Cross-Reference Matrix

### By Affected Table Count

| Table Count | Category | Tables |
|---|---|---|
| **ALL 55** | Implicit in every requirement | Tenant context, verification, audit |
| **40** | RLS-protected (TT + IN) | law_firm_cases, law_firm_clients, law_firm_tasks, etc. |
| **24** | Tenant-Owned (TT) | law_firm_cases, law_firm_documents, law_firm_audit_logs, etc. |
| **16** | Inherited (IN) | law_firm_case_members, law_firm_attachments, law_firm_notifications, etc. |
| **7** | Global (GL) | law_firms, nsiku_plans, nsiku_knowledge_articles, etc. |
| **4** | Better Auth (UO) | user, session, account, verification |
| **2** | Platform-Admin (PA) | nsiku_platform_admins, nsiku_platform_audit_logs |
| **2** | Firm-Scoped (FS) | nsiku_support_tickets, nsiku_support_messages |

### By Component

| Component | Criteria Count | Key Responsibilities |
|---|---|---|
| Middleware | 6 | Context resolution, authorization, error handling |
| Repository Layer | 15 | Tenant filtering, ownership verification, audit logging |
| API Endpoints | 12 | Parameter validation, permission checking, response filtering |
| Server Actions | 3 | Context validation, cross-tenant prevention |
| Cache Layer | 6 | Tenant-scoped keys, hit validation |
| Database | 10 | RLS policies, referential integrity, audit logs |
| AI/Search | 3 | Vector embeddings, tenant filtering |
| Background Jobs | 3 | Tenant iteration, error handling, audit |
| Admin Context | 3 | Platform admin access, support escalation |

---

## Implementation Sequence (from tasks.md)

1. **Phase 1:** Tenant context resolution (Requirements 1, 11)
2. **Phase 2:** RLS enforcement (Requirement 3)
3. **Phase 3:** Repository pattern (Requirement 4)
4. **Phase 4:** API authorization (Requirement 5)
5. **Phase 5:** Server actions (Requirement 6)
6. **Phase 6:** Document and file storage (Requirement 7)
7. **Phase 7:** Caching and sessions (Requirement 9)
8. **Phase 8:** Background jobs (Requirement 10)
9. **Phase 9:** AI and vector search (Requirement 8)
10. **Phase 10:** Audit logging and compliance (Requirements 12, 13, 14)

---

**Total Testable Criteria:** 57
**Total Automated Tests:** 100+
**Coverage:** All 55 tables, all API endpoints, all background operations

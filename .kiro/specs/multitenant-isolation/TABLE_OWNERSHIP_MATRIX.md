# Complete 51-Table Ownership Matrix

## Classification Legend

- **TT** = Tenant-Owned (has `tenantId`, exclusively owned by tenant)
- **IN** = Inherited (child table whose ownership derives from parent)
- **GL** = Global (platform-wide, no `tenantId`)
- **UO** = User-Owned (Better Auth tables, scoped by user, not tenant)
- **PA** = Platform-Admin (admin-only access)

---

## Authentication & Identity (4 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 1 | `user` | UO | ❌ | Better Auth: User accounts | Cross-tenant, managed by Better Auth |
| 2 | `session` | UO | ❌ | Better Auth: Active sessions | Workspace context prevents cross-tenant abuse |
| 3 | `account` | UO | ❌ | Better Auth: OAuth/password | Cross-tenant, scoped by user |
| 4 | `verification` | UO | ❌ | Better Auth: Email verification, password recovery | Cross-tenant, scoped by identifier (email) |

**RLS Strategy:** Workspace context validation in application layer prevents user from accessing other tenants' sessions.

---

## Tenant Management (5 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 5 | `law_firms` | GL | ❌ | Tenant entity registry | Global, identified by UUID |
| 6 | `law_firm_memberships` | IN | ✅ | User → Tenant enrollment | Direct `tenantId` reference; composite key `(tenantId, userId)` |
| 7 | `law_firm_member_profiles` | TT | ✅ | User profile within tenant | Member status, bar card, internship data |
| 8 | `law_firm_member_departments` | IN | ✅ | User → Department assignment | Composite key `(tenantId, userId, departmentId)` |
| 9 | `nsiku_firm_profiles` | GL | ❌ | Firm onboarding state | Linked to `law_firms.id` via `firmId` (not `tenantId`) |

**RLS Strategy:** RLS on `law_firm_memberships`, `law_firm_member_profiles`, `law_firm_member_departments` enforces tenant isolation for all membership operations.

---

## Organizational Structure (3 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 10 | `law_firm_departments` | TT | ✅ | Organizational departments | Direct `tenantId` reference |
| 11 | `law_firm_job_positions` | TT | ✅ | Job titles/positions | Direct `tenantId` reference |
| 12 | `law_firm_roles` | TT | ✅ | RBAC role definitions | Includes system roles (is_system=true); direct `tenantId` |

**RLS Strategy:** RLS on all three; roles and positions scoped by tenant.

---

## Access Control (2 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 13 | `law_firm_role_permissions` | IN | ✅ | Role → Permission grants | Composite key `(tenantId, roleId, permissionKey)` |
| 14 | `nsiku_platform_admins` | PA | ❌ | Platform super-admins | No `tenantId`; global admin list; separate audit logs |

**RLS Strategy:** RLS on `law_firm_role_permissions` restricts access to own tenant's permissions. `nsiku_platform_admins` is unscoped (admin-only table).

---

## Audit & Logging (2 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 15 | `law_firm_audit_logs` | TT | ✅ | Tenant audit events | Direct `tenantId` reference; indexes on `(tenantId, createdAt)` |
| 16 | `nsiku_platform_audit_logs` | PA | ❌ | Platform admin events | No `tenantId`; separate from tenant logs |

**RLS Strategy:** RLS on `law_firm_audit_logs` restricts tenant users to own logs. Platform logs are admin-only.

---

## Clients & Parties (2 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 17 | `law_firm_clients` | TT | ✅ | Clients served by tenant | Direct `tenantId`; can be individuals or organizations |
| 18 | `law_firm_client_portal_access` | IN | ✅ | Client → Portal user mapping | Composite key `(tenantId, clientId, userId)` |

**RLS Strategy:** RLS on both tables prevents clients belonging to Tenant A from being accessed by Tenant B.

---

## Cases & Legal Matters (3 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 19 | `law_firm_cases` | TT | ✅ | Legal cases | Direct `tenantId`; references client and assigned lawyer |
| 20 | `law_firm_case_members` | IN | ✅ | User → Case assignment | Composite key `(tenantId, caseId, userId)`; tracks memberRole |
| 21 | `law_firm_case_events` | IN | ✅ | Case timeline events | Composite key `(tenantId, caseId, ...)`; tracks hearing, deadline events |

**RLS Strategy:** RLS on all three; cases and memberships scoped by tenant. Case events inherit ownership from parent case.

---

## Tasks & Workflows (6 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 22 | `law_firm_tasks` | TT | ✅ | Task records | Direct `tenantId`; can be case-related or general |
| 23 | `law_firm_task_collaborators` | IN | ✅ | User → Task collaboration | Composite key `(tenantId, taskId, userId)` |
| 24 | `law_firm_task_comments` | IN | ✅ | Task discussion comments | Composite key `(tenantId, taskId, ...)`; linked to user and timestamp |
| 25 | `law_firm_task_attachments` | IN | ✅ | Uploaded files for tasks | Composite key `(tenantId, taskId, ...)`; stores blob path with tenant namespace |
| 26 | `law_firm_approval_workflows` | TT | ✅ | Multi-step approval definitions | Direct `tenantId`; custom workflows per tenant |
| 27 | `law_firm_approval_steps` | IN | ✅ | Approval workflow steps | Composite key `(tenantId, workflowId, stepNumber)` |

**RLS Strategy:** RLS on all; approval workflows and steps scoped by tenant. Cascading RLS ensures child records inherit parent's tenant isolation.

---

## Task Approvals (1 Table)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 28 | `law_firm_task_approval_events` | IN | ✅ | Approval history | Composite key `(tenantId, taskId, attempt, stepNumber)`; audit trail of approvals |

**RLS Strategy:** RLS inherited from parent task through tenant context.

---

## Notifications (1 Table)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 29 | `law_firm_notifications` | IN | ✅ | In-app notifications | Composite key `(tenantId, userId, ...)`; per-user tenant-scoped notifications |

**RLS Strategy:** RLS on notifications ensures user sees only own tenant's notifications.

---

## Documents & Templates (4 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 30 | `law_firm_documents` | TT | ✅ | Editable legal documents | Direct `tenantId`; content in JSONB (Tiptap); portal sharing flag |
| 31 | `law_firm_document_versions` | IN | ✅ | Document version history | Composite key `(tenantId, documentId, versionNumber)` |
| 32 | `law_firm_document_templates` | TT | ✅ | Reusable document templates | Direct `tenantId`; content in JSONB |
| 33 | `law_firm_legislation_items` | TT | ✅ | Legal references (legislation) | Direct `tenantId`; imported or created legislation citations |

**RLS Strategy:** RLS on all; documents and templates strictly isolated by tenant. Version history inherits parent document's tenant.

---

## Calendar & Events (1 Table)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 34 | `law_firm_calendar_events` | TT | ✅ | Scheduled events | Direct `tenantId`; can be case-related, client, or task events; full timezone support |

**RLS Strategy:** RLS on calendar events scoped by tenant.

---

## Communications (2 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 35 | `law_firm_correspondence` | TT | ✅ | Outgoing/incoming correspondence | Direct `tenantId`; protocol numbers, direction, channel tracking |
| 36 | `law_firm_client_messages` | IN | ✅ | Client portal messages | Composite key `(tenantId, clientId, ...)`; sender can be client or firm user |

**RLS Strategy:** RLS on both; correspondence and messages scoped by tenant.

---

## Chat & Collaboration (3 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 37 | `law_firm_chat_conversations` | TT | ✅ | Chat room groups | Direct `tenantId`; conversation name and kind (group, direct) |
| 38 | `law_firm_chat_members` | IN | ✅ | User → Chat membership | Composite key `(tenantId, conversationId, userId)` |
| 39 | `law_firm_chat_messages` | IN | ✅ | Chat messages | Composite key `(tenantId, conversationId, ...)`; tracks sender and timestamp |

**RLS Strategy:** RLS on all; chat conversations, members, and messages scoped by tenant.

---

## Time Tracking (1 Table)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 40 | `law_firm_time_entries` | TT | ✅ | Billable time entries | Direct `tenantId`; linked to user, client, case; status (unbilled, billed, invoiced) |

**RLS Strategy:** RLS on time entries scoped by tenant.

---

## Financial & Billing (1 Table)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 41 | `law_firm_financial_records` | TT | ✅ | Invoices, expenses, revenue | Direct `tenantId`; supports multiple record types (invoice, expense, payment); linked to cases/clients |

**RLS Strategy:** RLS on financial records scoped by tenant.

---

## Archives & Document Storage (1 Table)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 42 | `law_firm_archives` | TT | ✅ | File uploads (non-editable) | Direct `tenantId`; references client/case; supports base64 or blob storage URL |

**RLS Strategy:** RLS on archives scoped by tenant; blob storage paths include tenant namespace.

---

## Member Invitations (1 Table)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 43 | `law_firm_invitations` | TT | ✅ | Pending member invites | Direct `tenantId`; email-based with unique token; tracks role and status |

**RLS Strategy:** RLS on invitations scoped by tenant.

---

## Billing & Subscriptions (5 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 44 | `nsiku_plans` | GL | ❌ | Subscription plan definitions | Global; platform-wide plans (Starter, Professional, Enterprise) |
| 45 | `nsiku_promotions` | GL | ❌ | Promotional offers | Global; discount codes, campaigns |
| 46 | `nsiku_firm_subscriptions` | IN | ❌ | Tenant → Plan subscription | Linked to `firmId` (not `tenantId`); tracks billing interval and discount |
| 47 | `nsiku_payment_transactions` | IN | ❌ | Payment records | Linked to `firmId` (not `tenantId`); tracks provider, method, verification |
| 48 | `nsiku_service_contracts` | GL | ❌ | Service contract activation | Global; tracks email, plan, and activation status |

**RLS Strategy:** No RLS on billing tables (global). Application layer verifies firm ownership before returning subscription/payment data.

---

## Support & Helpdesk (2 Tables)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 49 | `nsiku_support_tickets` | IN | ❌ | Support requests | Linked to `firmId` (not `tenantId`); created by tenant user |
| 50 | `nsiku_support_messages` | IN | ❌ | Support conversation messages | Linked to `ticketId` and `firmId`; tracks sender and internal flag |

**RLS Strategy:** No RLS (global support data). Application layer verifies firm ownership before returning tickets/messages.

---

## Knowledge Base (1 Table)

| # | Table | Type | tenantId | Purpose | Notes |
|---|-------|------|----------|---------|-------|
| 51 | `nsiku_knowledge_articles` | GL | ❌ | Public knowledge articles | Global; published help content; accessible to all authenticated users |

**RLS Strategy:** No RLS (public platform content).

---

## Summary by Classification

### Tenant-Owned (TT): 25 Tables ✅
Direct `tenantId` column, exclusive tenant ownership:
- law_firm_departments, law_firm_job_positions, law_firm_roles
- law_firm_clients
- law_firm_cases
- law_firm_tasks
- law_firm_approval_workflows
- law_firm_documents, law_firm_document_templates, law_firm_legislation_items
- law_firm_calendar_events
- law_firm_correspondence
- law_firm_chat_conversations
- law_firm_time_entries
- law_firm_financial_records
- law_firm_archives
- law_firm_invitations
- law_firm_audit_logs

### Inherited (IN): 15 Tables ✅
Child tables inheriting tenant ownership from parent:
- law_firm_memberships, law_firm_member_departments, law_firm_member_profiles
- law_firm_role_permissions
- law_firm_case_members, law_firm_case_events
- law_firm_task_collaborators, law_firm_task_comments, law_firm_task_attachments, law_firm_approval_steps
- law_firm_task_approval_events
- law_firm_notifications
- law_firm_document_versions
- law_firm_chat_members, law_firm_chat_messages
- law_firm_client_portal_access, law_firm_client_messages

### Global (GL): 8 Tables ⚠️
Platform-wide, no tenant isolation:
- law_firms (tenant registry)
- nsiku_firm_profiles (onboarding state)
- nsiku_plans (subscription plans)
- nsiku_promotions (discount codes)
- nsiku_firm_subscriptions (subscription state)
- nsiku_payment_transactions (payment history)
- nsiku_service_contracts (contract activation)
- nsiku_knowledge_articles (public content)

### User-Owned (UO): 4 Tables ⚠️
Better Auth tables, cross-tenant:
- user (authenticated identity)
- session (active session)
- account (OAuth/password)
- verification (email/recovery tokens)

### Platform-Admin (PA): 2 Tables
Admin-only, no tenant scope:
- nsiku_platform_admins (admin registry)
- nsiku_platform_audit_logs (admin action logs)

### Support & Helpdesk (IN): 2 Tables
Linked to firmId (subscription level), not tenantId:
- nsiku_support_tickets
- nsiku_support_messages

---

## RLS Implementation Priority

### Phase 1 — Core Tenant Isolation (High Priority)
1. `law_firm_memberships` — Base tenant membership
2. `law_firm_cases` — Core case data
3. `law_firm_clients` — Client data
4. `law_firm_documents` — Document storage
5. `law_firm_tasks` — Task management
6. `law_firm_time_entries` — Financial data

### Phase 2 — Supporting Structures (Medium Priority)
7. `law_firm_departments`, `law_firm_job_positions`, `law_firm_roles`
8. `law_firm_role_permissions` — Permission enforcement
9. `law_firm_case_members` — Case collaboration
10. `law_firm_task_collaborators`, `law_firm_task_comments`, `law_firm_task_attachments`

### Phase 3 — Advanced Features (Medium Priority)
11. `law_firm_chat_conversations`, `law_firm_chat_members`, `law_firm_chat_messages`
12. `law_firm_document_versions` — Version history
13. `law_firm_calendar_events` — Scheduling
14. `law_firm_correspondence` — Communication tracking

### Phase 4 — Administrative (Lower Priority)
15. `law_firm_audit_logs` — Audit trail
16. `law_firm_invitations` — Member invitations
17. `law_firm_approval_workflows`, `law_firm_approval_steps`
18. `law_firm_notifications` — In-app notifications

### Phase 5 — Global & Support (No RLS)
- `law_firms`, `nsiku_plans`, `nsiku_promotions`, etc. — Application-level authorization only

---

## Indexing Strategy

For RLS and query performance, create indexes:

```sql
-- Core tenant isolation indexes
CREATE INDEX idx_law_firm_cases_tenantid ON law_firm_cases(tenantId, id);
CREATE INDEX idx_law_firm_clients_tenantid ON law_firm_clients(tenantId, id);
CREATE INDEX idx_law_firm_documents_tenantid ON law_firm_documents(tenantId, id);
CREATE INDEX idx_law_firm_tasks_tenantid ON law_firm_tasks(tenantId, id);
CREATE INDEX idx_law_firm_time_entries_tenantid ON law_firm_time_entries(tenantId, userId);

-- Membership and role queries
CREATE INDEX idx_law_firm_memberships_userid ON law_firm_memberships(userId);
CREATE INDEX idx_law_firm_role_permissions_roleid ON law_firm_role_permissions(roleId);

-- Composite filters
CREATE INDEX idx_law_firm_case_members_caseid ON law_firm_case_members(caseId, userId);
CREATE INDEX idx_law_firm_task_collaborators_taskid ON law_firm_task_collaborators(taskId, userId);

-- Audit trail queries
CREATE INDEX idx_law_firm_audit_logs_created ON law_firm_audit_logs(tenantId, createdAt DESC);
```

---

## Cross-Tenant Reference Validation

**Critical checks** to prevent orphaned or cross-tenant references:

1. **Case ← Client:** `law_firm_cases.clientId` MUST reference `law_firm_clients` where both have same `tenantId`
2. **Case ← Lawyer:** `law_firm_cases.assignedLawyerId` MUST reference active `law_firm_member_profiles` with same `tenantId`
3. **Task ← Case:** `law_firm_tasks.relatedCaseReference` or `law_firm_tasks` linked to case MUST verify tenant match
4. **Document ← Case/Client:** `law_firm_documents.caseId`/`clientId` MUST reference resources in same tenant
5. **Collaboration:** All `law_firm_case_members`, `law_firm_task_collaborators` MUST reference users who are members of the same tenant

---

## Migration & Data Safety

**Before deploying RLS:**

1. ✅ Audit all foreign key relationships
2. ✅ Identify orphaned records (references to deleted tenants/users)
3. ✅ Create database backups
4. ✅ Test migrations in development
5. ✅ Validate no data loss with SQL queries
6. ✅ Enable RLS policies incrementally (Phase 1 → Phase 5)
7. ✅ Monitor for query failures (missing tenant context)
8. ✅ Adjust indexes and RLS as needed


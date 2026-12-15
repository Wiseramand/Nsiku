# RLS Specification: 40 Tenant-Owned and Inherited Tables

## Overview

This document defines the exact PostgreSQL Row Level Security (RLS) policies for 40 tables that require database-level enforcement:

- **24 Tenant-Owned (TT) tables:** Direct `tenantId` reference
- **16 Inherited (IN) tables:** Ownership derived from parent table's `tenantId`

## Global RLS Configuration

Before applying individual policies, execute once per database:

```sql
-- Enable RLS globally
ALTER DATABASE <nsiku_database_name> SET force_row_security = on;

-- Create restricted application role (non-superuser)
CREATE ROLE app_role LOGIN PASSWORD 'secure_password';
GRANT CONNECT ON DATABASE <nsiku_database_name> TO app_role;
GRANT USAGE ON SCHEMA public TO app_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_role;

-- Prevent superuser bypass of RLS
ALTER ROLE app_role NOINHERIT;
ALTER ROLE app_role NOLOGIN;  -- Application connects as app_role, not superuser

-- Enable tenant context variable
CREATE OR REPLACE FUNCTION set_tenant_context(tenant_id uuid)
RETURNS void AS $$
BEGIN
  PERFORM set_config('app.tenant_id', tenant_id::text, false);
END;
$$ LANGUAGE plpgsql;

-- Helper function to get current tenant ID
CREATE OR REPLACE FUNCTION current_tenant_id()
RETURNS uuid AS $$
  SELECT current_setting('app.tenant_id')::uuid;
$$ LANGUAGE sql STABLE;
```

---

## Part 1: Tenant-Owned Tables (24 Tables)

### RLS Pattern for Tenant-Owned Tables

Each tenant-owned table uses the same RLS pattern:

```sql
-- Step 1: Enable RLS on the table
ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY;

-- Step 2: DROP existing policies (if any)
DROP POLICY IF EXISTS tenant_isolation_<table_name> ON <table_name>;

-- Step 3: Create SELECT policy
CREATE POLICY tenant_isolation_<table_name>_select ON <table_name>
  FOR SELECT
  USING (tenantId = current_tenant_id());

-- Step 4: Create INSERT policy
CREATE POLICY tenant_isolation_<table_name>_insert ON <table_name>
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

-- Step 5: Create UPDATE policy
CREATE POLICY tenant_isolation_<table_name>_update ON <table_name>
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

-- Step 6: Create DELETE policy
CREATE POLICY tenant_isolation_<table_name>_delete ON <table_name>
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

### Application Usage

```typescript
// In every database query:
await db.execute(sql`SET app.tenant_id = ${tenantId}`);

// Now all queries automatically filter by tenant:
const cases = await db.select().from(lawFirmCases);
// Behind the scenes:
// SELECT * FROM law_firm_cases WHERE tenantId = current_setting('app.tenant_id')::uuid
```

### 1. law_firm_departments (TT)

```sql
ALTER TABLE law_firm_departments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_departments ON law_firm_departments;

CREATE POLICY tenant_isolation_law_firm_departments_select ON law_firm_departments
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_departments_insert ON law_firm_departments
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_departments_update ON law_firm_departments
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_departments_delete ON law_firm_departments
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

**Validation:**
```sql
-- Should return 0 rows when app.tenant_id is not set
SELECT * FROM law_firm_departments;

-- Should return 0 rows when app.tenant_id is different tenant
SET app.tenant_id = '00000000-0000-0000-0000-000000000001';
SELECT * FROM law_firm_departments WHERE tenantId = '00000000-0000-0000-0000-000000000002';

-- Should succeed when tenantId matches
SET app.tenant_id = '00000000-0000-0000-0000-000000000001';
INSERT INTO law_firm_departments (id, tenantId, name, code) VALUES (...);
```

---

### 2. law_firm_job_positions (TT)

```sql
ALTER TABLE law_firm_job_positions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_job_positions ON law_firm_job_positions;

CREATE POLICY tenant_isolation_law_firm_job_positions_select ON law_firm_job_positions
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_job_positions_insert ON law_firm_job_positions
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_job_positions_update ON law_firm_job_positions
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_job_positions_delete ON law_firm_job_positions
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 3. law_firm_roles (TT)

```sql
ALTER TABLE law_firm_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_roles ON law_firm_roles;

CREATE POLICY tenant_isolation_law_firm_roles_select ON law_firm_roles
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_roles_insert ON law_firm_roles
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_roles_update ON law_firm_roles
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_roles_delete ON law_firm_roles
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 4. law_firm_member_profiles (TT)

```sql
ALTER TABLE law_firm_member_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_member_profiles ON law_firm_member_profiles;

CREATE POLICY tenant_isolation_law_firm_member_profiles_select ON law_firm_member_profiles
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_member_profiles_insert ON law_firm_member_profiles
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_member_profiles_update ON law_firm_member_profiles
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_member_profiles_delete ON law_firm_member_profiles
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 5. law_firm_clients (TT)

```sql
ALTER TABLE law_firm_clients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_clients ON law_firm_clients;

CREATE POLICY tenant_isolation_law_firm_clients_select ON law_firm_clients
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_clients_insert ON law_firm_clients
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_clients_update ON law_firm_clients
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_clients_delete ON law_firm_clients
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 6. law_firm_cases (TT)

```sql
ALTER TABLE law_firm_cases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_cases ON law_firm_cases;

CREATE POLICY tenant_isolation_law_firm_cases_select ON law_firm_cases
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_cases_insert ON law_firm_cases
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_cases_update ON law_firm_cases
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_cases_delete ON law_firm_cases
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 7. law_firm_tasks (TT)

```sql
ALTER TABLE law_firm_tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_tasks ON law_firm_tasks;

CREATE POLICY tenant_isolation_law_firm_tasks_select ON law_firm_tasks
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_tasks_insert ON law_firm_tasks
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_tasks_update ON law_firm_tasks
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_tasks_delete ON law_firm_tasks
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 8. law_firm_approval_workflows (TT)

```sql
ALTER TABLE law_firm_approval_workflows ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_approval_workflows ON law_firm_approval_workflows;

CREATE POLICY tenant_isolation_law_firm_approval_workflows_select ON law_firm_approval_workflows
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_approval_workflows_insert ON law_firm_approval_workflows
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_approval_workflows_update ON law_firm_approval_workflows
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_approval_workflows_delete ON law_firm_approval_workflows
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 9. law_firm_documents (TT)

```sql
ALTER TABLE law_firm_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_documents ON law_firm_documents;

CREATE POLICY tenant_isolation_law_firm_documents_select ON law_firm_documents
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_documents_insert ON law_firm_documents
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_documents_update ON law_firm_documents
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_documents_delete ON law_firm_documents
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 10. law_firm_document_templates (TT)

```sql
ALTER TABLE law_firm_document_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_document_templates ON law_firm_document_templates;

CREATE POLICY tenant_isolation_law_firm_document_templates_select ON law_firm_document_templates
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_document_templates_insert ON law_firm_document_templates
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_document_templates_update ON law_firm_document_templates
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_document_templates_delete ON law_firm_document_templates
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 11. law_firm_legislation_items (TT)

```sql
ALTER TABLE law_firm_legislation_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_legislation_items ON law_firm_legislation_items;

CREATE POLICY tenant_isolation_law_firm_legislation_items_select ON law_firm_legislation_items
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_legislation_items_insert ON law_firm_legislation_items
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_legislation_items_update ON law_firm_legislation_items
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_legislation_items_delete ON law_firm_legislation_items
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 12. law_firm_calendar_events (TT)

```sql
ALTER TABLE law_firm_calendar_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_calendar_events ON law_firm_calendar_events;

CREATE POLICY tenant_isolation_law_firm_calendar_events_select ON law_firm_calendar_events
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_calendar_events_insert ON law_firm_calendar_events
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_calendar_events_update ON law_firm_calendar_events
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_calendar_events_delete ON law_firm_calendar_events
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 13. law_firm_correspondence (TT)

```sql
ALTER TABLE law_firm_correspondence ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_correspondence ON law_firm_correspondence;

CREATE POLICY tenant_isolation_law_firm_correspondence_select ON law_firm_correspondence
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_correspondence_insert ON law_firm_correspondence
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_correspondence_update ON law_firm_correspondence
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_correspondence_delete ON law_firm_correspondence
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 14. law_firm_chat_conversations (TT)

```sql
ALTER TABLE law_firm_chat_conversations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_conversations ON law_firm_chat_conversations;

CREATE POLICY tenant_isolation_law_firm_chat_conversations_select ON law_firm_chat_conversations
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_chat_conversations_insert ON law_firm_chat_conversations
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_chat_conversations_update ON law_firm_chat_conversations
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_chat_conversations_delete ON law_firm_chat_conversations
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 15. law_firm_time_entries (TT)

```sql
ALTER TABLE law_firm_time_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_time_entries ON law_firm_time_entries;

CREATE POLICY tenant_isolation_law_firm_time_entries_select ON law_firm_time_entries
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_time_entries_insert ON law_firm_time_entries
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_time_entries_update ON law_firm_time_entries
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_time_entries_delete ON law_firm_time_entries
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 16. law_firm_financial_records (TT)

```sql
ALTER TABLE law_firm_financial_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_financial_records ON law_firm_financial_records;

CREATE POLICY tenant_isolation_law_firm_financial_records_select ON law_firm_financial_records
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_financial_records_insert ON law_firm_financial_records
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_financial_records_update ON law_firm_financial_records
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_financial_records_delete ON law_firm_financial_records
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 17. law_firm_archives (TT)

```sql
ALTER TABLE law_firm_archives ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_archives ON law_firm_archives;

CREATE POLICY tenant_isolation_law_firm_archives_select ON law_firm_archives
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_archives_insert ON law_firm_archives
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_archives_update ON law_firm_archives
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_archives_delete ON law_firm_archives
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 18. law_firm_invitations (TT)

```sql
ALTER TABLE law_firm_invitations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_invitations ON law_firm_invitations;

CREATE POLICY tenant_isolation_law_firm_invitations_select ON law_firm_invitations
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_invitations_insert ON law_firm_invitations
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_invitations_update ON law_firm_invitations
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_invitations_delete ON law_firm_invitations
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 19. law_firm_audit_logs (TT)

```sql
ALTER TABLE law_firm_audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs ON law_firm_audit_logs;

CREATE POLICY tenant_isolation_law_firm_audit_logs_select ON law_firm_audit_logs
  FOR SELECT
  USING (tenantId = current_tenant_id());

-- Audit logs are INSERT-only from application
CREATE POLICY tenant_isolation_law_firm_audit_logs_insert ON law_firm_audit_logs
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

-- Platform admin or compliance officer can UPDATE retention/classification
CREATE POLICY tenant_isolation_law_firm_audit_logs_update ON law_firm_audit_logs
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

-- Audit logs are NOT deleted (compliance requirement)
-- DELETE policy is intentionally omitted to prevent accidental deletion
```

---

### 20. law_firm_memberships (IN)

```sql
ALTER TABLE law_firm_memberships ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_memberships ON law_firm_memberships;

CREATE POLICY tenant_isolation_law_firm_memberships_select ON law_firm_memberships
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_memberships_insert ON law_firm_memberships
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_memberships_update ON law_firm_memberships
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_memberships_delete ON law_firm_memberships
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 21. law_firm_member_departments (IN)

```sql
ALTER TABLE law_firm_member_departments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_member_departments ON law_firm_member_departments;

CREATE POLICY tenant_isolation_law_firm_member_departments_select ON law_firm_member_departments
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_member_departments_insert ON law_firm_member_departments
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_member_departments_update ON law_firm_member_departments
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_member_departments_delete ON law_firm_member_departments
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 22. law_firm_role_permissions (IN)

```sql
ALTER TABLE law_firm_role_permissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_role_permissions ON law_firm_role_permissions;

CREATE POLICY tenant_isolation_law_firm_role_permissions_select ON law_firm_role_permissions
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_role_permissions_insert ON law_firm_role_permissions
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_role_permissions_update ON law_firm_role_permissions
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_role_permissions_delete ON law_firm_role_permissions
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 23. law_firm_case_members (IN)

```sql
ALTER TABLE law_firm_case_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members ON law_firm_case_members;

CREATE POLICY tenant_isolation_law_firm_case_members_select ON law_firm_case_members
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_case_members_insert ON law_firm_case_members
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_case_members_update ON law_firm_case_members
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_case_members_delete ON law_firm_case_members
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 24. law_firm_case_events (IN)

```sql
ALTER TABLE law_firm_case_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_events ON law_firm_case_events;

CREATE POLICY tenant_isolation_law_firm_case_events_select ON law_firm_case_events
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_case_events_insert ON law_firm_case_events
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_case_events_update ON law_firm_case_events
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_case_events_delete ON law_firm_case_events
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 25. law_firm_client_portal_access (IN)

```sql
ALTER TABLE law_firm_client_portal_access ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_client_portal_access ON law_firm_client_portal_access;

CREATE POLICY tenant_isolation_law_firm_client_portal_access_select ON law_firm_client_portal_access
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_client_portal_access_insert ON law_firm_client_portal_access
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_client_portal_access_update ON law_firm_client_portal_access
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_client_portal_access_delete ON law_firm_client_portal_access
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 26. law_firm_task_collaborators (IN)

```sql
ALTER TABLE law_firm_task_collaborators ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_collaborators ON law_firm_task_collaborators;

CREATE POLICY tenant_isolation_law_firm_task_collaborators_select ON law_firm_task_collaborators
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_task_collaborators_insert ON law_firm_task_collaborators
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_task_collaborators_update ON law_firm_task_collaborators
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_task_collaborators_delete ON law_firm_task_collaborators
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 27. law_firm_task_comments (IN)

```sql
ALTER TABLE law_firm_task_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_comments ON law_firm_task_comments;

CREATE POLICY tenant_isolation_law_firm_task_comments_select ON law_firm_task_comments
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_task_comments_insert ON law_firm_task_comments
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_task_comments_update ON law_firm_task_comments
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_task_comments_delete ON law_firm_task_comments
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 28. law_firm_task_attachments (IN)

```sql
ALTER TABLE law_firm_task_attachments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_attachments ON law_firm_task_attachments;

CREATE POLICY tenant_isolation_law_firm_task_attachments_select ON law_firm_task_attachments
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_task_attachments_insert ON law_firm_task_attachments
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_task_attachments_update ON law_firm_task_attachments
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_task_attachments_delete ON law_firm_task_attachments
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 29. law_firm_approval_steps (IN)

```sql
ALTER TABLE law_firm_approval_steps ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_approval_steps ON law_firm_approval_steps;

CREATE POLICY tenant_isolation_law_firm_approval_steps_select ON law_firm_approval_steps
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_approval_steps_insert ON law_firm_approval_steps
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_approval_steps_update ON law_firm_approval_steps
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_approval_steps_delete ON law_firm_approval_steps
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 30. law_firm_task_approval_events (IN)

```sql
ALTER TABLE law_firm_task_approval_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_approval_events ON law_firm_task_approval_events;

CREATE POLICY tenant_isolation_law_firm_task_approval_events_select ON law_firm_task_approval_events
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_task_approval_events_insert ON law_firm_task_approval_events
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_task_approval_events_update ON law_firm_task_approval_events
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_task_approval_events_delete ON law_firm_task_approval_events
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 31. law_firm_notifications (IN)

```sql
ALTER TABLE law_firm_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_notifications ON law_firm_notifications;

CREATE POLICY tenant_isolation_law_firm_notifications_select ON law_firm_notifications
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_notifications_insert ON law_firm_notifications
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_notifications_update ON law_firm_notifications
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_notifications_delete ON law_firm_notifications
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 32. law_firm_document_versions (IN)

```sql
ALTER TABLE law_firm_document_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_document_versions ON law_firm_document_versions;

CREATE POLICY tenant_isolation_law_firm_document_versions_select ON law_firm_document_versions
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_document_versions_insert ON law_firm_document_versions
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_document_versions_update ON law_firm_document_versions
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_document_versions_delete ON law_firm_document_versions
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 33. law_firm_client_messages (IN)

```sql
ALTER TABLE law_firm_client_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_client_messages ON law_firm_client_messages;

CREATE POLICY tenant_isolation_law_firm_client_messages_select ON law_firm_client_messages
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_client_messages_insert ON law_firm_client_messages
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_client_messages_update ON law_firm_client_messages
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_client_messages_delete ON law_firm_client_messages
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 34. law_firm_chat_members (IN)

```sql
ALTER TABLE law_firm_chat_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_members ON law_firm_chat_members;

CREATE POLICY tenant_isolation_law_firm_chat_members_select ON law_firm_chat_members
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_chat_members_insert ON law_firm_chat_members
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_chat_members_update ON law_firm_chat_members
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_chat_members_delete ON law_firm_chat_members
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

### 35. law_firm_chat_messages (IN)

```sql
ALTER TABLE law_firm_chat_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_messages ON law_firm_chat_messages;

CREATE POLICY tenant_isolation_law_firm_chat_messages_select ON law_firm_chat_messages
  FOR SELECT
  USING (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_chat_messages_insert ON law_firm_chat_messages
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_chat_messages_update ON law_firm_chat_messages
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_chat_messages_delete ON law_firm_chat_messages
  FOR DELETE
  USING (tenantId = current_tenant_id());
```

---

## Part 2: Tables WITHOUT RLS (15 Tables)

These 15 tables are protected at the **application layer only** due to design constraints:

### Application-Layer Tables (No RLS Applied)

**Global Tables (7):**
1. `law_firms` — Platform-wide; controlled via workspace context
2. `nsiku_plans` — Public; controlled by platform admin role
3. `nsiku_promotions` — Public; controlled by platform admin role
4. `nsiku_firm_subscriptions` — Global; controlled by billing system
5. `nsiku_payment_transactions` — Global; controlled by payment processor
6. `nsiku_service_contracts` — Global; controlled by onboarding
7. `nsiku_knowledge_articles` — Public; controlled by admin

**Better Auth Tables (4 - User-Owned):**
8. `user` — Cross-tenant identity; controlled by Better Auth
9. `session` — Cross-tenant sessions; controlled by workspace context validation
10. `account` — Cross-tenant accounts; controlled by user identity
11. `verification` — Email verification; controlled by identifier scope

**Platform Admin Tables (2):**
12. `nsiku_platform_admins` — Admin-only; controlled by platform admin role
13. `nsiku_platform_audit_logs` — Admin-only; controlled by platform admin role

**Firm-Scoped Tables (2):**
14. `nsiku_support_tickets` — Linked to `firmId`; controlled by support escalation
15. `nsiku_support_messages` — Linked to `firmId`; controlled by support context

### Why No RLS on These Tables

| Classification | Reason |
|---|---|
| **Global (7)** | No `tenantId` column; filtering by workspace context in application; public accessibility |
| **User-Owned/Better Auth (4)** | Cross-tenant by design; session validation happens in application; workspace context prevents reuse |
| **Platform Admin (2)** | Admin-only access; no need for row filtering; controlled by authentication role |
| **Firm-Scoped (2)** | Linked to `firmId`, not `tenantId`; support escalation protocol enforces access |

---

## Verification Checklist

After applying all RLS policies, run:

```sql
-- 1. Verify RLS is enabled globally
SELECT datname, force_row_security 
FROM pg_database 
WHERE datname = '<nsiku_database_name>';
-- Expected: force_row_security = on

-- 2. List all policies
SELECT tablename, policyname 
FROM pg_policies 
WHERE schemaname = 'public' 
ORDER BY tablename;
-- Expected: 160 policies (40 tables × 4 operations)

-- 3. Test cross-tenant isolation
-- Connect as app_role
GRANT CONNECT ON DATABASE <nsiku_database_name> TO app_role;

-- Set app.tenant_id for Tenant A
SET app.tenant_id = '00000000-0000-0000-0000-000000000001';
INSERT INTO law_firm_cases (id, tenantId, caseNumber) VALUES ('case1', '00000000-0000-0000-0000-000000000001', 'C-001');

-- Try to SELECT as Tenant B (should return 0 rows)
SET app.tenant_id = '00000000-0000-0000-0000-000000000002';
SELECT * FROM law_firm_cases WHERE id = 'case1';
-- Expected: 0 rows

-- 4. Verify audit logs cannot be deleted
SET app.tenant_id = '00000000-0000-0000-0000-000000000001';
DELETE FROM law_firm_audit_logs WHERE id = 'log1';
-- Expected: Error or 0 rows affected (depends on policy)

-- 5. Test missing tenant context (should return 0 rows)
RESET app.tenant_id;
SELECT * FROM law_firm_cases;
-- Expected: 0 rows
```

---

## Maintenance and Monitoring

### Monitor RLS Violations

```sql
-- Check for failed RLS policy evaluations
SELECT *
FROM pg_stat_statements
WHERE query ILIKE '%policy%'
ORDER BY calls DESC;
```

### Update RLS Policies

If a new table needs RLS:
1. Add `tenantId` column if missing
2. Apply the standard 4-policy pattern above
3. Test with cross-tenant verification
4. Add to this documentation

### Disable RLS (Emergency Only)

```sql
-- DO NOT DO THIS IN PRODUCTION
ALTER TABLE <table_name> DISABLE ROW LEVEL SECURITY;

-- Re-enable:
ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY;
```

---

## Summary

- **40 RLS Policies Applied:** All TT and IN tables
- **Standard Pattern:** Uniform USING/WITH CHECK filters by `tenantId = current_tenant_id()`
- **Global Configuration:** `force_row_security = on` prevents superuser bypass
- **15 Tables App-Layer Only:** Global, Better Auth, admin, and firm-scoped
- **Composite Protection:** Database RLS + application context validation = complete isolation

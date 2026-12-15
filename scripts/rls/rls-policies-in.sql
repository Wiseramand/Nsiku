-- =============================================================================
-- RLS Policies — Inherited (IN) Tables
-- 16 tables × 4 policies = 64 policies
--
-- Idempotent: safe to run multiple times.
-- Requires: current_tenant_id() function and app_role DB role.
--
-- Pattern: each policy checks both the row's own tenant_id AND that the
-- parent FK resolves to a row that also belongs to the same tenant.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. law_firm_memberships
--    Special: parent is law_firms (global table, no tenant_id column).
--    Policy is tenant_id-only — no parent subquery.
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_memberships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_memberships_select ON law_firm_memberships;
DROP POLICY IF EXISTS tenant_isolation_law_firm_memberships_insert ON law_firm_memberships;
DROP POLICY IF EXISTS tenant_isolation_law_firm_memberships_update ON law_firm_memberships;
DROP POLICY IF EXISTS tenant_isolation_law_firm_memberships_delete ON law_firm_memberships;

CREATE POLICY tenant_isolation_law_firm_memberships_select ON law_firm_memberships
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_memberships_insert ON law_firm_memberships
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_memberships_update ON law_firm_memberships
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_memberships_delete ON law_firm_memberships
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_memberships TO app_role;

-- ---------------------------------------------------------------------------
-- 2. law_firm_member_departments
--    Parent: law_firm_departments via department_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_member_departments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_member_departments_select ON law_firm_member_departments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_member_departments_insert ON law_firm_member_departments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_member_departments_update ON law_firm_member_departments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_member_departments_delete ON law_firm_member_departments;

CREATE POLICY tenant_isolation_law_firm_member_departments_select ON law_firm_member_departments
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "department_id" IN (
      SELECT id FROM law_firm_departments WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_member_departments_insert ON law_firm_member_departments
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "department_id" IN (
      SELECT id FROM law_firm_departments WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_member_departments_update ON law_firm_member_departments
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "department_id" IN (
      SELECT id FROM law_firm_departments WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "department_id" IN (
      SELECT id FROM law_firm_departments WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_member_departments_delete ON law_firm_member_departments
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "department_id" IN (
      SELECT id FROM law_firm_departments WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_member_departments TO app_role;

-- ---------------------------------------------------------------------------
-- 3. law_firm_role_permissions
--    Parent: law_firm_roles via role_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_role_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_role_permissions_select ON law_firm_role_permissions;
DROP POLICY IF EXISTS tenant_isolation_law_firm_role_permissions_insert ON law_firm_role_permissions;
DROP POLICY IF EXISTS tenant_isolation_law_firm_role_permissions_update ON law_firm_role_permissions;
DROP POLICY IF EXISTS tenant_isolation_law_firm_role_permissions_delete ON law_firm_role_permissions;

CREATE POLICY tenant_isolation_law_firm_role_permissions_select ON law_firm_role_permissions
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "role_id" IN (
      SELECT id FROM law_firm_roles WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_role_permissions_insert ON law_firm_role_permissions
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "role_id" IN (
      SELECT id FROM law_firm_roles WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_role_permissions_update ON law_firm_role_permissions
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "role_id" IN (
      SELECT id FROM law_firm_roles WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "role_id" IN (
      SELECT id FROM law_firm_roles WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_role_permissions_delete ON law_firm_role_permissions
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "role_id" IN (
      SELECT id FROM law_firm_roles WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_role_permissions TO app_role;

-- ---------------------------------------------------------------------------
-- 4. law_firm_task_collaborators
--    Parent: law_firm_tasks via task_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_task_collaborators ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_task_collaborators_select ON law_firm_task_collaborators;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_collaborators_insert ON law_firm_task_collaborators;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_collaborators_update ON law_firm_task_collaborators;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_collaborators_delete ON law_firm_task_collaborators;

CREATE POLICY tenant_isolation_law_firm_task_collaborators_select ON law_firm_task_collaborators
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_task_collaborators_insert ON law_firm_task_collaborators
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_task_collaborators_update ON law_firm_task_collaborators
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_task_collaborators_delete ON law_firm_task_collaborators
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_task_collaborators TO app_role;

-- ---------------------------------------------------------------------------
-- 5. law_firm_task_comments
--    Parent: law_firm_tasks via task_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_task_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_task_comments_select ON law_firm_task_comments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_comments_insert ON law_firm_task_comments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_comments_update ON law_firm_task_comments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_comments_delete ON law_firm_task_comments;

CREATE POLICY tenant_isolation_law_firm_task_comments_select ON law_firm_task_comments
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_task_comments_insert ON law_firm_task_comments
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_task_comments_update ON law_firm_task_comments
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_task_comments_delete ON law_firm_task_comments
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_task_comments TO app_role;

-- ---------------------------------------------------------------------------
-- 6. law_firm_task_attachments
--    Parent: law_firm_tasks via task_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_task_attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_task_attachments_select ON law_firm_task_attachments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_attachments_insert ON law_firm_task_attachments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_attachments_update ON law_firm_task_attachments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_attachments_delete ON law_firm_task_attachments;

CREATE POLICY tenant_isolation_law_firm_task_attachments_select ON law_firm_task_attachments
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_task_attachments_insert ON law_firm_task_attachments
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_task_attachments_update ON law_firm_task_attachments
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_task_attachments_delete ON law_firm_task_attachments
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_task_attachments TO app_role;

-- ---------------------------------------------------------------------------
-- 7. law_firm_approval_steps
--    Parent: law_firm_approval_workflows via workflow_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_approval_steps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_approval_steps_select ON law_firm_approval_steps;
DROP POLICY IF EXISTS tenant_isolation_law_firm_approval_steps_insert ON law_firm_approval_steps;
DROP POLICY IF EXISTS tenant_isolation_law_firm_approval_steps_update ON law_firm_approval_steps;
DROP POLICY IF EXISTS tenant_isolation_law_firm_approval_steps_delete ON law_firm_approval_steps;

CREATE POLICY tenant_isolation_law_firm_approval_steps_select ON law_firm_approval_steps
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "workflow_id" IN (
      SELECT id FROM law_firm_approval_workflows WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_approval_steps_insert ON law_firm_approval_steps
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "workflow_id" IN (
      SELECT id FROM law_firm_approval_workflows WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_approval_steps_update ON law_firm_approval_steps
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "workflow_id" IN (
      SELECT id FROM law_firm_approval_workflows WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "workflow_id" IN (
      SELECT id FROM law_firm_approval_workflows WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_approval_steps_delete ON law_firm_approval_steps
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "workflow_id" IN (
      SELECT id FROM law_firm_approval_workflows WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_approval_steps TO app_role;

-- ---------------------------------------------------------------------------
-- 8. law_firm_task_approval_events
--    Parent: law_firm_tasks via task_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_task_approval_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_task_approval_events_select ON law_firm_task_approval_events;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_approval_events_insert ON law_firm_task_approval_events;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_approval_events_update ON law_firm_task_approval_events;
DROP POLICY IF EXISTS tenant_isolation_law_firm_task_approval_events_delete ON law_firm_task_approval_events;

CREATE POLICY tenant_isolation_law_firm_task_approval_events_select ON law_firm_task_approval_events
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_task_approval_events_insert ON law_firm_task_approval_events
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_task_approval_events_update ON law_firm_task_approval_events
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_task_approval_events_delete ON law_firm_task_approval_events
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "task_id" IN (
      SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_task_approval_events TO app_role;

-- ---------------------------------------------------------------------------
-- 9. law_firm_notifications
--    Parent: law_firm_tasks via task_id  — task_id is NULLABLE
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_notifications_select ON law_firm_notifications;
DROP POLICY IF EXISTS tenant_isolation_law_firm_notifications_insert ON law_firm_notifications;
DROP POLICY IF EXISTS tenant_isolation_law_firm_notifications_update ON law_firm_notifications;
DROP POLICY IF EXISTS tenant_isolation_law_firm_notifications_delete ON law_firm_notifications;

CREATE POLICY tenant_isolation_law_firm_notifications_select ON law_firm_notifications
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND (
      "task_id" IS NULL
      OR "task_id" IN (
        SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
      )
    )
  );

CREATE POLICY tenant_isolation_law_firm_notifications_insert ON law_firm_notifications
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND (
      "task_id" IS NULL
      OR "task_id" IN (
        SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
      )
    )
  );

CREATE POLICY tenant_isolation_law_firm_notifications_update ON law_firm_notifications
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND (
      "task_id" IS NULL
      OR "task_id" IN (
        SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
      )
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND (
      "task_id" IS NULL
      OR "task_id" IN (
        SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
      )
    )
  );

CREATE POLICY tenant_isolation_law_firm_notifications_delete ON law_firm_notifications
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND (
      "task_id" IS NULL
      OR "task_id" IN (
        SELECT id FROM law_firm_tasks WHERE "tenant_id" = current_tenant_id()
      )
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_notifications TO app_role;

-- ---------------------------------------------------------------------------
-- 10. law_firm_case_members
--    Parent: law_firm_cases via case_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_case_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members_select ON law_firm_case_members;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members_insert ON law_firm_case_members;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members_update ON law_firm_case_members;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members_delete ON law_firm_case_members;

CREATE POLICY tenant_isolation_law_firm_case_members_select ON law_firm_case_members
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "case_id" IN (
      SELECT id FROM law_firm_cases WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_case_members_insert ON law_firm_case_members
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "case_id" IN (
      SELECT id FROM law_firm_cases WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_case_members_update ON law_firm_case_members
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "case_id" IN (
      SELECT id FROM law_firm_cases WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "case_id" IN (
      SELECT id FROM law_firm_cases WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_case_members_delete ON law_firm_case_members
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "case_id" IN (
      SELECT id FROM law_firm_cases WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_case_members TO app_role;

-- ---------------------------------------------------------------------------
-- 11. law_firm_case_events
--    Parent: law_firm_cases via case_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_case_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_case_events_select ON law_firm_case_events;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_events_insert ON law_firm_case_events;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_events_update ON law_firm_case_events;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_events_delete ON law_firm_case_events;

CREATE POLICY tenant_isolation_law_firm_case_events_select ON law_firm_case_events
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "case_id" IN (
      SELECT id FROM law_firm_cases WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_case_events_insert ON law_firm_case_events
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "case_id" IN (
      SELECT id FROM law_firm_cases WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_case_events_update ON law_firm_case_events
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "case_id" IN (
      SELECT id FROM law_firm_cases WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "case_id" IN (
      SELECT id FROM law_firm_cases WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_case_events_delete ON law_firm_case_events
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "case_id" IN (
      SELECT id FROM law_firm_cases WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_case_events TO app_role;

-- ---------------------------------------------------------------------------
-- 12. law_firm_document_versions
--    Parent: law_firm_documents via document_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_document_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_document_versions_select ON law_firm_document_versions;
DROP POLICY IF EXISTS tenant_isolation_law_firm_document_versions_insert ON law_firm_document_versions;
DROP POLICY IF EXISTS tenant_isolation_law_firm_document_versions_update ON law_firm_document_versions;
DROP POLICY IF EXISTS tenant_isolation_law_firm_document_versions_delete ON law_firm_document_versions;

CREATE POLICY tenant_isolation_law_firm_document_versions_select ON law_firm_document_versions
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "document_id" IN (
      SELECT id FROM law_firm_documents WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_document_versions_insert ON law_firm_document_versions
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "document_id" IN (
      SELECT id FROM law_firm_documents WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_document_versions_update ON law_firm_document_versions
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "document_id" IN (
      SELECT id FROM law_firm_documents WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "document_id" IN (
      SELECT id FROM law_firm_documents WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_document_versions_delete ON law_firm_document_versions
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "document_id" IN (
      SELECT id FROM law_firm_documents WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_document_versions TO app_role;

-- ---------------------------------------------------------------------------
-- 13. law_firm_client_portal_access
--    Parent: law_firm_clients via client_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_client_portal_access ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_client_portal_access_select ON law_firm_client_portal_access;
DROP POLICY IF EXISTS tenant_isolation_law_firm_client_portal_access_insert ON law_firm_client_portal_access;
DROP POLICY IF EXISTS tenant_isolation_law_firm_client_portal_access_update ON law_firm_client_portal_access;
DROP POLICY IF EXISTS tenant_isolation_law_firm_client_portal_access_delete ON law_firm_client_portal_access;

CREATE POLICY tenant_isolation_law_firm_client_portal_access_select ON law_firm_client_portal_access
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "client_id" IN (
      SELECT id FROM law_firm_clients WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_client_portal_access_insert ON law_firm_client_portal_access
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "client_id" IN (
      SELECT id FROM law_firm_clients WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_client_portal_access_update ON law_firm_client_portal_access
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "client_id" IN (
      SELECT id FROM law_firm_clients WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "client_id" IN (
      SELECT id FROM law_firm_clients WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_client_portal_access_delete ON law_firm_client_portal_access
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "client_id" IN (
      SELECT id FROM law_firm_clients WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_client_portal_access TO app_role;

-- ---------------------------------------------------------------------------
-- 14. law_firm_client_messages
--    Parent: law_firm_clients via client_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_client_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_client_messages_select ON law_firm_client_messages;
DROP POLICY IF EXISTS tenant_isolation_law_firm_client_messages_insert ON law_firm_client_messages;
DROP POLICY IF EXISTS tenant_isolation_law_firm_client_messages_update ON law_firm_client_messages;
DROP POLICY IF EXISTS tenant_isolation_law_firm_client_messages_delete ON law_firm_client_messages;

CREATE POLICY tenant_isolation_law_firm_client_messages_select ON law_firm_client_messages
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "client_id" IN (
      SELECT id FROM law_firm_clients WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_client_messages_insert ON law_firm_client_messages
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "client_id" IN (
      SELECT id FROM law_firm_clients WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_client_messages_update ON law_firm_client_messages
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "client_id" IN (
      SELECT id FROM law_firm_clients WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "client_id" IN (
      SELECT id FROM law_firm_clients WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_client_messages_delete ON law_firm_client_messages
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "client_id" IN (
      SELECT id FROM law_firm_clients WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_client_messages TO app_role;

-- ---------------------------------------------------------------------------
-- 15. law_firm_chat_members
--    Parent: law_firm_chat_conversations via conversation_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_chat_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_members_select ON law_firm_chat_members;
DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_members_insert ON law_firm_chat_members;
DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_members_update ON law_firm_chat_members;
DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_members_delete ON law_firm_chat_members;

CREATE POLICY tenant_isolation_law_firm_chat_members_select ON law_firm_chat_members
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "conversation_id" IN (
      SELECT id FROM law_firm_chat_conversations WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_chat_members_insert ON law_firm_chat_members
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "conversation_id" IN (
      SELECT id FROM law_firm_chat_conversations WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_chat_members_update ON law_firm_chat_members
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "conversation_id" IN (
      SELECT id FROM law_firm_chat_conversations WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "conversation_id" IN (
      SELECT id FROM law_firm_chat_conversations WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_chat_members_delete ON law_firm_chat_members
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "conversation_id" IN (
      SELECT id FROM law_firm_chat_conversations WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_chat_members TO app_role;

-- ---------------------------------------------------------------------------
-- 16. law_firm_chat_messages
--    Parent: law_firm_chat_conversations via conversation_id
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_messages_select ON law_firm_chat_messages;
DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_messages_insert ON law_firm_chat_messages;
DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_messages_update ON law_firm_chat_messages;
DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_messages_delete ON law_firm_chat_messages;

CREATE POLICY tenant_isolation_law_firm_chat_messages_select ON law_firm_chat_messages
  FOR SELECT USING (
    "tenant_id" = current_tenant_id()
    AND "conversation_id" IN (
      SELECT id FROM law_firm_chat_conversations WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_chat_messages_insert ON law_firm_chat_messages
  FOR INSERT WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "conversation_id" IN (
      SELECT id FROM law_firm_chat_conversations WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_chat_messages_update ON law_firm_chat_messages
  FOR UPDATE
  USING (
    "tenant_id" = current_tenant_id()
    AND "conversation_id" IN (
      SELECT id FROM law_firm_chat_conversations WHERE "tenant_id" = current_tenant_id()
    )
  )
  WITH CHECK (
    "tenant_id" = current_tenant_id()
    AND "conversation_id" IN (
      SELECT id FROM law_firm_chat_conversations WHERE "tenant_id" = current_tenant_id()
    )
  );

CREATE POLICY tenant_isolation_law_firm_chat_messages_delete ON law_firm_chat_messages
  FOR DELETE USING (
    "tenant_id" = current_tenant_id()
    AND "conversation_id" IN (
      SELECT id FROM law_firm_chat_conversations WHERE "tenant_id" = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_chat_messages TO app_role;

-- =============================================================================
-- END OF FILE
-- Tables covered (16 IN):
--   1.  law_firm_memberships           (tenant_id only — parent law_firms is global)
--   2.  law_firm_member_departments    (parent: law_firm_departments  via department_id)
--   3.  law_firm_role_permissions      (parent: law_firm_roles         via role_id)
--   4.  law_firm_task_collaborators    (parent: law_firm_tasks          via task_id)
--   5.  law_firm_task_comments         (parent: law_firm_tasks          via task_id)
--   6.  law_firm_task_attachments      (parent: law_firm_tasks          via task_id)
--   7.  law_firm_approval_steps        (parent: law_firm_approval_workflows via workflow_id)
--   8.  law_firm_task_approval_events  (parent: law_firm_tasks          via task_id)
--   9.  law_firm_notifications         (parent: law_firm_tasks          via task_id NULL-able)
--   10. law_firm_case_members          (parent: law_firm_cases           via case_id)
--   11. law_firm_case_events           (parent: law_firm_cases           via case_id)
--   12. law_firm_document_versions     (parent: law_firm_documents       via document_id)
--   13. law_firm_client_portal_access  (parent: law_firm_clients         via client_id)
--   14. law_firm_client_messages       (parent: law_firm_clients         via client_id)
--   15. law_firm_chat_members          (parent: law_firm_chat_conversations via conversation_id)
--   16. law_firm_chat_messages         (parent: law_firm_chat_conversations via conversation_id)
-- =============================================================================

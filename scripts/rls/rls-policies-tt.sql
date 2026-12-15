-- =============================================================================
-- RLS Policies — Tenant-Top (TT) Tables
-- 18 tables × 4 policies = 72 policies
-- (law_firm_audit_logs is handled separately in Task 11)
--
-- Idempotent: safe to run multiple times.
-- Requires: current_tenant_id() function and app_role DB role.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. law_firm_departments
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_departments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_departments_select ON law_firm_departments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_departments_insert ON law_firm_departments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_departments_update ON law_firm_departments;
DROP POLICY IF EXISTS tenant_isolation_law_firm_departments_delete ON law_firm_departments;

CREATE POLICY tenant_isolation_law_firm_departments_select ON law_firm_departments
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_departments_insert ON law_firm_departments
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_departments_update ON law_firm_departments
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_departments_delete ON law_firm_departments
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_departments TO app_role;

-- ---------------------------------------------------------------------------
-- 2. law_firm_job_positions
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_job_positions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_job_positions_select ON law_firm_job_positions;
DROP POLICY IF EXISTS tenant_isolation_law_firm_job_positions_insert ON law_firm_job_positions;
DROP POLICY IF EXISTS tenant_isolation_law_firm_job_positions_update ON law_firm_job_positions;
DROP POLICY IF EXISTS tenant_isolation_law_firm_job_positions_delete ON law_firm_job_positions;

CREATE POLICY tenant_isolation_law_firm_job_positions_select ON law_firm_job_positions
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_job_positions_insert ON law_firm_job_positions
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_job_positions_update ON law_firm_job_positions
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_job_positions_delete ON law_firm_job_positions
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_job_positions TO app_role;

-- ---------------------------------------------------------------------------
-- 3. law_firm_roles
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_roles_select ON law_firm_roles;
DROP POLICY IF EXISTS tenant_isolation_law_firm_roles_insert ON law_firm_roles;
DROP POLICY IF EXISTS tenant_isolation_law_firm_roles_update ON law_firm_roles;
DROP POLICY IF EXISTS tenant_isolation_law_firm_roles_delete ON law_firm_roles;

CREATE POLICY tenant_isolation_law_firm_roles_select ON law_firm_roles
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_roles_insert ON law_firm_roles
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_roles_update ON law_firm_roles
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_roles_delete ON law_firm_roles
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_roles TO app_role;

-- ---------------------------------------------------------------------------
-- 4. law_firm_member_profiles
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_member_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_member_profiles_select ON law_firm_member_profiles;
DROP POLICY IF EXISTS tenant_isolation_law_firm_member_profiles_insert ON law_firm_member_profiles;
DROP POLICY IF EXISTS tenant_isolation_law_firm_member_profiles_update ON law_firm_member_profiles;
DROP POLICY IF EXISTS tenant_isolation_law_firm_member_profiles_delete ON law_firm_member_profiles;

CREATE POLICY tenant_isolation_law_firm_member_profiles_select ON law_firm_member_profiles
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_member_profiles_insert ON law_firm_member_profiles
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_member_profiles_update ON law_firm_member_profiles
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_member_profiles_delete ON law_firm_member_profiles
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_member_profiles TO app_role;

-- ---------------------------------------------------------------------------
-- 5. law_firm_clients
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_clients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_clients_select ON law_firm_clients;
DROP POLICY IF EXISTS tenant_isolation_law_firm_clients_insert ON law_firm_clients;
DROP POLICY IF EXISTS tenant_isolation_law_firm_clients_update ON law_firm_clients;
DROP POLICY IF EXISTS tenant_isolation_law_firm_clients_delete ON law_firm_clients;

CREATE POLICY tenant_isolation_law_firm_clients_select ON law_firm_clients
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_clients_insert ON law_firm_clients
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_clients_update ON law_firm_clients
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_clients_delete ON law_firm_clients
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_clients TO app_role;

-- ---------------------------------------------------------------------------
-- 6. law_firm_cases
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_cases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_cases_select ON law_firm_cases;
DROP POLICY IF EXISTS tenant_isolation_law_firm_cases_insert ON law_firm_cases;
DROP POLICY IF EXISTS tenant_isolation_law_firm_cases_update ON law_firm_cases;
DROP POLICY IF EXISTS tenant_isolation_law_firm_cases_delete ON law_firm_cases;

CREATE POLICY tenant_isolation_law_firm_cases_select ON law_firm_cases
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_cases_insert ON law_firm_cases
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_cases_update ON law_firm_cases
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_cases_delete ON law_firm_cases
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_cases TO app_role;

-- ---------------------------------------------------------------------------
-- 7. law_firm_tasks
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_tasks_select ON law_firm_tasks;
DROP POLICY IF EXISTS tenant_isolation_law_firm_tasks_insert ON law_firm_tasks;
DROP POLICY IF EXISTS tenant_isolation_law_firm_tasks_update ON law_firm_tasks;
DROP POLICY IF EXISTS tenant_isolation_law_firm_tasks_delete ON law_firm_tasks;

CREATE POLICY tenant_isolation_law_firm_tasks_select ON law_firm_tasks
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_tasks_insert ON law_firm_tasks
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_tasks_update ON law_firm_tasks
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_tasks_delete ON law_firm_tasks
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_tasks TO app_role;

-- ---------------------------------------------------------------------------
-- 8. law_firm_approval_workflows
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_approval_workflows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_approval_workflows_select ON law_firm_approval_workflows;
DROP POLICY IF EXISTS tenant_isolation_law_firm_approval_workflows_insert ON law_firm_approval_workflows;
DROP POLICY IF EXISTS tenant_isolation_law_firm_approval_workflows_update ON law_firm_approval_workflows;
DROP POLICY IF EXISTS tenant_isolation_law_firm_approval_workflows_delete ON law_firm_approval_workflows;

CREATE POLICY tenant_isolation_law_firm_approval_workflows_select ON law_firm_approval_workflows
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_approval_workflows_insert ON law_firm_approval_workflows
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_approval_workflows_update ON law_firm_approval_workflows
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_approval_workflows_delete ON law_firm_approval_workflows
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_approval_workflows TO app_role;

-- ---------------------------------------------------------------------------
-- 9. law_firm_documents
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_documents_select ON law_firm_documents;
DROP POLICY IF EXISTS tenant_isolation_law_firm_documents_insert ON law_firm_documents;
DROP POLICY IF EXISTS tenant_isolation_law_firm_documents_update ON law_firm_documents;
DROP POLICY IF EXISTS tenant_isolation_law_firm_documents_delete ON law_firm_documents;

CREATE POLICY tenant_isolation_law_firm_documents_select ON law_firm_documents
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_documents_insert ON law_firm_documents
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_documents_update ON law_firm_documents
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_documents_delete ON law_firm_documents
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_documents TO app_role;

-- ---------------------------------------------------------------------------
-- 10. law_firm_document_templates
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_document_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_document_templates_select ON law_firm_document_templates;
DROP POLICY IF EXISTS tenant_isolation_law_firm_document_templates_insert ON law_firm_document_templates;
DROP POLICY IF EXISTS tenant_isolation_law_firm_document_templates_update ON law_firm_document_templates;
DROP POLICY IF EXISTS tenant_isolation_law_firm_document_templates_delete ON law_firm_document_templates;

CREATE POLICY tenant_isolation_law_firm_document_templates_select ON law_firm_document_templates
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_document_templates_insert ON law_firm_document_templates
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_document_templates_update ON law_firm_document_templates
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_document_templates_delete ON law_firm_document_templates
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_document_templates TO app_role;

-- ---------------------------------------------------------------------------
-- 11. law_firm_legislation_items
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_legislation_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_legislation_items_select ON law_firm_legislation_items;
DROP POLICY IF EXISTS tenant_isolation_law_firm_legislation_items_insert ON law_firm_legislation_items;
DROP POLICY IF EXISTS tenant_isolation_law_firm_legislation_items_update ON law_firm_legislation_items;
DROP POLICY IF EXISTS tenant_isolation_law_firm_legislation_items_delete ON law_firm_legislation_items;

CREATE POLICY tenant_isolation_law_firm_legislation_items_select ON law_firm_legislation_items
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_legislation_items_insert ON law_firm_legislation_items
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_legislation_items_update ON law_firm_legislation_items
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_legislation_items_delete ON law_firm_legislation_items
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_legislation_items TO app_role;

-- ---------------------------------------------------------------------------
-- 12. law_firm_calendar_events
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_calendar_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_calendar_events_select ON law_firm_calendar_events;
DROP POLICY IF EXISTS tenant_isolation_law_firm_calendar_events_insert ON law_firm_calendar_events;
DROP POLICY IF EXISTS tenant_isolation_law_firm_calendar_events_update ON law_firm_calendar_events;
DROP POLICY IF EXISTS tenant_isolation_law_firm_calendar_events_delete ON law_firm_calendar_events;

CREATE POLICY tenant_isolation_law_firm_calendar_events_select ON law_firm_calendar_events
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_calendar_events_insert ON law_firm_calendar_events
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_calendar_events_update ON law_firm_calendar_events
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_calendar_events_delete ON law_firm_calendar_events
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_calendar_events TO app_role;

-- ---------------------------------------------------------------------------
-- 13. law_firm_correspondence
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_correspondence ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_correspondence_select ON law_firm_correspondence;
DROP POLICY IF EXISTS tenant_isolation_law_firm_correspondence_insert ON law_firm_correspondence;
DROP POLICY IF EXISTS tenant_isolation_law_firm_correspondence_update ON law_firm_correspondence;
DROP POLICY IF EXISTS tenant_isolation_law_firm_correspondence_delete ON law_firm_correspondence;

CREATE POLICY tenant_isolation_law_firm_correspondence_select ON law_firm_correspondence
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_correspondence_insert ON law_firm_correspondence
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_correspondence_update ON law_firm_correspondence
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_correspondence_delete ON law_firm_correspondence
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_correspondence TO app_role;

-- ---------------------------------------------------------------------------
-- 14. law_firm_archives
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_archives ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_archives_select ON law_firm_archives;
DROP POLICY IF EXISTS tenant_isolation_law_firm_archives_insert ON law_firm_archives;
DROP POLICY IF EXISTS tenant_isolation_law_firm_archives_update ON law_firm_archives;
DROP POLICY IF EXISTS tenant_isolation_law_firm_archives_delete ON law_firm_archives;

CREATE POLICY tenant_isolation_law_firm_archives_select ON law_firm_archives
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_archives_insert ON law_firm_archives
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_archives_update ON law_firm_archives
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_archives_delete ON law_firm_archives
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_archives TO app_role;

-- ---------------------------------------------------------------------------
-- 15. law_firm_financial_records
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_financial_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_financial_records_select ON law_firm_financial_records;
DROP POLICY IF EXISTS tenant_isolation_law_firm_financial_records_insert ON law_firm_financial_records;
DROP POLICY IF EXISTS tenant_isolation_law_firm_financial_records_update ON law_firm_financial_records;
DROP POLICY IF EXISTS tenant_isolation_law_firm_financial_records_delete ON law_firm_financial_records;

CREATE POLICY tenant_isolation_law_firm_financial_records_select ON law_firm_financial_records
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_financial_records_insert ON law_firm_financial_records
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_financial_records_update ON law_firm_financial_records
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_financial_records_delete ON law_firm_financial_records
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_financial_records TO app_role;

-- ---------------------------------------------------------------------------
-- 16. law_firm_time_entries
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_time_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_time_entries_select ON law_firm_time_entries;
DROP POLICY IF EXISTS tenant_isolation_law_firm_time_entries_insert ON law_firm_time_entries;
DROP POLICY IF EXISTS tenant_isolation_law_firm_time_entries_update ON law_firm_time_entries;
DROP POLICY IF EXISTS tenant_isolation_law_firm_time_entries_delete ON law_firm_time_entries;

CREATE POLICY tenant_isolation_law_firm_time_entries_select ON law_firm_time_entries
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_time_entries_insert ON law_firm_time_entries
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_time_entries_update ON law_firm_time_entries
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_time_entries_delete ON law_firm_time_entries
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_time_entries TO app_role;

-- ---------------------------------------------------------------------------
-- 17. law_firm_chat_conversations
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_chat_conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_conversations_select ON law_firm_chat_conversations;
DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_conversations_insert ON law_firm_chat_conversations;
DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_conversations_update ON law_firm_chat_conversations;
DROP POLICY IF EXISTS tenant_isolation_law_firm_chat_conversations_delete ON law_firm_chat_conversations;

CREATE POLICY tenant_isolation_law_firm_chat_conversations_select ON law_firm_chat_conversations
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_chat_conversations_insert ON law_firm_chat_conversations
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_chat_conversations_update ON law_firm_chat_conversations
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_chat_conversations_delete ON law_firm_chat_conversations
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_chat_conversations TO app_role;

-- ---------------------------------------------------------------------------
-- 18. law_firm_invitations
-- ---------------------------------------------------------------------------
ALTER TABLE law_firm_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_invitations_select ON law_firm_invitations;
DROP POLICY IF EXISTS tenant_isolation_law_firm_invitations_insert ON law_firm_invitations;
DROP POLICY IF EXISTS tenant_isolation_law_firm_invitations_update ON law_firm_invitations;
DROP POLICY IF EXISTS tenant_isolation_law_firm_invitations_delete ON law_firm_invitations;

CREATE POLICY tenant_isolation_law_firm_invitations_select ON law_firm_invitations
  FOR SELECT USING ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_invitations_insert ON law_firm_invitations
  FOR INSERT WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_invitations_update ON law_firm_invitations
  FOR UPDATE USING ("tenant_id" = current_tenant_id())
  WITH CHECK ("tenant_id" = current_tenant_id());

CREATE POLICY tenant_isolation_law_firm_invitations_delete ON law_firm_invitations
  FOR DELETE USING ("tenant_id" = current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_invitations TO app_role;

-- =============================================================================
-- END OF FILE
-- Tables covered (18 TT — law_firm_audit_logs handled in Task 11):
--   1.  law_firm_departments
--   2.  law_firm_job_positions
--   3.  law_firm_roles
--   4.  law_firm_member_profiles
--   5.  law_firm_clients
--   6.  law_firm_cases
--   7.  law_firm_tasks
--   8.  law_firm_approval_workflows
--   9.  law_firm_documents
--   10. law_firm_document_templates
--   11. law_firm_legislation_items
--   12. law_firm_calendar_events
--   13. law_firm_correspondence
--   14. law_firm_archives
--   15. law_firm_financial_records
--   16. law_firm_time_entries
--   17. law_firm_chat_conversations
--   18. law_firm_invitations
-- =============================================================================

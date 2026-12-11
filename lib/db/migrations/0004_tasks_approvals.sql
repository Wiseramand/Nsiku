CREATE TABLE IF NOT EXISTS public.law_firm_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_by text NOT NULL,
  assignee_user_id text,
  assignee_department_id uuid,
  supervisor_user_id text,
  related_case_reference text,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'awaiting_review', 'awaiting_approval', 'completed', 'rejected', 'cancelled')),
  approval_workflow_id uuid,
  approval_attempt integer NOT NULL DEFAULT 0,
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (assignee_user_id IS NOT NULL OR assignee_department_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.law_firm_task_collaborators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  task_id uuid NOT NULL,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, task_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.law_firm_task_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  task_id uuid NOT NULL,
  user_id text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.law_firm_task_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  task_id uuid NOT NULL,
  uploaded_by text NOT NULL,
  file_name text NOT NULL,
  blob_path text NOT NULL UNIQUE,
  content_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.law_firm_approval_workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_by text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

CREATE TABLE IF NOT EXISTS public.law_firm_approval_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  workflow_id uuid NOT NULL,
  step_number integer NOT NULL CHECK (step_number > 0),
  approver_user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, workflow_id, step_number)
);

CREATE TABLE IF NOT EXISTS public.law_firm_task_approval_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  task_id uuid NOT NULL,
  attempt integer NOT NULL,
  step_number integer NOT NULL,
  approver_user_id text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('pending', 'approved', 'rejected', 'revision_requested', 'cancelled')),
  comment text NOT NULL DEFAULT '',
  acted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, task_id, attempt, step_number)
);

CREATE TABLE IF NOT EXISTS public.law_firm_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  user_id text NOT NULL,
  task_id uuid,
  notification_type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.law_firm_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_task_collaborators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_task_collaborators FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_task_comments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_task_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_task_attachments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_approval_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_approval_workflows FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_approval_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_approval_steps FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_task_approval_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_task_approval_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_notifications FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tasks_tenant_scope ON public.law_firm_tasks;
CREATE POLICY tasks_tenant_scope ON public.law_firm_tasks FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS task_collaborators_tenant_scope ON public.law_firm_task_collaborators;
CREATE POLICY task_collaborators_tenant_scope ON public.law_firm_task_collaborators FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS task_comments_tenant_scope ON public.law_firm_task_comments;
CREATE POLICY task_comments_tenant_scope ON public.law_firm_task_comments FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS task_attachments_tenant_scope ON public.law_firm_task_attachments;
CREATE POLICY task_attachments_tenant_scope ON public.law_firm_task_attachments FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS approval_workflows_tenant_scope ON public.law_firm_approval_workflows;
CREATE POLICY approval_workflows_tenant_scope ON public.law_firm_approval_workflows FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS approval_steps_tenant_scope ON public.law_firm_approval_steps;
CREATE POLICY approval_steps_tenant_scope ON public.law_firm_approval_steps FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS task_approval_events_tenant_scope ON public.law_firm_task_approval_events;
CREATE POLICY task_approval_events_tenant_scope ON public.law_firm_task_approval_events FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS notifications_tenant_scope ON public.law_firm_notifications;
CREATE POLICY notifications_tenant_scope ON public.law_firm_notifications FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));

CREATE INDEX IF NOT EXISTS law_firm_tasks_tenant_status_due_idx ON public.law_firm_tasks (tenant_id, status, due_at);
CREATE INDEX IF NOT EXISTS law_firm_tasks_tenant_assignee_idx ON public.law_firm_tasks (tenant_id, assignee_user_id);
CREATE INDEX IF NOT EXISTS law_firm_tasks_tenant_department_idx ON public.law_firm_tasks (tenant_id, assignee_department_id);
CREATE INDEX IF NOT EXISTS law_firm_task_collaborators_user_idx ON public.law_firm_task_collaborators (tenant_id, user_id, task_id);
CREATE INDEX IF NOT EXISTS law_firm_task_comments_task_idx ON public.law_firm_task_comments (tenant_id, task_id, created_at);
CREATE INDEX IF NOT EXISTS law_firm_task_attachments_task_idx ON public.law_firm_task_attachments (tenant_id, task_id, created_at);
CREATE INDEX IF NOT EXISTS law_firm_approval_steps_workflow_idx ON public.law_firm_approval_steps (tenant_id, workflow_id, step_number);
CREATE INDEX IF NOT EXISTS law_firm_task_approval_events_pending_idx ON public.law_firm_task_approval_events (tenant_id, approver_user_id, decision, task_id);
CREATE INDEX IF NOT EXISTS law_firm_notifications_user_idx ON public.law_firm_notifications (tenant_id, user_id, created_at DESC);

WITH catalog(role_code, permission_key) AS (VALUES
  ('firm_admin', 'tasks.read'), ('firm_admin', 'tasks.manage'), ('firm_admin', 'tasks.update'), ('firm_admin', 'approvals.read'), ('firm_admin', 'approvals.manage'),
  ('managing_partner', 'tasks.read'), ('managing_partner', 'tasks.manage'), ('managing_partner', 'tasks.update'), ('managing_partner', 'approvals.read'), ('managing_partner', 'approvals.manage'),
  ('administrative', 'tasks.read'), ('administrative', 'tasks.update'),
  ('secretariat', 'tasks.read'), ('secretariat', 'tasks.update'),
  ('associate_lawyer', 'tasks.read'), ('associate_lawyer', 'tasks.update'), ('associate_lawyer', 'approvals.read'), ('associate_lawyer', 'approvals.manage'),
  ('trainee_lawyer', 'tasks.read'), ('trainee_lawyer', 'tasks.update'), ('trainee_lawyer', 'approvals.read')
)
INSERT INTO public.law_firm_role_permissions (tenant_id, role_id, permission_key, granted)
SELECT role.tenant_id, role.id, catalog.permission_key, true
FROM public.law_firm_roles AS role
JOIN catalog ON catalog.role_code = role.code
WHERE NOT EXISTS (
  SELECT 1 FROM public.law_firm_role_permissions AS existing
  WHERE existing.tenant_id = role.tenant_id
    AND existing.role_id = role.id
    AND existing.permission_key = catalog.permission_key
);

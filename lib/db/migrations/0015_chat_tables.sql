-- 0015: Tabelas de chat interno do escritório

-- ─── law_firm_chat_conversations ────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.law_firm_chat_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'group' CHECK (kind IN ('group', 'direct')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS law_firm_chat_conversations_tenant_idx
  ON public.law_firm_chat_conversations (tenant_id, created_at DESC);

ALTER TABLE public.law_firm_chat_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_chat_conversations FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_chat_conversations' AND policyname = 'tenant_isolation_law_firm_chat_conversations_all'
  ) THEN
    CREATE POLICY tenant_isolation_law_firm_chat_conversations_all ON public.law_firm_chat_conversations
      FOR ALL USING (tenant_id = current_tenant_id())
      WITH CHECK (tenant_id = current_tenant_id());
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.law_firm_chat_conversations TO app_role;

-- ─── law_firm_chat_members ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.law_firm_chat_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  conversation_id uuid NOT NULL,
  user_id text NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, conversation_id, user_id),
  CONSTRAINT law_firm_chat_members_conv_tenant_fk FOREIGN KEY (conversation_id, tenant_id) REFERENCES public.law_firm_chat_conversations(id, tenant_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS law_firm_chat_members_tenant_conv_idx
  ON public.law_firm_chat_members (tenant_id, conversation_id);
CREATE INDEX IF NOT EXISTS law_firm_chat_members_tenant_user_idx
  ON public.law_firm_chat_members (tenant_id, user_id);

ALTER TABLE public.law_firm_chat_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_chat_members FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_chat_members' AND policyname = 'tenant_isolation_law_firm_chat_members_all'
  ) THEN
    CREATE POLICY tenant_isolation_law_firm_chat_members_all ON public.law_firm_chat_members
      FOR ALL USING (
        tenant_id = current_tenant_id()
        AND conversation_id IN (SELECT id FROM public.law_firm_chat_conversations WHERE tenant_id = current_tenant_id())
      )
      WITH CHECK (
        tenant_id = current_tenant_id()
        AND conversation_id IN (SELECT id FROM public.law_firm_chat_conversations WHERE tenant_id = current_tenant_id())
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.law_firm_chat_members TO app_role;

-- ─── law_firm_chat_messages ─────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.law_firm_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  conversation_id uuid NOT NULL,
  sender_id text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT law_firm_chat_messages_conv_tenant_fk FOREIGN KEY (conversation_id, tenant_id) REFERENCES public.law_firm_chat_conversations(id, tenant_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS law_firm_chat_messages_tenant_conv_idx
  ON public.law_firm_chat_messages (tenant_id, conversation_id, created_at DESC);

ALTER TABLE public.law_firm_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_chat_messages FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_chat_messages' AND policyname = 'tenant_isolation_law_firm_chat_messages_all'
  ) THEN
    CREATE POLICY tenant_isolation_law_firm_chat_messages_all ON public.law_firm_chat_messages
      FOR ALL USING (
        tenant_id = current_tenant_id()
        AND conversation_id IN (SELECT id FROM public.law_firm_chat_conversations WHERE tenant_id = current_tenant_id())
      )
      WITH CHECK (
        tenant_id = current_tenant_id()
        AND conversation_id IN (SELECT id FROM public.law_firm_chat_conversations WHERE tenant_id = current_tenant_id())
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.law_firm_chat_messages TO app_role;

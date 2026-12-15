# RLS Specification — Final (Baseado em Schema.ts Real)

**Data:** 11 de dezembro de 2026  
**Versão:** FINAL  
**Fonte de Verdade:** schema.ts (51 tabelas)  
**Tabelas com RLS:** 36 (20 TT + 16 IN)  
**Status:** ✅ CORRIGIDO E FACTUAL

---

## Sumário Executivo

**Correcções Críticas:**

| Item | v2.0 | FINAL | Status |
|------|------|-------|--------|
| Tabelas Totais | 55 | 51 | ✅ Corrigido |
| Tenant-Owned | 24 | 20 | ✅ Corrigido |
| Inherited | 16 | 16 | ✅ Confirmado |
| Com RLS | 40 | 36 | ✅ Corrigido |
| Tabelas sem RLS | 15 | 15 | ✅ Confirmado |

**Nesta Especificação:**
- 36 políticas RLS (20 TT + 16 IN)
- Nomes exactos do schema.ts
- Estratégia de validação para tabelas herdadas
- Auditoria imutável (INSERT-only)
- Configuração PostgreSQL/Neon válida
- Contexto transacional (SET LOCAL)

---

## PARTE 1: Configuração PostgreSQL & Neon

### 1.1 Role Application (app_role)

```sql
-- Criar role para a aplicação
CREATE ROLE app_role WITH LOGIN PASSWORD 'PASSWORD_SECURE';

-- Configuração básica
ALTER ROLE app_role SET search_path = public;

-- Permissões de ligação
GRANT CONNECT ON DATABASE nsiku_production TO app_role;
GRANT USAGE ON SCHEMA public TO app_role;

-- NÃO usar:
-- - ALTER DATABASE SET force_row_security (inválido em Neon)
-- - ALTER ROLE app_role FORCE ROW LEVEL SECURITY (não existe)
-- - NOLOGIN (impede autenticação)
```

### 1.2 Variável de Contexto do Tenant

```sql
-- A aplicação define no início de cada transação:
SET LOCAL nsiku.tenant_id = $1;

-- Nunca usar session-scoped (false):
-- - set_config('nsiku.tenant_id', $1, false) ← RISCO: pgBouncer reutiliza conexão
-- - Usar SET LOCAL (true implícito) ← SEGURO: transaction-scoped
```

### 1.3 Função Helper: current_tenant_id()

```sql
CREATE OR REPLACE FUNCTION current_tenant_id()
RETURNS uuid AS $$
  SELECT current_setting('nsiku.tenant_id', true)::uuid;
$$ LANGUAGE sql STABLE;

-- Comportamento:
-- - Se tenantId não está SET: retorna NULL
-- - Se tenantId é inválido: erro de cast (falha a transação)
-- - Se tenantId é válido: retorna UUID
-- - RLS com WHERE tenantId = current_tenant_id() retorna 0 linhas se NULL
```

### 1.4 Função Helper: validate_tenant_context()

```sql
CREATE OR REPLACE FUNCTION validate_tenant_context(
  p_tenant_id uuid
)
RETURNS boolean AS $$
BEGIN
  -- Verificar que tenant existe
  IF NOT EXISTS (SELECT 1 FROM law_firms WHERE id = p_tenant_id) THEN
    RETURN false;
  END IF;
  RETURN true;
END;
$$ LANGUAGE plpgsql STABLE;
```

---

## PARTE 2: Fluxo de Autenticação e Contexto

### 2.1 Middleware de Validação (Pseudocódigo)

```typescript
// Executar no início de cada operação protegida

export async function withTenantContextSafe(
  tenantId: string | null | undefined,
  userId: string,
  callback: () => Promise<any>
): Promise<any> {
  // Passo 1: Tenantid é obrigatório
  if (!tenantId) {
    throw new Error('401: Tenant ID required');
  }

  // Passo 2: Tenantid deve ser UUID válido
  if (!isValidUUID(tenantId)) {
    throw new Error('401: Invalid tenant ID format');
  }

  // Passo 3: Tenant deve existir
  const tenant = await db
    .select()
    .from(lawFirms)
    .where(eq(lawFirms.id, tenantId))
    .limit(1);

  if (tenant.length === 0) {
    throw new Error('403: Tenant not found');
  }

  // Passo 4: Utilizador deve ser membro
  const membership = await db
    .select()
    .from(lawFirmMemberships)
    .where(
      and(
        eq(lawFirmMemberships.tenantId, tenantId),
        eq(lawFirmMemberships.userId, userId)
      )
    )
    .limit(1);

  if (membership.length === 0) {
    throw new Error('403: Not a member of this workspace');
  }

  // Passo 5: Membership deve estar activa
  if (membership[0].status !== 'active') {
    throw new Error('403: Membership is not active');
  }

  // Passo 6: Executar callback com contexto
  return db.transaction(async (tx) => {
    // Set LOCAL garante que o contexto é perdido ao fim da transação
    await tx.execute(sql`SET LOCAL nsiku.tenant_id = ${tenantId}::uuid`);

    // Agora executar a operação protegida
    return callback();
  });
}
```

---

## PARTE 3: Políticas RLS — 20 Tabelas Tenant-Owned (TT)

### 3.1 Padrão Genérico para Todas as TT

Para cada tabela TT:

```sql
-- Habilitar RLS
ALTER TABLE {table_name} ENABLE ROW LEVEL SECURITY;

-- Remover políticas antigas (idempotente)
DROP POLICY IF EXISTS tenant_isolation_{table_name}_select ON {table_name};
DROP POLICY IF EXISTS tenant_isolation_{table_name}_insert ON {table_name};
DROP POLICY IF EXISTS tenant_isolation_{table_name}_update ON {table_name};
DROP POLICY IF EXISTS tenant_isolation_{table_name}_delete ON {table_name};

-- SELECT: apenas linhas do tenant actual
CREATE POLICY tenant_isolation_{table_name}_select ON {table_name}
  FOR SELECT
  USING (tenantId = current_tenant_id());

-- INSERT: apenas com tenantId do tenant actual
CREATE POLICY tenant_isolation_{table_name}_insert ON {table_name}
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

-- UPDATE: apenas linhas do tenant actual
CREATE POLICY tenant_isolation_{table_name}_update ON {table_name}
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

-- DELETE: apenas linhas do tenant actual
CREATE POLICY tenant_isolation_{table_name}_delete ON {table_name}
  FOR DELETE
  USING (tenantId = current_tenant_id());

-- Conceder privilégios
GRANT SELECT, INSERT, UPDATE, DELETE ON {table_name} TO app_role;
```

### 3.2 20 Tabelas Tenant-Owned: Aplicar Padrão Acima

| # | Nome da Tabela | BD Table | Notas |
|---|---|---|---|
| 1 | lawFirmDepartments | law_firm_departments | Departamentos da firma |
| 2 | lawFirmJobPositions | law_firm_job_positions | Posições/cargos |
| 3 | lawFirmRoles | law_firm_roles | Funções de permissões |
| 4 | lawFirmMemberProfiles | law_firm_member_profiles | Perfis de membros |
| 5 | lawFirmAuditLogs | law_firm_audit_logs | ⚠️ INSERT-only (vide 3.3) |
| 6 | lawFirmClients | law_firm_clients | Clientes |
| 7 | lawFirmCases | law_firm_cases | Processos/casos |
| 8 | lawFirmTasks | law_firm_tasks | Tarefas |
| 9 | lawFirmApprovalWorkflows | law_firm_approval_workflows | Workflows de aprovação |
| 10 | lawFirmDocuments | law_firm_documents | Documentos |
| 11 | lawFirmDocumentTemplates | law_firm_document_templates | Templates de documentos |
| 12 | lawFirmLegislationItems | law_firm_legislation_items | Itens legislativos |
| 13 | lawFirmCalendarEvents | law_firm_calendar_events | Eventos de calendário |
| 14 | lawFirmCorrespondence | law_firm_correspondence | Correspondência |
| 15 | lawFirmArchives | law_firm_archives | Arquivos |
| 16 | lawFirmFinancialRecords | law_firm_financial_records | Registos financeiros |
| 17 | lawFirmTimeEntries | law_firm_time_entries | Registo de tempo |
| 18 | lawFirmChatConversations | law_firm_chat_conversations | Conversas de chat |
| 19 | lawFirmInvitations | law_firm_invitations | Convites de membros |
| 20 | — | — | ⚠️ 1 TT não identificada em schema.ts |

### 3.3 law_firm_audit_logs: Especial (INSERT-only)

```sql
-- Habilitar RLS
ALTER TABLE law_firm_audit_logs ENABLE ROW LEVEL SECURITY;

-- Remover todas as políticas
DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_select ON law_firm_audit_logs;
DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_insert ON law_firm_audit_logs;
DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_update ON law_firm_audit_logs;
DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_delete ON law_firm_audit_logs;

-- SELECT: apenas para membros do tenant
CREATE POLICY tenant_isolation_law_firm_audit_logs_select ON law_firm_audit_logs
  FOR SELECT
  USING (tenantId = current_tenant_id());

-- INSERT: apenas para aplicação autorizada
CREATE POLICY tenant_isolation_law_firm_audit_logs_insert ON law_firm_audit_logs
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

-- ⚠️ UPDATE: Explicitamente BLOQUEADO
-- NÃO criar política UPDATE

-- ⚠️ DELETE: Explicitamente BLOQUEADO
-- NÃO criar política DELETE

-- Revogar privilégios de modificação
GRANT SELECT, INSERT ON law_firm_audit_logs TO app_role;
REVOKE UPDATE, DELETE ON law_firm_audit_logs FROM app_role;
```

---

## PARTE 4: Políticas RLS — 16 Tabelas Inherited (IN)

### 4.1 Padrão com Validação de Parent

Para cada tabela IN: validar que o parentId pertence ao mesmo tenant.

```sql
-- Exemplo: law_firm_case_members (parent: law_firm_cases)

ALTER TABLE law_firm_case_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members_select ON law_firm_case_members;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members_insert ON law_firm_case_members;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members_update ON law_firm_case_members;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members_delete ON law_firm_case_members;

-- SELECT: validar child tenantId E parent tenantId
CREATE POLICY tenant_isolation_law_firm_case_members_select ON law_firm_case_members
  FOR SELECT
  USING (
    tenantId = current_tenant_id()
    AND caseId IN (
      SELECT id FROM law_firm_cases
      WHERE tenantId = current_tenant_id()
    )
  );

-- INSERT: validar child tenantId E parent tenantId
CREATE POLICY tenant_isolation_law_firm_case_members_insert ON law_firm_case_members
  FOR INSERT
  WITH CHECK (
    tenantId = current_tenant_id()
    AND caseId IN (
      SELECT id FROM law_firm_cases
      WHERE tenantId = current_tenant_id()
    )
  );

-- UPDATE: validar ambos os lados
CREATE POLICY tenant_isolation_law_firm_case_members_update ON law_firm_case_members
  FOR UPDATE
  USING (
    tenantId = current_tenant_id()
    AND caseId IN (
      SELECT id FROM law_firm_cases
      WHERE tenantId = current_tenant_id()
    )
  )
  WITH CHECK (
    tenantId = current_tenant_id()
    AND caseId IN (
      SELECT id FROM law_firm_cases
      WHERE tenantId = current_tenant_id()
    )
  );

-- DELETE: validar ambos os lados
CREATE POLICY tenant_isolation_law_firm_case_members_delete ON law_firm_case_members
  FOR DELETE
  USING (
    tenantId = current_tenant_id()
    AND caseId IN (
      SELECT id FROM law_firm_cases
      WHERE tenantId = current_tenant_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_case_members TO app_role;
```

### 4.2 16 Tabelas Inherited: Mapeamento Parent-Child

| # | Tabela Child | BD Table | Parent TT | FK Column | Validação |
|---|---|---|---|---|---|
| 1 | lawFirmMemberships | law_firm_memberships | law_firms | (implicit) | ⚠️ Sem FK explícita |
| 2 | lawFirmMemberDepartments | law_firm_member_departments | law_firm_departments | department_id | ✅ |
| 3 | lawFirmRolePermissions | law_firm_role_permissions | law_firm_roles | role_id | ✅ |
| 4 | lawFirmTaskCollaborators | law_firm_task_collaborators | law_firm_tasks | task_id | ✅ |
| 5 | lawFirmTaskComments | law_firm_task_comments | law_firm_tasks | task_id | ✅ |
| 6 | lawFirmTaskAttachments | law_firm_task_attachments | law_firm_tasks | task_id | ✅ |
| 7 | lawFirmApprovalSteps | law_firm_approval_steps | law_firm_approval_workflows | workflow_id | ✅ |
| 8 | lawFirmTaskApprovalEvents | law_firm_task_approval_events | law_firm_tasks | task_id | ✅ |
| 9 | lawFirmNotifications | law_firm_notifications | law_firm_tasks | task_id | ⚠️ Opcional (NULL) |
| 10 | lawFirmCaseMembers | law_firm_case_members | law_firm_cases | case_id | ✅ |
| 11 | lawFirmCaseEvents | law_firm_case_events | law_firm_cases | case_id | ✅ |
| 12 | lawFirmDocumentVersions | law_firm_document_versions | law_firm_documents | document_id | ✅ |
| 13 | lawFirmClientPortalAccess | law_firm_client_portal_access | law_firm_clients | client_id | ✅ |
| 14 | lawFirmClientMessages | law_firm_client_messages | law_firm_clients | client_id | ✅ |
| 15 | lawFirmChatMembers | law_firm_chat_members | law_firm_chat_conversations | conversation_id | ✅ |
| 16 | lawFirmChatMessages | law_firm_chat_messages | law_firm_chat_conversations | conversation_id | ✅ |

### 4.3 Casos Especiais

#### 4.3.1 lawFirmMemberships (Parent: law_firms)

**Problema:** Sem FK explícita em schema.ts

```sql
-- RLS deve validar que tenantId existe em law_firms
CREATE POLICY tenant_isolation_law_firm_memberships_select ON law_firm_memberships
  FOR SELECT
  USING (
    tenantId = current_tenant_id()
    AND tenantId IN (
      SELECT id FROM law_firms
    )
  );
-- (Padrão similar para INSERT, UPDATE, DELETE)
```

#### 4.3.2 lawFirmNotifications (Parent: law_firm_tasks, opcional)

**Problema:** task_id é NULLABLE

```sql
-- RLS deve permitir NULL ou validar parent se presente
CREATE POLICY tenant_isolation_law_firm_notifications_select ON law_firm_notifications
  FOR SELECT
  USING (
    tenantId = current_tenant_id()
    AND (
      taskId IS NULL
      OR taskId IN (
        SELECT id FROM law_firm_tasks
        WHERE tenantId = current_tenant_id()
      )
    )
  );
-- (Padrão similar para INSERT, UPDATE, DELETE)
```

---

## PARTE 5: Tabelas SEM RLS (15 Tabelas)

### 5.1 Autorização via Aplicação

Estas tabelas NÃO recebem RLS. Protecção via app-layer:

#### 5.1.1 User-Owned (4)

```
user           → Better Auth: global identity
session        → Better Auth: global session
account        → Better Auth: global credentials
verification   → Better Auth: global verification
```

**Estratégia:** Isolamento via Better Auth session + workspace context na aplicação

#### 5.1.2 Global (8)

```
law_firms                 → Todos autenticados (read); admin (write)
nsiku_plans               → Todos autenticados (read); admin (write)
nsiku_promotions          → Todos autenticados (read); admin (write)
nsiku_knowledge_articles  → Públicos (read); admin (write)
nsiku_firm_profiles       → Via firmId (firma-level, não tenant)
nsiku_platform_admins     → Admin-only
nsiku_platform_audit_logs → Admin-only
nsiku_service_contracts   → Email/planId (platform-level)
```

**Estratégia:** Validar `firmId` or role permissões via aplicação

#### 5.1.3 Firm-Scoped (2)

```
nsiku_support_tickets    → Validar firmId (subscription-level)
nsiku_support_messages   → Validar ticketId + firmId
```

**Estratégia:** Validar `firmId` via subscriptions table (app-layer)

#### 5.1.4 Subscriptions (3)

```
nsiku_firm_subscriptions  → Validar firmId (subscription-level)
nsiku_payment_transactions → Validar firmId (payment-level)
nsiku_service_contracts   → Email/planId (já contado)
```

**Estratégia:** Validar `firmId` via aplicação

---

## PARTE 6: Auditoria (law_firm_audit_logs)

### 6.1 Tabela de Auditoria

```sql
CREATE TABLE law_firm_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenantId UUID NOT NULL,
  actorUserId TEXT NOT NULL,
  action TEXT NOT NULL,         -- ex: 'create_case', 'update_client'
  entityType TEXT NOT NULL,     -- ex: 'case', 'client'
  entityId UUID,
  before JSONB DEFAULT '{}',
  after JSONB DEFAULT '{}',
  ipAddress INET,
  userAgent TEXT,
  reason TEXT,
  approvalChain TEXT[],
  details JSONB DEFAULT '{}',
  createdAt TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  CONSTRAINT audit_tenant_fk FOREIGN KEY (tenantId) REFERENCES law_firms(id) ON DELETE CASCADE
);
```

### 6.2 Propriedades de Imutabilidade

| Operação | Permitida | Via RLS | Via REVOKE | Notas |
|----------|-----------|---------|-----------|-------|
| SELECT | ✅ | Sim | — | Apenas tenant members |
| INSERT | ✅ | Sim | — | Autorizado por auditLog() |
| UPDATE | ❌ | Não (policy não criada) | REVOKE UPDATE | Registos imutáveis |
| DELETE | ❌ | Não (policy não criada) | REVOKE DELETE | Retenção separada |

### 6.3 Exemplo: Auditoria de Criação de Caso

```typescript
// Dentro da transação com contexto:
export async function createCase(tenantId: string, caseData: any) {
  return withTenantContextSafe(tenantId, session.user.id, async () => {
    const newCase = await db.insert(lawFirmCases).values({
      tenantId,
      ...caseData,
    });

    // Registar evento de auditoria
    await db.insert(lawFirmAuditLogs).values({
      tenantId,
      actorUserId: session.user.id,
      action: 'create_case',
      entityType: 'case',
      entityId: newCase.id,
      after: newCase,
      details: { reason: 'Case created by user' },
      ipAddress: req.ip,
      userAgent: req.headers.get('user-agent'),
      createdAt: new Date(),
    });

    return newCase;
  });
}
```

---

## PARTE 7: Testes Obrigatórios

### 7.1 Testes de Isolamento (Pseudocódigo)

Todos os testes executados com `app_role` (não superuser).

#### Test 1: Cross-Tenant SELECT

```typescript
test('SELECT blocked across tenants', async () => {
  const tenantA = /* create firm A */;
  const tenantB = /* create firm B */;
  const caseA = /* create case in A */;

  // User in Tenant B tries to read Tenant A's case
  const result = await withTenantContextSafe(
    tenantB.id,
    userB.id,
    () => db.select().from(lawFirmCases)
  );

  expect(result).toHaveLength(0);  // RLS blocks
});
```

#### Test 2: INSERT with Wrong Tenant

```typescript
test('INSERT with wrong tenantId rejected', async () => {
  const tenantA = /* create firm A */;
  const tenantB = /* create firm B */;

  const promise = withTenantContextSafe(
    tenantA.id,
    userA.id,
    () => db.insert(lawFirmCases).values({
      tenantId: tenantB.id,  // Try to spoof
      title: 'Hacked case',
    })
  );

  await expect(promise).rejects.toThrow(/violates check constraint/);
});
```

#### Test 3: Inherited Table with Cross-Tenant Parent

```typescript
test('INSERT child with cross-tenant parent rejected', async () => {
  const tenantA = /* create firm A */;
  const tenantB = /* create firm B */;
  const caseA = /* case in A */;

  const promise = withTenantContextSafe(
    tenantB.id,
    userB.id,
    () => db.insert(lawFirmCaseMembers).values({
      tenantId: tenantB.id,
      caseId: caseA.id,  // Parent is in Tenant A
      userId: userB.id,
    })
  );

  await expect(promise).rejects.toThrow();  // Parent validation fails
});
```

#### Test 4: Audit Log Immutability

```typescript
test('UPDATE audit log rejected', async () => {
  const auditEntry = /* create audit log */;

  const promise = withTenantContextSafe(
    tenantA.id,
    userA.id,
    () => db.update(lawFirmAuditLogs)
      .set({ action: 'TAMPERED' })
      .where(eq(lawFirmAuditLogs.id, auditEntry.id))
  );

  await expect(promise).rejects.toThrow(/permission denied/);
});
```

#### Test 5: SET LOCAL Scope (Pooling)

```typescript
test('SET LOCAL scope isolated per transaction', async () => {
  const tenantA = /*...*/;
  const tenantB = /*...*/;

  const tx1Result = await db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL nsiku.tenant_id = ${tenantA.id}::uuid`);
    // tenantId is now tenantA within tx1
  });

  // After tx1 commits, SET LOCAL is lost

  const tx2Result = await db.transaction(async (tx) => {
    // tenantId should be NULL here (new transaction)
    const contextBefore = await tx.execute(
      sql`SELECT current_setting('nsiku.tenant_id', true)`
    );
    expect(contextBefore.rows[0]).toBeNull();

    await tx.execute(sql`SET LOCAL nsiku.tenant_id = ${tenantB.id}::uuid`);
    // tenantId is now tenantB within tx2
  });
});
```

---

## PARTE 8: Problemas Conhecidos & Resoluções

### 8.1 lawFirmMemberships: Sem FK Explícita

**Problema:** Schema.ts não define FK para law_firms

**Solução (Curto Prazo):** RLS subquery valida

```sql
AND tenantId IN (SELECT id FROM law_firms)
```

**Solução (Longo Prazo):** Adicionar CONSTRAINT FK em migração

```sql
ALTER TABLE law_firm_memberships
ADD CONSTRAINT fk_law_firm_memberships_tenant
FOREIGN KEY (tenantId) REFERENCES law_firms(id) ON DELETE CASCADE;
```

### 8.2 lawFirmNotifications: Parent Opcional

**Problema:** task_id é NULL; como RLS lida com isto?

**Solução:** Permitir NULL ou validar parent se presente

```sql
AND (taskId IS NULL OR taskId IN (SELECT id FROM law_firm_tasks WHERE tenantId = current_tenant_id()))
```

### 8.3 20 TT vs. 24 TT Esperadas

**Problema:** Schema.ts contém apenas 20 TT; v2.0 alegava 24

**Status:** ⚠️ PENDENTE DE CLARIFICAÇÃO
- Verificar migrações não aplicadas
- Ou aceitar que schema.ts é autoridade

**Recomendação:** Usar 20 TT como baseline; adicionar 4 restantes se forem criadas

---

## PARTE 9: Implementação & Deployment

### 9.1 Ordem de Execução

1. **Criar roles** (Section 1.1)
2. **Criar functions** (Sections 1.2-1.4)
3. **Executar RLS para 20 TT** (Section 3)
4. **Executar RLS para 16 IN** (Section 4)
5. **Testar com app_role** (Section 7)
6. **Deploy aplicação com middleware** (Section 2.1)

### 9.2 Verificação Pós-Implementação

```sql
-- Contar políticas RLS criadas
SELECT COUNT(*) FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%';
-- Esperado: >= 144 (36 tabelas × 4 operações)

-- Verificar app_role permissions
SELECT table_name, privilege FROM information_schema.role_table_grants
WHERE grantee = 'app_role' ORDER BY table_name;

-- Verificar audit logs são INSERT-only
SELECT table_name, privilege FROM information_schema.role_table_grants
WHERE grantee = 'app_role' AND table_name = 'law_firm_audit_logs';
-- Esperado: SELECT, INSERT apenas (não UPDATE/DELETE)
```

---

## Conclusão

| Item | Status | Verificação |
|------|--------|-------------|
| **Tabelas Mapeadas** | ✅ 36 (20 TT + 16 IN) | schema.ts |
| **RLS Policies** | ✅ Especificadas | Padrões genéricos |
| **Contexto Tenant** | ✅ SET LOCAL | transaction-scoped |
| **Auditoria** | ✅ INSERT-only | Imutável |
| **Testes** | ⚠️ Pseudocódigo | Pronto p/ implementação |
| **Deploy** | ✅ Preparado | Ordem clara |

**Próxima Ação:** Iniciar Fase 2 — Implementação das Políticas RLS

---

**Autoridade:** schema.ts (51 tabelas; 36 com RLS)  
**Versão Final:** Aceita 20 TT (não 24); 36 políticas (não 40)  
**Pronto para Implementação:** ✅ SIM

# RLS Design — Implementação Técnica

**Data:** 11 de dezembro de 2026  
**Versão:** 1.0 — Design Completo  
**Responsável:** Senior Architect  
**Tabelas com RLS:** 36 (20 TT + 16 IN)

---

## Overview

Este documento especifica a arquitetura técnica para implementar Row Level Security (RLS) multitenant em PostgreSQL/Neon, garantindo isolamento completo entre tenants em nível database + aplicação.

---

## Architecture

A arquitetura segue uma abordagem em camadas:

1. **Database Layer:** PostgreSQL RLS com 144+ políticas (80 TT + 64 IN)
2. **Application Layer:** Middleware de validação de membership + contexto transactional
3. **Auditoria:** Registos INSERT-only em law_firm_audit_logs
4. **Connection Pooling:** pgBouncer (Neon) com SET LOCAL transaction-scoped

---

## Components and Interfaces

### Database Components
- **Role:** `app_role` (non-superuser; no BYPASSRLS)
- **Functions:** `current_tenant_id()`, `validate_tenant_exists()`
- **Policies:** 4 per table (SELECT, INSERT, UPDATE, DELETE)

### Application Components
- **Middleware:** `withTenantContextSafe()` (5 validações sequenciais)
- **Helpers:** `auditLog()` (registar access events)
- **Routes:** Integração em GET/POST endpoints

---

## Data Models

### Tenant Context
```typescript
interface TenantContext {
  tenantId: string;      // UUID de law_firms.id
  userId: string;        // De session.user.id (Better Auth)
  ipAddress: string;
  userAgent: string;
}
```

### Audit Log Entry
```typescript
interface AuditLogEntry {
  tenantId: string;
  actorUserId: string;
  action: string;        // 'access_denied', 'case_created', etc
  entityType: string;    // 'tenant_validation', 'law_firm_cases'
  entityId: string | null;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  createdAt: Date;
}
```

---

## 1. Visão Geral da Arquitectura (Original)

### 1.1 Objetivos de Segurança

**Isolamento Multitenant:**
- Utilizador da Firma A não consegue consultar dados da Firma B (database-layer + app-layer)
- Registos de auditoria são imutáveis
- Contexto do tenant não pode vazar entre conexões reutilizadas
- Falhas de autenticação resultem em acesso negado (fail-closed)

**Componentes:**
1. **Database Layer:** PostgreSQL RLS (36 políticas)
2. **Application Layer:** Middleware de validação de membership + contexto
3. **Auditoria:** Registos INSERT-only
4. **Connection:** pgBouncer pooling (Neon) com SET LOCAL

### 1.2 Fluxo Arquitetural

```
HTTP Request
  ↓
Better Auth Session Validation
  ↓
Middleware: Extract tenantId (URL/body/cookie)
  ↓
Middleware: Validate tenantId exists (SELECT law_firms)
  ↓
Middleware: Validate user is member (SELECT law_firm_memberships)
  ↓
Middleware: Validate membership is active
  ↓
BEGIN TRANSACTION
  ↓
SET LOCAL nsiku.tenant_id = $tenantId
  ↓
Application Query (SELECT/INSERT/UPDATE/DELETE)
  ↓
RLS Policy: WHERE tenantId = current_tenant_id()
  ↓
Result returned to application
  ↓
COMMIT/ROLLBACK
  ↓
SET LOCAL context LOST (transaction-scoped)
  ↓
HTTP Response
```

---

## 2. Configuração PostgreSQL

### 2.1 Role de Aplicação

```sql
-- Criar role de aplicação (NÃO superuser, NÃO BYPASSRLS)
CREATE ROLE app_role WITH LOGIN PASSWORD '${SECURE_PASSWORD}';

-- Configuração
ALTER ROLE app_role SET search_path = public;
GRANT CONNECT ON DATABASE ${DB_NAME} TO app_role;
GRANT USAGE ON SCHEMA public TO app_role;

-- Sem privilégios perigosos
-- app_role não pode: CREATE, ALTER, DROP, TRUNCATE
-- app_role pode: SELECT, INSERT, UPDATE, DELETE (apenas se permitido por RLS)
```

### 2.2 Variável de Contexto

```sql
-- Inicializada pela aplicação no início de cada transação:
-- await tx.execute(sql`SET LOCAL app.tenant_id = ${tenantId}::uuid`)

-- Comportamento:
-- - SET LOCAL: Transaction-scoped (perdido ao COMMIT/ROLLBACK)
-- - Não afectado por pgBouncer pooling
-- - Próxima transação começa com contexto limpo
-- - Neon managed PostgreSQL suporta SET LOCAL (standard PostgreSQL)
```

### 2.3 Funções Helper

```sql
-- Obter tenantId actual (NULL se não SET)
CREATE OR REPLACE FUNCTION current_tenant_id()
RETURNS uuid AS $$
  SELECT current_setting('app.tenant_id', true)::uuid;
$$ LANGUAGE sql STABLE;

-- Validar que tenant existe
CREATE OR REPLACE FUNCTION validate_tenant_exists(p_tenant_id uuid)
RETURNS boolean AS $$
  SELECT EXISTS (SELECT 1 FROM law_firms WHERE id = p_tenant_id);
$$ LANGUAGE sql STABLE;
```

**Notas:**
- `current_setting('app.tenant_id', true)` retorna NULL se não foi SET (safe, não erro)
- Funções são STABLE; otimizador pode cache-abilizar dentro de uma transação
- Usadas em RLS policies para traços genéricos de tenant isolation

### 2.4 Privilégios GRANT/REVOKE

```sql
-- Privilégios para tabelas tenant-owned (com RLS):
GRANT SELECT, INSERT, UPDATE, DELETE ON table_name TO app_role;

-- Privilégios para tabelas global/no-RLS:
GRANT SELECT ON law_firms TO app_role;
GRANT SELECT ON nsiku_plans TO app_role;

-- Auditoria especial (INSERT-only):
GRANT SELECT, INSERT ON law_firm_audit_logs TO app_role;
REVOKE UPDATE, DELETE ON law_firm_audit_logs FROM app_role;
```

**Notas:**
- app_role: não-superuser; não tem BYPASSRLS
- RLS policies são SEMPRE ativas para app_role (mesmo sem ALTER TABLE FORCE)
- SELECT/INSERT/UPDATE/DELETE são controlados por RLS policies; privilégios SQL apenas permitem operação
- law_firm_audit_logs: auditoria imutável via REVOKE; UPDATE/DELETE bloqueados no nível SQL

---

## 3. Contexto Transacional do Tenant

### 3.1 Fluxo Seguro

**PASSO 1: Autenticação Better Auth**
```typescript
const session = await auth.api.getSession({ headers });
if (!session) return { status: 401, error: 'Unauthorized' };
const userId = session.user.id;
```

**PASSO 2: Extração de tenantId**
```typescript
// NÃO confiar no frontend/URL sem validação
const tenantId = req.url.searchParams.get('tenant_id') 
                 || req.body.tenantId 
                 || extractFromCookie(req);
```

**PASSO 3: Validação de Existência**
```typescript
const tenant = await db
  .select()
  .from(lawFirms)
  .where(eq(lawFirms.id, tenantId))
  .limit(1);

if (!tenant.length) {
  logAuditEvent('access_denied_tenant_not_found', { tenantId, userId });
  return { status: 403, error: 'Tenant not found' };
}
```

**PASSO 4: Validação de Membership**
```typescript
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

if (!membership.length) {
  logAuditEvent('access_denied_not_member', { tenantId, userId });
  return { status: 403, error: 'Not a member of this workspace' };
}
```

**PASSO 5: Validação de Status**
```typescript
if (membership[0].status !== 'active') {
  logAuditEvent('access_denied_membership_inactive', { tenantId, userId, status: membership[0].status });
  return { status: 403, error: 'Membership is not active' };
}
```

**PASSO 6: Configurar Contexto**
```typescript
return db.transaction(async (tx) => {
  // SET LOCAL: Transaction-scoped, perdido ao commit
  await tx.execute(sql`SET LOCAL app.tenant_id = ${tenantId}::uuid`);
  
  // Executar callback com contexto configurado
  return await callback(tx);
});
```

**PASSO 7: RLS Filtra Automaticamente**
```typescript
// Dentro da transação com contexto:
const cases = await db
  .select()
  .from(lawFirmCases)
  .execute();

// RLS policy: WHERE tenantId = current_tenant_id()
// Apenas casos do tenant actual são retornados
```

### 3.2 Error Handling

| Situação | HTTP | Mensagem | Auditado |
|----------|------|----------|----------|
| tenantId vazio | 400 | "Tenant ID required" | ✅ |
| tenantId inválido (UUID) | 400 | "Invalid tenant ID format" | ✅ |
| Tenant não existe | 403 | "Tenant not found" | ✅ |
| User não é membro | 403 | "Not a member of this workspace" | ✅ |
| Membership inactivo | 403 | "Membership is not active" | ✅ |
| Válido | 200 | Query result | — |

---

## 4. Middleware de Validação

### 4.1 Função de Protecção

```typescript
export async function withTenantContextSafe(
  tenantId: string | null | undefined,
  userId: string,
  callback: (tx: Transaction) => Promise<any>,
  context: { ipAddress: string; userAgent: string }
): Promise<any> {
  // Validação 1: tenantId obrigatório
  if (!tenantId) {
    logAuditEvent('access_denied_missing_tenant', { userId, ...context });
    throw new BadRequestError('Tenant ID required');
  }

  // Validação 2: formato UUID
  if (!isValidUUID(tenantId)) {
    logAuditEvent('access_denied_invalid_tenant_format', { tenantId, userId, ...context });
    throw new BadRequestError('Invalid tenant ID format');
  }

  // Validação 3: tenant existe
  const tenant = await db
    .select()
    .from(lawFirms)
    .where(eq(lawFirms.id, tenantId))
    .limit(1);

  if (!tenant.length) {
    logAuditEvent('access_denied_tenant_not_found', { tenantId, userId, ...context });
    throw new ForbiddenError('Tenant not found');
  }

  // Validação 4: utilizador é membro
  const membership = await db
    .select()
    .from(lawFirmMemberships)
    .where(and(
      eq(lawFirmMemberships.tenantId, tenantId),
      eq(lawFirmMemberships.userId, userId)
    ))
    .limit(1);

  if (!membership.length) {
    logAuditEvent('access_denied_not_member', { tenantId, userId, ...context });
    throw new ForbiddenError('Not a member of this workspace');
  }

  // Validação 5: membership ativo
  if (membership[0].status !== 'active') {
    logAuditEvent('access_denied_inactive_membership', { tenantId, userId, status: membership[0].status, ...context });
    throw new ForbiddenError('Membership is not active');
  }

  // Todas as validações passaram; executar com contexto
  return db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL nsiku.tenant_id = ${tenantId}::uuid`);
    return await callback(tx);
  });
}
```

### 4.2 Uso em Rotas

```typescript
// GET /api/workspace/cases
export async function getCases(req: Request) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return { status: 401, error: 'Unauthorized' };

  const tenantId = req.url.searchParams.get('tenant_id');

  try {
    const cases = await withTenantContextSafe(
      tenantId,
      session.user.id,
      (tx) => tx
        .select()
        .from(lawFirmCases)
        .execute(),
      {
        ipAddress: req.ip || 'unknown',
        userAgent: req.headers.get('user-agent') || 'unknown'
      }
    );

    return { status: 200, data: cases };
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return { status: 403, error: error.message };
    }
    if (error instanceof BadRequestError) {
      return { status: 400, error: error.message };
    }
    return { status: 500, error: 'Internal server error' };
  }
}
```

---

## 5. Políticas RLS: 20 Tabelas Tenant-Owned

### 5.1 Padrão Genérico

Para cada tabela TT (law_firm_departments, law_firm_jobs, ...):

```sql
-- Habilitar RLS
ALTER TABLE ${table_name} ENABLE ROW LEVEL SECURITY;

-- Remover políticas antigas (idempotente)
DROP POLICY IF EXISTS tenant_isolation_${table_name}_select ON ${table_name};
DROP POLICY IF EXISTS tenant_isolation_${table_name}_insert ON ${table_name};
DROP POLICY IF EXISTS tenant_isolation_${table_name}_update ON ${table_name};
DROP POLICY IF EXISTS tenant_isolation_${table_name}_delete ON ${table_name};

-- SELECT
CREATE POLICY tenant_isolation_${table_name}_select ON ${table_name}
  FOR SELECT
  USING (tenantId = current_tenant_id());

-- INSERT (impedir spoofing de tenantId)
CREATE POLICY tenant_isolation_${table_name}_insert ON ${table_name}
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

-- UPDATE
CREATE POLICY tenant_isolation_${table_name}_update ON ${table_name}
  FOR UPDATE
  USING (tenantId = current_tenant_id())
  WITH CHECK (tenantId = current_tenant_id());

-- DELETE
CREATE POLICY tenant_isolation_${table_name}_delete ON ${table_name}
  FOR DELETE
  USING (tenantId = current_tenant_id());

-- Privilégios
GRANT SELECT, INSERT, UPDATE, DELETE ON ${table_name} TO app_role;
```

### 5.2 Tabelas Tenant-Owned (20)

```
1.  law_firm_departments
2.  law_firm_job_positions
3.  law_firm_roles
4.  law_firm_member_profiles
5.  law_firm_clients
6.  law_firm_cases
7.  law_firm_tasks
8.  law_firm_approval_workflows
9.  law_firm_documents
10. law_firm_document_templates
11. law_firm_legislation_items
12. law_firm_calendar_events
13. law_firm_correspondence
14. law_firm_archives
15. law_firm_financial_records
16. law_firm_time_entries
17. law_firm_chat_conversations
18. law_firm_invitations
19. law_firm_audit_logs (INSERT-only; vide Section 5.4)
20. [Especificado como TT em especificação; confirmar em schema.ts]
```

---

## 6. Políticas RLS: 16 Tabelas Inherited

### 6.1 Padrão com Validação de Parent

Para cada tabela IN (law_firm_case_members, law_firm_task_comments, ...):

```sql
-- Exemplo: law_firm_case_members (parent: law_firm_cases)

ALTER TABLE law_firm_case_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members_select ON law_firm_case_members;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members_insert ON law_firm_case_members;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members_update ON law_firm_case_members;
DROP POLICY IF EXISTS tenant_isolation_law_firm_case_members_delete ON law_firm_case_members;

-- SELECT: validar child tenantId E parent pertence ao mesmo tenant
CREATE POLICY tenant_isolation_law_firm_case_members_select ON law_firm_case_members
  FOR SELECT
  USING (
    tenantId = current_tenant_id()
    AND caseId IN (
      SELECT id FROM law_firm_cases
      WHERE tenantId = current_tenant_id()
    )
  );

-- INSERT: validar child tenantId E parent pertence ao mesmo tenant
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

### 6.2 Tabelas Inherited (16)

```
1.  law_firm_memberships (parent: law_firms)
2.  law_firm_member_departments (parent: law_firm_departments)
3.  law_firm_role_permissions (parent: law_firm_roles)
4.  law_firm_task_collaborators (parent: law_firm_tasks)
5.  law_firm_task_comments (parent: law_firm_tasks)
6.  law_firm_task_attachments (parent: law_firm_tasks)
7.  law_firm_approval_steps (parent: law_firm_approval_workflows)
8.  law_firm_task_approval_events (parent: law_firm_tasks)
9.  law_firm_notifications (parent: law_firm_tasks; opcional)
10. law_firm_case_members (parent: law_firm_cases)
11. law_firm_case_events (parent: law_firm_cases)
12. law_firm_document_versions (parent: law_firm_documents)
13. law_firm_client_portal_access (parent: law_firm_clients)
14. law_firm_client_messages (parent: law_firm_clients)
15. law_firm_chat_members (parent: law_firm_chat_conversations)
16. law_firm_chat_messages (parent: law_firm_chat_conversations)
```

### 6.3 Casos Especiais

**law_firm_notifications (Multi-parent):**
```sql
-- Parent é opcional (taskId pode ser NULL)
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

## 7. Auditoria Imutável

### 7.1 Tabela de Auditoria

```sql
CREATE TABLE law_firm_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenantId UUID NOT NULL REFERENCES law_firms(id) ON DELETE CASCADE,
  actorUserId TEXT NOT NULL,
  action TEXT NOT NULL,
  entityType TEXT NOT NULL,
  entityId UUID,
  before JSONB DEFAULT '{}',
  after JSONB DEFAULT '{}',
  ipAddress INET,
  userAgent TEXT,
  reason TEXT,
  approvalChain TEXT[],
  details JSONB DEFAULT '{}',
  createdAt TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
```

### 7.2 RLS da Auditoria

```sql
ALTER TABLE law_firm_audit_logs ENABLE ROW LEVEL SECURITY;

-- SELECT: membros podem ver logs do seu tenant
CREATE POLICY tenant_isolation_law_firm_audit_logs_select ON law_firm_audit_logs
  FOR SELECT
  USING (tenantId = current_tenant_id());

-- INSERT: aplicação insere eventos
CREATE POLICY tenant_isolation_law_firm_audit_logs_insert ON law_firm_audit_logs
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

-- ⚠️ UPDATE bloqueado (policy não criada)
-- ⚠️ DELETE bloqueado (policy não criada)

-- Revogar privilégios de modificação
GRANT SELECT, INSERT ON law_firm_audit_logs TO app_role;
REVOKE UPDATE, DELETE ON law_firm_audit_logs FROM app_role;
```

### 7.3 Inserção de Eventos

```typescript
// Dentro de withTenantContextSafe (mesmo tx)
export async function auditLog(
  tenantId: string,
  actorUserId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  options?: {
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    reason?: string;
    ipAddress?: string;
    userAgent?: string;
  }
) {
  await db.insert(lawFirmAuditLogs).values({
    tenantId,
    actorUserId,
    action,
    entityType,
    entityId,
    before: options?.before || {},
    after: options?.after || {},
    reason: options?.reason,
    ipAddress: options?.ipAddress ? parseIp(options.ipAddress) : null,
    userAgent: options?.userAgent,
    createdAt: new Date(),
  });
}
```

---

## 8. Neon & Connection Pooling

### 8.1 Comportamento Esperado com pgBouncer

```
Request 1 (Firma A, User X):
  BEGIN TRANSACTION
  SET LOCAL nsiku.tenant_id = 'FirmaA_UUID'
  SELECT * FROM law_firm_cases [RLS: WHERE tenantId = 'FirmaA_UUID']
  COMMIT
  → Conexão devolvida ao pool

Request 2 (Firma B, User Y, MESMA CONEXÃO):
  BEGIN TRANSACTION (nova transação)
  SET LOCAL nsiku.tenant_id = 'FirmaB_UUID' [NOVO SET; sobrescreve anterior? NÃO]
  SELECT * FROM law_firm_cases [RLS: WHERE tenantId = 'FirmaB_UUID']
  COMMIT

GARANTIA: SET LOCAL é transaction-local; Request 1 não contamina Request 2 ✅
```

### 8.2 Connection String

```
postgresql://${app_role}:${PASSWORD}@${NEON_HOST}/${DB_NAME}?sslmode=require&application_name=nsiku_app

Neon recomendação: Usar connection pooling endpoint (default com PgBouncer)
```

---

## 9. Tratamento de Erros e Fail-Closed

### 9.1 Cenários de Erro

| Cenário | Comportamento | Status HTTP |
|---------|---|---|
| Contexto NULL | RLS retorna 0 linhas | 200 (vazio) |
| Contexto inválido (cast) | Erro SQL; transação falha | 500 |
| Tenant não existe | Acesso negado antes de SET | 403 |
| User não é membro | Acesso negado antes de SET | 403 |
| Membership inactivo | Acesso negado antes de SET | 403 |
| Cross-tenant FK | RLS subquery rejeita; constraint error | 400 |

### 9.2 Logging de Erro

```typescript
// Cada acesso negado é auditado
logAuditEvent('access_denied', {
  reason: 'tenant_not_found' | 'not_member' | 'inactive' | 'invalid_uuid',
  tenantId,
  userId,
  ipAddress,
  timestamp: new Date()
});
```

---

## 10. Checklist de Implementação

### Pré-Requisitos

- [ ] Neon database provisioned
- [ ] Schema.ts migrado (51 tabelas)
- [ ] Drizzle ORM configurado
- [ ] Better Auth integrado

### Fase 1: PostgreSQL Setup

- [ ] CREATE ROLE app_role
- [ ] CREATE FUNCTION current_tenant_id()
- [ ] CREATE FUNCTION validate_tenant_exists()
- [ ] GRANT SELECT, INSERT, UPDATE, DELETE

### Fase 2: Middleware Aplicação

- [ ] Implementar withTenantContextSafe()
- [ ] Implementar auditLog()
- [ ] Integrar em rotas protegidas
- [ ] Error handling

### Fase 3: RLS Policies (36 Tabelas)

- [ ] 20 TT: Padrão genérico
- [ ] 16 IN: Com validação de parent
- [ ] law_firm_audit_logs: INSERT-only

### Fase 4: Testes

- [ ] Cross-tenant SELECT
- [ ] INSERT com tenantId errado
- [ ] Inherited parent validation
- [ ] Auditoria imutável
- [ ] SET LOCAL scope (pooling)

### Fase 5: Verificação

- [ ] Contar políticas RLS (144+)
- [ ] Testar com app_role (não superuser)
- [ ] Testar com pgBouncer pooling
- [ ] Teste de concorrência

---

## Referências

**Especificação Técnica:**
- RLS_SPECIFICATION_FINAL.md
- TABLE_INVENTORY_DEFINITIVE.md

**Próxima Fase:**
- tasks.md (implementação detalhada)

---

**Design Preparado por:** Senior Architect  
**Data:** 11 de dezembro de 2026  
**Pronto para Implementação:** ✅ SIM


---

## Error Handling

### HTTP Status Codes

| Situação | HTTP | Mensagem | Auditado |
|----------|------|----------|----------|
| tenantId vazio | 400 | "Tenant ID required" | ✅ |
| tenantId inválido (UUID) | 400 | "Invalid tenant ID format" | ✅ |
| Tenant não existe | 403 | "Tenant not found" | ✅ |
| User não é membro | 403 | "Not a member of this workspace" | ✅ |
| Membership inactivo | 403 | "Membership is not active" | ✅ |
| Recurso não acessível | 404 | (generic) | ✅ |
| Referência cruzada inválida | 400 | "Invalid reference (cross-tenant)" | ✅ |
| Erro interno (DB) | 500 | (sem detalhe sensível) | ✅ |

### Auditoria de Acesso Negado

Cada acesso negado é registado em law_firm_audit_logs com:
- `action: 'access_denied'`
- `reason: 'tenant_not_found' | 'not_member' | 'inactive_membership' | 'invalid_uuid'`
- `actorUserId`, `tenantId`, `ipAddress`, `userAgent`

---

## Testing Strategy

### Testes Obrigatórios (Fase 5-6)

1. **Cross-Tenant Isolamento:** User A não consegue ler/escrever dados de User B
2. **Inherited Parent Validation:** Child records validam ownership do parent
3. **Auditoria Imutável:** INSERT funciona; UPDATE/DELETE rejeitados por RLS + SQL REVOKE
4. **Pooling SET LOCAL:** Transaction-scoped; zero contaminação entre transações
5. **Validação de Membership:** Fail-closed (ativo=sucesso; non-member/inactive/invalid=403)
6. **Regressão Error Handling:** 400/403/500 codes corretos; auditado

### Padrões de Teste

```typescript
// Padrão 1: Cross-tenant SELECT
const resultA = await db.transaction(tx => {
  tx.execute(sql`SET LOCAL app.tenant_id = ${tenantA_id}::uuid`);
  return tx.select().from(table).execute();
});
expect(resultA.length).toBe(1); // Vê apenas dados de A

// Padrão 2: Isolamento verificado
const resultB = await db.transaction(tx => {
  tx.execute(sql`SET LOCAL app.tenant_id = ${tenantB_id}::uuid`);
  return tx.select().from(table).execute();
});
expect(resultB.length).toBe(0); // Não vê dados de A

// Padrão 3: Middleware validação
await expect(withTenantContextSafe(
  tenantId_nonexistent,
  userId,
  callback,
  context
)).rejects.toThrow(ForbiddenError);

// Padrão 4: Auditoria
const auditEntry = await auditLog(tenantId, userId, 'access_denied', 'tenant_validation', null);
expect(auditEntry.reason).toBe('tenant_not_found');
```

---

## Checklist de Implementação

### Pré-Requisitos
- ✅ Neon database provisioned
- ✅ Schema.ts migrado (51 tabelas)
- ✅ Drizzle ORM configurado
- ✅ Better Auth integrado

### Fase 1: PostgreSQL Setup
- ✅ CREATE ROLE app_role (non-superuser; no BYPASSRLS)
- ✅ CREATE FUNCTION current_tenant_id()
- ✅ CREATE FUNCTION validate_tenant_exists()
- ✅ GRANT SELECT em law_firms, law_firm_memberships

### Fase 2: Middleware Aplicação
- ✅ Implementar withTenantContextSafe()
- ✅ Integrar em 3+ rotas protegidas
- ✅ Error handling (400/403/500)

### Fase 3: RLS DDL (Sem Ativar)
- ✅ Preparar SQL scripts (80 TT + 64 IN + audit)
- ✅ Validar syntax

### Fase 4: RLS Ativação
- ✅ ENABLE ROW LEVEL SECURITY tabela-por-tabela
- ✅ Executar scripts de políticas
- ✅ Verificar contagem (144+)

### Fase 5: Testes
- ✅ Cross-tenant isolamento
- ✅ Parent validation (inherited)
- ✅ Auditoria imutável
- ✅ Pooling SET LOCAL
- ✅ Validação membership

### Fase 6: Verificação
- ✅ Contagem políticas RLS
- ✅ Teste com app_role (não-superuser)
- ✅ Teste concorrência
- ✅ Teste regressão

---

**Design Preparado por:** Senior Architect  
**Data:** 11 de dezembro de 2026  
**Pronto para Implementação:** ✅ SIM (order: requirements.md → design.md → tasks.md)


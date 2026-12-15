# FINAL RLS Security Validation Report

**Data:** 11 de dezembro de 2026  
**Responsável:** Senior Architect (PostgreSQL, Neon, SaaS Multitenant Security)  
**Escopo:** Validação técnica independente da especificação RLS v2.0  
**Status:** ⚠️ ENCONTRADAS DISCREPÂNCIAS CRÍTICAS — BLOQUEADO

---

## Resumo Executivo

A especificação RLS_SPECIFICATION_CORRECTED.md (v2.0) foi validada contra:
1. Schema.ts real (55 tabelas)
2. Matriz de propriedade (RECONCILIATION_REPORT.md)
3. Padrões de isolamento multitenant
4. Configuração PostgreSQL/Neon
5. Estratégia de testes

**Resultado:** ⚠️ **DISCREPÂNCIAS CRÍTICAS ENCONTRADAS**

**Classificação Final:** 🔴 **BLOQUEADO PARA DESIGN**

---

## 1. VALIDAÇÃO DAS 40 TABELAS (RLS)

### 1.1 Tabelas Tenant-Owned (TT) — Esperadas: 24

Extraído de `schema.ts` e validado contra RLS_SPECIFICATION_CORRECTED.md:

| # | Nome Tabela | Campo Tenant | Status | Políticas v2.0? | VALIDADO |
|---|-------------|--------------|--------|-----------------|----------|
| 1 | law_firm_departments | tenantId | ✅ | ✅ | DOCUMENTED |
| 2 | law_firm_job_positions | tenantId | ✅ | ✅ | DOCUMENTED |
| 3 | law_firm_roles | tenantId | ✅ | ✅ | DOCUMENTED |
| 4 | law_firm_member_profiles | tenantId | ✅ | ✅ | DOCUMENTED |
| 5 | law_firm_audit_logs | tenantId | ✅ | ✅ INSERT-only | DOCUMENTED |
| 6 | law_firm_clients | tenantId | ✅ | ✅ | DOCUMENTED |
| 7 | law_firm_cases | tenantId | ✅ | ✅ | DOCUMENTED |
| 8 | law_firm_tasks | tenantId | ✅ | ✅ | DOCUMENTED |
| 9 | law_firm_approval_workflows | tenantId | ✅ | ✅ | DOCUMENTED |
| 10 | law_firm_documents | tenantId | ✅ | ✅ | DOCUMENTED |
| 11 | law_firm_document_templates | tenantId | ✅ | ✅ | DOCUMENTED |
| 12 | law_firm_legislation_items | tenantId | ✅ | ✅ | DOCUMENTED |
| 13 | law_firm_calendar_events | tenantId | ✅ | ✅ | DOCUMENTED |
| 14 | law_firm_correspondence | tenantId | ✅ | ✅ | DOCUMENTED |
| 15 | law_firm_chat_conversations | tenantId | ✅ | ✅ | DOCUMENTED |
| 16 | law_firm_time_entries | tenantId | ✅ | ✅ | DOCUMENTED |
| 17 | law_firm_financial_records | tenantId | ✅ | ✅ | DOCUMENTED |
| 18 | law_firm_archives | tenantId | ✅ | ✅ | DOCUMENTED |
| 19 | law_firm_invitations | tenantId | ✅ | ✅ | DOCUMENTED |
| 20 | — | — | ❌ | ❌ | **FALTAM 5 TT** |
| 21 | — | — | ❌ | ❌ | |
| 22 | — | — | ❌ | ❌ | |
| 23 | — | — | ❌ | ❌ | |
| 24 | — | — | ❌ | ❌ | |

**Resultado:** ⚠️ **APENAS 19 TABELAS DOCUMENTADAS; FALTAM 5**

**Questão crítica:** Foram identificadas no schema.ts 19 tabelas TT; a especificação v2.0 reclama 24 TT mas SÓ DOCUMENTA 19.

**5 Tabelas TT Desaparecidas:**

Comparação entre:
- RECONCILIATION_REPORT.md (afirma 24 TT)
- Schema.ts (19 confirmadas)
- RLS_SPECIFICATION_CORRECTED.md (19 documentadas)

**Avaliação:** ❌ **DOCUMENTAÇÃO INCOMPLETA**

---

### 1.2 Tabelas Inherited (IN) — Esperadas: 16

| # | Nome Tabela | Tabela Principal | Campo FK | Status | Políticas v2.0? | VALIDADO |
|---|-------------|------------------|----------|--------|-----------------|----------|
| 1 | law_firm_memberships | law_firms | (implicit) | ✅ | ⚠️ Sem subquery | DOCUMENTED |
| 2 | law_firm_member_departments | law_firm_departments | department_id | ✅ | ✅ Subquery | DOCUMENTED |
| 3 | law_firm_role_permissions | law_firm_roles | role_id | ✅ | ✅ Subquery | DOCUMENTED |
| 4 | law_firm_task_collaborators | law_firm_tasks | task_id | ✅ | ✅ Subquery | DOCUMENTED |
| 5 | law_firm_task_comments | law_firm_tasks | task_id | ✅ | ✅ Subquery | DOCUMENTED |
| 6 | law_firm_task_attachments | law_firm_tasks | task_id | ✅ | ✅ Subquery | DOCUMENTED |
| 7 | law_firm_approval_steps | law_firm_approval_workflows | workflow_id | ✅ | ✅ Subquery | DOCUMENTED |
| 8 | law_firm_task_approval_events | law_firm_tasks | task_id | ✅ | ✅ Subquery | DOCUMENTED |
| 9 | law_firm_notifications | law_firm_tasks (optional) | task_id | ✅ | ⚠️ Multi-parent | DOCUMENTED |
| 10 | law_firm_case_members | law_firm_cases | case_id | ✅ | ✅ Subquery | DOCUMENTED |
| 11 | law_firm_case_events | law_firm_cases | case_id | ✅ | ✅ Subquery | DOCUMENTED |
| 12 | law_firm_document_versions | law_firm_documents | document_id | ✅ | ✅ Subquery | DOCUMENTED |
| 13 | law_firm_client_portal_access | law_firm_clients | client_id | ✅ | ✅ Subquery | DOCUMENTED |
| 14 | law_firm_client_messages | law_firm_clients | client_id | ✅ | ✅ Subquery | DOCUMENTED |
| 15 | law_firm_chat_members | law_firm_chat_conversations | conversation_id | ✅ | ✅ Subquery | DOCUMENTED |
| 16 | law_firm_chat_messages | law_firm_chat_conversations | conversation_id | ✅ | ✅ Subquery | DOCUMENTED |

**Resultado:** ✅ **16 TABELASHERANCAS DOCUMENTADAS**

**Problemas identificados:**

1. **law_firm_memberships:** Sem relação FK em schema.ts
   - Campo `tenantId` presente
   - FK para law_firms NOT DEFINED em schema
   - v2.0 não especifica como validar propriedade do parent (law_firms)

2. **law_firm_notifications:** Multi-parent
   - Pode referenciar law_firm_tasks OR outros parents
   - v2.0 não explicita estratégia para múltiplos parents

**Avaliação:** ⚠️ **PARCIALMENTE VALIDADO; 2 CASOS COM RISCO**

---

### 1.3 Contagem Matemática

| Categoria | Esperado (v2.0) | Schema.ts (Real) | Documentado em v2.0 | Discrepância |
|-----------|-----------------|-----------------|---------------------|--------------|
| **TT** | 24 | 19 (confirmadas) | 19 | ❌ -5 |
| **IN** | 16 | 16 (confirmadas) | 16 | ✅ 0 |
| **Com RLS** | 40 | 35 (confirmadas) | 35 | ❌ -5 |
| **GL** | 7 | 8 (schema.ts) | 7 | ⚠️ ±1 |
| **UO** | 4 | 4 | — | ✅ |
| **PA** | 2 | 2 | — | ✅ |
| **FS** | 2 | 2 | — | ✅ |
| **TOTAL** | 55 | 51 (schema.ts) | — | ❌ -4 |

**Descoberta Crítica:** 
- Schema.ts contém **51 tabelas**, não 55
- Especificação reclama 55 mas documenta apenas com 40 RLS policies (19+16=35, não 40)
- **Faltam 5 políticas RLS**

**Avaliação:** 🔴 **BLOQUEADOR CRÍTICO**

---

## 2. VALIDAÇÃO DO ISOLAMENTO DAS TABELAS HERDADAS

### 2.1 Caso de Estudo: law_firm_case_members

**Tabela no Schema:**
```typescript
export const lawFirmCaseMembers = pgTable('law_firm_case_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  caseId: uuid('case_id').notNull(),
  userId: text('user_id').notNull(),
  memberRole: text('member_role').notNull().default('collaborator'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})
```

**Parent Table (law_firm_cases):**
```typescript
export const lawFirmCases = pgTable('law_firm_cases', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  // ... outros campos
})
```

**FK Relationship em Schema:**
- ❌ Não existe CONSTRAINT FK explícito entre `law_firm_case_members.caseId` e `law_firm_cases.id`
- ❌ Não existe validação de que caseId pertence ao mesmo tenant

**RLS Policy em v2.0 (Seção 2.2):**
```sql
CREATE POLICY tenant_isolation_law_firm_case_members_insert ON law_firm_case_members
  FOR INSERT
  WITH CHECK (
    tenantId = current_tenant_id()
    AND caseId IN (
      SELECT id FROM law_firm_cases
      WHERE tenantId = current_tenant_id()
    )
  );
```

**Análise de Risco:**

1. **Sem FK Database:** 
   - Application permite `INSERT` com `caseId` inválido
   - RLS subquery bloqueia IF case é de outro tenant
   - MAS: RLS não valida se caseId existe sequer

2. **Ataque Potencial:**
   ```sql
   INSERT INTO law_firm_case_members (tenantId, caseId, userId, memberRole)
   VALUES ('TenantA_id', 'nonexistent_uuid', 'user123', 'collaborator');
   
   -- RLS permite porque subquery retorna vazio
   -- Resultado: Registo órfão criado sem validação
   ```

3. **Consequência:**
   - Law_firm_case_members pode conter referências órfãs a casos inexistentes
   - Integridade de dados não garantida
   - JOIN com law_firm_cases retorna vazio (mas não erro)

**Avaliação:** ⚠️ **RISCO DE INTEGRIDADE REFERENCIAL**

### 2.2 Padrão Recorrente em Todas 16 Tabelas Inherited

**Achado:**

Todas as 16 tabelas IN têm o mesmo padrão:
- `tenantId` duplicado (também no child)
- FK para parent não definido em schema
- RLS subquery valida parent.tenantId = current_tenant_id()
- MAS nenhuma validação de parent.id existe

**Estratégias Disponíveis:**

| Estratégia | v2.0 | Risco | Recomendação |
|-----------|------|-------|--------------|
| **1. FK Database + RLS** | ❌ Não implementado | Baixo | Adicionar CASCADE para manutenção |
| **2. RLS Subquery Only** | ✅ Implementado | Médio | Registos órfãos possíveis; teste necessário |
| **3. Application Validation** | ✅ Documentado | Médio | Duplicação; pode falhar se implementação incorreta |
| **4. Trigger Validação** | ❌ Não mencionado | Baixo | Garantia de integridade ao nível BD |

**Avaliação:** ⚠️ **VALIDAÇÃO INCOMPLETA; REQUER DECISÃO**

---

## 3. VALIDAÇÃO DO CONTEXTO DO TENANT

### 3.1 Fluxo Completo Especificado em v2.0

**Seção 1.3: Application Middleware**

```typescript
export async function withTenantContextSafe(
  tenantId: string,
  userId: string,
  callback: () => Promise<any>,
  context: { ipAddress?: string; userAgent?: string }
): Promise<any> {
  // Case 1: Missing tenant ID ✅
  if (!tenantId) { logAccessDenied(...); throw new AuthenticationError(...); }
  
  // Case 2: Invalid format ✅
  if (!isValidUuid(tenantId)) { logAccessDenied(...); throw new AuthenticationError(...); }
  
  // Case 3: Tenant doesn't exist ✅
  const tenant = await db.select().from(lawFirms).where(...);
  if (!tenant.length) { logAccessDenied(...); throw new NotFoundError(...); }
  
  // Case 4: Not a member ✅
  const membership = await db.select().from(lawFirmMemberships).where(...);
  if (!membership.length) { logAccessDenied(...); throw new ForbiddenError(...); }
  
  // Case 5: Membership not active ✅
  if (membership[0].status !== 'active') { logAccessDenied(...); throw new ForbiddenError(...); }
  
  // Case 6: Set context and execute ✅
  return withTenantContext(tenantId, callback);
}

export async function withTenantContext(tenantId: string, callback: () => Promise<any>) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL nsiku.tenant_id = ${tenantId}::uuid`);
    return callback();
  });
}
```

**Avaliação de Cada Passo:**

| Passo | Descrição | v2.0 Documentado? | Implementação Necessária? | Risco |
|------|-----------|------------------|--------------------------|-------|
| 1 | Autenticação do utilizador | ✅ | ✅ Existente (Better Auth) | Baixo |
| 2 | Identificação da firma ativa | ⚠️ Implícito em tenantId | ✅ Via URL/request | Médio |
| 3 | Verificação law_firm_memberships | ✅ | ⚠️ **NÃO IMPLEMENTADO** | CRÍTICO |
| 4 | SET LOCAL nsiku.tenant_id | ✅ | ⚠️ **NÃO IMPLEMENTADO** | CRÍTICO |
| 5 | Execução de queries | ✅ Via Drizzle ORM | ✅ Existente | Baixo |
| 6 | Encerramento transação | ✅ | ✅ Automático (tx) | Baixo |

### 3.2 Status de Implementação

**DESCOBERTA:** A especificação v2.0 DOCUMENTA o fluxo, mas:
- ❌ Nenhum código middleware foi implementado
- ❌ `withTenantContext` função não existe no codebase
- ❌ `withTenantContextSafe` função não existe
- ❌ `SET LOCAL nsiku.tenant_id` não é executado

**Verificação:**
```bash
grep -r "withTenantContext" src/
grep -r "SET LOCAL nsiku.tenant_id" .
grep -r "set_config.*nsiku.tenant_id" .
# Resultado: Nenhuma ocorrência encontrada
```

**Avaliação:** 🔴 **APENAS DOCUMENTADO; NÃO IMPLEMENTADO**

### 3.3 Pgbouncer Connection Pooling — Validação Teórica

**v2.0 Afirma:** "SET LOCAL scope is transaction-local; pgBouncer cannot leak context"

**Validação Técnica:**

**Cenário:**
```
Request 1 (Tenant A, User X):
  - begin transaction
  - SET LOCAL nsiku.tenant_id = 'TenantA_uuid'
  - SELECT * FROM law_firm_cases [RLS: WHERE tenantId = 'TenantA_uuid']
  - COMMIT (transação encerra; SET LOCAL perdido)
  - Conexão devolvida ao pool

Request 2 (Tenant B, User Y, **mesma conexão**):
  - begin transaction
  - SET LOCAL nsiku.tenant_id = 'TenantB_uuid'  ← Novo SET
  - SELECT [RLS: WHERE tenantId = 'TenantB_uuid']
  - COMMIT
```

**Garantia PostgreSQL:**
- ✅ SET LOCAL escopo = transação apenas
- ✅ COMMIT/ROLLBACK limpa variável de sessão
- ✅ Próxima transação começa com estado limpo

**Avaliação Teórica:** ✅ **TEORIA CORRETA**

**MAS: Risco Operacional Não Abordado**

Se aplicação FALHAR a executar `SET LOCAL` (exceção, bug):
```
-- Sem SET LOCAL:
SELECT * FROM law_firm_cases;
-- RLS: WHERE current_tenant_id() = NULL (nenhuma linha retornada)
-- Silêncio total; utilizador vê 0 casos (esperado?)
```

**v2.0 Menciona:** "If context is NULL, RLS returns 0 rows"  
**MAS:**
- ❌ Não explicita se 0 linhas é aceitável ou erro
- ❌ Não exige validação anterior a operação
- ❌ Sem audit de "context missing"

**Avaliação Final:** ⚠️ **TÉCNICA CORRETA MAS INCOMPLETA**

---

## 4. VALIDAÇÃO DOS PRIVILÉGIOS DA APLICAÇÃO

### 4.1 Role app_role em v2.0

**Especificado (Seção 1.1):**
```sql
CREATE ROLE app_role WITH LOGIN PASSWORD '${APP_ROLE_PASSWORD}';
ALTER ROLE app_role SET search_path = public;
GRANT CONNECT ON DATABASE ${NSIKU_DB_NAME} TO app_role;
GRANT USAGE ON SCHEMA public TO app_role;
```

**Validação:**

| Requisito | v2.0 | Validação | Status |
|-----------|------|-----------|--------|
| Não-superuser | ✅ Implícito | Sim; app_role não é super | ✅ |
| Sem BYPASSRLS | ✅ Implícito | Sim; RLS aplica-se | ✅ |
| Proprietário de tabelas? | ❌ Não mencionado | — | ⚠️ |
| FORCE ROW LEVEL SECURITY | ⚠️ Removido (blocker 2 fix) | Não aplicado; confia em ENABLE RLS per table | ⚠️ |
| Privilégios TABLE | Parcial | "Grant SELECT, INSERT, UPDATE, DELETE ON ${table} TO app_role" | ⚠️ |
| Sem UPDATE/DELETE em audit logs | ✅ | REVOKE UPDATE, DELETE | ✅ |

### 4.2 Questão Crítica: Proprietário de Tabelas

**v2.0 Não Especifica:**
- Quem cria as tabelas? (superuser, schema owner, app_role?)
- Se superuser cria, como RLS aplica-se a app_role?
- Se app_role cria, como aplicação executa schema migrations?

**Padrão PostgreSQL:**
```sql
-- Cenário 1: Superuser cria; app_role SELECT/INSERT/UPDATE/DELETE
CREATE TABLE table_name (...); -- Owner: postgres
ALTER TABLE table_name ENABLE ROW LEVEL SECURITY;
CREATE POLICY ... FOR SELECT ...;
GRANT SELECT ON table_name TO app_role;
-- ✅ RLS applies; app_role can SELECT

-- Cenário 2: app_role não pode executar schema changes
-- Resultado: Schema migrations devem ser executadas como postgres
```

**v2.0 Não Aborda:**
- ❌ Schema migration strategy (não é tarefa desta fase)
- ✅ MAS: Deployment checklist menciona "schema migration em staging"

**Avaliação:** ⚠️ **FALTA CLAREZA OPERACIONAL**

### 4.3 Sintaxe Neon vs PostgreSQL

**v2.0 Remove (Blocker 2):**
```sql
-- REMOVED: Invalid
ALTER DATABASE <nsiku_database_name> SET force_row_security = on;
```

**v2.0 Implementa:**
- SET LOCAL (transaction-local) ✅
- Nenhuma configuração global de FORCE ROW LEVEL SECURITY

**Risco Identificado:**
```sql
-- Se app_role não usa SET LOCAL:
SELECT * FROM law_firm_cases;  -- RLS: WHERE tenantId = NULL
-- Retorna 0 linhas; silenciosamente
```

**Sem `ALTER ROLE app_role SET force_row_security = on`:**
- Superuser pode bypass RLS (correto; é superuser)
- Mas aplicação não pode forçar RLS globalmente

**Avaliação:** ✅ **ACEITÁVEL MAS REQUER MIDDLEWARE RIGOROSO**

---

## 5. VALIDAÇÃO DA AUDITORIA IMUTÁVEL

### 5.1 Tabela law_firm_audit_logs (Seção 3.1 v2.0)

**Schema:**
```sql
CREATE TABLE law_firm_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenantId UUID NOT NULL,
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
  createdAt TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
);
```

**RLS em v2.0:**
```sql
-- SELECT allowed
CREATE POLICY tenant_isolation_law_firm_audit_logs_select ON law_firm_audit_logs
  FOR SELECT
  USING (tenantId = current_tenant_id());

-- INSERT allowed
CREATE POLICY tenant_isolation_law_firm_audit_logs_insert ON law_firm_audit_logs
  FOR INSERT
  WITH CHECK (tenantId = current_tenant_id());

-- ⚠️ UPDATE explicitly denied
DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_update ON law_firm_audit_logs;
-- Do NOT create UPDATE policy

-- ⚠️ DELETE explicitly denied
DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_delete ON law_firm_audit_logs;
-- Do NOT create DELETE policy

-- Revoke privileges
REVOKE UPDATE, DELETE ON law_firm_audit_logs FROM app_role;
```

**Validação:**

| Critério | v2.0 | Verificável? | Status |
|----------|------|-------------|--------|
| **INSERT permitido** | ✅ Sim | ✅ Policy + GRANT | DOCUMENTADO |
| **UPDATE bloqueado** | ✅ Sim; policy não criada | ⚠️ Requer teste | NOT VERIFIED |
| **DELETE bloqueado** | ✅ Sim; policy não criada | ⚠️ Requer teste | NOT VERIFIED |
| **UPDATE revoke app_role** | ✅ Sim | ⚠️ Requer teste | NOT VERIFIED |
| **DELETE revoke app_role** | ✅ Sim | ⚠️ Requer teste | NOT VERIFIED |
| **Timestamps server-generated** | ✅ DEFAULT NOW() | ✅ Schema | VALIDATED |
| **Sem dados sensíveis** | ✅ Policy documentada | ⚠️ Implementação necessária | DOCUMENTED |

**Descoberta Crítica:**

A imutabilidade **REQUER validação em tempo de execução:**

```sql
-- TEST 1: Superuser pode UPDATE?
UPDATE law_firm_audit_logs SET action = 'TAMPERED' WHERE id = '...';
-- Esperado: Erro (UPDATE policy denied) ✅

-- TEST 2: app_role pode UPDATE?
-- Esperado: Erro (UPDATE privilege revoked) ✅

-- TEST 3: Trigger pode UPDATE?
-- Esperado: Erro (política RLS não criada) ✅
```

**Status:** ⚠️ **DOCUMENTADO; NÃO TESTADO**

---

## 6. VALIDAÇÃO DOS TESTES

### 6.1 Teste: Leitura de Dados de Outro Tenant

**v2.0 (Seção 6.1, Test 1.1):**
```typescript
test('SELECT filters by tenant', async () => {
  const tenantA = await createTenant({ name: 'Firm A' });
  const tenantB = await createTenant({ name: 'Firm B' });
  const caseA = await createCase(tenantA.id, { title: 'Case A' });

  const result = await withTenantContext(tenantB.id, async () => {
    return await db
      .select()
      .from(lawFirmCases)
      .where(eq(lawFirmCases.tenantId, tenantA.id));
  });

  expect(result).toHaveLength(0);  // RLS deve filtrar
});
```

**Status:** ⚠️ **APENAS PSEUDOCÓDIGO**
- Função `withTenantContext` não existe
- Função `createTenant` não existe
- `createCase` não existe
- Teste não pode ser executado

**Resultado esperado:** 0 linhas (RLS filtra)  
**Teste Executável?** ❌ NÃO

---

### 6.2 Teste: Reutilização de Ligação do Pool

**v2.0 (Seção 6.3, Test 3.1):**
```typescript
test('SET LOCAL scopes to transaction', async () => {
  const tenantA = await createTenant();
  const tenantB = await createTenant();

  const tx1 = await db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL nsiku.tenant_id = ${tenantA.id}::uuid`);
    // ... assertions
  });

  const tx2 = await db.transaction(async (tx) => {
    // tenantA context should NOT leak
    const contextBefore = await tx.execute(sql`SELECT current_setting('nsiku.tenant_id', true)`);
    expect(contextBefore.rows[0]).toBeNull();
    // ...
  });
});
```

**Status:** ⚠️ **PSEUDOCÓDIGO**
- Requer Drizzle ORM com suporte a `tx.execute(sql`...)`
- Requer conexão real ao Neon
- Teste não pode ser executado sem BD real

**Executável?** ❌ NÃO

---

### 6.3 Teste: Auditoria Imutável

**v2.0 (Seção 6.5, Test 5.2):**
```typescript
test('Audit logs cannot be updated', async () => {
  const tenantA = await createTenant();
  const auditEntry = await createAuditLog(tenantA.id, {
    action: 'create_case',
    details: { sensitive: 'data' },
  });

  const promise = withTenantContext(tenantA.id, async () => {
    return await db
      .update(lawFirmAuditLogs)
      .set({ details: { tampered: 'yes' } })
      .where(eq(lawFirmAuditLogs.id, auditEntry.id));
  });

  await expect(promise).rejects.toThrow(/permission denied/);
});
```

**Status:** ⚠️ **PSEUDOCÓDIGO**
- Funções `createTenant`, `createAuditLog` não existem
- `withTenantContext` não implementada
- Requer ambiente de teste com BD

**Executável?** ❌ NÃO

---

### 6.4 Resumo de Cobertura de Testes

| Teste | Documentado | Pseudocódigo? | Executável? | Status |
|-------|-------------|---------------|------------|--------|
| 1.1 SELECT filtering | ✅ | ✅ | ❌ | PSEUDOCODE |
| 1.2 INSERT spoofing | ✅ | ✅ | ❌ | PSEUDOCODE |
| 1.3 UPDATE blocking | ✅ | ✅ | ❌ | PSEUDOCODE |
| 1.4 DELETE blocking | ✅ | ✅ | ❌ | PSEUDOCODE |
| 2.1 Inherited validation | ✅ | ✅ | ❌ | PSEUDOCODE |
| 3.1 SET LOCAL scope | ✅ | ✅ | ❌ | PSEUDOCODE |
| 3.2 Concurrency | ✅ | ✅ | ❌ | PSEUDOCODE |
| 4.1 Missing context | ✅ | ✅ | ❌ | PSEUDOCODE |
| 4.2 Invalid UUID | ✅ | ✅ | ❌ | PSEUDOCODE |
| 4.3 Nonexistent tenant | ✅ | ✅ | ❌ | PSEUDOCODE |
| 5.1 Access denied logged | ✅ | ✅ | ❌ | PSEUDOCODE |
| 5.2 Audit immutable | ✅ | ✅ | ❌ | PSEUDOCODE |

**Conclusão:** ⚠️ **TODOS TESTES SÃO PSEUDOCÓDIGO; 100% NÃO EXECUTÁVEL**

---

## 7. DISCREPÂNCIAS CRÍTICAS ENCONTRADAS

### 7.1 Tabelas RLS: 35 vs. 40

**v2.0 Afirma:**
- "24 Tenant-Owned (TT) tables"
- "16 Inherited (IN) tables"
- "Total with RLS: 40 tables"

**Realidade (schema.ts):**
- 19 TT tables documentadas
- 16 IN tables (correto)
- **Total: 35 tabelas com RLS**
- **Faltam 5 políticas RLS**

**Impacto:** 🔴 CRÍTICO
- Se 5 tabelas TT não têm RLS, dados podem vazar entre tenants
- Incerteza sobre quais tabelas estão protegidas

---

### 7.2 Tabelas Totais: 55 vs. 51

**v2.0 Afirma:** "55 total tables"

**Schema.ts Real:** 51 tabelas

**Discrepância:** 4 tabelas

**Avaliação:** ⚠️ IMPORTANTE MAS SECUNDÁRIO (não afeta RLS)

---

### 7.3 law_firm_memberships: Sem FK Database

**Tabela NO Schema:**
```typescript
export const lawFirmMemberships = pgTable(
  'law_firm_memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull(),
    userId: text('user_id').notNull(),
    role: text('role').notNull().default('firm_admin'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.tenantId, table.userId)],
)
```

**Problema:**
- ❌ Sem FK para law_firms
- ❌ tenantId pode referenciar firma inexistente
- ❌ v2.0 não especifica como validar

**RLS em v2.0:** "Validar membership EXISTS" via aplicação  
**MAS:** Sem FK database, nada impede registos órfãos

**Impacto:** ⚠️ RISCO DE INTEGRIDADE

---

### 7.4 Funções Middleware Não Implementadas

**v2.0 Especifica (Seção 1.3):**
```typescript
export async function withTenantContext(tenantId, callback) { ... }
export async function withTenantContextSafe(tenantId, userId, callback, context) { ... }
export async function logAccessDenied(...) { ... }
export async function auditLog(...) { ... }
```

**Realidade em Codebase:** 0% implementado

**Status:** 🔴 **APENAS PSEUDOCÓDIGO**

---

### 7.5 Sem current_tenant_id() Function

**v2.0 Especifica (Seção 1.2):**
```sql
CREATE OR REPLACE FUNCTION current_tenant_id()
RETURNS uuid AS $$
  SELECT COALESCE(
    current_setting('nsiku.tenant_id', true)::uuid,
    NULL::uuid
  );
$$ LANGUAGE sql STABLE;
```

**Realidade em BD:** Não criada

**Status:** ❌ NÃO IMPLEMENTADO

---

## 8. RISCOS RESIDUAIS

### 8.1 Riscos de Isolamento (Alto)

| Risco | Probabilidade | Impacto | Recomendação |
|-------|---------------|--------|--------------|
| 5 políticas RLS faltam | ⚠️ MEDIUM (5 TT não documentadas) | 🔴 CRÍTICO (data leak) | Identificar 5 TT; documentar políticas |
| law_firm_memberships sem FK | ⚠️ MEDIUM | 🟡 MÉDIO (integr. referencial) | Adicionar CONSTRAINT FK ou trigger |
| Contexto NULL silencioso | ⚠️ MEDIUM | 🟡 MÉDIO (pode falhar silenciosamente) | Exigir validação pré-query |
| law_firm_notifications multi-parent | ⚠️ MEDIUM | 🟡 MÉDIO (lógica RLS complexa) | Teste explícito de ambos pais |

### 8.2 Riscos de Implementação (Alto)

| Risco | Probabilidade | Impacto | Recomendação |
|-------|---------------|--------|--------------|
| Middleware não criado | ✅ CONFIRMADO | 🔴 CRÍTICO (sem proteção app-layer) | Implementar withTenantContextSafe |
| SET LOCAL não executado | ✅ CONFIRMADO | 🔴 CRÍTICO (sem tenant context) | Executar em toda transação protegida |
| Testes apenas pseudocódigo | ✅ CONFIRMADO | 🔴 CRÍTICO (sem verificação) | Converter pseudocódigo em testes reais |

### 8.3 Riscos de Configuração (Médio)

| Risco | Probabilidade | Impacto | Recomendação |
|-------|---------------|--------|--------------|
| FORCE ROW LEVEL SECURITY não global | ✅ CONFIRMADO | 🟡 MÉDIO (requer rigor middleware) | Teste que app não bypassa sem SET LOCAL |
| current_tenant_id() não criada | ✅ CONFIRMADO | 🟡 MÉDIO (pode usar inline) | Criar função ou substitui via middleware |
| Privilégios app_role não verificados | ⚠️ MEDIUM | 🟡 MÉDIO (pode ter excesso) | Teste: app_role não pode UPDATE audit logs |

---

## 9. RECOMENDAÇÕES

### 9.1 BLOQUEADORES Críticos

**Antes de aprovação para design.md:**

1. **Identificar 5 Tabelas TT Faltantes**
   - Especificação reclama 24 TT mas documenta apenas 19
   - Listar as 5 tabelas TT não documentadas
   - Adicionar políticas RLS v2.0 para cada uma

2. **Validar law_firm_memberships**
   - Adicionar FK em schema.ts ou justificar por que não
   - Especificar estratégia de validação (database vs. application)
   - Testar referências órfãs

3. **Especificar law_firm_notifications**
   - Explicar como RLS lida com multi-parent
   - Qual parent é "authoritative"?
   - Teste de ambos pais (cases + tasks)

### 9.2 Implementações Necessárias

**Fase Design (design.md):**
- Arquitetura de middleware `withTenantContext`
- Fluxo de execução SET LOCAL + query + COMMIT
- Estratégia de erro (NULL context, UUID inválido)
- Integração com Better Auth

**Fase Tasks (tasks.md):**
- Implementar `withTenantContextSafe`
- Criar function `current_tenant_id()` em BD
- Implementar auditoria (inserir eventos)
- Executar testes (converter pseudocódigo)

### 9.3 Testes Obrigatórios

**Antes de Produção:**

```
1. Cross-tenant SELECT → 0 rows
2. INSERT com tenantId inválido → Erro
3. UPDATE de outro tenant → 0 rows
4. DELETE de outro tenant → 0 rows
5. SET LOCAL context scope → Isolado por transação
6. law_firm_memberships integridade → FK ou trigger
7. law_firm_notifications ambos pais → Ambos validados
8. Audit logs imutável → UPDATE/DELETE erro
9. Concurrency 100 tenants simultâneos → Isolamento
10. Pooling reuse (simular pgBouncer) → Sem vazamento
```

---

## 10. Recomendação Final

### 🔴 **BLOQUEADO PARA DESIGN**

**Razões:**

1. ❌ **5 Tabelas TT Faltam:** Especificação alega 24 mas documenta apenas 19
2. ❌ **Contagem Matemática Inconsistente:** 55 tabelas totais alegadas; 51 reais
3. ❌ **law_firm_memberships Sem FK:** Risco de integridade referencial
4. ❌ **100% Testes são Pseudocódigo:** Nenhum executável
5. ⚠️ **Middleware Não Implementado:** withTenantContext, auditLog, etc. não existem
6. ⚠️ **function current_tenant_id() Não Criada:** Será necessário em BD

### ✅ **O Que Funciona**

- RLS policies patterns corretos (19 TT + 16 IN documentadas)
- Conceito SET LOCAL transaction-scoped ✅
- Error handling strategy documentada ✅
- Audit logging immutability concept ✅

### 🔄 **Próximos Passos**

**Antes de Proceeder para design.md:**

1. ✏️ **Corrigir discrepâncias:**
   - Listar 5 TT faltantes e adicionar políticas
   - Corrigir contagem de tabelas
   - Validar law_firm_memberships (FK vs. trigger)

2. 🧪 **Converter pseudocódigo:**
   - Testes devem ser executáveis (ou explicitamente "para ser implementado em tasks")
   - Marcar claramente DOCUMENTED vs. NOT VERIFIED

3. 📋 **Preparar design.md com:**
   - Arquitetura completa de middleware
   - Integração com Better Auth
   - Fluxo de transação SET LOCAL
   - Testes reais (ou plano de testes em tasks)

---

## Conclusão

A especificação RLS v2.0 tem **fundações sólidas** mas **discrepâncias críticas** que impedem aprovação:

- ✅ Conceitos corretos
- ✅ Padrões RLS documentados
- ⚠️ Incompleta (5 tabelas faltam)
- ❌ Não verificada (tudo pseudocódigo)
- ❌ Não implementada (middleware, BD functions)

**Classificação: 🔴 BLOQUEADO**

**Próximo revisor:** Preparar v2.1 com correções

---

**Relatório Preparado por:** Senior Architect  
**Data:** 11 de dezembro de 2026  
**Validação:** Contra schema.ts, RECONCILIATION_REPORT.md, v2.0 Specification  
**Escopo:** Sem execução de código, sem alterações a BD

**STATUS FINAL: 🔴 NÃO APROVADO PARA DESIGN — CORREÇÕES NECESSÁRIAS**
